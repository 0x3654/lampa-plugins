// Смоук-тест bootstrap t.js: применение настроек на чистой установке и при
// повышении VERSION (выбор человека переживает bump, адреса/флаги — нет),
// список плагинов (доустановка и вычищенные адреса), выбор ссылки TorrServer.
// Лампа JSON-кодирует хранилище: set('x','1') → raw '"1"', get → '1' —
// смоук повторяет это дословно, маркеры сравниваются через String
const fs = require('fs')
const vm = require('vm')
const assert = require('assert')

const source = fs.readFileSync(__dirname + '/t.js', 'utf8')

function boot(raw){
    const store = Object.assign({}, raw)                       // сырое хранилище
    const plugins = []
    const follows = []
    const intervals = []
    const thrown = []

    const localStorage = {
        getItem: k => (k in store ? store[k] : null),
        setItem: (k, v) => { store[k] = String(v) }
    }

    const Storage = {
        // как в лампе: значения JSON-кодируются
        get(key, def){
            const v = localStorage.getItem(key)
            if(v === null) return def
            try{ return JSON.parse(v) }catch(e){ return v }
        },
        set(key, v){ localStorage.setItem(key, JSON.stringify(v)) },
        field(name){ return this.get(name) }
    }

    const sb = {
        console,
        navigator: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
        location: { search: '', protocol: 'https:' },
        localStorage,
        setTimeout(fn){ try{ fn() }catch(e){ thrown.push(e) } return 0 },
        setInterval(fn){ intervals.push(fn); return 0 },
        // проба локального TorrServer: сервера нет — три неудачные попытки.
        // таймер — именно песочницы (мгновенный): реальный setTimeout хоста
        // отложил бы колбэк за пределы прогона
        XMLHttpRequest: function(){
            this.open = () => {}
            this.send = () => sb.setTimeout(() => this.onerror && this.onerror(new Error('refused')))
        },
        appready: true,
        lampa_settings: {},
        Lampa: {
            Storage,
            Plugins: {
                get(){ return plugins },
                add(p){ plugins.push(p) },
                remove(p){ const i = plugins.indexOf(p); if(i > -1) plugins.splice(i, 1) },
                save(){}
            },
            Listener: { follow(type, fn){ follows.push({ type, fn }) } },
            Settings: { listener: { follow(type, fn){ follows.push({ type: 'settings:' + type, fn }) } } },
            Lang: { translate: k => ({ menu_feed: 'Лента', menu_tv: 'Сериалы', menu_timeline: 'Расписание', title_persons: 'Персоны', title_subscribes: 'Подписки' }[k] || k) },
            Platform: { is(){ return false } }
        }
    }
    sb.window = sb
    if(raw.plugins) raw.plugins.forEach(p => plugins.push(p))

    vm.createContext(sb)
    vm.runInContext(source, sb)

    return { store, plugins, follows, intervals, thrown, lampa_settings: sb.lampa_settings }
}

const g = (store, k) => { const v = store[k]; return v === undefined ? undefined : JSON.parse(v) }

