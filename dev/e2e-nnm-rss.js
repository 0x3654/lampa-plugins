// e2e расширения nnm-rss-ext (Safari/Chrome): кнопка «В NNM RSS» в блоке торрента NNM-Club.
// Фикстура dev/fixtures/nnm-viewtopic.html — живой снимок страницы раздачи
// (гость), API nnm-rss — стаб внутри скрипта, API расширения (storage.local)
// — фейк-прелюдия (browser.* и chrome.*). Движки: Chromium и WebKit (ближе к Safari).
//
// docker run --rm -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.49.0-jammy \
//   node dev/e2e-nnm-rss.js [chromium|webkit ...]
//
// Живая проверка — настоящая страница nnmclub.to + свой инстанс nnm-rss
// (перед http-инстансом поднимается https-фасад: Chromium не шлёт fetch
// с https-страницы в http):
//   node dev/e2e-nnm-rss.js --live https://nnmclub.to/forum/viewtopic.php?t=1902864 \
//     --server http://nnm-rss-svc:8356 --login e2e --password **** [--register] [--shot /work/dev/.shot]

const fs = require('fs')
const http = require('http')
const https = require('https')
const path = require('path')
const assert = require('assert')
const { execFileSync } = require('child_process')
const pw = require('playwright')

const ROOT = path.join(__dirname, '..')
const SCRIPT = fs.readFileSync(path.join(ROOT, 'nnm-rss-ext/content.js'), 'utf8')
const FIXTURE = fs.readFileSync(path.join(ROOT, 'dev/fixtures/nnm-viewtopic.html'))

// тема и хэш главной раздачи — из фикстуры, чтобы не разъезжалось с новым снимком
const CANON_TAG = FIXTURE.toString('latin1').match(/<link rel="canonical"[^>]*>/)[0]
const TOPIC = Number((/viewtopic\.php\?t=(\d+)/.exec(CANON_TAG) || [])[1])
const CANON = 'https://nnmclub.to/forum/viewtopic.php?t=' + TOPIC
const HASH = (/urn:btih:([a-f0-9]{40})/i.exec(FIXTURE.toString('latin1')) || [])[1].toLowerCase()
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
assert(TOPIC > 0 && HASH, 'фикстура без canonical или магнета')

//---------- стаб API nnm-rss + раздача фикстур

const api = { log: [], userSubs: [], login: null, me: null, subs: null, drop: [] }

function resetApi(over) {
  Object.assign(api, {
    log: [], userSubs: [], drop: [],
    login: { status: 200, json: { token: 'tok1' } },
    me: null,
    subs: null,
  }, over)
}

const answer = (spec, req, fallback) => (typeof spec === 'function' ? spec(req) : spec) || (typeof fallback === 'function' ? fallback(req) : fallback)

// как сервис: тема уже в подписках → 400 «уже в подписках», иначе подписка с «авто»
function addTopic(req) {
  const id = Number((/[?&][tp]=(\d+)/.exec((req.body || {}).url || '') || [])[1] || 0)
  if (!id) return { status: 400, json: { error: 'не нашёл раздачу или раздел в ссылке' } }
  if (api.userSubs.some((s) => s.kind === 'topic' && s.nnm_id === id)) return { status: 400, json: { error: 'уже в подписках' } }
  const sub = { id: 's' + (api.userSubs.length + 1), kind: 'topic', nnm_id: id, site: '', title: 'Раздача ' + id, auto: true, enabled: true }
  api.userSubs.push(sub)
  return { status: 200, json: sub }
}

function send(res, status, body, type) {
  res.writeHead(status, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  })
  res.end(body)
}

let BASE = ''

