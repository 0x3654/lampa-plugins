// Смоук-тест плагина plex-sync.js: привязка (PIN), детект сервера, скробблинг
// Lampa→Plex (progress/scrobble/unscrobble), импорт Plex→Lampa (timeline+history), LWW
const fs = require('fs')
const vm = require('vm')
const assert = require('assert')

const source = fs.readFileSync(__dirname + '/plex-sync.js', 'utf8')

const calls = { xhr: [], noty: [], params: [], timelineUpdates: [], favoriteAdds: [], favoriteRemoves: [], modal: [], plugins: [] }
const listeners = {}
const favListeners = {} // шина Favorite: add/added/remove
const state = {
    storage: {}, fields: {}, favLists: {},
    xhrRoutes: [],   // [{match(url, method), reply: {status, json}}]
    tmdb: {},        // 'movie/100' → карточка
    intervals: {},   // фейковые интервалы: id → fn
    nextInterval: 1
}

// DJB2 — как Lampa.Utils.hash (бандл app.min.js)
function lampaHash(input){
    const str = (input || '') + ''
    let h = 0
    if(!str.length) return h + ''
    for(let i = 0; i < str.length; i++){
        h = (h << 5) - h + str.charCodeAt(i)
        h = h & h
    }
    return Math.abs(h) + ''
}

// фейковый XHR: маршруты по url, ответ синхронно в send()
class FakeXHR {
    constructor(){ this.headers = {} }
    open(method, url){ this.method = method; this.url = url }
    setRequestHeader(k, v){ this.headers[k.toLowerCase()] = v }
    send(body){
        calls.xhr.push({ method: this.method, url: this.url, headers: this.headers, body })

        for(const r of state.xhrRoutes){
            if(r.match(this.url, this.method)){
                const { status, json, raw } = r.reply
                this.status = status
                if(raw !== undefined) this.response = raw
                else this.responseText = JSON.stringify(json)
                this.onload()
                return
            }
        }

        this.status = 0
        this.onerror()
    }
}

const sandbox = {
    console, Math, Date, JSON, parseInt, setTimeout, clearTimeout,
    navigator: {},
    document: { createElement: () => ({}) },
    XMLHttpRequest: FakeXHR,
    setInterval(fn){ const id = state.nextInterval++; state.intervals[id] = fn; return id },
    clearInterval(id){ delete state.intervals[id] },
    // QR рисуется сам (Utils.qrcode → inline-SVG): картинку с plex.tv
    // не качаем вовсе — png/blob:/data: по-разному не красятся в WebKit'ах
    window: null
}
sandbox.window = sandbox
sandbox.appready = true

// минимальный фейк jQuery для модалки привязки (код + таймер)
sandbox.$ = function(html){
    const el = { codeShown: '', timerShown: '' }
    el.find = (sel) => ({
        text: (t) => { if(sel === '.plex-pin-code'){ el.codeShown = t; state.pinShown = t } },
        html: (v) => { if(sel === '.plex-pin-qr' && v) state.qrHtml = v },
        // find('svg'/'path'/'rect') от QR-рендера: пустые заглушки стилей
        css(){ return this },
        hide(){}
    })
    return el
}
sandbox.Lampa = {
    Lang: { add(){}, translate: (k) => k },
    Noty: { show(text, params){ calls.noty.push({ text, params }) } },
    Listener: { follow(type, fn){ (listeners[type] = listeners[type] || []).push(fn) } },
    Player: { listener: { follow(type, fn){ (listeners['player:' + type] = listeners[type === 'start' ? 'player:start' : 'player:' + type] = listeners['player:' + type] || []).push(fn) } } },
    Plugins: { get(){ return calls.plugins }, save(){} },
    Modal: { open(opts){ calls.modal.push(opts) }, close(){} },
    SettingsApi: { addComponent(c){ calls.settingsComponent = c }, addParam(p){ calls.params.push(p) } },
    Storage: {
        field(name){ return state.fields[name] },
        get(key, def){
            const v = key in state.storage ? state.storage[key] : def
            if(typeof v === 'string' && (v[0] === '[' || v[0] === '{')){
                try{ return JSON.parse(v) }catch(e){}
            }
            return v
        },
        set(key, v){ state.storage[key] = v }
    },
    Utils: {
        hash: lampaHash,
        qrcode(text, el){
            state.qrPayload = text
            if(el && el.html) el.html('<svg viewBox="0 0 21 21"></svg>')
        }
    },
    Timeline: {
        update(p){ calls.timelineUpdates.push(p) },
        view(hash){
            return (state.storage.__tl && state.storage.__tl[hash]) || { hash, percent: 0, time: 0, duration: 0, profile: 0, updated: 0 }
        }
    },
    Favorite: {
        add(type, card, limit){
            calls.favoriteAdds.push({ type, card, limit })
            state.favLists[type] = state.favLists[type] || []
            if(!state.favLists[type].some(c => c.id === card.id)) state.favLists[type].push(card)
        },
        remove(type, card){
            calls.favoriteRemoves.push({ type, card })
            state.favLists[type] = (state.favLists[type] || []).filter(c => c.id !== card.id)
        },
        toggle(type, card){
            ((state.favLists[type] || []).some(c => c.id === card.id)) ? this.remove(type, card) : this.add(type, card)
        },
        get(q){ return state.favLists[q.type] || [] },
        clear(type){ state.favLists[type] = [] },
        // шина Favorite бандла: add/added/remove по спискам (ServiceWatched,
        // наш скроббл ручных отметок)
        listener: { follow(types, fn){ types.split(',').forEach(t => { (favListeners[t] = favListeners[t] || []).push(fn) }) } }
    },
    Api: { sources: { tmdb: { get(method, params, ok, fail){ ok(state.tmdb[method]) } } } }
}

