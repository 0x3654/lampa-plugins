// Смоук-тест плагина top.js: регистрация, «Топ» (TMDB+окна дат), «Топ трекеров»
// (настройки: качество/озвучки/CAM/просмотренные), пресеты «Мой фильтр», «Топ» вместо главной,
// «Seasonvar» (блоки главной/отслеживаемые, ручные отметки, авто-скроббл)
const fs = require('fs')
const vm = require('vm')
const assert = require('assert')

const source = fs.readFileSync(__dirname + '/top.js', 'utf8')

const calls = { menu: [], components: {}, params: [], push: [], replace: [], selects: [], noty: [],
                settings: [], tmdb: [], urls: [], inputs: [], svMarks: [] }
const listeners = {}
const intervals = []
const state = { storage: {}, fields: {}, tmdbResponse: null, serverJson: null, findJson: null, favorite: {},
                svHome: null, svTrack: null, svSerial: null }

function InteractionCategory(object){
    this.object = object
    this.activity = { loader(){}, toggle(){} }
    // фейковый DOM: карточка с .card__view (appendChild/querySelector) —
    // trackCards вешает туда плашки качества и «просмотрено»
    const body = { children: [], removeChild(c){ this.children = this.children.filter(x => x !== c) } }
    this.append = (data) => {
        (data && data.results || []).forEach((r) => {
            const view = {
                children: [],
                appendChild(c){ this.children.push(c) },
                querySelector(sel){ return this.children.find(c => (' ' + (c.className || '') + ' ').includes(sel)) || null }
            }
            body.children.push({ id: r.id, querySelector: (sel) => sel === '.card__view' ? view : null })
        })
        this.built = (this.built || []).concat((data && data.results) || [])
    }
    this.topDomIds = () => body.children.map(c => c.id)
    this.build = (data) => { this.append(data) } // как в реальном классе: build зовёт append
    this.empty = () => { this.emptied = true }
    this.render = () => ({ querySelector: (sel) => (sel === '.category-full' ? body : null) })
    this.topDomCards = () => body.children
}

function Reguest(){
    this.timeout = () => {}
    this.silent = (url, ok, fail) => {
        calls.urls.push(url)
        if(url.includes('/feed')) {
            if(state.feedJson) ok(state.feedJson)
            else fail({})
        }
        else if(url.includes('/findbatch')) {
            calls.findBatches = calls.findBatches || []
            calls.findBatches.push(url)
            if(state.findBatchJson) ok(state.findBatchJson)
            else fail({})
        }
        else if(url.includes('/seasonvar/home')) {
            if(state.svHome) ok({ items: state.svHome })
            else fail({})
        }
        else if(url.includes('/seasonvar/tracking')) {
            if(state.svTrack) ok(state.svTrack)
            else fail({})
        }
        else if(url.includes('/seasonvar/login')) {
            ok({ ok: true, sk: 'TESTSK' })
        }
        else if(url.includes('/seasonvar/mark')) {
            calls.svMarks.push(url)
            ok({ msg: 'success' })
        }
        else if(url.includes('/seasonvar/serial')) {
            ok(state.svSerial || { seasons: [] })
        }
        else if(url.includes('/top')) {
            const m = url.match(/[&?]page=(\d+)/)
            const pg = m ? +m[1] : 0
            if(pg > 0 && state.serverJson && state.serverJson.items){
                const slice = 2
                const all = state.serverJson.items
                ok({ page: pg, total_pages: Math.ceil(all.length / slice), items: all.slice((pg - 1) * slice, pg * slice) })
            } else if(state.serverJson) ok(state.serverJson)
            else fail({})
        }
        else if(url.includes('/find')) {
            if(state.findJson) ok(state.findJson)
            else fail({})
        }
        else if(state.serverJson){
            const m = url.match(/[&?]page=(\d+)/)
            const pg = m ? +m[1] : 0
            if(pg > 0 && state.serverJson.items){
                const slice = 2 // мелкий срез для теста
                const all = state.serverJson.items
                ok({ page: pg, total_pages: Math.ceil(all.length / slice), items: all.slice((pg - 1) * slice, pg * slice) })
            } else ok(state.serverJson)
        }
        else fail({})
    }
}

const sandbox = {
    console,
    // setTimeout мгновенный: плашки вешаются отложенно (экран монтируется
    // после append) — в песочке колбэки срабатывают сразу, тайминги ловит e2e
    setTimeout(fn){ try{ fn() }catch(e){} return 0 },
    setInterval(fn){ intervals.push(fn); return 0 },
    navigator: {},
    location: { origin: 'http://localhost:8098' }, // как дев-стенд (TJS_DEV)
    document: {
        createElement: () => ({ style: {}, textContent: '', className: '', children: [], appendChild(c){ this.children.push(c) }, setAttribute(){}, remove(){}, click(){} }),
        head: { appendChild(){} },
        body: { appendChild(){} }
    },
    window: null
}
sandbox.window = sandbox
sandbox.appready = true

sandbox.Lampa = {
    Lang: { add(){}, translate: (k) => k },
    Noty: { show(text, params){ calls.noty.push({ text, params }) } },
    Listener: { follow(type, fn){ (listeners[type] = listeners[type] || []).push(fn) } },
    Component: {
        add(name, cls){ calls.components[name] = cls },
        get(name){ return calls.components[name] }
    },
    Menu: { addButton(svg, title, cb){ calls.menu.push({ title, cb }) } },
    SettingsApi: {
        addComponent(c){ calls.settingsComponent = c },
        addParam(p){ calls.params.push(p) }
    },
    Settings: { create(name){ calls.settings.push(name) } },
    Storage: {
        field(name){ return state.fields[name] !== undefined ? state.fields[name] : state.storage[name] },
        get(key, def){
            const v = key in state.storage ? state.storage[key] : def
            if(typeof v === 'string' && (v[0] === '[' || v[0] === '{')){
                try{ return JSON.parse(v) }catch(e){}
            }
            return v
        },
        set(key, v){ state.storage[key] = v; state.fields[key] = v }
    },
    Activity: {
        push(a){ calls.push.push(a) },
        replace(a){ calls.replace.push(a) },
        active(){ return { component: 'top_screen' } }
    },
    Select: { show(opts){ calls.selects.push(opts) }, close(){} },
    Input: { edit(opts, cb){ calls.inputs.push({ opts, cb }) } },
    Platform: { tv: () => false },
    Favorite: {
        get(params){ return state.favorite[params.type] || [] }
    },
    Controller: { toggle(){} },
    Player: {
        listener: {
            follow(type, fn){ (listeners['player:' + type] = listeners['player:' + type] || []).push(fn) }
        }
    },
    Reguest,
    InteractionCategory,
    Api: {
        sources: {
            tmdb: {
                get(method, params, ok, fail){
                    calls.tmdb.push({ method, params })
                    if(state.tmdbResponse) ok(state.tmdbResponse)
                    else fail({})
                }
            }
        }
    }
}