function listen() {
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://x').pathname

    if (req.method === 'OPTIONS') return send(res, 204, '')
    if (api.drop.includes(pathname)) return req.socket.destroy()

    if (pathname === '/forum/viewtopic.php') return send(res, 200, FIXTURE, 'text/html; charset=windows-1251')
    if (pathname === '/no-torrent.html') {
      return send(res, 200, '<html><head>' + CANON_TAG + '</head><body><table class="other"><tr><td>нет торрента</td></tr></table></body></html>', 'text/html; charset=utf-8')
    }
    if (pathname === '/p-only.html') {
      // та же страница без canonical — тема открыта по p=
      return send(res, 200, Buffer.from(FIXTURE.toString('latin1').replace(CANON_TAG, ''), 'latin1'), 'text/html; charset=windows-1251')
    }

    if (pathname.startsWith('/api/')) {
      let body = ''
      req.on('data', (c) => { body += c })
      req.on('end', () => {
        const info = { method: req.method, path: pathname, auth: req.headers.authorization || '', body: body ? JSON.parse(body) : null }
        api.log.push(info)
        const out =
          pathname === '/api/login' ? answer(api.login, info) :
          pathname === '/api/me' ? answer(api.me, info, { status: 200, json: { subs: api.userSubs } }) :
          pathname === '/api/subs' ? answer(api.subs, info, () => addTopic(info)) :
          { status: 404, json: { error: 'нет такого' } }
        send(res, out.status, JSON.stringify(out.json), 'application/json')
      })
      return
    }

    send(res, 404, 'not found')
  })

  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    BASE = 'http://127.0.0.1:' + server.address().port
    resolve(server)
  }))
}

//---------- прелюдии: подменяют API расширения (порядок: прелюдия → пресет → скрипт)

const STORE = `
  var P = 'fakeExt:'
  function all(){ try{ return JSON.parse(localStorage.getItem(P) || '{}') }catch(e){ return {} } }
  function save(o){ localStorage.setItem(P, JSON.stringify(o)) }
  function get(keys){
    var store = all(), out = {}, defs = keys && typeof keys === 'object' && !Array.isArray(keys) ? keys : {}
    Object.keys(defs).forEach(function(k){ out[k] = k in store ? store[k] : defs[k] })
    return Promise.resolve(out)
  }
  function set(items){
    var store = all()
    Object.keys(items).forEach(function(k){ store[k] = items[k] })
    save(store)
    return Promise.resolve()
  }`

// Safari и Firefox дают browser.*, Chrome — chrome.*: контент-скрипт обязан работать с обоими
const PRELUDES = {
  browser: `;(function(){${STORE}
  window.browser = { storage: { local: { get: get, set: set } } }
  window.__store = { get: function(k){ return all()[k] } }
})()`,
  chrome: `;(function(){${STORE}
  window.chrome = { storage: { local: { get: get, set: set } } }
  window.__store = { get: function(k){ return all()[k] } }
})()`,
}

function initScript(prelude, preset) {
  // пресет пишется через API расширения — он объявлен прелюдией выше
  const writes = Object.keys(preset || {})
    .map((k) => `(window.browser || window.chrome).storage.local.set(${JSON.stringify({ ['nnm_rss_' + k]: String(preset[k]) })});`)
    .join('')
  // пресет — один раз: после reload скрипт должен жить тем, что сам записал
  const once = writes ? `if(!sessionStorage.getItem('__preset')){${writes}sessionStorage.setItem('__preset','1')}` : ''
  return prelude + '\n;' + once +
    '\n;window.__errs=[];' +
    'window.addEventListener("unhandledrejection",function(e){window.__errs.push(String(e.reason&&e.reason.message||e.reason))});\ntry{\n' +
    SCRIPT + '\n}catch(e){window.__errs.push(String(e.message))}\n'
}

const storeOf = (page, key) => page.evaluate((k) => window.__store.get('nnm_rss_' + k), key)
// пароль не должен осесть в хранилище никак — ни ключом, ни значением
const leaks = (page, secret) => page.evaluate((s) => JSON.stringify(localStorage).includes(s), secret)

//---------- сценарии

let browser
const results = []

async function test(tag, name, fn) {
  try {
    const noise = await fn()
    results.push([tag, name, true])
    console.log('  ok    ' + name + (noise ? '   (шум страницы трекера без статики: ' + noise + ')' : ''))
  } catch (e) {
    results.push([tag, name, false])
    console.log('  FAIL  ' + name + '\n        ' + String(e.message).split('\n').slice(0, 14).join('\n        '))
  }
}

// страница фикстуры + наш скрипт; всё стороннее (статика трекера) — мимо.
// Стаб настраивается ДО навигации: скрипт шлёт /api/me раньше load.
// Сервер — всегда стаб: без пресета скрипт ушёл бы на боевой nnm.0x3654.com
async function withPage(opts, fn) {
  resetApi(opts.api)
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  context.setDefaultTimeout(8000)
  await context.route('**/*', (route) => (route.request().url().startsWith(BASE) ? route.continue() : route.abort()))
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)))
  await page.addInitScript({ content: initScript(opts.prelude, Object.assign({ server: BASE }, opts.preset)) })
  try {
    await page.goto(opts.url || BASE + '/forum/viewtopic.php?t=' + TOPIC, { waitUntil: 'load' })
    await fn(page)
    assert.deepStrictEqual(await page.evaluate(() => window.__errs), [], 'ошибки скрипта')
    return errors.length
  } finally {
    await context.close()
  }
}