function route(match, reply){ state.xhrRoutes.push({ match, reply }) }
function tick(){ Object.keys(state.intervals).forEach((id) => state.intervals[id] && state.intervals[id]()) }

vm.createContext(sandbox)
vm.runInContext(source, sandbox)

const fire = (type, e) => (listeners[type] || []).forEach(fn => fn(e))
const fireFav = (type, e) => (favListeners[type] || []).forEach(fn => fn(e))
const param = (name) => calls.params.find(p => p.param.name === name)

// --- 1. регистрация: раздел Plex, параметры, input с маркером values:'string'
assert.strictEqual(calls.settingsComponent.component, 'plexsync')
assert.deepStrictEqual(calls.params.map(p => p.param.name),
    ['plex_link', 'plex_sync_now', 'plex_scrobble', 'plex_import_start', 'plex_manual_url', 'plex_token_manual'])
for(const p of calls.params){
    if(p.param.type === 'input') assert.strictEqual(p.param.values, 'string', 'input обязан иметь values:string')
}
assert.strictEqual(param('plex_manual_url').param.default, 'https://ru2.0x3654.com/plex',
    'адрес сервера по умолчанию — https-тоннель ru2 (http режется с https-страниц)')
console.log('✓ регистрация: раздел «Plex», 6 параметров, input с маркером, дефолт адреса — тоннель ru2')
assert.strictEqual(sandbox.Lampa.Favorite.add.__plexUncrop, true, 'Favorite.add обёрнут: история не стрижётся до 100')
// обёртка поднимает лимит history даже когда ядро лампы зовёт с 100
sandbox.Lampa.Favorite.add('history', { id: 4242, title: 'T', release_date: '2026-01-01' }, 100)
assert.strictEqual(calls.favoriteAdds.filter(f => f.type === 'history' && f.card.id === 4242)[0].limit, 5000,
    'нативный вызов с лимитом 100 перехвачен и поднят до 5000')
console.log('✓ обёртка истории: нативный add(…,100) → limit 5000')

// --- 2. PIN-привязка: модалка с кодом → поллинг ловит authToken → токен сохранён, синк стартует
{
    let pinPolls = 0

    route((url, method) => method === 'POST' && url.includes('/api/v2/pins'), { status: 201, json: { id: 12345, code: 'DWZX', expiresIn: 900, qr: 'https://plex.tv/api/v2/pins/qr/DWZX' } })
    route((url) => url.includes('/pins/12345'), {
        status: 200,
        json: { get authToken(){ return ++pinPolls > 1 ? 'TOKEN-1' : '' } }
    })
    route((url) => url.includes('/api/v2/user') && !url.includes('/pins'), { status: 200, json: { username: 'userx' } })
    route((url) => url.includes('/resources'), { status: 200, json: [] }) // серверов не найдём — синк скажет «недоступен»

    param('plex_link').onChange()

    assert.strictEqual(calls.modal.length, 1, 'модалка с кодом открыта')
    assert.ok(String(state.qrPayload || '') === 'https://www.plex.tv/link/?pin=DWZX', 'QR нарисован сам: plex.tv/link с текущим кодом (inline-SVG — png/blob:/data: не красятся в WebKit)')
    assert.ok(String(state.qrHtml || '').includes('<svg'), 'SVG-код QR вставлен в модалку')

    tick() // первый поллинг: authToken пуст
    tick() // второй: authToken выдан

    assert.strictEqual(state.pinShown, 'DWZX', 'код показан в модалке')
    assert.strictEqual(state.storage.plex_token_save, 'TOKEN-1', 'токен сохранён')
    assert.strictEqual(state.storage.plex_user, 'userx', 'имя аккаунта сохранено')
    assert.ok(calls.noty.some(n => n.text === 'plex_linked: userx'), 'нотификация о привязке')
    assert.ok(calls.noty.some(n => n.text === 'plex_no_server'), 'авто-синк после привязки стартовал (сервера нет — честная ошибка)')
    const pinPost = calls.xhr.find(x => x.method === 'POST' && x.url.includes('/api/v2/pins'))
    assert.ok(pinPost && !/strong/.test(pinPost.url), 'PIN без strong — короткий код, какой принимает plex.tv/link')
    assert.ok(calls.xhr.every(x => !x.url.includes('plex.tv') || x.headers['x-plex-client-identifier']), 'Client-Identifier на запросах к plex.tv (картинку QR больше не качаем)')
    console.log('✓ PIN: модалка → 4-символьный код (без strong) → поллинг → токен сохранён → авто-синк')
}