vm.createContext(sandbox)
vm.runInContext(source, sandbox)

const fire = (type, e) => (listeners[type] || []).forEach(fn => fn(e))

// --- 1. регистрация + формат параметров (input обязан иметь values:'string')
assert.ok(calls.components['top_screen'] && calls.components['top_trackers'] && calls.components['top_seasonvar'])
assert.strictEqual(calls.menu.length, 3)
assert.deepStrictEqual(calls.params.map(p => p.param.name),
    ['top_server_url', 'top_as_home', 'top_min_quality', 'top_voice_1', 'top_voice_2', 'top_hide_watched', 'top_trackers_only', 'top_hide_series', 'top_ru_titles', 'top_hide_anime', 'top_no_cam', 'seasonvar_login', 'seasonvar_passw', 'seasonvar_status', 'seasonvar_scrobble'])
assert.strictEqual(calls.params[0].param.values, 'string', 'input обязан иметь values:string (иначе краш настроек Lampa)')
assert.strictEqual(calls.params[11].param.values, 'string', 'seasonvar_login — тоже input: values:string обязателен')
{
    const sel = calls.params[2].param.values
    assert.strictEqual(Object.keys(sel).sort().join(','), '1080,2160,720,any', 'select — объект ключ→название')
}
console.log('✓ регистрация: 3 экрана, 3 пункта меню (Топ · TMDB, Топ · трекеры, Seasonvar), параметры с маркером input')

// --- 2. варианты с окном дат: 14 дней подставляет primary_release_date.gte
{
    const comp = new calls.components['top_screen']({ page: 1, top_method: 'discover/movie',
        top_params: { sort_by: 'popularity.desc', 'vote_count.gte': 50,
                      'primary_release_date.gte': new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10) } })
    state.tmdbResponse = { results: [], total_pages: 1 }
    comp.create()
    const p = calls.tmdb[0].params
    assert.ok(p['primary_release_date.gte'], 'дата окна подставлена')
    const days = (Date.now() - new Date(p['primary_release_date.gte'] + 'T00:00:00Z')) / 86400000
    assert.ok(days >= 13.9 && days <= 15.1, 'окно ~14 дней: ' + days)
}
console.log('✓ варианты 14/30 дней: окно дат считается при открытии')

// --- 3. «Топ»: меню пушит последний вариант, пагинация
state.storage.top_last_variant = '1' // movie_best в новой таблице (6 вариантов)
calls.menu[0].cb()
assert.strictEqual(calls.push[calls.push.length - 1].title, 'Топ · TMDB', 'заголовок экрана — как в меню')
assert.strictEqual(calls.push[calls.push.length - 1].top_method, 'discover/movie')
let comp = new calls.components['top_screen']({ page: 1, top_method: 'trending/movie/week', top_params: null })
state.tmdbResponse = { results: [{ id: 1, title: 'А', media_type: 'movie' }], total_pages: 7 }
comp.create()
let resolved = null
comp.nextPageReuest({ page: 3 }, (json) => { resolved = json }, () => {})
assert.strictEqual(calls.tmdb[calls.tmdb.length - 1].params.page, 3)
assert.strictEqual(resolved.results[0].id, 1)
console.log('✓ TopScreen: последний вариант из Storage + пагинация')

// память батча персистится в Storage
assert.deepStrictEqual(state.storage.top_batch_found, undefined)
// --- 3a. «Топ · TMDB» через сервер: /feed, качество сразу, фолбэк при отказе
state.fields.top_server_url = 'http://10.1.1.1:8355'
state.favorite = { history: [{ id: 999, title: 'Старый', release_date: '2020-01-01' }] }
state.feedJson = { page: 1, total_pages: 3, results: [
    { id: 900, title: 'Серверная карточка', release_date: '2026-01-01', media_type: 'movie', quality: '4K', voice: 'Дубляж' },
    { id: 901, title: 'Ещё серверная', release_date: '2026-01-01', media_type: 'movie', quality: '1080p', voice: 'Red Head Sound' }
] }
{
    const tmdbCalls0 = calls.tmdb.length
    const c0 = new calls.components['top_screen']({ page: 1, top_variant: 'movie_week', top_method: 'trending/movie/week', top_params: null })
    c0.create()
    assert.deepStrictEqual(c0.built.map(r => r.id), [900, 901], 'страница из /feed')
    assert.strictEqual(calls.tmdb.length, tmdbCalls0, 'прямой TMDB не зовётся')
    const card = c0.topDomCards()[0]
    const view = card.querySelector('.card__view')
    const q = view.children.find(c => (c.className || '').includes('card__quality'))
    assert.ok(q && q.children[0].textContent === '4K', 'плашка качества сразу (4K)')
    const vb = view.children.find(c => (c.className || '').includes('top-badge--voice'))
    assert.ok(vb && vb.textContent === 'ДБ', 'плашка перевода справа: Дубляж → ДБ')
    const card2 = c0.topDomCards()[1]
    const vb2 = card2.querySelector('.card__view').children.find(c => (c.className || '').includes('top-badge--voice'))
    assert.ok(vb2 && /^Red Head ?$/.test(vb2.textContent), 'студия сокращается: ' + (vb2 && vb2.textContent))
    assert.ok(calls.urls.some(u => u.includes('/feed?variant=movie_week&page=1')), '/feed с ключом варианта')
    assert.ok(calls.urls.some(u => u.includes('exclude=')), 'просмотренные id уходят серверу (страница после фильтра)')
    // внешний адрес без схемы/prod: http принудительно становится https
    assert.ok(calls.urls.some(u => u.startsWith('https://10.1.1.1:8355/feed')), 'внешний http-адрес переписывается в https (прод)')
}
// дев-контур: same-origin http (TJS_DEV кладёт origin+/topapi) — схема не трогается,
// иначе Safari шлёт TLS-хендшейки в http-nginx и экран падает «нет подключения»
state.fields.top_server_url = 'http://localhost:8098/topapi'
state.favorite = { history: [] }
{
    const c0 = new calls.components['top_screen']({ page: 1, top_variant: 'movie_week', top_method: 'trending/movie/week', top_params: null })
    c0.create()
    assert.ok(calls.urls.some(u => u.startsWith('http://localhost:8098/topapi/feed')), 'same-origin http остаётся http (дев-стенд)')
}
// фолбэк: сервер упал — прямой TMDB
state.feedJson = null
{
    const c0b = new calls.components['top_screen']({ page: 1, top_variant: 'movie_week', top_method: 'trending/movie/week', top_params: null })
    c0b.create()
    assert.ok(c0b.built.length >= 1, 'фолбэк на прямой TMDB отработал')
}
state.feedJson = { page: 1, total_pages: 1, results: [] }
console.log('✓ «Топ · TMDB» через сервер /feed: качество сразу, прямой TMDB не тратится, фолбэк работает')