// --- 1. чистая установка: все ключи CONFIG, маркер, меню, плагины, ссылка
{
    const r = boot({})
    const want = ['top_server_url', 'marks_url', 'torrserver_url', 'torrserver_url_two',
                  'top_min_quality', 'top_voice_1', 'top_voice_2', 'top_trackers_sort', 'top_hide_watched',
                  'top_trackers_only', 'top_ru_titles', 'top_no_cam', 'top_hide_series', 'lgbt_content_block',
                  'top_as_home', 'background', 'black_style', 'start_page', 'screensaver',
                  'parser_use', 'parser_torrent_type', 'jackett_url', 'jackett_key', 'jackett_url_two',
                  'jackett_key_two', 'parser_use_link', 'parse_timeout']
    want.forEach(k => assert.notStrictEqual(r.store[k], undefined, 'чистая установка: ключ ' + k))
    assert.strictEqual(String(g(r.store, 'boot_ver')), '25', 'маркер версии (JSON → число → String)')
    assert.strictEqual(g(r.store, 'protocol'), 'https', 'протокол = протокол страницы')
    assert.deepStrictEqual(r.plugins.map(p => p.url), [
        'https://0x3654.github.io/lampa-plugins/top.js',
        'https://0x3654.github.io/lampa-plugins/transmission-send.js',
        'http://cub.red/plugin/tmdb-proxy',
        'https://0x3654.github.io/lampa-plugins/plex-sync.js'
    ], 'четыре плагина, etor среди них нет')
    assert.ok(r.plugins.every(p => p.status === 1))
    const hide = g(r.store, 'menu_hide')
    assert.ok(Array.isArray(hide) && hide.includes('Лента') && hide.includes('Расписание') && hide.includes('Спорт'),
        'menu_hide: переведённые имена + сырые имена cub-плагинов, без непереведённых ключей: ' + JSON.stringify(hide))
    assert.ok(!hide.some(n => String(n).indexOf('menu_') === 0), 'непереведённые ключи в menu_hide не попадают')
    assert.strictEqual(String(g(r.store, 'torrserver_use_link')), 'one', 'локальный TorrServer не ответил — основная ссылка')
    assert.strictEqual(String(g(r.store, 'torrserver_url')), 'https://ru2.0x3654.com/torr-31008ae1f60d63973d9ed4cb')
    assert.deepStrictEqual(r.thrown, [], 'исключений в отложенных колбэках нет')
    assert.ok(r.intervals.length === 1, 'вотчдог-интервал один')
    assert.strictEqual(r.lampa_settings.torrents_use, true, 'торренты включены без etor')
}
console.log('✓ t.js: чистая установка — все ключи, маркер, меню, 4 плагина, ссылка TorrServer')

// --- 2. повышение версии: выбор человека переживает, адреса/флаги пере применяются
{
    const r = boot({
        boot_ver: '"24"',
        top_min_quality: '"2160"',          // человек выбрал 4K
        top_voice_1: '"Любительский"',
        top_hide_series: '"true"',
        background: '"true"',               // человек включил фон
        black_style: '"false"',
        lgbt_content_block: '"false"',      // выключил тумблер сам
        top_as_home: '"false"',
        jackett_url: '"jac.red"',           // старый основной — мёртв
        jackett_key: '"1"',
        jackett_url_two: '"jacred.0x3654.com"',
        jackett_key_two: '"929824c2fa0ec045be993b6da1538155"',
        parser_use_link: '"both"',
        torrserver_url: '"https://moro.local:8090"',
        marks_url: '"https://old.example/"'
    })
    assert.strictEqual(String(g(r.store, 'boot_ver')), '25')
    assert.strictEqual(String(g(r.store, 'top_min_quality')), '2160', 'фильтр качества не затёрт')
    assert.strictEqual(String(g(r.store, 'top_voice_1')), 'Любительский', 'озвучка не затёрта')
    assert.strictEqual(String(g(r.store, 'top_hide_series')), 'true', 'тумблер плагина не затёрт')
    assert.strictEqual(String(g(r.store, 'background')), 'true', 'интерфейс человека не затёрт')
    assert.strictEqual(String(g(r.store, 'black_style')), 'false')
    assert.strictEqual(String(g(r.store, 'lgbt_content_block')), 'false', 'выключенный тумблер не включён обратно')
    assert.strictEqual(String(g(r.store, 'top_as_home')), 'false')
    assert.strictEqual(String(g(r.store, 'jackett_url')), 'jacred.0x3654.com', 'основной парсер — свой JacRed')
    assert.strictEqual(String(g(r.store, 'jackett_key')), '929824c2fa0ec045be993b6da1538155')
    assert.strictEqual(String(g(r.store, 'jackett_url_two')), 'jac.red', 'jac.red — запасной')
    assert.strictEqual(String(g(r.store, 'jackett_key_two')), '1')
    assert.strictEqual(String(g(r.store, 'parser_use_link')), 'one', 'режим «один»: не зависеть от мёртвого jac.red')
    assert.strictEqual(String(g(r.store, 'parse_timeout')), '30', 'таймаут парсера 30с')
    assert.strictEqual(String(g(r.store, 'torrserver_url')), 'https://ru2.0x3654.com/torr-31008ae1f60d63973d9ed4cb', 'адрес TorrServer пере применён')
    assert.strictEqual(String(g(r.store, 'marks_url')), 'https://marks.0x3654.com/m/36f6988c327c6f2561b58a90/', 'адрес marks пере применён')
    assert.strictEqual(String(g(r.store, 'boot_link_written')), 'one', 'после bump — авто-выбор ссылки заново: маркер сброшен и переписан пробой')
    assert.strictEqual(String(g(r.store, 'torrserver_use_link')), 'one')
    assert.deepStrictEqual(r.thrown, [])
}
console.log('✓ t.js: повышение версии — фильтры и интерфейс человека переживают, парсер/TorrServer/marks пере применяются')