// --- 3. сквозной Lampa→Plex: детект по ручному адресу, прогресс/скроббл/анскроббл
{
    state.xhrRoutes.length = 0
    state.fields.plex_manual_url = 'plex.local:32400'
    state.storage.plex_token_save = 'TOKEN-1'

    route((url) => url.includes('plex.local:32400/identity'), { status: 200, json: { MediaContainer: {} } })
    // секции реальный Plex отдаёт с маленькой буквы (key/type/title) —
    // метаданные при этом с большой; фиксатор регресса регистра
    route((url) => url.includes('/library/sections?'), {
        status: 200,
        json: { MediaContainer: { Directory: [{ key: 1, type: 'movie', title: 'Кино' }, { key: 2, type: 'show', title: 'Сериалы' }] } }
    })
    // матчинг — обходным индексом: реальный Plex на новых агентах на
    // ?guid=tmdb://… молча даёт пусто (проверено на живой библиотеке);
    // айтем без viewCount/viewOffset — импорт скипнет, индекс найдёт
    route((url) => url.includes('/library/sections/1/all'), { status: 200, json: { MediaContainer: { totalSize: 1, Metadata: [
        { ratingKey: 777, title: 'Холоп', Guid: [{ id: 'tmdb://100' }] }
    ] } } })
    route((url) => url.includes('/library/sections/2/all'), { status: 200, json: { MediaContainer: { totalSize: 0, Metadata: [] } } })
    route((url) => url.includes('/:/scrobble'), { status: 200, json: {} })
    route((url) => url.includes('/:/progress'), { status: 200, json: {} })
    route((url) => url.includes('/:/unscrobble'), { status: 200, json: {} })

    fire('player:start', {
        card: { id: 100, title: 'Холоп', original_title: 'Kholop', release_date: '2026-01-01' },
        timeline: { hash: 555 }
    })

    assert.strictEqual(state.storage.plex_dbg.kind, 'movie', 'фильм распознан по card')
    assert.strictEqual(state.storage.plex_dbg.tmdb, 100)

    // частичный просмотр 40% → progress (мс, stopped)
    fire('state:changed', { target: 'timeline', reason: 'update', data: { hash: 555, road: { percent: 40, time: 4000, duration: 10000 } } })
    assert.ok(state.storage.plex_out['555'], 'изменение попало в outbox')

    param('plex_sync_now').onChange()

    const progress = calls.xhr.find(x => x.url.includes('/:/progress'))
    assert.ok(progress, 'ушёл progress')
    assert.ok(progress.url.includes('key=777') && progress.url.includes('time=4000000') && progress.url.includes('state=stopped'),
        'progress: ratingKey + миллисекунды + stopped — ' + progress.url)
    assert.ok(progress.url.includes('X-Plex-Token=TOKEN-1'), 'токен сервера в query (без кастомных заголовков)')
    assert.ok(!progress.headers['x-plex-token'], 'к PMS без кастомных заголовков — CORS-preflight не нужен')

    // досмотрели 95% → scrobble
    fire('state:changed', { target: 'timeline', reason: 'update', data: { hash: 555, road: { percent: 95, time: 9500, duration: 10000 } } })
    param('plex_sync_now').onChange()
    const scrobble = calls.xhr.filter(x => x.url.includes('/:/scrobble')).pop()
    assert.ok(scrobble && scrobble.url.includes('key=777'), 'досмотрен → scrobble')
    assert.ok(state.storage.plex_scrobbled['555'], 'scrobble отмечен в памяти')

    // сняли отметку → unscrobble
    fire('state:changed', { target: 'timeline', reason: 'update', data: { hash: 555, road: { percent: 0, time: 0, duration: 10000 } } })
    param('plex_sync_now').onChange()
    const unscrobble = calls.xhr.filter(x => x.url.includes('/:/unscrobble')).pop()
    assert.ok(unscrobble && unscrobble.url.includes('key=777'), 'снятие → unscrobble')
    assert.ok(!state.storage.plex_scrobbled['555'], 'память scrobble очищена')

    assert.deepStrictEqual(Object.keys(state.storage.plex_out), [], 'outbox пуст после flush')
    console.log('✓ Lampa→Plex: детект сервера, progress (мс/stopped) → scrobble 95% → unscrobble')
}

// --- 4. эпизод: старт плеера с объектом эпизода → findEpisode по guid шоу
{
    state.xhrRoutes.length = 0

    // шоу-индекс — обходом секции (guid-поиск сервера не работает)
    route((url) => url.includes('/library/sections/2/all'), { status: 200, json: { MediaContainer: { totalSize: 1, Metadata: [
        { ratingKey: 900, title: 'Сериал', Guid: [{ id: 'tmdb://500' }] }
    ] } } })
    route((url) => url.includes('/library/metadata/900/allLeaves'), {
        status: 200,
        json: { MediaContainer: { Metadata: [
            { ratingKey: 901, parentIndex: 1, index: 1 },
            { ratingKey: 902, parentIndex: 1, index: 2 },
            { ratingKey: 903, parentIndex: 11, index: 2 }
        ] } }
    })
    route((url) => url.includes('/:/progress'), { status: 200, json: {} })

    fire('player:start', {
        card: { id: 500, name: 'Сериал', original_name: 'Show Name', number_of_seasons: 2 },
        movie: { id: 5001, name: 'Эпизод', season_number: 1, episode_number: 2, show_id: 500 },
        timeline: { hash: 777 }
    })

    assert.strictEqual(state.storage.plex_dbg.kind, 'episode', 'эпизод распознан (movie-объект с season/show_id)')
    assert.strictEqual(state.storage.plex_dbg.tmdb, 500, 'tmdb шоу из show_id')

    fire('state:changed', { target: 'timeline', reason: 'update', data: { hash: 777, road: { percent: 30, time: 800, duration: 2700 } } })
    param('plex_sync_now').onChange() // импорт снова пуст (кэш секций с totalSize 0) + flush

    const epProgress = calls.xhr.filter(x => x.url.includes('/:/progress')).pop()
    assert.ok(epProgress && epProgress.url.includes('key=902'), 'эпизод s01e02 → ratingKey 902 — ' + (epProgress && epProgress.url))
    console.log('✓ эпизод: show_id+season/episode → allLeaves → точный ratingKey')
}