// --- 3a2. авто-добор: просмотренные вырезали страницу — клиент тянет следующую
state.favorite = { history: [
    { id: 10, title: 'Просмотренный А', release_date: '2026-01-01' },
    { id: 11, title: 'Просмотренный Б', release_date: '2026-01-01' }
] }
state.feedJson = null
state.storage.top_batch_found = undefined
state.tmdbResponse = { results: [
    { id: 10, title: 'Просмотренный А', release_date: '2026-01-01', media_type: 'movie' },
    { id: 11, title: 'Просмотренный Б', release_date: '2026-01-01', media_type: 'movie' },
    { id: 12, title: 'Свежий', release_date: '2026-01-01', media_type: 'movie' }
], total_pages: 2 }
state.favorite = { history: [
    { id: 10, title: 'Просмотренный А', release_date: '2026-01-01' },
    { id: 11, title: 'Просмотренный Б', release_date: '2026-01-01' }
] }
state.fields.top_hide_watched = 'true'
{
    let page2done = false
    const origTmdb = state.tmdbResponse
    // страница 2 придёт по второму tmdb-запросу
    const c = new calls.components['top_screen']({ page: 1, top_method: 'trending/movie/week', top_params: null })
    let calls2 = 0
    const realGet = sandbox.Lampa.Api.sources.tmdb.get
    sandbox.Lampa.Api.sources.tmdb.get = (m, p, ok, f) => {
        calls2++
        if(p.page >= 2) ok({ results: [
            { id: 20, title: 'Добор один', release_date: '2026-01-01', media_type: 'movie' },
            { id: 21, title: 'Добор два', release_date: '2026-01-01', media_type: 'movie' },
            { id: 22, title: 'Добор три', release_date: '2026-01-01', media_type: 'movie' },
            { id: 23, title: 'Добор четыре', release_date: '2026-01-01', media_type: 'movie' },
            { id: 24, title: 'Добор пять', release_date: '2026-01-01', media_type: 'movie' },
            { id: 25, title: 'Добор шесть', release_date: '2026-01-01', media_type: 'movie' },
            { id: 26, title: 'Добор семь', release_date: '2026-01-01', media_type: 'movie' },
            { id: 27, title: 'Добор восемь', release_date: '2026-01-01', media_type: 'movie' },
            { id: 28, title: 'Добор девять', release_date: '2026-01-01', media_type: 'movie' }
        ], total_pages: 2 })
        else realGet(m, p, ok, f)
    }
    c.create()
    sandbox.Lampa.Api.sources.tmdb.get = realGet
    assert.ok(calls2 >= 2, 'авто-добор страницы 2 (' + calls2 + ')')
    assert.deepStrictEqual(c.built.map(r => r.id), [12, 20, 21, 22, 23, 24, 25, 26, 27, 28], 'экран заполнен: свежие + добор')
}
state.favorite = {}
console.log('✓ авто-добор: просмотренные вырезали — клиент докачал страницу 2 до заполнения')

// --- 3b. (прямой TMDB-путь: фолбэк — /feed недоступен)
state.feedJson = null