const addBtn = (page) => page.locator('button.add')
const okBtn = (page) => page.locator('a.ok')
const calls = (p) => api.log.filter((r) => r.path === p).map((r) => r.method + ' ' + r.auth)

async function signIn(page, login, password) {
  await page.locator('.dialog').waitFor()
  await page.locator('.dialog [name=login]').fill(login)
  await page.locator('.dialog [name=password]').fill(password)
  await page.locator('.dialog .submit').click()
}

async function suite(tag, prelude, only) {
  const run = (name, fn) => (only && !only(name) ? Promise.resolve() : test(tag, name, fn))

  await run('первый клик: диалог → вход → подписка канонической ссылкой; после reload — «✓»', () =>
    withPage({ prelude }, async (page) => {
      await addBtn(page).waitFor()
      assert.equal(await addBtn(page).textContent(), '+ В NNM RSS')
      // кнопка — в ячейке с магнетом, последней
      assert.ok(await page.evaluate(() => {
        const cell = document.querySelector('table.btTbl a[href^="magnet:"]').closest('td')
        const host = document.querySelector('#nnm-rss-button')
        return !!host && host.parentNode === cell && cell.lastElementChild === host && !!host.shadowRoot.querySelector('button.add')
      }), 'кнопка не в ячейке с магнетом')

      await addBtn(page).click()
      await page.locator('.dialog').waitFor()
      assert.equal(await page.locator('.dialog [name=server]').inputValue(), BASE, 'сервер предзаполнен')
      await signIn(page, 'alice', 'secret')
      await okBtn(page).waitFor()
      assert.equal(await okBtn(page).textContent(), '✓ В NNM RSS')
      assert.equal(await okBtn(page).getAttribute('href'), BASE + '/')
      assert.equal(await okBtn(page).getAttribute('target'), '_blank')
      assert.equal(await page.locator('.dialog').count(), 0, 'диалог закрыт')
      assert.equal(await page.locator('.toast').textContent(), 'Добавлено в подписки NNM RSS')

      assert.deepStrictEqual(api.log, [
        { method: 'POST', path: '/api/login', auth: '', body: { login: 'alice', password: 'secret' } },
        { method: 'POST', path: '/api/subs', auth: 'Bearer tok1', body: { url: CANON } },
      ])
      assert.equal(await storeOf(page, 'token'), 'tok1')
      assert.equal(await storeOf(page, 'login'), 'alice')
      assert.equal(await storeOf(page, 'server'), BASE)
      assert.equal(await leaks(page, 'secret'), false, 'пароль осел в хранилище')

      await page.reload({ waitUntil: 'load' })
      await okBtn(page).waitFor()
      assert.equal(await addBtn(page).isVisible(), false)
      assert.deepStrictEqual(calls('/api/me'), ['GET Bearer tok1'])
    }))

  await run('уже подписан: кнопка-ссылка без запроса на добавление', () =>
    withPage({ prelude, preset: { token: 'tok1' }, api: { me: { status: 200, json: { subs: [{ kind: 'topic', nnm_id: TOPIC, site: '' }] } } } }, async (page) => {
      await okBtn(page).waitFor()
      assert.equal(await okBtn(page).getAttribute('href'), BASE + '/')
      assert.equal(await addBtn(page).isVisible(), false)
      assert.deepStrictEqual(calls('/api/subs'), [])
    }))

  await run('подписка сделана с зеркала (site) — та же тема', () =>
    withPage({ prelude, preset: { token: 'tok1' }, api: { me: { status: 200, json: { subs: [{ kind: 'topic', nnm_id: TOPIC, site: 'https://nnm-club.name/forum' }] } } } }, async (page) => {
      await okBtn(page).waitFor()
    }))

  await run('разовая раздача из Lampa с тем же хэшем — «✓»', () =>
    withPage({ prelude, preset: { token: 'tok1' }, api: { me: { status: 200, json: { subs: [{ kind: 'hash', hash: HASH.toUpperCase() }] } } } }, async (page) => {
      await okBtn(page).waitFor()
    }))

  await run('другая тема в подписках — кнопка остаётся «+»', () =>
    withPage({ prelude, preset: { token: 'tok1' }, api: { me: { status: 200, json: { subs: [{ kind: 'topic', nnm_id: TOPIC + 1, site: '' }] } } } }, async (page) => {
      await addBtn(page).waitFor()
      await page.waitForTimeout(300)
      assert.equal(await addBtn(page).isVisible(), true)
      assert.equal(await okBtn(page).isVisible(), false)
    }))

  await run('клик → сервер: «уже в подписках» → «✓»', () =>
    withPage({ prelude, preset: { token: 'tok1' }, api: { me: { status: 200, json: { subs: [] } } } }, async (page) => {
      api.userSubs.push({ kind: 'topic', nnm_id: TOPIC, site: '' }) // у сервиса есть, но /api/me этого не сказал
      await addBtn(page).click()
      await okBtn(page).waitFor()
      assert.equal(await page.locator('.toast').textContent(), 'Уже в подписках NNM RSS')
      assert.deepStrictEqual(calls('/api/subs'), ['POST Bearer tok1'])
    }))

  await run('токен протух: 401 на подписке → диалог → перелогин → повтор', () =>
    withPage({ prelude, preset: { token: 'old', login: 'alice' }, api: {
      login: { status: 200, json: { token: 'new' } },
      subs: (r) => (r.auth === 'Bearer new' ? addTopic(r) : { status: 401, json: { error: 'не авторизован' } }),
    } }, async (page) => {
      await addBtn(page).click()
      await page.locator('.dialog').waitFor()
      assert.match(await page.locator('.dialog .msg').textContent(), /Сессия истекла/)
      assert.equal(await page.locator('.dialog [name=login]').inputValue(), 'alice')
      await page.locator('.dialog [name=password]').fill('secret2')
      await page.locator('.dialog .submit').click()
      await okBtn(page).waitFor()
      assert.equal(await storeOf(page, 'token'), 'new')
      assert.deepStrictEqual(calls('/api/subs'), ['POST Bearer old', 'POST Bearer new'])
      assert.equal(await page.locator('.toast').textContent(), 'Добавлено в подписки NNM RSS')
    }))

  await run('токен протух: 401 на /api/me → забыт молча, клик просит вход', () =>
    withPage({ prelude, preset: { token: 'old' }, api: { me: { status: 401, json: { error: 'не авторизован' } } } }, async (page) => {
      await addBtn(page).click()
      await page.locator('.dialog').waitFor()
      assert.equal(await page.locator('.dialog .msg').textContent(), '')
      await signIn(page, 'alice', 'secret')
      await okBtn(page).waitFor()
      assert.equal(await storeOf(page, 'token'), 'tok1')
      assert.deepStrictEqual(calls('/api/subs'), ['POST Bearer tok1'])
    }))

  await run('неверный пароль: диалог остаётся с ошибкой; отмена возвращает кнопку', () =>
    withPage({ prelude, api: { login: { status: 401, json: { error: 'нет такого логина или неверный пароль' } } } }, async (page) => {
      await addBtn(page).click()
      await signIn(page, 'alice', 'wrong')
      await page.locator('.dialog .msg', { hasText: 'Неверный логин или пароль' }).waitFor()
      await page.locator('.dialog .cancel').click()
      await page.locator('.dialog').waitFor({ state: 'detached' })
      assert.equal(await addBtn(page).textContent(), '+ В NNM RSS')
      assert.equal(await addBtn(page).isEnabled(), true)
      assert.deepStrictEqual(calls('/api/subs'), [])
      assert.equal(!!(await storeOf(page, 'token')), false, 'токен не записан')
      assert.equal(await leaks(page, 'wrong'), false, 'пароль осел в хранилище')
    }))

  await run('сервер не отвечает: тост, кнопка возвращается', () =>
    withPage({ prelude, preset: { token: 'tok1' }, api: { drop: ['/api/me', '/api/subs'] } }, async (page) => {
      await addBtn(page).click()
      await page.locator('.toast.err').waitFor()
      assert.equal(await page.locator('.toast').textContent(), 'NNM RSS: сервер не отвечает')
      assert.equal(await addBtn(page).textContent(), '+ В NNM RSS')
      assert.equal(await addBtn(page).isEnabled(), true)
    }))

  await run('ошибка сервиса показывается как есть', () =>
    withPage({ prelude, preset: { token: 'tok1' }, api: { subs: { status: 400, json: { error: 'пост не открывается без раздела' } } } }, async (page) => {
      await addBtn(page).click()
      await page.locator('.toast.err').waitFor()
      assert.equal(await page.locator('.toast').textContent(), 'NNM RSS: пост не открывается без раздела')
      assert.equal(await okBtn(page).isVisible(), false)
    }))

  await run('тема открыта по p= без canonical: уходит ссылка с p=', () =>
    withPage({ prelude, preset: { token: 'tok1' }, url: BASE + '/p-only.html?p=13169859' }, async (page) => {
      await addBtn(page).click()
      await okBtn(page).waitFor()
      assert.equal(api.log.find((r) => r.path === '/api/subs').body.url, 'https://nnmclub.to/forum/viewtopic.php?p=13169859')
    }))

  await run('страница без блока торрента: кнопки нет', () =>
    withPage({ prelude, url: BASE + '/no-torrent.html' }, async (page) => {
      await page.waitForTimeout(300)
      assert.equal(await page.locator('#nnm-rss-button').count(), 0)
      assert.deepStrictEqual(api.log, [])
    }))

  await run('⌘/Shift-клик по кнопке — настройки (без запроса на добавление)', () =>
    withPage({ prelude, preset: { token: 'old', login: 'alice' } }, async (page) => {
      await addBtn(page).click({ modifiers: ['Shift'] })
      await page.locator('.dialog').waitFor()
      assert.equal(await page.locator('.dialog .title').textContent(), 'NNM RSS — настройки')
      assert.equal(await page.locator('.dialog [name=login]').inputValue(), 'alice')
      await page.locator('.dialog [name=password]').fill('secret')
      await page.locator('.dialog .submit').click()
      await page.locator('.toast.ok').waitFor()
      assert.equal(await page.locator('.toast').textContent(), 'Вошли как alice')
      assert.equal(await storeOf(page, 'token'), 'tok1')
      assert.equal(await page.locator('.dialog').count(), 0)
      assert.deepStrictEqual(calls('/api/subs'), [])
      assert.equal(await leaks(page, 'secret'), false, 'пароль осел в хранилище')
    }))
}