// --- 5. импорт Plex→Lampa: фильм watched + эпизод + «История просмотров»
{
    state.xhrRoutes.length = 0

    route((url) => url.includes('/library/sections/1/all') && !url.includes('guid='), {
        status: 200,
        json: { MediaContainer: { totalSize: 3, Metadata: [
            { ratingKey: 10, viewCount: 2, lastViewedAt: 1750000000, duration: 7200000, originalTitle: 'Kholop', title: 'Холоп',
              Guid: [{ id: 'tmdb://100' }, { id: 'imdb://tt123' }] },
            { ratingKey: 11, viewCount: 0, viewOffset: 0, Guid: [{ id: 'tmdb://999' }] }, // не смотрели — мимо
            // просмотрен, но карточки TMDB нет (tmdbGet упал) — история и
            // «Просмотрено» обязаны встать из метаданных Plex (кейс «Под огнём»)
            { ratingKey: 12, viewCount: 1, lastViewedAt: 1750000000, duration: 5400000, originalTitle: 'Warfare', title: 'Под огнём', year: 2025,
              Guid: [{ id: 'tmdb://777' }] }
        ] } }
    })
    // шоу-секция: обход по шоу (type=2, как реальный Plex: гайд эпизода —
    // tmdb://<id эпизода>, у шоу — tmdb://<id шоу>), эпизоды — allLeaves
    route((url) => url.includes('/library/sections/2/all') && !url.includes('guid='), {
        status: 200,
        json: { MediaContainer: { totalSize: 2, Metadata: [
            { ratingKey: 900, title: 'Сериал', originalTitle: 'Show Name', Guid: [{ id: 'tmdb://500' }] },
            { ratingKey: 910, title: 'Полный', originalTitle: 'Full Show', Guid: [{ id: 'tmdb://501' }] }
        ] } }
    })
    route((url) => url.includes('/library/metadata/900/allLeaves'), {
        status: 200,
        json: { MediaContainer: { Metadata: [
            { ratingKey: 901, parentIndex: 1, index: 1, viewCount: 1, lastViewedAt: 1750000050, duration: 2700000 },
            { ratingKey: 902, parentIndex: 1, index: 2, viewCount: 1, lastViewedAt: 1750000100, duration: 2700000 },
            { ratingKey: 903, parentIndex: 11, index: 2, viewCount: 0, viewOffset: 600000, lastViewedAt: 1750000200, duration: 2700000 } // частично: 600с из 2700с
        ] } }
    })
    route((url) => url.includes('/library/metadata/910/allLeaves'), {
        status: 200,
        json: { MediaContainer: { Metadata: [
            { ratingKey: 911, parentIndex: 1, index: 1, viewCount: 1, lastViewedAt: 1750000300, duration: 2700000 }
        ] } }
    })
    route((url) => url.includes('/:/progress'), { status: 200, json: {} })
    state.tmdb['movie/100'] = { id: 100, title: 'Холоп', original_title: 'Kholop', release_date: '2026-01-01' }
    state.tmdb['tv/500'] = { id: 500, name: 'Сериал', original_name: 'Show Name', first_air_date: '2026-01-01' }
    state.tmdb['tv/501'] = { id: 501, name: 'Полный', original_name: 'Full Show', first_air_date: '2026-01-01' }

    const addMark = calls.favoriteAdds.length // отсечь историю-проверку обёртки из блока 1
    param('plex_sync_now').onChange()

    // фильм: percent 100, received, updated = lastViewedAt*1000
    const movieUpd = calls.timelineUpdates.find(u => u.hash === lampaHash('Kholop'))
    assert.ok(movieUpd, 'таймлайн фильма по хешу original_title')
    assert.strictEqual(movieUpd.percent, 100)
    assert.strictEqual(movieUpd.received, true)
    assert.strictEqual(movieUpd.updated, 1750000000 * 1000)
    assert.strictEqual(movieUpd.time, 7200)

    // эпизоды: s1e2 — watched (902); s11e2 — частичный (903, 600с/2700с → 22%)
    const epUpd = calls.timelineUpdates.find(u => u.hash === lampaHash('12Show Name'))
    assert.ok(epUpd, 'таймлайн эпизода s01e02 (сезон<=10: без двоеточия)')
    assert.strictEqual(epUpd.percent, 100)

    const epPart = calls.timelineUpdates.find(u => u.hash === lampaHash('11:2Show Name'))
    assert.ok(epPart, 'таймлайн эпизода s11e02 (сезон>10: с двоеточием)')
    assert.strictEqual(epPart.percent, 22, 'частичный: 600с/2700с → 22%')

    // история: фильм и оба шоу, свежие первыми (910 → 1750000300 максимум)
    const histAdds = calls.favoriteAdds.slice(addMark).filter(f => f.type === 'history')
    assert.ok(histAdds.some(f => f.card.id === 100), 'фильм в «Историю»')
    assert.ok(histAdds.some(f => f.card.id === 500) && histAdds.some(f => f.card.id === 501), 'оба шоу в «Историю»')
    assert.ok(histAdds.every(f => f.limit === 5000))
    assert.strictEqual(histAdds[0].card.id, 501, 'самое свежее шоу — первым в истории')

    // «Просмотрено» (галки + скрытие, без лимита истории): просмотренный
    // фильм и полностью просмотренное шоу; шоу с частичной серией — нет
    const viewedAdds = calls.favoriteAdds.slice(addMark).filter(f => f.type === 'viewed')
    assert.ok(viewedAdds.some(f => f.card.id === 100), 'просмотренный фильм — в «Просмотрено»')
    assert.ok(viewedAdds.some(f => f.card.id === 501), 'полностью просмотренное шоу — в «Просмотрено»')
    assert.ok(!viewedAdds.some(f => f.card.id === 500), 'шоу с недосмотренной серией — НЕ в «Просмотрено»')

    // карточка TMDB не догрузилась (tmdbGet упал) — всё равно полная тройка
    // признаков из метаданных Plex (живой кейс «Под огнём» 1241436)
    const noTmdb = histAdds.find(f => f.card.id === 777)
    assert.ok(noTmdb, 'фильм без карточки TMDB — в «Истории» (карточка из Plex)')
    assert.strictEqual(noTmdb.card.title, 'Под огнём')
    assert.strictEqual(noTmdb.card.release_date, '2025-01-01')
    assert.ok(viewedAdds.some(f => f.card.id === 777), 'фильм без карточки TMDB — в «Просмотрено»')
    const noTmdbUpd = calls.timelineUpdates.find(u => u.hash === lampaHash('Warfare'))
    assert.ok(noTmdbUpd && noTmdbUpd.percent === 100, 'таймлайн по fallback-названию из Plex')

    // итог импорта — в хранилище (строка «Синхронизировать» его покажет)
    assert.ok(state.storage.plex_imp && state.storage.plex_imp.stat, 'статистика импорта записана')
    assert.strictEqual(state.storage.plex_imp.stat.viewed, 3, 'галок по итогам: 2 фильма + полностью просмотренное шоу')
    assert.strictEqual(state.storage.plex_imp.stat.cardFail, 1, 'одна карточка TMDB не догрузилась — посчитана')

    assert.ok(calls.noty.some(n => n.text.includes('plex_sync_done')), 'итог импорта показан')
    console.log('✓ Plex→Lampa: таймлайн фильм+эпизоды (received, штампы) + «История» по свежести')
}