// --- 3b. «Топ · TMDB» неблокирующий фильтр раздач: экран строится сразу,
// батч фоном; при found=false экран пересобирается по памяти плагина
state.fields.top_server_url = 'http://10.1.1.1:8355'
state.fields.top_trackers_only = 'true'
state.fields.top_min_quality = 'any'
state.fields.top_no_cam = 'true'
state.fields.top_ru_titles = 'true'
state.fields.top_voice_1 = 'any'
state.fields.top_voice_2 = 'any'
const mkResults = () => ({ results: [
    { id: 1, title: 'Есть раздача', original_title: 'With Release', release_date: '2026-01-01', media_type: 'movie' },
    { id: 2, title: 'Нет раздачи', original_title: 'No Release', release_date: '2026-01-01', media_type: 'movie' },
    { id: 4, title: 'No Localization Here', original_title: 'No Loc', release_date: '2026-01-01', media_type: 'movie' }
], total_pages: 1 })
state.tmdbResponse = mkResults()
state.findBatchJson = { found: [true, true] }
{
    const c2 = new calls.components['top_screen']({ page: 1, top_method: 'trending/movie/week', top_params: null })
    c2.create()
    assert.deepStrictEqual(c2.built.map(r => r.id), [1, 2], 'экран построен мгновенно: ру-карточки показаны, латиница скрыта')
    assert.strictEqual(calls.replace.length, 0, 'все найдены — пересборка не нужна')
}
// страница задрейфовала: известные 1,2 + НОВАЯ карточка 5 без раздачи
const driftResults = () => ({ results: [
    { id: 1, title: 'Есть раздача', release_date: '2026-01-01', media_type: 'movie' },
    { id: 2, title: 'Нет раздачи', release_date: '2026-01-01', media_type: 'movie' },
    { id: 5, title: 'Свежий дрейф без раздачи', release_date: '2026-01-01', media_type: 'movie' }
], total_pages: 1 })
state.tmdbResponse = driftResults()
state.findBatchJson = { found: [false], quality: [''] } // батч спросит только неизвестный id 5
{
    const c3 = new calls.components['top_screen']({ page: 1, top_method: 'trending/movie/week', top_params: null })
    c3.create()
    assert.strictEqual(calls.replace.length, 0, 'моргания нет: экран НЕ перезапущен')
    assert.deepStrictEqual(c3.topDomIds(), [1, 2], 'карточка без раздачи удалена точечно из DOM построенного экрана')
    calls.replace.length = 0 // сбросим для следующих проверок
    const batchUrl = calls.findBatches[calls.findBatches.length - 1]
    assert.ok(batchUrl.startsWith('https://10.1.1.1:8355/findbatch?items='), 'батч GET на нужный эндпоинт')
    assert.ok(decodeURIComponent(batchUrl).includes('Свежий дрейф'), 'батч спросил только неизвестный id')
    // память записана в Storage с ключом фильтров
assert.ok(state.storage.top_batch_found && state.storage.top_batch_found.map && state.storage.top_batch_found.map[5] === false, 'batchFound персистится c ключом фильтров')

// повторная сборка (переоткрытие): память уже знает id 5 — фильтр без запроса
    const before = calls.findBatches.length
    state.tmdbResponse = driftResults()
    const c3b = new calls.components['top_screen']({ page: 1, top_method: 'trending/movie/week', top_params: null })
    c3b.create()
    assert.deepStrictEqual(c3b.built.map(r => r.id), [1, 2], 'повторная сборка отфильтрована по памяти (id 5 скрыт)')
    assert.strictEqual(calls.findBatches.length, before, 'нового батча не потребовалось')
    assert.strictEqual(calls.replace.length, 0, 'циклов пересборки нет')
}
// тумблер выключен — батч вообще не зовётся
state.fields.top_trackers_only = 'false'
state.tmdbResponse = mkResults()
{
    const before = calls.findBatches.length
    const c4 = new calls.components['top_screen']({ page: 1, top_method: 'trending/movie/week', top_params: null })
    c4.create()
    assert.deepStrictEqual(c4.built.map(r => r.id), [1, 2], 'латиница скрыта ру-фильтром, раздачи не проверяются')
    assert.strictEqual(calls.findBatches.length, before, 'без тумблера батч не зовётся')
}
state.fields.top_trackers_only = 'true'
console.log('✓ «Только с раздачами» неблокирующе: экран сразу, батч фоном, пересборка по памяти без цикла')

// --- 4. «Топ трекеров»: мусорный sort в Storage не ломает запрос
state.storage.top_trackers_sort = 'undefined'
{
    const c7 = new calls.components['top_trackers']({ page: 1 })
    c7.create()
    assert.ok(calls.urls[calls.urls.length - 1].includes('sort=seeds'), 'невалидный sort заменён на seeds')
}
delete state.storage.top_trackers_sort

// --- 4a2. «Скрыть аниме»: по умолчанию вкл — anime=1 в запросе
state.fields.top_hide_anime = 'true'
{
    const c0 = new calls.components['top_trackers']({ page: 1 })
    c0.create()
    assert.ok(calls.urls[calls.urls.length - 1].includes('anime=1'), 'anime=1 по умолчанию')
}
state.fields.top_hide_anime = 'false'
{
    const c0b = new calls.components['top_trackers']({ page: 1 })
    c0b.create()
    assert.ok(calls.urls[calls.urls.length - 1].includes('anime=0'), 'выключен — anime=0')
}
state.fields.top_hide_anime = 'true'

// --- 4b. «Топ трекеров»: качество + ДВЕ озвучки + CAM в запросе
state.fields.top_min_quality = '1080'
state.fields.top_no_cam = 'true'
state.fields.top_voice_1 = 'Дубляж'
state.fields.top_voice_2 = 'LostFilm'
state.fields.top_hide_watched = 'false'
state.serverJson = { items: [
    { ru: 'Холоп 3', orig: '', year: 2026, season: false, quality: '2160', dub: true },
    { ru: 'Сборник софта', orig: '', year: 2021, season: false, quality: 'sd' }
] } // страница 1 = первые 2, total_pages = 1
state.tmdbResponse = { results: [
    { id: 100, title: 'Холоп 3', release_date: '2026-01-01', media_type: 'movie', popularity: 50 }
] }
comp = new calls.components['top_trackers']({ page: 1 })
comp.create()

{
    const url = calls.urls[calls.urls.length - 1]
    assert.ok(url.includes('page=1'), 'первая страница запрошена явно')
    assert.ok(url.includes('minq=1080') && url.includes('junk=1'), 'качество и CAM-фильтр')
    assert.ok(url.includes('ru=1'), 'русский фильтр по умолчанию')
    const voice = decodeURIComponent((url.match(/voice=([^&]*)/) || [])[1] || '')
    assert.strictEqual(voice, 'Дубляж,LostFilm', 'две озвучки одной строкой')
}
assert.strictEqual(comp.built.length, 1, 'софт отсеян матчингом')
// плашка качества: DOM-стаб карточки получил .card__quality (класс нативный)
{
    const card = comp.topDomCards()[0]
    const view = card.querySelector('.card__view')
    const q = view.children.find(c => (c.className || '').includes('card__quality'))
    assert.ok(q, 'плашка качества на карточке')
    assert.strictEqual(q.children[0].textContent, '4K', 'текст плашки 4K (2160 → 4K)')
    const vb = view.children.find(c => (c.className || '').includes('top-badge--voice'))
    assert.ok(vb && vb.textContent === 'ДБ', 'плашка перевода у трекеров: dub → ДБ')
}
console.log('✓ «Топ трекеров»: minq + junk + две озвучки + бейдж качества')