//---------- живая проверка: настоящий NNM-Club + настоящий инстанс nnm-rss

// https-фасад перед http-инстансом: self-signed сертификат, Chromium запускается с ignoreHTTPSErrors
async function tlsProxy(target) {
  const dir = fs.mkdtempSync('/tmp/nnm-rss-tls-')
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
    '-keyout', dir + '/key.pem', '-out', dir + '/cert.pem', '-subj', '/CN=nnm-rss-e2e'], { stdio: 'ignore' })
  const server = https.createServer({ key: fs.readFileSync(dir + '/key.pem'), cert: fs.readFileSync(dir + '/cert.pem') }, (req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', async () => {
      try {
        const headers = { ...req.headers }
        delete headers.host
        delete headers['content-length']
        const r = await fetch(target + req.url, {
          method: req.method, headers, redirect: 'manual',
          body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks),
        })
        const out = {}
        for (const [k, v] of r.headers) if (!/^(content-encoding|transfer-encoding|content-length|connection)$/i.test(k)) out[k] = v
        res.writeHead(r.status, out)
        res.end(Buffer.from(await r.arrayBuffer()))
      } catch (e) {
        res.writeHead(502)
        res.end()
      }
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { url: 'https://127.0.0.1:' + server.address().port, close: () => new Promise((resolve) => server.close(resolve)) }
}