// --- 6. LWW: локальная отметка новее — не затирается
{
    const hash = lampaHash('Kholop')
    state.storage.__tl = { [hash]: { percent: 100, time: 7200, duration: 7200, profile: 0, updated: Date.now() + 1e9 } }
    const before = calls.timelineUpdates.length

    param('plex_sync_now').onChange()

    assert.ok(!calls.timelineUpdates.slice(before).some(u => u.hash === hash), 'локальная отметка новее — не перезаписана')
    console.log('✓ LWW: локальная отметка новее входящей — не затёрта')
}

// --- 7. формула хеша эпизода (регрессия формулы из Timeline Lampa)
{
    assert.strictEqual([1, '', 2, 'Name'].join(''), '12Name', 'сезон 1 — без двоеточия')
    assert.strictEqual([11, ':', 2, 'Name'].join(''), '11:2Name', 'сезон 11 — с двоеточием')
    assert.notStrictEqual(lampaHash('12Show Name'), lampaHash('11:2Show Name'), 'разные сезоны — разные хеши')
    console.log('✓ формула хеша эпизода совпадает с Timeline Lampa')
}

// --- 8. миграция старых адресов тоннеля (:32400, http/https) на текущий /plex
{
    state.xhrRoutes.length = 0

    // перепривязка токеном: saveToken обнуляет кэш сервера из блока 3
    state.fields.plex_token_manual = 'TOKEN-2'
    route((url) => url.includes('/api/v2/user') && !url.includes('/pins'), { status: 200, json: { username: 'userx' } })
    param('plex_token_manual').onChange()

    state.fields.plex_manual_url = 'https://ru2.0x3654.com:32400' // самодельный фикс mixed content: на 32400 нет TLS
    route((url) => url.includes('ru2.0x3654.com/plex/identity'), { status: 200, json: { MediaContainer: {} } })

    param('plex_sync_now').onChange()

    assert.strictEqual(state.storage.plex_manual_url, 'https://ru2.0x3654.com/plex',
        'старый адрес с портом мигрирован и сохранён в настройку')
    assert.ok(calls.xhr.some(x => x.url.includes('ru2.0x3654.com/plex/identity')),
        'probe пошёл на текущий https-адрес')
    console.log('✓ миграция старых адресов тоннеля → https://ru2.0x3654.com/plex')
}

// --- 9. досинхронизация в покое: смена SYNC_REV → один фоновый импорт
// при первом старте, дальше тишина (два «перезапуска» приложения)
{
    const boot = (storage, fields, routes) => {
        const c = { xhr: [], timelineUpdates: [], favoriteAdds: [] }
        const s = { storage: JSON.parse(JSON.stringify(storage)), fields: JSON.parse(JSON.stringify(fields)), timeouts: [] }
        class FX {
            constructor(){ this.headers = {} }
            open(m, u){ this.method = m; this.url = u }
            setRequestHeader(k, v){ this.headers[k.toLowerCase()] = v }
            send(){
                c.xhr.push({ url: this.url, method: this.method })
                for(const r of routes){
                    if(r.match(this.url, this.method)){
                        const { status, json } = r.reply
                        this.status = status; this.responseText = JSON.stringify(json); this.onload(); return
                    }
                }
                this.status = 0; this.onerror()
            }
        }
        const sb = {
            console, Math, Date, JSON, parseInt,
            navigator: {}, document: { createElement: () => ({}) },
            XMLHttpRequest: FX,
            setTimeout(fn){ s.timeouts.push(fn) },
            setInterval(){ return 0 },
        }
        sb.window = sb; sb.appready = true
        sb.$ = () => ({ find: () => ({ text: () => {} }) })
        sb.Lampa = {
            Lang: { add(){}, translate: k => k },
            Noty: { show(){} },
            Listener: { follow(){} },
            Player: { listener: { follow(){} } },
            Plugins: { get(){ return [] }, save(){} },
            Modal: { open(){}, close(){} },
            SettingsApi: { addComponent(){}, addParam(){} },
            Storage: {
                field(n){ return s.fields[n] },
                get(k, d){ return k in s.storage ? s.storage[k] : d },
                set(k, v){ s.storage[k] = v }
            },
            Utils: { hash: lampaHash },
            Timeline: { update(p){ c.timelineUpdates.push(p) }, view(h){ return { hash: h, percent: 0, updated: 0 } } },
            Favorite: { add(t, card, limit){ c.favoriteAdds.push({ type: t, card, limit }) } },
            Account: { Permit: { sync: true } },
            Api: { sources: { tmdb: { get(m, p, ok){ ok(undefined) } } } },
        }
        vm.createContext(sb)
        vm.runInContext(source, sb)
        s.timeouts.splice(0).forEach(fn => fn())
        return { s, c }
    }
    const routes = [
        { match: (u) => u.includes('ru2.0x3654.com/plex/identity'), reply: { status: 200, json: { MediaContainer: {} } } },
        { match: (u) => u.includes('/library/sections?'), reply: { status: 200, json: { MediaContainer: { Directory: [{ key: 1, type: 'movie', title: 'M' }] } } } },
        { match: (u) => u.includes('/library/sections/1/all'), reply: { status: 200, json: { MediaContainer: { totalSize: 1, Metadata: [
            { ratingKey: 10, viewCount: 1, lastViewedAt: 1750000000, duration: 7200000, originalTitle: 'Warfare', title: 'Под огнём', year: 2025, Guid: [{ id: 'tmdb://777' }] }
        ] } } } },
    ]
    // первый запуск: тоннель мигнул (нет маршрутов) — импорт сорвался,
    // маркер НЕ пишется, следующий старт попробует снова
    const failed = boot(state.storage, state.fields, [])
    assert.ok(!failed.s.storage.plex_sync_rev, 'сбой сервера — маркер не записан, будет ретрай')

    // токен не работает: sections отвечают 401 — это сломанный обход,
    // а не «пустая библиотека»: маркер тоже не пишется
    const unauth = boot(state.storage, state.fields, [
        { match: (u) => u.includes('ru2.0x3654.com/plex/identity'), reply: { status: 200, json: { MediaContainer: {} } } },
        { match: (u) => u.includes('/library/sections?'), reply: { status: 401, json: { error: 'bad token' } } },
    ])
    assert.ok(!unauth.s.storage.plex_sync_rev, '401 на секциях — маркер не записан')
    assert.strictEqual(unauth.s.storage.plex_imp && unauth.s.storage.plex_imp.ts, state.storage.plex_imp && state.storage.plex_imp.ts,
        '401 на секциях — статистика «успеха» не перезаписана')

    const first = boot(state.storage, state.fields, routes)
    assert.ok(first.c.xhr.some(x => x.url.includes('/library/sections/1/all')), 'фоновый импорт пошёл сам, без кнопки')
    assert.ok(String(first.s.storage.plex_sync_rev).length > 0, 'маркер ревизии записан (номер берём из плагина, не хардкодим)')
    assert.ok(first.c.favoriteAdds.some(f => f.type === 'viewed' && f.card.id === 777), 'галка доложилась (карточка из Plex)')
    assert.ok(first.s.storage.plex_imp && first.s.storage.plex_imp.stat, 'статистика импорта записана и на фоне')

    const second = boot(first.s.storage, state.fields, routes)
    assert.ok(!second.c.xhr.some(x => x.url.includes('/library/sections/1/all')), 'следующий запуск — тихо, без обхода')
    console.log('✓ досинхронизация в покое: сбой не съедает ретрай, успех — один импорт и тишина')
}