// --- 4b2. постраничность: nextPageReuest тянет следующую страницу базы
state.serverJson = { items: [
    { ru: 'А', orig: '', year: 2026, season: false, quality: '1080' },
    { ru: 'Б', orig: '', year: 2026, season: false, quality: '1080' },
    { ru: 'В', orig: '', year: 2026, season: false, quality: '1080' }
] }
state.tmdbResponse = { results: [] } // ничто не сматчится — страница пустая, но запрос ушёл
{
    const cp = new calls.components['top_trackers']({ page: 1 })
    cp.create()
    let resolved2 = null
    cp.nextPageReuest({ page: 2 }, (json) => { resolved2 = json }, () => {})
    assert.ok(calls.urls[calls.urls.length - 1].includes('page=2'), 'вторая страница базы запрошена')
    assert.strictEqual(resolved2 && resolved2.total_pages, 2, 'total_pages от серверной базы')
}
console.log('✓ «Топ трекеров» постранично: база сервера листается, экран не сбрасывается')

// тумблер в листе: значение переключается, перерисовка с задержкой
state.fields.top_ru_titles = 'true'
{
    const c = new calls.components['top_trackers']({ page: 1 })
    c.onRight()
    let sh = calls.selects[calls.selects.length - 1]
    const row = sh.items.find(i => i.toggle === 'top_ru_titles')
    assert.ok(row, 'строка тумблера в листе')
    sh.onSelect(row)
    assert.strictEqual(state.fields.top_ru_titles, 'false', 'Storage переключён в false')
    setTimeout(() => {}, 200)
    // перерисованный лист показывает НОВОЕ значение в заголовке строки
    // (rows — фабрика, а не массив, собранный один раз)
    const sh2 = calls.selects[calls.selects.length - 1]
    assert.notStrictEqual(sh2, sh, 'лист перерисован')
    const row2 = sh2.items.find(i => i.toggle === 'top_ru_titles')
    assert.ok(row2.title.indexOf('top_no') > -1, 'заголовок тумблера после смены: ' + row2.title)

    // выбор значения (key): «Мин. качество» → 4K → заголовок строки уже «4K»
    const qrow = sh2.items.find(i => i.key === 'top_min_quality')
    assert.ok(qrow.title.indexOf('1080p') > -1, 'до выбора: ' + qrow.title)
    sh2.onSelect(qrow)
    const pick = calls.selects[calls.selects.length - 1]
    pick.onSelect({ title: '4K', value: '2160' })
    assert.strictEqual(state.fields.top_min_quality, '2160', 'значение записано')
    const sh3 = calls.selects[calls.selects.length - 1]
    const qrow3 = sh3.items.find(i => i.key === 'top_min_quality')
    assert.ok(qrow3.title.indexOf('4K') > -1 && qrow3.title.indexOf('1080p') === -1, 'заголовок после выбора: ' + qrow3.title)
    state.fields.top_min_quality = '1080'
}
state.fields.top_ru_titles = 'true'
console.log('✓ тумблер «Только на русском» переключается (перерисовка с задержкой)')

// --- 4c. «Топ · трекеры»: единый «Только на русском» — латинская карточка скрыта
state.serverJson = { items: [
    { ru: 'Джек Ричер', orig: 'Reacher', year: 2026, season: true, quality: '1080' },
    { ru: 'Холоп 3', orig: '', year: 2026, season: false, quality: '2160' }
] }
state.tmdbResponse = { results: [
    { id: 500, name: 'Reacher', first_air_date: '2026-01-01', media_type: 'tv', popularity: 90 },       // нет ру-локализации
    { id: 100, title: 'Холоп 3', release_date: '2026-01-01', media_type: 'movie', popularity: 50 }
] }
{
    const c8 = new calls.components['top_trackers']({ page: 1 })
    c8.create()
    assert.deepStrictEqual(c8.built.map(r => r.id), [100], 'латинская карточка (Reacher) скрыта единым тумблером')
    assert.ok(calls.urls[calls.urls.length - 1].includes('ru=1'), 'серверный ru= от того же тумблера')
}
state.fields.top_ru_titles = 'false'
{
    const c9 = new calls.components['top_trackers']({ page: 1 })
    c9.create()
    assert.deepStrictEqual(c9.built.map(r => r.id).sort(), [100, 500], 'выключен — латинская карточка видна, ru=0 в запросе')
    assert.ok(calls.urls[calls.urls.length - 1].includes('ru=0'))
}
state.fields.top_ru_titles = 'true'

// --- 5. озвучки выключены → voice в запросе нет
state.fields.top_voice_1 = 'any'
state.fields.top_voice_2 = 'any'
comp = new calls.components['top_trackers']({ page: 1, top_sort: 'top' })
comp.create()
assert.ok(!calls.urls[calls.urls.length - 1].includes('voice='))
assert.ok(calls.urls[calls.urls.length - 1].includes('sort=top') && calls.urls[calls.urls.length - 1].includes('pages=6'))
console.log('✓ озвучки выключены; классика: sort=top, pages=6')