async function live(argv) {
  const arg = (name) => { const i = argv.indexOf('--' + name); return i > -1 ? argv[i + 1] : '' }
  const url = arg('live')
  const base = arg('server').replace(/\/+$/, '')
  const login = arg('login')
  const password = arg('password')
  const shot = arg('shot') // префикс: <shot>-idle|-dialog|-ok|-fail.png
  assert(url && base && login && password, 'нужны --live <url> --server <base> --login <l> --password <p>')

  if (argv.includes('--register')) {
    const r = await fetch(base + '/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ login, password }),
      redirect: 'manual',
    })
    console.log('регистрация: HTTP', r.status)
  }

  const tls = await tlsProxy(base)
  let app
  try {
    // контент-скрипт ходит fetch'ем, как в Safari: та же CORS-политика сервиса, тот же https
    app = await pw.chromium.launch()
    const context = await app.newContext({ viewport: { width: 1280, height: 900 }, userAgent: UA, ignoreHTTPSErrors: true })
    // страница трекера — со своей статикой; реклама и прочее третье — мимо
    await context.route('**/*', (route) => (/^https:\/\/(nnmclub\.to|nnmstatic\.win)\//.test(route.request().url()) || route.request().url().startsWith(tls.url) ? route.continue() : route.abort()))
    const page = await context.newPage()
    await page.addInitScript({ content: initScript(PRELUDES.browser, { server: tls.url }) })

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.locator('#nnm-rss-button').waitFor({ timeout: 30000 })
    const canonical = await page.evaluate(() => document.querySelector('link[rel=canonical]').getAttribute('href'))
    const block = page.locator('table.btTbl')

    if (shot) await block.screenshot({ path: shot + '-idle.png' })

    if (await addBtn(page).isVisible()) {
      await addBtn(page).click()
      if (shot) await page.screenshot({ path: shot + '-dialog.png' })
      await signIn(page, login, password)
      await Promise.race([
        okBtn(page).waitFor({ timeout: 60000 }),
        page.locator('.dialog .msg:not(.note):not(:empty)').waitFor({ timeout: 60000 })
          .then(() => page.locator('.dialog .msg').textContent())
          .then((t) => { throw new Error('диалог остался с ошибкой: ' + t) }),
      ])
    }
    console.log('кнопка:', await okBtn(page).textContent(), '·', canonical)
    if (shot) await block.screenshot({ path: shot + '-ok.png' })
    console.log('ошибки скрипта:', JSON.stringify(await page.evaluate(() => window.__errs)))

    const token = (await (await fetch(base + '/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, password }),
    })).json()).token
    const me = await (await fetch(base + '/api/me', { headers: { Authorization: 'Bearer ' + token } })).json()
    const id = Number((/[?&]t=(\d+)/.exec(canonical) || [])[1])
    const sub = me.subs.find((s) => s.kind === 'topic' && Number(s.nnm_id) === id && !s.site)
    assert(sub, 'подписки нет в /api/me')
    console.log('подписка:', JSON.stringify({ kind: sub.kind, nnm_id: sub.nnm_id, auto: sub.auto, enabled: sub.enabled, title: sub.title, poster: (sub.poster || '').slice(0, 70) }))

    const feed = await (await fetch(me.feed_url)).text()
    console.log('лента «авто»:', me.feed_url.replace(/\/rss\/.+/, '/rss/…'), '· items:', (feed.match(/<item>/g) || []).length, '· titles:', (feed.match(/<title>([^<]*)/g) || []).slice(1, 3))
    console.log('LIVE OK')
  } catch (e) {
    if (shot && app) {
      const page = app.contexts()[0] && app.contexts()[0].pages()[0]
      if (page) await page.screenshot({ path: shot + '-fail.png' }).catch(() => {})
    }
    throw e
  } finally {
    if (app) await app.close()
    await tls.close()
  }
}

//---------- main

;(async () => {
  const server = await listen()
  const argv = process.argv.slice(2)

  try {
    if (argv.includes('--live')) {
      await live(argv)
      return
    }
    const engines = argv.filter((a) => pw[a])
    for (const engine of engines.length ? engines : ['chromium', 'webkit']) {
      browser = await pw[engine].launch()
      console.log('\n[' + engine + ' · browser.*]')
      await suite(engine, PRELUDES.browser)
      if (engine === 'chromium') {
        // chrome.* — тот же код, другая точка входа в API расширения
        console.log('[' + engine + ' · chrome.*]')
        await suite(engine, PRELUDES.chrome, (name) => /первый клик|настройки/.test(name))
      }
      await browser.close()
      browser = null
    }
    const failed = results.filter((r) => !r[2])
    console.log('\nИТОГ: ' + (results.length - failed.length) + '/' + results.length + (failed.length ? ' · ПРОВАЛЫ: ' + failed.map((r) => '[' + r[0] + '] ' + r[1]).join('; ') : ' · всё зелёное'))
    process.exitCode = failed.length ? 1 : 0
  } finally {
    if (browser) await browser.close()
    server.close()
  }
})().catch((e) => {
  console.error('FATAL', e)
  process.exit(2)
})