// --- 12. marks «одна база»: отметка → POST в базу, снятие → tombstone
// (асинхронно: push дебаунсится 3с)
const marksTest = (async () => {
    await new Promise(r => setTimeout(r, 100))
    assert.ok(calls.xhr.filter(x => (x.url || '').includes('marks')).length === 0,
        'без marks_url база молчит')

    // бандл 3.5+ на пустое поле отдаёт строку 'undefined' — база всё равно
    // выключена: отметка не уходит ни на какой адрес
    state.fields.marks_url = 'undefined'
    sandbox.Lampa.Favorite.toggle('viewed', { id: 111222, title: 'Призрак', release_date: '2026-01-01' })
    await new Promise(r => setTimeout(r, 3600))
    assert.ok(calls.xhr.filter(x => (x.url || '').includes('marks')).length === 0,
        "строка 'undefined' в marks_url — база молчит, а не POST на относительный undefined")
    state.fields.marks_url = undefined

    state.fields.marks_url = 'https://marks.0x3654.com/m/secret/'

    // адрес задан, но аккаунт Plex не известен — база всё равно молчит:
    // общий стор на всех был ошибкой публичного сервиса, база — на аккаунт.
    // (выше привязка уже запомнила ключ из /user — стираем, как на устройстве
    // со старой версией плагина)
    delete state.storage.plex_account
    sandbox.Lampa.Favorite.toggle('viewed', { id: 777000, title: 'Без аккаунта', release_date: '2026-01-01' })
    await new Promise(r => setTimeout(r, 3600))
    assert.ok(calls.xhr.filter(x => (x.url || '').includes('marks')).length === 0,
        'без ключа аккаунта (plex_account) база молчит')

    // ключ аккаунта (uuid/id из /user) — STORE на аккаунт: /m/<secret>/<key>/
    state.storage.plex_account = 'acct-1234'

    // ручная отметка через toggle (путь контекстного меню)
    sandbox.Lampa.Favorite.toggle('viewed', { id: 969681, title: 'Паук', release_date: '2026-01-01' })
    await new Promise(r => setTimeout(r, 3600))

    const posts = calls.xhr.filter(x => (x.url || '').includes('marks') && x.method === 'POST')
    assert.ok(posts.length === 1, `отметка ушла в базу одним POST (${posts.length})`)
    assert.strictEqual(posts[0].url, 'https://marks.0x3654.com/m/secret/acct-1234/', 'адрес = префикс + ключ аккаунта Plex')
    const sent = JSON.parse(posts[0].body)
    assert.ok(sent[0].card_id === 'movie:969681' && sent[0].list === 'viewed' && !sent[0].deleted,
        'card_id/список верные, не tombstone')

    // снятие — tombstone
    sandbox.Lampa.Favorite.toggle('viewed', { id: 969681 })
    await new Promise(r => setTimeout(r, 3600))
    const posts2 = calls.xhr.filter(x => (x.url || '').includes('marks') && x.method === 'POST')
    const sent2 = JSON.parse(posts2[posts2.length - 1].body)
    assert.ok(sent2[0].deleted === true && sent2[0].card_id === 'movie:969681', 'снятие отметки — tombstone')

    // --- 12b. вливание базы не эхом: apply добавляет/снимает через ОБЁРНУТЫЕ
    // add/remove — пуш из-под apply гасится, иначе каждый pull на чистом
    // устройстве (или после затирания списков облачной сверкой) отсылал бы всю
    // базу обратно: мегабайты POST и обновлённый updated у всех отметок (LWW)
    state.favLists = { book: [{ id: 333, title: 'C', release_date: '2026-01-01' }] } // локальная, в базе — tombstone
    route((url, method) => url.includes('marks') && method === 'GET', { status: 200, json: [
        { list: 'viewed',  card_id: 'movie:111', updated: 1, card: { id: 111, title: 'A', release_date: '2026-01-01' } },
        { list: 'history', card_id: 'movie:222', updated: 2, card: { id: 222, title: 'B', release_date: '2026-01-01' } },
        { list: 'book',    card_id: 'movie:333', updated: 3, deleted: true, card: { id: 333, title: 'C', release_date: '2026-01-01' } }
    ] })
    const postsBefore = calls.xhr.filter(x => (x.url || '').includes('marks') && x.method === 'POST').length
    const wait = (ms) => new Promise(r => setTimeout(r, ms))
    const postsSince = () => calls.xhr.filter(x => (x.url || '').includes('marks') && x.method === 'POST').slice(postsBefore)
    const postedIds = () => postsSince().flatMap(p => JSON.parse(p.body).map(m => m.card_id))
    Object.values(state.intervals).forEach(fn => fn()) // вотчдог-пул = тот же marksPull
    assert.ok(state.favLists.viewed.some(c => c.id === 111) && state.favLists.history.some(c => c.id === 222), 'недостающие из базы влиты локально')
    assert.ok(!state.favLists.book.some(c => c.id === 333), 'tombstone из базы снял локальную отметку')
    await wait(3600) // время у эха (дебаунс 3с)
    const echoed = postedIds().filter(id => id === 'movie:111' || id === 'movie:222' || id === 'movie:333')
    assert.strictEqual(echoed.length, 0, `вливание базы не эхом: влитые отметки не улетели обратно (${echoed.join(',')})`)

    // метка снята: ручная отметка после вливания снова уходит в базу.
    // Ждём опросом: стартовый pull плагина (setTimeout 12с, настоящий) может
    // попасть в это окно и перезапустить дебаунс — это не ошибка
    sandbox.Lampa.Favorite.add('viewed', { id: 444, title: 'D', release_date: '2026-01-01' })
    let pushed444 = false
    for(let i = 0; i < 24 && !pushed444; i++){
        await wait(500)
        pushed444 = postsSince().some(p => JSON.parse(p.body).some(m => m.card_id === 'movie:444' && !m.deleted))
    }
    assert.ok(pushed444, 'ручная отметка после вливания пушится как раньше')

    // --- 12c. ключ аккаунта подтягивается сам: токен есть, ключа нет (старая
    // версия плагина / привязка без сети) — pull спрашивает /user и запоминает
    // uuid аккаунта (id — резерв, username — последний); следующий pull уже идёт
    // в стор аккаунта
    delete state.storage.plex_account
    state.xhrRoutes.length = 0
    route((url, method) => url.includes('/api/v2/user') && !url.includes('/pins'), { status: 200, json: { id: 424242, username: 'userx', uuid: 'uuid-9876-abc' } })
    const getsBefore = calls.xhr.filter(x => (x.url || '').includes('marks') && x.method === 'GET').length
    Object.values(state.intervals).forEach(fn => fn()) // pull без ключа: только /user
    assert.strictEqual(state.storage.plex_account, 'uuid-9876-abc', 'ключ = uuid аккаунта из /user')
    assert.strictEqual(calls.xhr.filter(x => (x.url || '').includes('marks') && x.method === 'GET').length, getsBefore, 'без ключа в базу не ходили')
    Object.values(state.intervals).forEach(fn => fn()) // следующий pull — в стор аккаунта
    const acctGet = calls.xhr.filter(x => (x.url || '').includes('marks') && x.method === 'GET')
    assert.strictEqual(acctGet[acctGet.length - 1].url, 'https://marks.0x3654.com/m/secret/uuid-9876-abc/', 'pull идёт в /m/<secret>/<uuid>/')
    // id — резерв без uuid; username — чистится до путь-безопасных символов
    // (FakeXHR берёт ПЕРВЫЙ подходящий маршрут — перед каждым /user чистим)
    state.xhrRoutes.length = 0
    route((url) => url.includes('/api/v2/user') && !url.includes('/pins'), { status: 200, json: { id: 7, username: 'vasya.p' } })
    delete state.storage.plex_account
    Object.values(state.intervals).forEach(fn => fn())
    assert.strictEqual(state.storage.plex_account, '7', 'без uuid ключ = id аккаунта')
    state.xhrRoutes.length = 0
    route((url) => url.includes('/api/v2/user') && !url.includes('/pins'), { status: 200, json: { username: 'vasya.p' } })
    delete state.storage.plex_account
    Object.values(state.intervals).forEach(fn => fn())
    assert.strictEqual(state.storage.plex_account, 'vasyap', 'без uuid и id — username без точек')
    state.storage.plex_account = 'acct-1234'
    state.xhrRoutes.length = 0

    // --- 12d. миграция на базу-на-аккаунт: один раз на аккаунт локальные
    // история/статусы (смесь из прежней общей базы) сносятся и пересобираются
    // из Plex; book/like в Plex нет — не трогаем; повторно не сносим; провал
    // импорта (сервер недоступен) повторится на следующем старте без сноса
    state.favLists = {
        history: [{ id: 1 }, { id: 2 }],
        viewed:  [{ id: 3 }],
        wath:    [{ id: 6 }],
        book:    [{ id: 4 }],
        like:    [{ id: 5 }]
    }
    delete state.storage.plex_marks_reset
    delete state.storage.plex_marks_rebuild
    state.xhrRoutes.length = 0
    route((url) => url.includes('/api/v2/user') && !url.includes('/pins'), { status: 200, json: { uuid: 'acct-1234' } })
    const postsBeforeRebuild = calls.xhr.filter(x => (x.url || '').includes('marks') && x.method === 'POST').length
    delete state.storage.plex_account
    Object.values(state.intervals).forEach(fn => fn()) // pull без ключа → /user → ключ → пересборка
    assert.strictEqual(state.storage.plex_account, 'acct-1234', 'ключ восстановлен')
    assert.strictEqual(state.storage.plex_marks_reset, 'acct-1234', 'метка сноса = ключ аккаунта')
    assert.ok(state.favLists.history.length === 0 && state.favLists.viewed.length === 0 && state.favLists.wath.length === 0, 'история и статусы снесены')
    assert.ok(state.favLists.book.length === 1 && state.favLists.like.length === 1, 'закладки и лайки не тронуты (в Plex их нет)')
    // в песочнице импорт завершается без ошибки (сервер из прежних кейсов) — метка ставится;
    // в живой лампе провал сервера метку не ставит и повторится на следующем старте
    assert.strictEqual(state.storage.plex_marks_rebuild, 'acct-1234', 'метка пересборки после импорта')
    assert.ok(!calls.xhr.filter(x => (x.url || '').includes('marks') && x.method === 'POST').slice(postsBeforeRebuild).some(x => JSON.parse(x.body || '[]').some(m => m.deleted)), 'снос не уходит tombstone в базу')

    // второй старт: сноса нет, отметки сделанные после сноса живут; импорт повторяется
    state.favLists.history = [{ id: 9 }]
    state.xhrRoutes.length = 0
    route((url) => url.includes('/api/v2/user') && !url.includes('/pins'), { status: 200, json: { uuid: 'acct-1234' } })
    delete state.storage.plex_account
    Object.values(state.intervals).forEach(fn => fn())
    assert.deepStrictEqual(state.favLists.history.map(c => c.id), [9], 'повторного сноса нет')

    state.storage.plex_account = 'acct-1234'
    state.xhrRoutes.length = 0
    console.log('✓ marks: миграция на базу-на-аккаунт — история/статусы пересобираются из Plex один раз, book/like не тронуты')

    // --- 12e. ручная отметка «Просмотрено» в карточке → Plex без плеера:
    // add/added → scrobble, remove → unscrobble (фильм tmdb 100 → ratingKey 777
    // из индекса библиотеки); дубль add подряд не шлём; history — не viewed;
    // тумблер «Отмечать просмотр в Plex» выключен — молчит
    state.fields.plex_scrobble = 'true'
    state.xhrRoutes.length = 0
    route((url) => url.includes('/:/scrobble'), { status: 200, json: {} })
    route((url) => url.includes('/:/unscrobble'), { status: 200, json: {} })
    // индекс библиотеки мог не закэшироваться — секции доступны
    route((url) => url.includes('/library/sections?'), { status: 200, json: { MediaContainer: { Directory: [{ key: 1, type: 'movie', title: 'Кино' }, { key: 2, type: 'show', title: 'Сериалы' }] } } })
    route((url) => url.includes('/library/sections/1/all'), { status: 200, json: { MediaContainer: { totalSize: 1, Metadata: [
        { ratingKey: 777, title: 'Холоп', Guid: [{ id: 'tmdb://100' }] }
    ] } } })
    route((url) => url.includes('/library/sections/2/all'), { status: 200, json: { MediaContainer: { totalSize: 0, Metadata: [] } } })
    const cnt = (p) => calls.xhr.filter(x => x.url.includes(p)).length
    const last = (p) => calls.xhr.filter(x => x.url.includes(p)).pop()
    const sc0 = cnt('/:/scrobble'), un0 = cnt('/:/unscrobble')
    const kholop = { id: 100, title: 'Холоп', release_date: '2026-01-01' }
    fireFav('add', { where: 'viewed', card: kholop })
    assert.ok(cnt('/:/scrobble') === sc0 + 1 && last('/:/scrobble').url.includes('key=777'), 'ручное «Просмотрено» → scrobble по ratingKey из индекса')
    fireFav('added', { where: 'viewed', card: kholop })
    assert.strictEqual(cnt('/:/scrobble'), sc0 + 1, 'дубль add/added подряд не шлётся дважды')
    fireFav('remove', { where: 'viewed', card: kholop })
    assert.ok(cnt('/:/unscrobble') === un0 + 1 && last('/:/unscrobble').url.includes('key=777'), 'сняли «Просмотрено» → unscrobble')
    fireFav('add', { where: 'history', card: kholop })
    assert.strictEqual(cnt('/:/scrobble'), sc0 + 1, 'history — не viewed, Plex не трогаем')
    state.fields.plex_scrobble = 'false'
    fireFav('remove', { where: 'viewed', card: kholop })
    assert.strictEqual(cnt('/:/unscrobble'), un0 + 1, 'тумблер выключен — молчит')
    state.fields.plex_scrobble = 'true'
    state.xhrRoutes.length = 0
    console.log('✓ ручная отметка «Просмотрено» → Plex: add/added → scrobble, remove → unscrobble; дубль и выключенный тумблер — молча')

    console.log('✓ marks: база — на аккаунт Plex (/m/<secret>/<ключ>/): без ключа молчит, ключ = uuid/id из /user, подтягивается сам')
    console.log('✓ marks: ручная отметка → POST movie:<id>, снятие → tombstone (дебаунс одной пачкой); вливание базы — без эха')
})()

marksTest.then(() => {
    console.log('\nВСЕ СМОУК-ТЕСТЫ ПРОЙДЕНЫ')
}).catch(e => { console.error('MARKS FAIL', e.message); process.exit(1) })