// --- 6. «скрыть просмотренные»: история просмотров/просмотрено/смотрю/брошено,
// двойной ключ: id и «название|год» (ловит tv/movie расхождения)
state.fields.top_hide_watched = 'true'
state.fields.top_trackers_only = 'false' // этот блок — про просмотренных, не про раздачи
state.favorite = {
    history: [{ id: 100, title: 'Холоп 3', release_date: '2026-01-01' }],
    viewed:  [{ id: 200, name: 'Сериал' }],
    look:    [{ id: 400, name: 'Minions & Monsters', first_air_date: '2026-07-01' }], // сериал в «Смотрю»
    thrown:  [{ id: 500, title: 'Брошенное', release_date: '2025-01-01' }]
}
state.tmdbResponse = { results: [
    { id: 100, title: 'Холоп 3', release_date: '2026-01-01', media_type: 'movie', popularity: 50 },
    { id: 300, title: 'Другой', release_date: '2026-01-01', media_type: 'movie', popularity: 50 },
    // сматчился как ФИЛЬМ, а в «Смотрю» лежит сериал — должен скрыться по имени
    { id: 301, title: 'Minions & Monsters', release_date: '2026-07-01', media_type: 'movie', popularity: 60 },
    { id: 302, title: 'Брошенное', release_date: '2025-01-01', media_type: 'movie', popularity: 40 }
] }
comp = new calls.components['top_screen']({ page: 1, top_method: 'trending/movie/week', top_params: null })
comp.create()
assert.deepStrictEqual(comp.built.map(r => r.id), [300], 'history/viewed/look/thrown и tv-movie кейс вырезаны')

// страница 2+ приходит через append напрямую — фильтр обязан работать и там
comp.append({ results: [
    { id: 100, title: 'Холоп 3', release_date: '2026-01-01', media_type: 'movie' }, // просмотренный
    { id: 303, title: 'Свежий со второй страницы', release_date: '2026-01-01', media_type: 'movie' }
] }, true)
assert.ok(comp.built.every(r => r.id !== 100), 'просмотренный не пролез со страницы 2')
assert.ok(comp.built.some(r => r.id === 303), 'новый со страницы 2 добавлен')
state.fields.top_trackers_only = 'true'
console.log('✓ «скрыть просмотренные»: 4 источника + имя-ключ ловит tv/movie')

// --- 8. «Топ» вместо главной (отдельный контекст с включённым тумблером)
{
    const calls2 = { replace: [] }
    const sb = { console, navigator: {}, document: { createElement: () => ({}) }, setTimeout(){}, setInterval(){}, window: null }
    sb.window = sb
    sb.appready = true
    sb.Lampa = {
        Lang: { add(){}, translate: (k) => k },
        Noty: { show(){} },
        Listener: { follow(){} },
        Component: { add(){}, get(){ return null } },
        Menu: { addButton(){} },
        SettingsApi: { addComponent(){}, addParam(){} },
        Player: { listener: { follow(){} } },
        Reguest: function(){ this.timeout = () => {}; this.silent = () => {} },
        Storage: {
            field(name){ return name === 'top_as_home' ? 'true' : undefined },
            get(key, def){ return key === 'top_last_variant' ? '3' : def }, // tv_week в новой таблице
            set(){}
        },
        Activity: { push(){}, replace(a){ calls2.replace.push(a) }, active(){ return { component: 'main' } } }
    }
    vm.createContext(sb)
    vm.runInContext(source, sb)
    assert.strictEqual(calls2.replace.length, 1)
    assert.strictEqual(calls2.replace[0].top_method, 'trending/tv/week')
}

// --- 8b. бандл 3.5+: плагин грузится РАНЬШЕ построения главной — active()
// пуста первые тики. Прежний ранний return гасил цикл на первом тике (0
// вызовов replace за весь старт). Цикл обязан пережидать пустую active(),
// заменить главную, когда она появится, и остановиться после замены
{
    const calls2 = { replace: [] }
    const timers = []
    const active = [{}, {}, {}, { component: 'main' }, { component: 'top_screen' }]
    let asked = 0
    const sb = { console, navigator: {}, document: { createElement: () => ({}) },
                setTimeout(fn){ timers.push(fn) }, setInterval(){}, window: null }
    sb.window = sb
    sb.appready = true
    sb.Lampa = {
        Lang: { add(){}, translate: (k) => k },
        Noty: { show(){} },
        Listener: { follow(){} },
        Component: { add(){}, get(){ return null } },
        Menu: { addButton(){} },
        SettingsApi: { addComponent(){}, addParam(){} },
        Player: { listener: { follow(){} } },
        Reguest: function(){ this.timeout = () => {}; this.silent = () => {} },
        Storage: {
            field(name){ return name === 'top_as_home' ? 'true' : undefined },
            get(key, def){ return key === 'top_last_variant' ? '3' : def },
            set(){}
        },
        Activity: {
            push(){},
            replace(a){ calls2.replace.push(a) },
            active(){ return active[Math.min(asked++, active.length - 1)] }
        }
    }
    vm.createContext(sb)
    vm.runInContext(source, sb)
    assert.strictEqual(calls2.replace.length, 0, 'главной ещё нет — replace не зовём')
    assert.ok(timers.length > 0, 'цикл не погашен: ждёт построения главной')

    // прокрутить таймеры плагина: очередь конечна — цикл обязан остановиться
    let guard = 0
    while(timers.length && guard++ < 50) timers.shift()()

    assert.strictEqual(calls2.replace.length, 1, 'главная появилась — заменили ровно раз')
    assert.strictEqual(calls2.replace[0].top_method, 'trending/tv/week')
    assert.strictEqual(timers.length, 0, 'после замены цикл остановился')
}
console.log('✓ «Топ» вместо главной: плагин грузится раньше главной — цикл пережидает и заменяет')

// --- 9. без адреса сервера → подсказка + настройки
state.fields.top_server_url = ''
comp = new calls.components['top_trackers']({ page: 1 })
comp.create()
assert.ok(calls.noty.some(n => n.text === 'top_need_server'))
assert.strictEqual(calls.settings[0], 'top')
// бандл 3.5+ на пустое поле отдаёт строку 'undefined' (дефолт
// незарегистрированного ключа) — это тоже «адреса нет», а не хост undefined
state.fields.top_server_url = 'undefined'
comp = new calls.components['top_trackers']({ page: 1 })
comp.create()
assert.ok(!calls.urls.some(u => /^https?:\/\/undefined/.test(u)), 'на хост undefined не ходим')
assert.ok(calls.noty.filter(n => n.text === 'top_need_server').length >= 2, 'подсказка и для строки undefined')
console.log('✓ без адреса сервера: подсказка и экран настроек (пусто и undefined)')