// --- 3. повышение с версии, где пользовательского ключа не было: дефолт заполняется
{
    const r = boot({ boot_ver: '"16"', top_voice_1: '"Дубляж"' })
    assert.strictEqual(String(g(r.store, 'lgbt_content_block')), 'true', 'ключа не было — дефолт')
    assert.strictEqual(String(g(r.store, 'top_min_quality')), '1080', 'ключа не было — дефолт')
    assert.strictEqual(String(g(r.store, 'top_voice_1')), 'Дубляж', 'был — не тронут')
    assert.strictEqual(String(g(r.store, 'marks_url')), 'https://marks.0x3654.com/m/36f6988c327c6f2561b58a90/')
}
console.log('✓ t.js: отсутствующий пользовательский ключ заполняется дефолтом')

// --- 4. та же версия: ничего не переписывается, даже адреса; выбранная ранее ссылка не перепробуется
{
    const r = boot({ boot_ver: '"25"', top_voice_1: '"Custom"', jackett_url: '"my.example.org"',
                     boot_link_written: '"one"', torrserver_use_link: '"one"' })
    assert.strictEqual(String(g(r.store, 'top_voice_1')), 'Custom')
    assert.strictEqual(String(g(r.store, 'jackett_url')), 'my.example.org', 'свой адрес не затёр при том же boot_ver')
    assert.strictEqual(String(g(r.store, 'boot_link_written')), 'one', 'маркер ссылки не тронут')
    assert.strictEqual(String(g(r.store, 'torrserver_use_link')), 'one')
}
console.log('✓ t.js: та же версия — настройки не переписываются')

// --- 5. вычищенные адреса плагинов уходят при каждом старте (даже при том же boot_ver)
{
    const r = boot({
        boot_ver: '"25"',
        plugins: [{ url: 'http://cub.red/plugin/etor', status: 1 },
                  { url: 'https://0x3654.github.io/transmission-send/top.js', status: 1 },
                  { url: 'https://0x3654.github.io/lampa-plugins/top.js', status: 0 }]
    })
    const urls = r.plugins.map(p => p.url)
    assert.ok(!urls.includes('http://cub.red/plugin/etor'), 'etor удалён')
    assert.ok(!urls.some(u => u.indexOf('/transmission-send/') > -1), 'старые адреса репо удалены')
    assert.ok(urls.includes('https://0x3654.github.io/lampa-plugins/top.js'), 'свой остался')
    assert.strictEqual(r.plugins.find(p => p.url.endsWith('/top.js')).status, 0, 'выключенный плагин не включается обратно')
    assert.strictEqual(r.plugins.length, 4, 'недостающие доустановлены')
}
console.log('✓ t.js: вычищенные адреса удаляются на каждом старте, выключенные плагины не трогаются')

console.log('\nВСЕ СМОУК-ТЕСТЫ t.js ПРОЙДЕНЫ')
