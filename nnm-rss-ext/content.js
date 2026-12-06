/*
    NNM RSS — расширение браузера: кнопка «В NNM RSS» на странице раздачи NNM-Club.

    В блоке торрента, под магнетом:
      • «В NNM RSS»   — подписка на тему в сервисе nnm-rss (nnm.0x3654.com):
                        раздача уходит в ленту «авто», клиент (transmission-rss,
                        NASctl) скачивает сам; репак или новая версия — новый
                        item в ленте
      • «✓ В NNM RSS» — тема уже в подписках, ведёт на сервис
    Первый клик спрашивает логин и пароль сервиса (не трекера). Хранится
    только токен, пароль — нет.
    Настройки (сменить сервер или аккаунт) — ⌘/Shift-клик по кнопке.

    Ссылку на тему шлём канонической (nnmclub.to) с любого зеркала: сервис
    различает трекеры по хосту и не должен считать зеркало «другим сайтом».

    Сборка и установка — README.md рядом.
*/

;(function(){
    'use strict'

    var DEFAULT_SERVER = 'https://nnm.0x3654.com'
    var NNM            = 'https://nnmclub.to/forum/'
    var KEY            = 'nnm_rss_'

    if(window.__nnm_rss_button) return
    window.__nnm_rss_button = true


    //---------- обвязка расширения: Safari/Firefox — browser.*, Chrome — chrome.*; токен — в storage.local

    var ext   = typeof browser !== 'undefined' ? browser : chrome
    var local = ext.storage.local

    function str(v){
        return v == null ? '' : String(v)
    }

    // Promise<строка> — '' если не задано
    function read(key){
        var def = {}

        def[KEY + key] = ''

        return local.get(def).then(function(o){ return str(o[KEY + key]) })
    }

    function write(key, value){
        var items = {}

        items[KEY + key] = value

        return local.set(items)
    }


    //---------- сервер и токен

    var cfg = { server: '', login: '', token: '' }

    function server(){
        return cfg.server || DEFAULT_SERVER
    }

    // «nnm.example.com/» → «https://nnm.example.com»
    function normalizeServer(v){
        v = str(v).trim().replace(/\/+$/, '')

        if(v && !/^https?:\/\//i.test(v)) v = 'https://' + v

        return v
    }

    // {status, json} — status 0: сеть или таймаут; json распарсен или null.
    // Запросы — fetch'ем из контент-скрипта: сервис отдаёт CORS `*` на /api/*,
    // поэтому ни host-разрешений, ни фоновой страницы не нужно
    function request(method, path, body, token, base){
        return new Promise(function(resolve){
            var headers = { 'Accept': 'application/json' }
            var opts    = { method: method, headers: headers, credentials: 'omit' }

            if(token) headers['Authorization'] = 'Bearer ' + token

            if(body){
                headers['Content-Type'] = 'application/json'
                opts.body = JSON.stringify(body)
            }

            if(typeof AbortSignal !== 'undefined' && AbortSignal.timeout) opts.signal = AbortSignal.timeout(30000)

            function done(status, text){
                var json = null

                try{ json = JSON.parse(text) }
                catch(e){}

                resolve({ status: status, json: json })
            }

            fetch((base || server()) + path, opts)
                .then(function(r){ return r.text().then(function(t){ done(r.status, t) }) })
                .catch(function(){ done(0) })
        })
    }

    function errText(r){
        return r.json && r.json.error ? str(r.json.error) : ''
    }

    // {token} | {error: текст для диалога}
    async function login(base, name, password){
        if(!/^https?:\/\/[^/\s]+/i.test(base)) return { error: 'Укажите адрес сервера' }

        var r = await request('POST', '/api/login', { login: name, password: password }, '', base)

        if(r.status === 200 && r.json && r.json.token) return { token: r.json.token }
        if(r.status === 400 || r.status === 401) return { error: 'Неверный логин или пароль' }
        if(r.status === 0) return { error: 'Сервер не отвечает' }

        return { error: 'Сервер ответил ' + r.status }
    }


    //---------- тема

    // t=<id> темы, без canonical — t= или p= из адреса; '' — не тема
    function topicQuery(){
        var link = document.querySelector('link[rel="canonical"]')
        var m    = link ? /[?&](t=\d+)/.exec(link.getAttribute('href') || '') : null
        var q    = location.search || ''

        if(!m) m = /[?&](t=\d+)/.exec(q)
        if(!m) m = /[?&](p=\d+)/.exec(q)

        return m ? m[1] : ''
    }

    function topicURL(){
        var q = topicQuery()

        return q ? NNM + 'viewtopic.php?' + q : ''
    }

    function topicId(){
        var m = /t=(\d+)/.exec(topicQuery())

        return m ? Number(m[1]) : 0
    }

    // btih главной раздачи (первый магнет темы) — тем же хэшем сервис хранит
    // разовую раздачу, добавленную из Lampa
    function mainHash(){
        var a = document.querySelector('table.btTbl a[href^="magnet:"]')
        var m = a ? /urn:btih:([a-f0-9]{40})/i.exec(a.getAttribute('href') || '') : null

        return m ? m[1].toLowerCase() : ''
    }

    // подписка на тему (любое зеркало NNM) или разовая раздача с тем же хэшем
    function isSubscribed(subs, id, hash){
        for(var i = 0; i < subs.length; i++){
            var s = subs[i] || {}

            if(s.kind === 'topic' && Number(s.nnm_id) === id && (!s.site || /nnm-?club/i.test(s.site))) return true
            if(s.kind === 'hash' && hash && str(s.hash).toLowerCase() === hash) return true
        }

        return false
    }


    //---------- кнопка в блоке торрента (shadow DOM — стили трекера не достают)

    var BTN_CSS = ''
        + ':host{display:block;width:fit-content;max-width:100%;margin:8px auto 0}'
        + '.btn{display:inline-block;max-width:100%;box-sizing:border-box;margin:0;padding:4px 10px;border:0;border-radius:4px;'
        +     'font:bold 11px/16px Arial,Helvetica,sans-serif;text-decoration:none;text-align:center;cursor:pointer;color:#fff;background:#c2410c}'
        + '.add:hover{background:#a83a0b}'
        + '.ok{background:#2e7d32}'
        + '.ok:hover{background:#276b2a}'
        + '.busy{opacity:.55;cursor:progress}'

    var addBtn, okBtn
    var busy = false, subscribed = false

    // правая ячейка блока торрента — где «Скачать» и магнет
    function mountCell(){
        var table = document.querySelector('table.btTbl')

        if(!table) return null

        var magnet = table.querySelector('a[href^="magnet:"]')

        return (magnet && magnet.closest('td')) || table.querySelector('td[rowspan]') || null
    }

    function mountButton(cell){
        var host = document.createElement('span')
        var root = host.attachShadow({ mode: 'open' })

        host.id = 'nnm-rss-button'

        var style = document.createElement('style')

        style.textContent = BTN_CSS
        root.appendChild(style)

        addBtn    = document.createElement('button')
        addBtn.type = 'button'
        addBtn.addEventListener('click', function(e){
            // ⌘/Ctrl/Shift-клик — настройки
            if(e.shiftKey || e.metaKey || e.ctrlKey) return openSettings()

            subscribe()
        })

        okBtn     = document.createElement('a')
        okBtn.target = '_blank'
        okBtn.rel  = 'noopener'

        root.appendChild(addBtn)
        root.appendChild(okBtn)
        cell.appendChild(host)

        render()
    }

    function render(){
        if(!addBtn) return

        addBtn.style.display = subscribed ? 'none' : ''
        okBtn.style.display  = subscribed ? '' : 'none'

        if(subscribed){
            okBtn.className   = 'btn ok'
            okBtn.textContent = '✓ В NNM RSS'
            okBtn.href        = server() + '/'
            okBtn.title       = 'Раздача в подписках NNM RSS — открыть ' + server()
        }
        else{
            addBtn.className   = 'btn add' + (busy ? ' busy' : '')
            addBtn.textContent = busy ? '…' : '+ В NNM RSS'
            addBtn.disabled    = busy
            addBtn.title       = 'Подписаться: раздача уйдёт в NNM RSS (лента «авто»), репак или новая версия скачается сам · ⌘/Shift-клик — настройки'
        }
    }

    // {subscribed, text, kind} — чем закончилось добавление
    async function addSubscription(){
        var url = topicURL()
        var r   = await request('POST', '/api/subs', { url: url }, cfg.token)

        if(r.status === 401){
            // токен протух (смена пароля его ротирует) — перелогин и один повтор
            cfg.token = ''

            if(!(await auth('NNM RSS — вход', 'Сессия истекла — войдите снова.'))) return {}

            r = await request('POST', '/api/subs', { url: url }, cfg.token)
        }

        if(r.status === 200) return { subscribed: true, text: 'Добавлено в подписки NNM RSS', kind: 'ok' }
        if(r.status === 400 && /уже в подписках/.test(errText(r))) return { subscribed: true, text: 'Уже в подписках NNM RSS' }
        if(r.status === 401) return { text: 'NNM RSS: неверный логин или пароль', kind: 'err' }
        if(r.status === 0) return { text: 'NNM RSS: сервер не отвечает', kind: 'err' }

        return { text: 'NNM RSS: ' + (errText(r) || 'не получилось добавить'), kind: 'err' }
    }

    async function subscribe(){
        if(busy) return

        busy = true
        render()

        var res = {}

        if(cfg.token || (await auth('NNM RSS — вход', ''))) res = await addSubscription()

        busy = false
        subscribed = subscribed || !!res.subscribed

        render()
        if(res.text) toast(res.text, res.kind)
    }

    // кнопка знает состояние заранее: тема в подписках или нет
    async function refresh(){
        var tok = cfg.token

        if(!tok) return

        var r = await request('GET', '/api/me', null, tok)

        if(r.status === 401 && cfg.token === tok){
            // токен протух — молча забываем, при клике спросит вход
            cfg.token = ''
            write('token', '')
            return
        }

        if(r.status === 200 && r.json && Array.isArray(r.json.subs)){
            subscribed = subscribed || isSubscribed(r.json.subs, topicId(), mainHash())
            render()
        }
    }


    //---------- диалог и тост (тоже shadow DOM — трекер стилизует input и button глобально)

    var UI_CSS = ''
        + '*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}'
        + '.backdrop{position:fixed;top:0;right:0;bottom:0;left:0;pointer-events:auto;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.45)}'
        + '.dialog{width:340px;max-width:100%;padding:18px 18px 16px;border-radius:10px;background:#fff;color:#222;box-shadow:0 12px 40px rgba(0,0,0,.35)}'
        + '.title{font-size:17px;font-weight:700}'
        + '.sub{margin:4px 0 12px;font-size:12px;line-height:1.4;color:#7a828c}'
        + '.msg{margin:0 0 10px;font-size:13px;line-height:1.4;color:#c0392b}'
        + '.msg:empty{display:none}'
        + '.msg.note{color:#2b4157}'
        + 'label{display:block;margin-bottom:8px;font-size:12px;color:#555}'
        + 'input{display:block;width:100%;margin-top:3px;padding:8px 10px;border:1px solid #dde2e8;border-radius:7px;font-size:14px;color:#222;background:#fff}'
        + 'input:focus{outline:none;border-color:#c2410c}'
        + '.row{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}'
        + 'button{padding:8px 16px;border:0;border-radius:7px;font-size:14px;cursor:pointer}'
        + 'button:disabled{opacity:.55;cursor:default}'
        + '.cancel{background:#eef1f4;color:#333}'
        + '.submit{background:#c2410c;color:#fff;font-weight:600}'
        + '.toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);max-width:80vw;padding:10px 16px;border-radius:8px;'
        +        'font-size:13px;line-height:1.4;background:#222;color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.35)}'
        + '.toast.ok{background:#2e7d32}'
        + '.toast.err{background:#b3261e}'

    var uiHost = null
    var toastTimer = 0

    function uiRoot(){
        if(uiHost) return uiHost.shadowRoot

        uiHost = document.createElement('div')
        uiHost.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;pointer-events:none'

        var root  = uiHost.attachShadow({ mode: 'open' })
        var style = document.createElement('style')

        style.textContent = UI_CSS
        root.appendChild(style)
        document.body.appendChild(uiHost)

        return root
    }

    function toast(text, kind){
        var root = uiRoot()
        var el   = root.querySelector('.toast')

        if(el) el.remove()
        clearTimeout(toastTimer)

        el          = document.createElement('div')
        el.className = 'toast' + (kind ? ' ' + kind : '')
        el.textContent = text
        root.appendChild(el)

        toastTimer = setTimeout(function(){ el.remove() }, 4000)
    }

    // диалог входа → {server, login, password, token} | null (отмена)
    function ask(title, note){
        return new Promise(function(resolve){
            var root = uiRoot()
            var wrap = document.createElement('div')

            wrap.className = 'backdrop'
            wrap.innerHTML = ''
                + '<div class="dialog" role="dialog" aria-modal="true">'
                +   '<div class="title"></div>'
                +   '<div class="sub">Аккаунт сервиса NNM RSS, не логин трекера. Пароль не сохраняется — только токен.</div>'
                +   '<div class="msg"></div>'
                +   '<label>Сервер<input name="server" spellcheck="false"></label>'
                +   '<label>Логин<input name="login" autocomplete="off" autocapitalize="off" spellcheck="false"></label>'
                +   '<label>Пароль<input name="password" type="password" autocomplete="off"></label>'
                +   '<div class="row"><button type="button" class="cancel">Отмена</button><button type="button" class="submit">Войти</button></div>'
                + '</div>'

            root.appendChild(wrap)

            var msg  = wrap.querySelector('.msg')
            var srv  = wrap.querySelector('[name=server]')
            var log  = wrap.querySelector('[name=login]')
            var pass = wrap.querySelector('[name=password]')
            var send = wrap.querySelector('.submit')

            function close(value){
                document.removeEventListener('keydown', onKey, true)
                wrap.remove()
                resolve(value)
            }

            function onKey(e){
                if(e.key !== 'Escape') return

                e.stopPropagation()
                close(null)
            }

            async function submit(){
                var base = normalizeServer(srv.value)
                var name = log.value.trim()

                send.disabled = true

                var res = await login(base, name, pass.value)

                send.disabled = false

                if(res.token) close({ server: base, login: name, password: pass.value, token: res.token })
                else{
                    msg.className = 'msg'
                    msg.textContent = res.error
                }
            }

            wrap.querySelector('.title').textContent = title
            srv.value = server()
            log.value = cfg.login

            if(note){
                msg.className = 'msg note'
                msg.textContent = note
            }

            wrap.addEventListener('click', function(e){
                if(e.target === wrap) close(null)
            })
            wrap.addEventListener('keydown', function(e){
                if(e.key !== 'Enter') return

                e.preventDefault()
                submit()
            })
            wrap.querySelector('.cancel').addEventListener('click', function(){ close(null) })
            send.addEventListener('click', submit)
            document.addEventListener('keydown', onKey, true)

            ;(log.value && !pass.value ? pass : log).focus()
        })
    }

    // диалог → true (cfg и хранилище обновлены) | false (отмена)
    async function auth(title, note){
        var v = await ask(title, note)

        if(!v) return false

        cfg.server = v.server
        cfg.login  = v.login
        cfg.token  = v.token

        await write('server', v.server)
        await write('login',  v.login)
        await write('token',  v.token)

        return true
    }

    async function openSettings(){
        if(busy) return

        if(await auth('NNM RSS — настройки', '')) toast('Вошли как ' + cfg.login, 'ok')
    }


    //---------- старт

    // DOM должен быть готов: @run-at расширения — document_idle, но скрипт
    // может встать и раньше (dev-харнесс, инъекция в готовую страницу)
    function boot(){
        if(document.readyState !== 'loading') return start()

        document.addEventListener('DOMContentLoaded', start, { once: true })
    }

    async function start(){
        cfg.server = normalizeServer(await read('server'))
        cfg.login  = str(await read('login')).trim()
        cfg.token  = str(await read('token')).trim()

        var cell = topicURL() && mountCell()

        if(!cell) return

        mountButton(cell)
        refresh()
    }

    boot()
})()