// --- 10. Seasonvar: блоки главной, отслеживаемые, ручные отметки, авто-скроббл
state.fields.top_server_url = 'http://localhost:8098/topapi'
state.fields.top_hide_watched = 'false'
state.favorite = { history: [] }

// 10a. кнопка меню пушит экран с последним вариантом
calls.menu[2].cb()
assert.strictEqual(calls.push[calls.push.length - 1].component, 'top_seasonvar')
assert.strictEqual(calls.push[calls.push.length - 1].sv_tab, 'pop')
console.log('✓ Seasonvar: пункт меню пушит экран')

// 10a2. пароль в настройках: реальный пароль живёт в seasonvar_pw,
// параметр-пустышка — только заглушка-точки, значение ввода НЕ подставляется
{
    const passw = calls.params.find(p => p.param.name === 'seasonvar_passw')
    assert.ok(passw.onRender, 'у пароля есть onRender-маскировка')

    let shown = null
    const mkRow = () => ({ find: () => ({ eq: () => ({ text: (v) => { shown = v } }) }) })

    state.storage.seasonvar_pw = 'secret1'
    passw.onRender(mkRow())
    assert.strictEqual(shown, '••••••••', 'пароль заполнен — заглушка, не значение')

    delete state.storage.seasonvar_pw
    shown = 'не тронуто'
    passw.onRender(mkRow())
    assert.strictEqual(shown, '', 'пароль пуст — пусто, без точек')

    // onChange: непустой ввод перекладывается в seasonvar_pw и затирает пустышку;
    // пустой ввод пароль не меняет
    passw.onChange('newpass')
    assert.strictEqual(state.storage.seasonvar_pw, 'newpass', 'ввод перекладывается в закрытый ключ')
    assert.strictEqual(state.storage.seasonvar_passw, '', 'ключ параметра всегда пуст — значение не видно при вводе')

    state.storage.seasonvar_pw = 'keepme'
    passw.onChange('')
    assert.strictEqual(state.storage.seasonvar_pw, 'keepme', 'пустой ввод не затирает пароль')
}
console.log('✓ Seasonvar: пароль никогда не выводится (заглушка •••••••• / пусто, вью нет)')

// 10b. блок главной: айтем seasonvar → TMDB-карточка + бейдж сезона + карта скроббла
state.svHome = [
    { id: 49673, path: '/serial-49673-Gangsterlend-2-season.html', ru: 'Гангстерленд', orig: 'MobLand', year: 2026, season: 2, info: 'Сезон 2 4 серия' }
]
state.tmdbResponse = { results: [
    { id: 247718, name: 'Гангстерленд', original_name: 'MobLand', first_air_date: '2025-03-30', popularity: 42 },
    { id: 111222, name: 'Чужой сериал', first_air_date: '2019-01-01', popularity: 90 },
    { id: 333, name: 'Ронин', first_air_date: '1998-09-19', popularity: 99 } // фильм — не должен сматчиться
] }
// «Только с раздачами» действует и на Seasonvar (батч под общие фильтры):
// фикстура секции 7 (found:[false]) здесь неприменима — у Мобленда раздача есть
state.findBatchJson = { found: [true], quality: ['1080'] }
let svComp = new calls.components['top_seasonvar']({ page: 1, sv_tab: 'pop' })
{
    const before = calls.tmdb.length
    svComp.create()
    assert.strictEqual(calls.tmdb[calls.tmdb.length - 1].method, 'search/tv', 'seasonvar матчится только по tv, не multi')
    assert.strictEqual(calls.tmdb.length, before + 1, 'один запрос матчинга на айтем')
}
assert.deepStrictEqual(svComp.built.map(r => r.id), [247718], 'сезонвар-айтем сматчен с TMDB (MobLand, не популярный чужой)')
assert.strictEqual(svComp.built[0].sv.id, 49673, 'исходный seasonvar-айтем приехал на карточке')
assert.ok(calls.urls.some(u => u.includes('/seasonvar/home?mode=pop')), 'запрос блока главной')
{
    const view = svComp.topDomCards()[0].querySelector('.card__view')
    const vb = view.children.find(c => (c.className || '').includes('top-badge--voice'))
    assert.ok(vb && vb.textContent === 'S2', 'бейдж номера сезона: ' + (vb && vb.textContent))
    const map = state.storage.seasonvar_map || {}
    assert.ok(map['247718'] && map['247718'].sid === 49673, 'карта tmdb→seasonvar запомнена для скроббла')
}
console.log('✓ Seasonvar: блок главной, матчинг TMDB, карта скроббла')

// 10b2. «Только с раздачами» (вкл): айтем без раздачи под фильтры на Seasonvar
// не показывается — репорт «Яга висела при полном отсутствии раздач»
state.svHome = [
    { id: 111, path: '/serial-111-No-Release.html', ru: 'Без раздачи', orig: 'No Release', year: 2026, season: 1 }
]
state.tmdbResponse = { results: [
    { id: 555001, name: 'Без раздачи', original_name: 'No Release', first_air_date: '2026-01-01', popularity: 50 }
] }
state.findBatchJson = { found: [false], quality: [''] }
{
    const svComp2 = new calls.components['top_seasonvar']({ page: 1, sv_tab: 'pop' })
    svComp2.create()
    assert.ok(calls.findBatches && calls.findBatches.some(u => u.includes('No%20Release')), 'айтем проверен батчем')
    assert.strictEqual(svComp2.emptied, true, 'без раздачи — карточка скрыта, экран пуст')
}
state.findBatchJson = { found: [true], quality: ['1080'] } // дальше раздачи есть
console.log('✓ Seasonvar: «Только с раздачами» — айтем без раздачи скрыт')

// 10c. «Отслеживаемые»: сессия из Storage, прогресс «1/8», ✓ за целиком просмотренный
state.storage.seasonvar_sk = 'TESTSK'
state.svTrack = {
    ok: true, uid: 2365606,
    tabs: {
        new:   [{ id: 49803, path: '/serial-49803-Kerri.html', ru: 'Кэрри', watched: 1, total: 8, last: '1 серия от LostFilm' }],
        nonew: [{ id: 49673, path: '/serial-49673-Gangsterlend-2-season.html', ru: 'Гангстерленд', watched: 8, total: 8 }]
    }
}
state.tmdbResponse = { results: [
    { id: 247718, name: 'Гангстерленд', first_air_date: '2025-03-30', media_type: 'tv', popularity: 42 },
    { id: 250019, name: 'Кэрри', first_air_date: '2026-10-11', media_type: 'tv', popularity: 20 }
] }
svComp = new calls.components['top_seasonvar']({ page: 1, sv_tab: 'tracking' })
svComp.create()
assert.strictEqual(svComp.built.length, 2, 'вкладки «с обновлениями» и «без» склеены')
assert.ok(calls.urls.some(u => u.includes('/seasonvar/tracking?sk=TESTSK')), 'отслеживаемые тянутся с сессией')
{
    const first = svComp.built.find(r => r.sv.id === 49803)
    const view = svComp.topDomCards()[svComp.built.indexOf(first)].querySelector('.card__view')
    const vb = view.children.find(c => (c.className || '').includes('top-badge--voice'))
    assert.ok(vb && vb.textContent === '1/8', 'плашка прогресса сезона: ' + (vb && vb.textContent))
    const done = svComp.built.find(r => r.sv.id === 49673)
    const dv = svComp.topDomCards()[svComp.built.indexOf(done)].querySelector('.card__view')
    assert.ok(dv.children.some(c => (c.className || '').includes('top-badge--watched')), 'целиком просмотренный сезон — ✓')
}
console.log('✓ Seasonvar: «Отслеживаемые» — прогресс, ✓, обе вкладки')

// 10d. мёртвая сессия: сервер сказал ok=false — подсказка, экран пустой
state.svTrack = { ok: false, uid: 0, tabs: {} }
svComp = new calls.components['top_seasonvar']({ page: 1, sv_tab: 'tracking' })
svComp.create()
assert.ok(calls.noty.some(n => n.text === 'top_sv_session_dead'), 'подсказка о сессии')
assert.ok(svComp.emptied, 'экран пустой')
state.svTrack = null
console.log('✓ Seasonvar: мёртвая сессия распознана')

// 10e. ручная отметка: лист фильтров → сериал → действие → серия
state.svHome = [
    { id: 49673, path: '/serial-49673-Gangsterlend-2-season.html', ru: 'Гангстерленд', orig: 'MobLand', season: 2 }
]
state.tmdbResponse = { results: [ { id: 247718, name: 'Гангстерленд', first_air_date: '2025-03-30', media_type: 'tv', popularity: 42 } ] }
svComp = new calls.components['top_seasonvar']({ page: 1, sv_tab: 'pop' })
svComp.create()
svComp.onRight() // лист фильтров
{
    const sheet = calls.selects[calls.selects.length - 1]
    const markRow = sheet.items.find(i => i.custom)
    assert.ok(markRow, 'в листе есть ряд ручных отметок')
    markRow.custom() // выбор сериала
    const pick = calls.selects[calls.selects.length - 1]
    pick.onSelect(pick.items[0]) // Гангстерленд
    const actions = calls.selects[calls.selects.length - 1]
    actions.onSelect(actions.items.find(a => a.action === 'pause')) // «отметить серию…»
    const eps = calls.selects[calls.selects.length - 1]
    eps.onSelect(eps.items[3]) // 4 серия
    const mark = calls.svMarks[calls.svMarks.length - 1]
    assert.ok(mark.includes('mode=pause') && mark.includes('id=49673') && mark.includes('seria=4') && mark.includes('sk=TESTSK'),
        'отметка ушла на нужный сезон/серию с сессией: ' + mark)
}
console.log('✓ Seasonvar: ручная отметка «серия 4» через лист')

// 10f. авто-скроббл: старт плеера + таймлайн ≥90% → флеш интервалом → отметка
fire('player:start', {
    card: { id: 34015, name: 'Гангстерленд' },
    movie: { season_number: 2, episode_number: 4, show_id: 247718 },
    timeline: { hash: 'H1' }
})
fire('state:changed', { target: 'timeline', reason: 'update', data: { hash: 'H1', road: { percent: 95, time: 2700, duration: 2820 } } })
{
    const out = state.storage.seasonvar_out || {}
    assert.ok(out.H1 && out.H1.percent === 95 && out.H1.episode === 4, 'эпизод попал в очередь скроббла')
}
// фильм отметками seasonvar не трогаем
fire('player:start', { card: { id: 777, title: 'Фильм' }, timeline: { hash: 'H2' } })
fire('state:changed', { target: 'timeline', reason: 'update', data: { hash: 'H2', road: { percent: 100, time: 100, duration: 100 } } })
assert.ok(!(state.storage.seasonvar_out || {}).H2, 'фильмы в очередь не попадают')
// кэш сезонов: S2 = 49673, флеш по интервалу
state.storage.seasonvar_seasons = { '49673': { list: [
    { id: 43504, path: '/serial-43504-Gangsterlend_psardux.html', season: 1 },
    { id: 49673, path: '/serial-49673-Gangsterlend-2-season.html', season: 2, current: true }
], ts: Date.now() } }
assert.ok(intervals.length >= 1, 'интервал флеша зарегистрирован')
intervals[intervals.length - 1]()
{
    const mark = calls.svMarks[calls.svMarks.length - 1]
    assert.ok(mark.includes('id=49673') && mark.includes('seria=4'), 'скроббл отметил S2E4 на seasonvar-сезоне: ' + mark)
    assert.ok((state.storage.seasonvar_scrobbled || {}).H1, 'скроббл зафиксирован — повторов не будет')
}
console.log('✓ Seasonvar: авто-скроббл S2E4 (карта tmdb→seasonvar + кэш сезонов)')

console.log('\nВСЕ СМОУК-ТЕСТЫ ПРОЙДЕНЫ')
