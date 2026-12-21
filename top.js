/*
    Top — плагин Lampa (lampa.mx)

    Четыре пункта в меню:
      • «Топ»           — популярное/лучшее по TMDB (тренды за день/неделю, топ по рейтингу,
                          новинки); переключение варианта — кнопка вправо
      • «Топ трекеров»  — топ раздач NNMClub/RUTOR по сидам или завершённости,
                          обогащённый постерами TMDB; сервер tracker-top (tracker-top/ в репо)
      • «Seasonvar»     — топ/новинки/обновления seasonvar.ru + «Отслеживаемые» акка;
                          статусы просмотра читаются и пишутся через tracker-top (/seasonvar),
                          досмотренная в Lampa серия автоматически отмечается на сайте
      • «Мой фильтр»    — последний применённый фильтр каталога (Lampa их не помнит —
                          мы запоминаем на событии activity и открываем одним нажатием)

    Настройки: Настройки → Топ — адрес сервера, «Топ» вместо главной, минимальное
    качество, скрытие CAM/TS-раздач, только дубляж; Настройки → Seasonvar — логин/пароль.

    Установка: Настройки → Расширения → «+» → URL этого файла.
*/

(function(){
    'use strict'

    var FLAG = '__lampa_top'

    if(window[FLAG]) return
    window[FLAG] = true

    // сколько фильмов обогащать запросами к TMDB (лимит на экран)
    var MATCH_LIMIT = 60

    function init(){
        var Lampa = window.Lampa

        // Lampa не умеет брать имя/описание из кода плагина — только из каталога cub.
        // Дописываем сами в свою запись списка расширений.
        ;(function selfName(){
            try{
                var url    = 'https://0x3654.github.io/lampa-plugins/top.js'
                var list   = Lampa.Plugins.get()
                var named  = false

                for(var i = 0; i < list.length; i++){
                    if((list[i].url || '') === url && list[i].name !== 'Топ — топы и фильтры'){
                        list[i].name   = 'Топ — топы и фильтры'
                        list[i].author = '@0x3654'
                        list[i].descr  = 'Топ TMDB, топ трекеров, Seasonvar, «Мой фильтр»'
                        named = true
                    }
                }

                if(named) Lampa.Plugins.save()
            }
            catch(e){}
        })()


        //---------- словарь

        Lampa.Lang.add({
            top_menu_top:          { ru: 'Топ · TMDB',             en: 'Top · TMDB' },
            top_menu_trackers:     { ru: 'Топ · трекеры',          en: 'Top · trackers' },
            top_variants:          { ru: 'Что показать',           en: 'What to show' },
            top_trackers_sort:     { ru: 'Сортировка топа',        en: 'Top sorting' },
            top_sort_seeds:        { ru: 'По сидам · сейчас',      en: 'By seeders · now' },
            top_sort_top:          { ru: 'Классика · за всё время (NNM)', en: 'All-time classics (NNM)' },
            top_need_server:       { ru: 'Укажите адрес сервера tracker-top в настройках', en: 'Set tracker-top server address in settings' },
            top_server_fail:       { ru: 'Сервер топа недоступен', en: 'Top server unreachable' },
            top_trackers_matched:  { ru: 'Совпало с TMDB:',        en: 'Matched on TMDB:' },
            top_settings_name:     { ru: 'Топ',                    en: 'Top' },
            top_settings_server:   { ru: 'Адрес сервера топа',     en: 'Top server address' },
            top_settings_server_desc: { ru: 'tracker-top: https://top.0x3654.com', en: 'tracker-top: https://top.0x3654.com' },
            top_settings_as_home:  { ru: '«Топ» вместо главной',   en: 'Top as home screen' },
            top_settings_as_home_desc: { ru: 'при запуске открывается последний вариант «Топа»', en: 'open last used Top variant on start' },
            top_settings_min_quality: { ru: 'Мин. качество (трекеры)', en: 'Min quality (trackers)' },
            top_settings_no_cam:   { ru: 'Скрывать CAM/TS',        en: 'Hide CAM/TS' },
            top_settings_russian_only: { ru: 'Только русские названия', en: 'Russian titles only' },
            top_settings_russian_only_desc: { ru: 'скрывать раздачи совсем без русских букв в названии', en: 'hide releases with no cyrillic in title' },
            top_settings_trackers_only: { ru: 'Только с раздачами', en: 'With releases only' },
            top_settings_trackers_only_desc: { ru: 'в «Топе · TMDB» показывать только фильмы, у которых на трекерах есть раздача под наши фильтры', en: 'show only films with a matching tracker release' },
            top_settings_ru_titles: { ru: 'Только на русском', en: 'Russian titles only' },
            top_settings_hide_series: { ru: 'Скрыть сериалы', en: 'Hide series' },
            top_settings_hide_series_desc: { ru: '«Топ · трекеры»: только фильмы, без сериалов', en: 'Top · trackers: movies only' },
            top_settings_hide_anime: { ru: 'Скрыть аниме', en: 'Hide anime' },
            top_settings_hide_anime_desc: { ru: '«Топ · трекеры»: японские аниме-сериалы и фильмы прочь, мультики остаются', en: 'Top · trackers: hide Japanese anime, keep cartoons' },
            top_settings_ru_titles_desc: { ru: 'в «Топе · TMDB» скрывать фильмы без русских букв в названии (нет русской локализации)', en: 'hide cards with no cyrillic in title' },
            top_settings_no_cam_desc: { ru: 'камрипы и «звук с TS» не попадают в топ; фильмы только с такими раздачами скрываются целиком', en: 'camrips and TS-sound stay out; films with only such releases are hidden' },
            top_settings_voice_1:  { ru: 'Озвучка 1 (трекеры)', en: 'Voice 1 (trackers)' },
            top_settings_voice_2:  { ru: 'Озвучка 2 (трекеры)', en: 'Voice 2 (trackers)' },
            top_filters:            { ru: 'Фильтры',                en: 'Filters' },
            top_apply:              { ru: 'Показать',               en: 'Show' },
            top_yes:                { ru: 'да',                     en: 'yes' },
            top_no:                 { ru: 'нет',                    en: 'no' },
            top_settings_hide_watched: { ru: 'Скрывать просмотренные', en: 'Hide watched' },
            top_settings_hide_watched_desc: { ru: 'только в «Топе» и «Топе трекеров», по истории Lampa', en: 'only in Top screens, uses Lampa history' },

            top_menu_seasonvar:     { ru: 'Seasonvar',                en: 'Seasonvar' },
            top_sv_settings_name:   { ru: 'Seasonvar',                en: 'Seasonvar' },
            top_sv_login:           { ru: 'Логин Seasonvar',          en: 'Seasonvar login' },
            top_sv_login_descr:     { ru: 'e-mail аккаунта seasonvar.ru', en: 'seasonvar.ru account e-mail' },
            top_sv_passw:           { ru: 'Пароль Seasonvar',         en: 'Seasonvar password' },
            top_sv_status:          { ru: 'Сессия · войти / обновить', en: 'Session · sign in / refresh' },
            top_sv_ok:              { ru: 'сессия жива',              en: 'session ok' },
            top_sv_no_session:      { ru: 'нет сессии — заполните логин/пароль и войдите', en: 'no session — fill in login/password' },
            top_sv_login_ok:        { ru: 'Seasonvar: сессия получена', en: 'Seasonvar: session ok' },
            top_sv_login_fail:      { ru: 'Seasonvar: не удалось войти', en: 'Seasonvar: login failed' },
            top_sv_session_dead:    { ru: 'Сессия Seasonvar истекла — обновите в настройках', en: 'Seasonvar session expired — refresh in settings' },
            top_sv_mark_menu:       { ru: 'Отметка просмотра…',       en: 'Watching mark…' },
            top_sv_no_serials:      { ru: 'На экране нет сериалов',   en: 'No shows on screen' },
            top_sv_mark_seria:      { ru: 'Отметить серию…',          en: 'Mark episode…' },
            top_sv_seria:           { ru: 'серия',                    en: 'episode' },
            top_sv_mark_season:     { ru: 'Сезон просмотрен',         en: 'Season watched' },
            top_sv_mark_want:       { ru: 'Хочу посмотреть',          en: 'Want to see' },
            top_sv_mark_del:        { ru: 'Снять отметку',            en: 'Remove mark' },
            top_sv_marked:          { ru: 'Отметка поставлена',       en: 'Marked' },
            top_sv_mark_fail:       { ru: 'Отметка не удалась',       en: 'Mark failed' },
            top_sv_scrobble:        { ru: 'Скроббл в Seasonvar',      en: 'Scrobble to Seasonvar' },
            top_sv_scrobble_descr:  { ru: 'досмотренная в Lampa серия (≥90%) автоматически отмечается на seasonvar.ru', en: 'episodes finished in Lampa (≥90%) are marked on seasonvar.ru' },
        })

        function T(name){
            return Lampa.Lang.translate('top_' + name)
        }

        //---------- варианты «Топа» (TMDB)

        var VARIANTS = [
            // key — идентификатор варианта на сервере (/feed?variant=);
            // три смысла × фильмы/сериалы: горячее сейчас (тренды недели),
            // классика по рейтингу, широкий каталог свежего. День/неделя
            // совпадали на 78%, окна 14/30 дней — подмножества трендов
            // (100% пересечения) и почти пустые — убраны
            { title: 'Фильмы · за неделю',        key: 'movie_week',  method: 'trending/movie/week' },
            { title: 'Фильмы · лучшее',           key: 'movie_best',  method: 'discover/movie', params: { sort_by: 'vote_average.desc', 'vote_count.gte': 2000 } },
            { title: 'Фильмы · новинки 2025+',    key: 'movie_2025',  method: 'discover/movie', params: { sort_by: 'popularity.desc', 'primary_release_date.gte': '2025-01-01', 'vote_count.gte': 100 } },
            { title: 'Сериалы · за неделю',       key: 'tv_week',     method: 'trending/tv/week' },
            { title: 'Сериалы · лучшее',          key: 'tv_best',     method: 'discover/tv',    params: { sort_by: 'vote_average.desc', 'vote_count.gte': 1500 } },
            { title: 'Сериалы · новинки 2025+',   key: 'tv_2025',     method: 'discover/tv',    params: { sort_by: 'popularity.desc', 'first_air_date.gte': '2025-01-01', 'vote_count.gte': 30 } }
        ]

        // найденные раздачи по id из последнего батча: живёт в Storage,
        // переживает перезапуск PWA — первый показ «Топа · TMDB» уже чистый.
        // Ключ — текущие фильтры: сменили качество/озвучку/CAM — память сброшена.
        // batchQuality — качество лучшей раздачи (плашка на карточке)
        var batchKey = ''
        var batchFound = {}
        var batchQuality = {}

        function resetBatchIfFiltersChanged(){
            var key = filtersParams()

            if(key === batchKey) return

            batchKey = key
            batchFound = {}
            batchQuality = {}

            try{
                var saved = Lampa.Storage.get('top_batch_found', '{}')

                if(saved && typeof saved === 'object' && saved.key === key){
                    batchFound = saved.map || {}
                    batchQuality = saved.quality || {}
                }
            }
            catch(e){}
        }

        ;(function loadBatch(){ resetBatchIfFiltersChanged() })()

        function saveBatch(){
            try{
                var keys = Object.keys(batchFound)

                if(keys.length > 3000){ // не растём бесконечно
                    keys.sort()
                    for(var i = 0; i < keys.length - 3000; i++) delete batchFound[keys[i]]
                }

                Lampa.Storage.set('top_batch_found', { key: batchKey, map: batchFound, quality: batchQuality })
            }
            catch(e){}
        }

        //---------- лист фильтров «как в торрентах»: строки с вложенным выбором

        var QUALITY = { any: 'Любое', '720': '720p и выше', '1080': '1080p и выше (вкл. 4K)', '2160': '4K' }

        var VOICES = {
            any: 'Любая',
            'Дубляж': 'Дубляж',
            'Многоголосый': 'Многоголосый',
            'LostFilm': 'LostFilm',
            'Кубик в Кубе': 'Кубик в Кубе',
            'HDrezka Studio': 'HDrezka Studio',
            'Red Head Sound': 'Red Head Sound',
            'Jaskier': 'Jaskier',
            'NewStudio': 'NewStudio'
        }

        function field(name){
            return String(Lampa.Storage.field(name))
        }

        function yesNo(name){
            return field(name) === 'true' ? T('yes') : T('no')
        }

        // тач-устройствам недоступен onRight (пульт/стрелки) — плашка
        // «Фильтры» поверх экрана, открывает тот же лист настроек;
        // снимается при закрытии экрана (render() у InteractionCategory
        // ленивый, в дерево экрана надёжно не воткнуть)
        function touchFilterChip(comp){
            try{
                if(!('ontouchstart' in window)) return

                var btn = document.createElement('div')

                btn.className = 'selector top-touch-filter'
                btn.textContent = T('filters')

                window.$(btn).on('hover:enter', function(){
                    if(typeof comp.onRight === 'function') comp.onRight()
                })

                document.body.appendChild(btn)

                var origDestroy = comp.destroy

                comp.destroy = function(){
                    try{ btn.remove() }catch(e){}

                    return origDestroy ? origDestroy.apply(comp, arguments) : undefined
                }
            }
            catch(e){}
        }

        // rows: {title, values, key} | {title, toggle} | {title, go} | {title, variants}
        // source — массив или фабрика: после смены значения лист перерисовывается,
        // и заголовки строк («Мин. качество: 4K») обязаны взяться заново — массив,
        // собранный один раз, показывал старое значение до переоткрытия листа
        function filterSheet(source, apply){
            var rows = typeof source === 'function' ? source() : source

            Lampa.Select.show({
                title: T('filters'),
                items: rows,
                onBack: function(){
                    Lampa.Controller.toggle('content')
                },
                onSelect: function(item){
                    Lampa.Select.close()

                    if(item.go) return apply()

                    // свой обработчик ряда (не пересобирает экран)
                    if(item.custom) return item.custom()

                    if(item.variants){
                        Lampa.Select.show({
                            title: item.title,
                            items: item.variants.map(function(v){
                                return { title: v.title, variant: v }
                            }),
                            onBack: function(){
                                filterSheet(source, apply)
                            },
                            onSelect: function(chosen){
                                Lampa.Select.close()
                                pushVariant(chosen.variant)
                            }
                        })

                        return
                    }

                    if(item.toggle){
                        Lampa.Storage.set(item.toggle, field(item.toggle) === 'true' ? 'false' : 'true')

                        // перерисовка с задержкой: Select.show синхронно после
                        // close ломает контроллер в реальной Lampa — лист не
                        // открывается, тумблер выглядит «нельзя изменить»
                        setTimeout(function(){
                            filterSheet(source, apply)
                        }, 120)

                        return
                    }

                    if(item.key){
                        Lampa.Select.show({
                            title: item.title.split(':')[0],
                            items: Object.keys(item.values).map(function(k){
                                return { title: item.values[k], value: k, selected: k === field(item.key) }
                            }),
                            onBack: function(){
                                filterSheet(source, apply)
                            },
                            onSelect: function(chosen){
                                Lampa.Select.close()
                                Lampa.Storage.set(item.key, chosen.value)

                                filterSheet(source, apply)
                            }
                        })
                    }
                }
            })
        }

        function daysAgoISO(days){
            return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
        }

        // параметры варианта с учётом окна дат
        function variantParams(v){
            var params = {}

            if(v.params){
                for(var key in v.params) params[key] = v.params[key]
            }
            if(v.windowDays && v.dateKey) params[v.dateKey + '.gte'] = daysAgoISO(v.windowDays)

            return params
        }

        function lastVariantIndex(){
            var idx = parseInt(Lampa.Storage.get('top_last_variant', '0'), 10)

            return VARIANTS[idx] ? idx : 0
        }

        function pushVariant(v){
            Lampa.Storage.set('top_last_variant', String(VARIANTS.indexOf(v)))

            Lampa.Activity.push({
                url: '',
                title: 'Топ · TMDB',
                component: 'top_screen',
                page: 1,
                top_variant: v.key || 'movie_week',
                top_method: v.method,
                top_params: variantParams(v)
            })
        }

        //---------- экран «Топ» (TMDB)

        function TopScreen(object){
            // восстановленная активность может нести вариант, убранный из
            // списка (movie_day и окна из старых версий) — сервер ответит
            // «unknown variant»; ключ заменяем на последний выбранный,
            // метод/параметры (путь прямого TMDB-фолбэка) не трогаем
            ;(function sanitizeVariant(){
                var known = VARIANTS.some(function(v){ return v.key === object.top_variant })

                if(!known) object.top_variant = VARIANTS[lastVariantIndex()].key || 'movie_week'
            })()

            var comp = new Lampa.InteractionCategory(object)
            var net  = new Lampa.Reguest()

            // trackCards — самой глубокой: видит финальный набор карточек
            // (после фильтров просмотренных и дедупа), даёт topRemoveIds
            // и вешает плашки качества (batchQuality) и «просмотрено»
            trackCards(comp, {
                qualityOf: function(el){
                    // серверный /feed кладёт уже человекочитаемое качество;
                    // сырые ранги (2160/1080) и память батча — тоже на входе
                    var raw = { '2160': '4K', '1080': '1080p', '720': '720p', sd: 'SD' }
                    var q = el.quality
                    if(!q) q = batchQuality[el.id] || ''
                    return raw[q] || (/^(4K|1080p|720p|SD)$/.test(q) ? q : '')
                },
                voiceOf: function(el){
                    return el.voice ? voiceShort(el.voice) : ''
                },
                watchedOf: function(el){
                    var w = watchedSet()
                    return w[(el.name ? 'tv' : 'movie') + ':' + el.id] === true ||
                        w[normTitle(el.title || el.name || '') + '|' + ((el.release_date || el.first_air_date || '') + '').slice(0, 4)] === true
                }
            })
            hideWatched(comp)
            dedupeCards(comp)

            // «Только на русском»: карточки без русских букв в названии
            // (нет локализации) не показываем
            function filterRuTitles(json){
                if(String(Lampa.Storage.field('top_ru_titles')) === 'false') return

                if(json.results){
                    json.results = json.results.filter(function(el){
                        return /[А-Яа-яЁё]/.test(el.title || el.name || '')
                    })
                }
            }

            // найденные раздачи по id из последнего батча — память модуля:
            // переживает пересоздание экрана (Activity.replace)
            function applyBatch(json){
                if(String(Lampa.Storage.field('top_trackers_only')) !== 'true' || !json.results) return

                json.results = json.results.filter(function(el){
                    return batchFound[el.id] !== false
                })
            }

            // фоновый батч: экран уже показан, ответ приносит found по id —
            // кэш сервера греется; если на экране есть карточки без раздач,
            // экран тихо пересобирается (вторая сборка идёт без запроса)
            function warmTrackers(json){
                if(String(Lampa.Storage.field('top_trackers_only')) !== 'true') return
                if(!json.results || !json.results.length) return

                var base = serverUrl()

                if(!base) return

                // спрашиваем только неизвестные id: известные из прошлого батча
                // не дёргают сервер — циклов пересборки не возникает
                var unknown = json.results.filter(function(el){
                    return !batchFound.hasOwnProperty(el.id)
                })

                if(!unknown.length) return

                var payload = unknown.map(function(el){
                    return {
                        query: el.title || el.name || el.original_title || el.original_name || '',
                        orig: el.original_title || el.original_name || '',
                        year: parseInt(((el.release_date || el.first_air_date || '') + '').slice(0, 4), 10) || 0,
                        type: el.name ? 'tv' : 'movie'
                    }
                })

                net.timeout(60000) // серверу даём время досчитать под семафором

                net.silent(base + '/findbatch?items=' + encodeURIComponent(JSON.stringify(payload)) + filtersParams(), function(r){
                    if(!r || !r.found || r.found.length !== unknown.length) return

                    var toHide = {}

                    var rq = r.quality || []

                    unknown.forEach(function(el, i){
                        batchFound[el.id] = r.found[i]

                        if(r.found[i] === false) toHide[el.id] = true

                        // плашка качества: число сервера → человеческий вид
                        var q = rq[i] && { '2160': '4K', '1080': '1080p', '720': '720p', sd: 'SD' }[rq[i]]

                        if(q){
                            batchQuality[el.id] = q
                            if(comp.topQuality) comp.topQuality(el.id, q)
                        }
                    })

                    saveBatch()

                    if(!Object.keys(toHide).length) return

                    // точечное удаление карточек — экран не моргает;
                    // fallback (DOM недоступен) — тихая пересборка
                    try{
                        var act = Lampa.Activity.active()

                        if(act && act.component === 'top_screen' && comp.topRemoveIds && comp.topRemoveIds(toHide)) return

                        if(act && act.component === 'top_screen') Lampa.Activity.replace({})
                    }
                    catch(e){}
                }, function(){})
            }

            // серверный путь: /feed отдаёт страницу уже отфильтрованной по
            // раздачам и с качеством (добирает TMDB-страници до полной);
            // фильтр по просмотрам остаётся на клиенте (история в Lampa)
            function loadViaServer(page, ok, fail){
                var base = serverUrl()

                if(!base) return fail()

                net.timeout(120000)

                var exclude = watchedIdsParam()

                // лента без ЛГБТ: тумблер лампы «Блокировать ЛГБТ контент» —
                // если смотреть нельзя, то и в ленте не показывать вовсе
                var nolgbt = ''
                try{
                    if(String(Lampa.Storage.field('lgbt_content_block')) === 'true') nolgbt = '&nolgbt=1'
                }catch(e){}

                net.silent(base + '/feed?variant=' + (object.top_variant || 'movie_week') +
                    '&page=' + page + '&slice=100' + filtersParams() + nolgbt +
                    (exclude ? '&exclude=' + exclude : ''), function(json){
                    if(!json || !json.results){
                        fail(json)
                        return
                    }

                    // качество уже в данных — плашки рисуются сразу;
                    // дедуп/просмотренные — обёртками append
                    ok({ results: json.results, total_pages: json.total_pages || 1 })
                }, function(a, b){
                    var why = ''
                    if(typeof a === 'object' && a) why = JSON.stringify(a).slice(0, 100)
                    else if(a) why = String(a).slice(0, 100)

                    Lampa.Noty.show('/feed: ' + (why || 'недоступен'), { style: 'error', time: 8000 })
                    fail(a, b)
                })
            }

            // фолбэк: прямой TMDB-путь (сервер недоступен) — старая схема
            // с фоновым батчем
            function loadDirect(page, ok, fail){
                var params = { page: page }

                if(object.top_params){
                    for(var key in object.top_params) params[key] = object.top_params[key]
                }

                Lampa.Api.sources.tmdb.get(object.top_method, params, function(json){
                    filterRuTitles(json)
                    resetBatchIfFiltersChanged()
                    applyBatch(json) // мгновенно по предыдущему батчу
                    ok(json)
                    warmTrackers(json) // фоном, без ожидания
                }, fail)
            }

            function load(page, ok, fail){
                var failed = false

                loadViaServer(page, function(json){
                    if(!failed) ok(json)
                }, function(){
                    if(failed){
                        fail()
                        return
                    }
                    failed = true
                    loadDirect(page, ok, fail)
                })
            }

            // фильтр просмотренных режет страницу сервера — если на экране
            // осталось мало, сами докачиваем следующую, пока экран не
            // заполнится (до 3 доборов или конца страниц)
            comp.create = function(){
                var self = this

                function buildAndMaybeMore(json, page){
                    comp.build(json)

                    var left = (json && json.results) ? json.results.length : 0

                    if(left >= 10 || page >= (json && json.total_pages ? json.total_pages : 1) || page - (object.page || 1) >= 3) return

                    load(page + 1, function(next){
                        buildAndMaybeMore({ results: (json.results || []).concat(next.results || []), total_pages: json.total_pages }, page + 1)
                    }, function(){})
                }

                load(object.page || 1, function(json){
                    buildAndMaybeMore(json, object.page || 1)
                }, this.empty.bind(this))
            }

            comp.nextPageReuest = function(obj, resolve, reject){
                load(obj.page, resolve.bind(comp), reject.bind(comp))
            }

            comp.onRight = function(){
                filterSheet(function(){
                    var cur = VARIANTS[lastVariantIndex()]

                    return [
                        {
                            title: T('variants') + ': ' + cur.title,
                            variants: VARIANTS
                        },
                        { title: T('settings_hide_watched') + ': ' + yesNo('top_hide_watched'), toggle: 'top_hide_watched' },
                        { title: T('settings_trackers_only') + ': ' + yesNo('top_trackers_only'), toggle: 'top_trackers_only' },
                        { title: T('settings_ru_titles') + ': ' + yesNo('top_ru_titles'), toggle: 'top_ru_titles' },
                        // фильтры раздач: проверка «только с раздачами» уже ходит
                        // в /findbatch с этими же параметрами — теперь ими можно
                        // управлять прямо с этого экрана
                        { title: T('settings_min_quality') + ': ' + (QUALITY[field('top_min_quality')] || QUALITY.any), values: QUALITY, key: 'top_min_quality' },
                        { title: T('settings_voice_1') + ': ' + (VOICES[field('top_voice_1')] || VOICES.any), values: VOICES, key: 'top_voice_1' },
                        { title: T('settings_voice_2') + ': ' + (VOICES[field('top_voice_2')] || VOICES.any), values: VOICES, key: 'top_voice_2' },
                        { title: T('settings_no_cam') + ': ' + yesNo('top_no_cam'), toggle: 'top_no_cam' },
                        { title: '↻ ' + T('apply'), go: true }
                    ]
                }, function(){
                    pushVariant(VARIANTS[lastVariantIndex()]) // пересобрать текущий вариант
                })
            }

            touchFilterChip(comp)

            return comp
        }

        //---------- экран «Топ трекеров»

        function serverUrl(){
            var url = String(Lampa.Storage.field('top_server_url') || '').trim()

            // бандл 3.5+ на пустое значение field() отдаёт строку 'undefined'
            // (дефолт незарегистрированного ключа) — это «адреса нет»
            if(/^(undefined|null)$/i.test(url)) url = ''

            // дев-контур: адрес с origin этой страницы (бутстрап TJS_DEV
            // выводит его из адреса страницы) доверяем как есть — лампу
            // открыли по http, https туда мёртв. Внешние адреса — только
            // https (http-порт прода закрыт, http-запрос умирает мгновенно):
            // без схемы — достраиваем, чужую http- схему — принудительно чиним
            var sameOrigin = url.indexOf(window.location.origin) === 0

            if(url && !sameOrigin){
                if(!/^https?:\/\//i.test(url)) url = 'https://' + url
                url = url.replace(/^http:\/\//i, 'https://')
            }

            return url.replace(/\/+$/, '')
        }

        // общие параметры фильтров (для /top и /find)
        function filtersParams(){
            var field2 = function(name){ return String(Lampa.Storage.field(name)) }
            var minq  = field2('top_min_quality')
            var junk  = field2('top_no_cam') === 'false' ? '0' : '1'
            var ru    = field2('top_ru_titles') === 'false' ? '0' : '1'

            var voices = []

            ;['top_voice_1', 'top_voice_2'].forEach(function(name){
                var v = field2(name)

                if(v && v !== 'any' && voices.indexOf(v) === -1) voices.push(v)
            })

            if(minq === 'any' || minq === 'null' || minq === 'undefined') minq = ''

            return (minq ? '&minq=' + minq : '') + '&junk=' + junk + '&ru=' + ru +
                (voices.length ? '&voice=' + encodeURIComponent(voices.join(',')) : '')
        }

        // строка запроса из настроек плагина
        function trackersQuery(sort){
            // Lampa хранит значения строками ('true'/'false', ключи select)
            var field = function(name){ return String(Lampa.Storage.field(name)) }
            var minq  = field('top_min_quality')
            var junk  = field('top_no_cam') === 'false' ? '0' : '1'
            var anime = field('top_hide_anime') === 'false' ? '0' : '1'
            var pages = sort === 'top' ? 6 : 3 // классика меняется редко — копаем глубже

            if(minq === 'any' || minq === 'null' || minq === 'undefined') minq = ''

            // две озвучки на выбор (складываются в один список)
            var voices = []

            ;['top_voice_1', 'top_voice_2'].forEach(function(name){
                var v = field(name)

                if(v && v !== 'any' && voices.indexOf(v) === -1) voices.push(v)
            })

            var ru = field('top_ru_titles') === 'false' ? '0' : '1'

            return '/top?cat=video&pages=' + pages +
                '&sort=' + (sort || 'seeds') +
                (minq ? '&minq=' + minq : '') +
                '&anime=' + anime +
                '&junk=' + junk +
                '&ru=' + ru +
                (voices.length ? '&voice=' + encodeURIComponent(voices.join(',')) : '')
        }

        // просмотренные id для серверного /feed: страница собирается ПОСЛЕ
        // фильтра — всегда полная; ограничиваем размер URL (последние 400)
        function watchedIdsParam(){
            if(field('top_hide_watched') === 'false') return ''

            var ids = []
            var set = watchedSet()

            for(var key in set){
                var m = key.match(/^(?:movie|tv):(\d+)$/)
                if(m && ids.indexOf(m[1]) === -1) ids.push(m[1])
            }

            if(ids.length > 400) ids = ids.slice(-400)

            return ids.join(',')
        }

        //---------- «скрыть просмотренные»: история/просмотрено Lampa, только в наших экранах

        // «История просмотров» + «Просмотрено» (+ «Смотрю»/«Брошено» — тоже
        // «уже в орбите»). Ключей два: id и нормализованное «название|год» —
        // второй ловит расхождения типа карточки (история хранит сериал,
        // поиск сматчил фильм) и варианты названий
        function watchedSet(){
            var set = {}

            ;['history', 'viewed', 'look', 'thrown'].forEach(function(type){
                var items = []

                try{
                    items = Lampa.Favorite.get({ type: type }) || []
                }
                catch(e){}

                items.forEach(function(card){
                    if(!card || card.id == null) return

                    set[(card.name ? 'tv' : 'movie') + ':' + card.id] = true

                    var title = card.title || card.name || ''
                    var year  = ((card.release_date || card.first_air_date || '') + '').slice(0, 4)

                    if(title) set[normTitle(title) + '|' + year] = true
                })
            })

            return set
        }

        // связь «показанные карточки ↔ DOM»: точечное удаление (когда фоновый
        // батч выяснил, что раздачи нет) + плашки качества и «просмотрено» —
        // без пересборки экрана, экран не моргает
        function watchedBadge(){
            var el = document.createElement('div')
            el.className = 'top-badge top-badge--watched'
            el.textContent = '✓'
            return el
        }

        // перевод: Дубляж/Многоголосый/студия — коротко для плашки
        function voiceShort(v){
            if(!v) return ''

            if(v === 'Дубляж') return 'ДБ'
            if(v === 'Многоголосый') return 'МГ'

            return v.replace(/ Studio$/, '').slice(0, 9)
        }

        function voiceBadge(text){
            var el = document.createElement('div')
            el.className = 'top-badge top-badge--voice'
            el.textContent = text
            el.title = text === 'ДБ' ? 'Дубляж' : (text === 'МГ' ? 'Многоголосый' : text)
            return el
        }

        function qualityBadge(text){
            var wrap = document.createElement('div')
            wrap.className = 'card__quality' // нативный стиль Lampa
            var inner = document.createElement('div')
            inner.textContent = text
            wrap.appendChild(inner)
            return wrap
        }

        function trackCards(comp, opts){
            var origAppend = comp.append.bind(comp)
            var shown = []
            var bodyEl = null
            var decorated = 0
            var opts = opts || {}
            var qualityOf = opts.qualityOf || function(){ return '' }
            var watchedOf = opts.watchedOf || null
            var voiceOf = opts.voiceOf || null

            try{
                var style = document.createElement('style')
                style.textContent = '.top-badge{position:absolute;top:8px;left:8px;z-index:3;width:22px;height:22px;line-height:22px;text-align:center;border-radius:50%;background:rgba(22,140,70,.92);color:#fff;font-size:13px;font-weight:700}'
                    + '.top-badge--voice{left:auto;right:8px;width:auto;min-width:22px;height:auto;line-height:1.2;padding:3px 7px;border-radius:4px;background:rgba(30,90,170,.92);font-size:11px}'
                    + '.top-touch-filter{position:fixed;top:calc(env(safe-area-inset-top, 0px) + 66px);right:10px;z-index:20;padding:8px 14px;border-radius:20px;background:rgba(30,30,30,.9);color:#ddd;font-size:13px;font-weight:600;box-shadow:0 2px 10px rgba(0,0,0,.4)}'
                document.head.appendChild(style)
            }
            catch(e){}

            function decorate(cardEl, el){
                var view = cardEl.querySelector ? cardEl.querySelector('.card__view') : null
                if(!view) return

                var q = qualityOf(el)
                if(q && !view.querySelector('.card__quality')) view.appendChild(qualityBadge(q))

                var v = voiceOf ? voiceOf(el) : ''
                if(v && !view.querySelector('.top-badge--voice')) view.appendChild(voiceBadge(v))

                if(watchedOf && watchedOf(el) && !view.querySelector('.top-badge--watched')){
                    view.appendChild(watchedBadge())
                }
            }

            // body появляется в html ПОСЛЕ append (build вставляет его туда
            // следующим шагом) — ищем лениво, в живой DOM как фолбэк
            function resolveBody(){
                if(bodyEl) return bodyEl

                try{
                    if(comp.render && comp.render(true)){
                        var html = comp.render(true)
                        bodyEl = html.querySelector ? html.querySelector('.category-full') : null
                    }
                }
                catch(e){}

                if(!bodyEl && typeof document !== 'undefined' && document.querySelector){
                    try{ bodyEl = document.querySelector('.category-full') }catch(e){}
                }

                return bodyEl
            }

            function decoratePending(){
                try{
                    var b = resolveBody()
                    if(!b || !b.children) return

                    for(var i = decorated; i < b.children.length && i < shown.length; i++){
                        decorate(b.children[i], shown[i])
                    }
                    decorated = Math.min(b.children.length, shown.length)
                }
                catch(e){}
            }

            comp.append = function(data, append){
                origAppend(data, append)

                if(data && data.results) shown = shown.concat(data.results)

                // экран монтируется после append — плашки вешаем отложенно,
                // когда DOM собрался; повтор (350мс) страхует медленный монтаж
                setTimeout(decoratePending, 0)
                setTimeout(decoratePending, 350)
            }

            // отложенная плачка качества (пришла фоном из find-ответа)
            comp.topQuality = function(id, text){
                var b = resolveBody()
                if(!b || !b.children || b.children.length !== shown.length) return

                for(var i = 0; i < shown.length; i++){
                    if(shown[i].id === id){
                        var view = b.children[i].querySelector ? b.children[i].querySelector('.card__view') : null
                        if(view && !view.querySelector('.card__quality')) view.appendChild(qualityBadge(text))
                        return
                    }
                }
            }

            // удалить карточки с перечисленными id; true — что-то удалили
            comp.topRemoveIds = function(ids){
                var b = resolveBody()
                if(!b || !b.children || b.children.length !== shown.length){
                    return false // DOM недоступен или разошёлся — честный fallback
                }

                var removed = false

                for(var i = shown.length - 1; i >= 0; i--){
                    if(ids[shown[i].id]){
                        b.removeChild(b.children[i])
                        shown.splice(i, 1)
                        removed = true
                    }
                }
                if(removed) decorated = shown.length

                return removed
            }
        }

        // дедуп между страницами: TMDB-тренды пересортировываются между запросами,
        // один и тот же фильм может приехать повторно со следующей страницей
        function dedupeCards(comp){
            var origAppend = comp.append.bind(comp)
            var seen = {}

            comp.append = function(data, append){
                if(data && data.results){
                    data.results = data.results.filter(function(el){
                        var key = (el.name ? 'tv' : 'movie') + ':' + el.id

                        if(seen[key]) return false
                        seen[key] = true

                        return true
                    })
                }

                return origAppend(data, append)
            }
        }

        // фильтр вешается на append: первая страница идёт через build→append,
        // а страницы 2+ (пагинация «Топ · TMDB» листается бесконечно) — напрямую
        // через append, и раньше просмотренные пролезали именно оттуда
        function hideWatched(comp){
            var origAppend = comp.append.bind(comp)

            comp.append = function(data, append){
                if(String(Lampa.Storage.field('top_hide_watched')) === 'true' && data && data.results){
                    var watched = watchedSet()

                    data.results = data.results.filter(function(el){
                        if(watched[(el.name ? 'tv' : 'movie') + ':' + el.id]) return false

                        var title = el.title || el.name || ''
                        var year  = ((el.release_date || el.first_air_date || '') + '').slice(0, 4)

                        if(title && watched[normTitle(title) + '|' + year]) return false

                        return true
                    })
                }

                return origAppend(data, append)
            }
        }

        function normTitle(s){
            return (s || '').toLowerCase()
                .replace(/[«»"'`!?:.,()\[\]{}–—|]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
        }

        // выбрать из результатов TMDB лучший матч для фильма
        function pickBest(results, item){
            var best = null, bestScore = -1

            for(var i = 0; i < results.length; i++){
                var r = results[i]

                if(r.media_type !== 'movie' && r.media_type !== 'tv') continue

                var year = parseInt(((r.release_date || r.first_air_date || '') + '').slice(0, 4), 10) || 0
                var dy   = item.year && year ? Math.abs(year - item.year) : -1

                // фильм не того года — мимо; сезонная раздача с большим допуском
                if(item.year && year && !item.season && dy > 1) continue

                var rTitle = normTitle(r.title || r.name || '')
                var oTitle = normTitle(item.orig)
                var ruTitle = normTitle(item.ru)

                var score = 0

                if(oTitle && rTitle === oTitle) score += 50
                else if(ruTitle && rTitle === ruTitle) score += 40
                else if((oTitle && (rTitle.indexOf(oTitle) === 0 || oTitle.indexOf(rTitle) === 0)) ||
                        (ruTitle && (rTitle.indexOf(ruTitle) === 0 || ruTitle.indexOf(rTitle) === 0))) score += 25

                if(dy === 0) score += 30
                else if(dy === 1) score += 20
                else if(dy > 1 && dy <= 6) score += 5

                score += Math.min(20, Math.round(r.popularity || 0))

                if(score > bestScore){
                    bestScore = score
                    best = r
                }
            }

            // слабый матч считаем промахом
            return bestScore >= 25 ? best : null
        }

        function matchOne(item, cb){
            var query = item.orig || item.ru || ''

            if(!query) return cb(null)

            Lampa.Api.sources.tmdb.get('search/multi', { query: query }, function(json){
                cb(pickBest(json.results || [], item))
            }, function(){
                cb(null)
            }, 60 * 60 * 24)
        }

        // seasonvar — только сериалы: ищем в TMDB по tv, не multi (фильм
        // «Ронин» 1998 не должен матчиться русскому сериалу), и всегда
        // с годом: у seasonvar год конкретного сезона, у TMDB — первого,
        // потому в match-входе season=true (допуск ±6 из pickBest)
        function svMatchOne(item, cb){
            var query = item.orig || item.ru || ''

            if(!query) return cb(null)

            Lampa.Api.sources.tmdb.get('search/tv', { query: query }, function(json){
                var results = (json.results || []).map(function(r){
                    r.media_type = 'tv'
                    return r
                })

                cb(pickBest(results, item))
            }, function(){
                cb(null)
            }, 60 * 60 * 24)
        }

        // map с ограничением параллельности, порядок сохраняем
        function mapLimit(arr, limit, fn, done){
            var out = new Array(arr.length)
            var i = 0, active = 0, finished = 0

            function next(){
                while(active < limit && i < arr.length){
                    (function(idx){
                        active++

                        fn(arr[idx], function(res){
                            out[idx] = res
                            active--
                            finished++

                            if(finished === arr.length) done(out)
                            else next()
                        })
                    })(i++)
                }
            }

            next()
        }

        function TrackersScreen(object){
            var comp = new Lampa.InteractionCategory(object)
            var net = new Lampa.Reguest()

            // в Storage могло лежать что угодно — сервер отвергает невалидный sort
            var sort = object.top_sort === 'seeds' || object.top_sort === 'top' ? object.top_sort : ''
            if(!sort){
                var saved = field('top_trackers_sort')
                if(saved === 'seeds' || saved === 'top') sort = saved
            }
            if(!sort) sort = 'seeds'

            // плашки: качество лучшей раздачи (серверное item.quality — для всех
            // типов карточек, включая сериалы) и «просмотрено» по истории Lampa
            trackCards(comp, {
                qualityOf: function(el){
                    var q = el.top && el.top.quality
                    return { '2160': '4K', '1080': '1080p', '720': '720p', sd: 'SD' }[q] || ''
                },
                voiceOf: function(el){
                    var t = el.top || {}
                    return voiceShort(t.dub ? 'Дубляж' : (t.mvo ? 'Многоголосый' : (t.voice || '')))
                },
                watchedOf: function(el){
                    var w = watchedSet()
                    return w[(el.name ? 'tv' : 'movie') + ':' + el.id] === true
                }
            })
            hideWatched(comp)
            dedupeCards(comp)

            // база сервера листается постранично: страница = срез кэша,
            // первая страница заодно обновляет базу фоном (на сервере)
            function loadPage(page, ok, fail){
                var base = serverUrl()

                if(!base){
                    fail()
                    return
                }

                net.timeout(60000)

                net.silent(base + trackersQuery(sort) + '&page=' + page, function(json){
                    var items = (json && json.items) || []
                    var total = (json && json.total_pages) || 1

                    mapLimit(items, 4, matchOne, function(matched){
                        var results = []
                        var seen = {}

                        for(var i = 0; i < matched.length; i++){
                            var el = matched[i]

                            if(!el) continue

                            var key = el.media_type + ':' + el.id

                            if(seen[key]) continue // сервер уже схлопнул раздачи — первый и есть топовый
                            seen[key] = true

                            el.source = 'tmdb'
                            el.top = items[i]

                            results.push(el)
                        }

                        // единый «Только на русском»: карточка без кириллицы
                        // (у TMDB нет русской локализации) не показывается
                        if(field('top_ru_titles') !== 'false'){
                            results = results.filter(function(el){
                                return /[А-Яа-яЁё]/.test(el.title || el.name || '')
                            })
                        }

                        // «Скрыть сериалы»: тип берём у карточки TMDB —
                        // у сериала есть name и нет title, это надёжнее
                        // признака «сезон» в названии раздачи
                        if(field('top_hide_series') === 'true'){
                            results = results.filter(function(el){
                                return !el.name
                            })
                        }

                        ok({ results: results, total_pages: total })
                    })
                }, fail)
            }

            comp.create = function(){
                var self = this

                var base = serverUrl()

                if(!base){
                    Lampa.Noty.show(T('need_server'), { time: 6000 })
                    Lampa.Settings.create('top')

                    this.activity.loader(false)
                    this.activity.toggle()

                    return
                }

                this.activity.loader(true)

                loadPage(object.page || 1, function(data){
                    if(!data.results.length && (object.page || 1) === 1) comp.empty()
                    else{
                        comp.build(data)
                    }
                }, function(a, b){
                    var why = ''
                    if(typeof a === 'object' && a) why = JSON.stringify(a).slice(0, 100)
                    else if(a) why = String(a).slice(0, 100)

                    Lampa.Noty.show(T('server_fail') + (why ? ': ' + why : ''), { style: 'error', time: 8000 })

                    comp.empty()
                })
            }

            // докачка страниц: серверная база листается, экран не сбрасывается
            comp.nextPageReuest = function(obj, resolve, reject){
                loadPage(obj.page, resolve.bind(comp), reject.bind(comp))
            }

            comp.onRight = function(){
                var SORTS = { seeds: T('sort_seeds'), top: T('sort_top') }

                filterSheet(function(){
                    return [
                        {
                            title: T('trackers_sort') + ': ' + (SORTS[sort] || SORTS.seeds),
                            values: SORTS,
                            key: 'top_trackers_sort'
                        },
                        { title: T('settings_min_quality') + ': ' + (QUALITY[field('top_min_quality')] || QUALITY.any), values: QUALITY, key: 'top_min_quality' },
                        { title: T('settings_voice_1') + ': ' + (VOICES[field('top_voice_1')] || VOICES.any), values: VOICES, key: 'top_voice_1' },
                        { title: T('settings_voice_2') + ': ' + (VOICES[field('top_voice_2')] || VOICES.any), values: VOICES, key: 'top_voice_2' },
                        { title: T('settings_hide_watched') + ': ' + yesNo('top_hide_watched'), toggle: 'top_hide_watched' },
                        { title: T('settings_no_cam') + ': ' + yesNo('top_no_cam'), toggle: 'top_no_cam' },
                        { title: T('settings_ru_titles') + ': ' + yesNo('top_ru_titles'), toggle: 'top_ru_titles' },
                        { title: T('settings_hide_series') + ': ' + yesNo('top_hide_series'), toggle: 'top_hide_series' },
                        { title: T('settings_hide_anime') + ': ' + yesNo('top_hide_anime'), toggle: 'top_hide_anime' },
                        { title: '↻ ' + T('apply'), go: true }
                    ]
                }, function(){
                    Lampa.Storage.set('top_trackers_sort', field('top_trackers_sort') || 'seeds')

                    Lampa.Activity.push({
                        url: '',
                        title: T('menu_trackers'),
                        component: 'top_trackers',
                        page: 1,
                        top_sort: field('top_trackers_sort') || 'seeds'
                    })
                })
            }

            touchFilterChip(comp)

            return comp
        }


        //---------- Seasonvar: топ seasonvar.ru + статусы просмотра

        // % серии, после которых скроббл ставит отметку (как у plex-sync)
        var SV_WATCHED = 90

        // варианты экрана: первые три — блоки главной seasonvar,
        // четвёртый — «Отслеживаемые» акка (вкладка «с обновлениями» + без)
        var SV_TABS = [
            { title: 'Топ',           mode: 'pop' },
            { title: 'Новинки',       mode: 'newest' },
            { title: 'Обновления',    mode: 'new' },
            { title: 'Отслеживаемые', mode: 'tracking' }
        ]

        var svNet = new Lampa.Reguest()

        // несохранённый ключ Lampa отдаёт как undefined — String() даёт
        // 'undefined' и портит проверки; приводим к ''
        function svField(name){
            var v = String(Lampa.Storage.field(name) || '')

            return (v === 'undefined' || v === 'null') ? '' : v
        }

        // сохранённый вариант: несохранённый ключ Lampa отдаёт как строку
        // 'undefined'/'null' — это «не выбрано», дефолт pop
        function svTabSaved(){
            var v = String(field('top_seasonvar_tab'))

            for(var i = 0; i < SV_TABS.length; i++){
                if(SV_TABS[i].mode === v) return SV_TABS[i].mode
            }

            return 'pop'
        }

        function svTabOf(object){
            var want = object.sv_tab || svTabSaved()

            for(var i = 0; i < SV_TABS.length; i++){
                if(SV_TABS[i].mode === want) return SV_TABS[i]
            }

            return SV_TABS[0]
        }

        function svSk(){
            return svField('seasonvar_sk')
        }

        // логин: creds в настройках устройства, svid1 (~30 дней) — в Storage;
        // сервер их не хранит, только единожды логинится за нас
        function svLogin(force, cb){
            var login = svField('seasonvar_login').trim()
            var passw = svField('seasonvar_pw')

            if(!login || !passw) return cb(false)

            if(svSk() && !force) return cb(true)

            var base = serverUrl()

            if(!base) return cb(false)

            svNet.timeout(20000)
            svNet.silent(base + '/seasonvar/login?login=' + encodeURIComponent(login) +
                '&passw=' + encodeURIComponent(passw), function(json){
                if(json && json.ok && json.sk){
                    Lampa.Storage.set('seasonvar_sk', json.sk)
                    cb(true)
                }
                else cb(false)
            }, function(){
                cb(false)
            })
        }

        // карта tmdb→seasonvar: заполняется, когда экран Seasonvar сматчил
        // карточку; без неё скроббл тихо пропускает серию
        function svMapRemember(el){
            try{
                var map = Lampa.Storage.get('seasonvar_map', {})

                map[el.id] = { sid: el.sv.id, path: el.sv.path, ru: el.sv.ru, ts: Date.now() }

                var keys = Object.keys(map).sort(function(a, b){ return map[a].ts - map[b].ts })

                while(keys.length > 300) delete map[keys.shift()]

                Lampa.Storage.set('seasonvar_map', map)
            }
            catch(e){}
        }

        // номер сезона → seasonId: список сезонов сериала, кэш на месяц
        function svPickSeason(list, season){
            if(!list || !list.length) return null

            for(var i = 0; i < list.length; i++){
                if(list[i].season && list[i].season === season) return list[i]
            }

            return list.length === 1 ? list[0] : null // минисериал без номера сезона
        }

        function svSeasonRef(entry, season, cb){
            var cache = Lampa.Storage.get('seasonvar_seasons', {})
            var key = entry.sid + ''

            if(cache[key] && cache[key].list && Date.now() - cache[key].ts < 30 * 86400000){
                return cb(svPickSeason(cache[key].list, season))
            }

            var base = serverUrl()

            if(!base) return cb(null)

            svNet.timeout(20000)
            svNet.silent(base + '/seasonvar/serial?path=' + encodeURIComponent(entry.path), function(s){
                var list = ((s && s.seasons) || []).map(function(r){
                    return { id: r.id, path: r.path, season: r.season, current: r.current }
                })

                cache[key] = { list: list, ts: Date.now() }

                var keys = Object.keys(cache)

                while(keys.length > 100) delete cache[keys.shift()]

                Lampa.Storage.set('seasonvar_seasons', cache)
                cb(svPickSeason(list, season))
            }, function(){
                cb(null)
            })
        }

        // запись отметки (mode=pause|season|want|del) — сквозь прокси
        function svMark(params, cb){
            var go = function(sk){
                var base = serverUrl()

                if(!base) return cb(false)

                var q = '/seasonvar/mark?sk=' + encodeURIComponent(sk)

                for(var k in params) q += '&' + k + '=' + encodeURIComponent(params[k])

                svNet.timeout(20000)
                svNet.silent(base + q, function(json){
                    cb(!!(json && json.msg === 'success'))
                }, function(){
                    cb(false)
                })
            }

            if(svSk()) go(svSk())
            else svLogin(false, function(ok){
                if(ok) go(svSk())
                else cb(false)
            })
        }

        // показанные карточки экрана Seasonvar — для ручных отметок
        var svShown = []

        // ручные отметки: сериал → действие → (номер серии)
        function svMarkMenu(){
            if(!svShown.length) return Lampa.Noty.show(T('sv_no_serials'), { time: 4000 })

            Lampa.Select.show({
                title: T('sv_mark_menu'),
                items: svShown.map(function(el){
                    return {
                        title: (el.sv.ru || el.name || '') +
                            (el.sv.season ? ' · S' + el.sv.season : '') +
                            (el.sv.total ? ' · ' + el.sv.watched + '/' + el.sv.total : ''),
                        card: el
                    }
                }),
                onBack: function(){
                    Lampa.Controller.toggle('content')
                },
                onSelect: function(item){
                    Lampa.Select.close()
                    svMarkActions(item.card)
                }
            })
        }

        function svMarkActions(el){
            var ACTIONS = {
                pause:  T('sv_mark_seria'),
                season: T('sv_mark_season'),
                want:   T('sv_mark_want'),
                del:    T('sv_mark_del')
            }

            Lampa.Select.show({
                title: el.sv.ru || el.name || '',
                items: Object.keys(ACTIONS).map(function(k){
                    return { title: ACTIONS[k], action: k }
                }),
                onBack: function(){
                    Lampa.Controller.toggle('content')
                },
                onSelect: function(item){
                    Lampa.Select.close()

                    var send = function(seria){
                        var params = { id: el.sv.id, path: el.sv.path }

                        if(item.action === 'pause'){
                            params.mode = 'pause'
                            params.seria = seria
                        }
                        else params.mode = item.action

                        svMark(params, function(ok){
                            Lampa.Noty.show(ok ? T('sv_marked') : T('sv_mark_fail'), { style: ok ? '' : 'error', time: 4000 })
                        })
                    }

                    if(item.action !== 'pause') return send(0)

                    var count = el.sv.total || 16
                    var eps = []

                    for(var n = 1; n <= count; n++) eps.push({ title: n + ' ' + T('sv_seria'), seria: n })

                    Lampa.Select.show({
                        title: T('sv_mark_seria'),
                        items: eps,
                        onBack: function(){
                            Lampa.Controller.toggle('content')
                        },
                        onSelect: function(chosen){
                            Lampa.Select.close()
                            send(chosen.seria)
                        }
                    })
                }
            })
        }

        // ---------- авто-скроббл: контекст эпизода со старта плеера,
        // прогресс из шины таймлайна (архитектура plex-sync)

        var svMeta = {}

        function svPlayerStart(data){
            if(!data || !data.timeline) return

            var card = data.card || data.movie || {}
            var ep   = (data.movie && data.movie !== card) ? data.movie : ((card.season_number != null && card.episode_number != null) ? card : null)
            var s    = (ep && ep.season_number != null) ? ep : null

            if(!s || s.episode_number == null) return

            var tmdb = parseInt(s.show_id, 10) || ((s !== card) ? parseInt(card.id, 10) : 0)

            if(tmdb) svMeta[String(data.timeline.hash)] = {
                tmdb: tmdb,
                season: parseInt(s.season_number, 10),
                episode: parseInt(s.episode_number, 10)
            }
        }

        function svTimelineChange(e){
            if(field('seasonvar_scrobble') === 'false') return
            if(!e || e.target !== 'timeline' || e.reason !== 'update') return

            var hash = e.data && String(e.data.hash)
            var m    = hash && svMeta[hash]

            if(!m || !m.episode) return // только эпизоды — фильмы seasonvar не отмечает

            var out = Lampa.Storage.get('seasonvar_out', {})

            out[hash] = {
                tmdb: m.tmdb, season: m.season, episode: m.episode,
                percent: (e.data.road && e.data.road.percent) || 0,
                ts: Date.now()
            }

            Lampa.Storage.set('seasonvar_out', out)
        }

        function svFlush(){
            var out   = Lampa.Storage.get('seasonvar_out', {})
            var marks = Lampa.Storage.get('seasonvar_scrobbled', {})
            var keys  = []

            for(var h in out){
                if(Date.now() - out[h].ts > 7 * 86400000) delete out[h] // хвосты без надежды
                else if(out[h].percent >= SV_WATCHED && !marks[h]) keys.push(h)
            }

            if(!keys.length){
                Lampa.Storage.set('seasonvar_out', out) // вычищенные хвосты сохраняем
                return
            }

            var map = Lampa.Storage.get('seasonvar_map', {})

            mapLimit(keys, 1, function(hash, next){
                var item = out[hash]
                var entry = map[item.tmdb]

                if(!entry) return next() // не из топа Seasonvar — тихо мимо

                svSeasonRef(entry, item.season, function(ref){
                    if(!ref) return next()

                    svMark({ mode: 'pause', id: ref.id, seria: item.episode, path: ref.path }, function(ok){
                        if(ok) marks[hash] = Date.now()
                        next()
                    })
                })
            }, function(){
                for(var h in marks) delete out[h]

                Lampa.Storage.set('seasonvar_out', out)
                Lampa.Storage.set('seasonvar_scrobbled', marks)
            })
        }

        //---------- экран «Seasonvar»

        function SeasonvarScreen(object){
            var comp = new Lampa.InteractionCategory(object)
            var net  = new Lampa.Reguest()
            var tab  = svTabOf(object)

            // единые фильтры экранов: просмотренные/дубли не зависят от
            // источника списка; «Только с раздачами» — карточки без раздач
            // под наши фильтры не показываются и здесь (репорт: «Яга»
            // висела в списке при полном отсутствии раздач)
            hideWatched(comp)
            dedupeCards(comp)

            // findbatch под общие фильтры; известные id идут из кеша батча,
            // сервер дёргают только неизвестные
            function applyTrackersOnly(results, done){
                if(String(Lampa.Storage.field('top_trackers_only')) !== 'true' || !results.length){
                    done(results)
                    return
                }

                var base = serverUrl()

                if(!base){
                    done(results)
                    return
                }

                var unknown = results.filter(function(el){
                    return !batchFound.hasOwnProperty(el.id)
                })

                results = results.filter(function(el){
                    return batchFound[el.id] !== false
                })

                if(!unknown.length){
                    done(results)
                    return
                }

                var payload = unknown.map(function(el){
                    return {
                        query: el.name || el.title || '',
                        orig:  el.original_name || el.original_title || '',
                        year:  parseInt(((el.first_air_date || el.release_date || '') + '').slice(0, 4), 10) || 0,
                        type:  el.name ? 'tv' : 'movie'
                    }
                })

                net.timeout(120000)

                net.silent(base + '/findbatch?items=' + encodeURIComponent(JSON.stringify(payload)) + filtersParams(), function(r){
                    if(r && r.found && r.found.length === unknown.length){
                        unknown.forEach(function(el, i){
                            batchFound[el.id] = r.found[i]
                        })

                        saveBatch()

                        done(results.filter(function(el){
                            return batchFound[el.id] !== false
                        }))
                    }
                    else done(results)
                }, function(){
                    done(results) // сервер фильтра недоступен — список как есть
                })
            }

            // плашки: прогресс сезона «2/8» (или S2 — номер сезона), ✓ —
            // просмотрено по истории Lampa или целиком по seasonvar
            trackCards(comp, {
                voiceOf: function(el){
                    if(!el.sv) return ''
                    if(el.sv.total) return el.sv.watched + '/' + el.sv.total
                    return el.sv.season ? 'S' + el.sv.season : ''
                },
                watchedOf: function(el){
                    if(el.sv && el.sv.total && el.sv.watched >= el.sv.total) return true

                    var w = watchedSet()

                    return w[(el.name ? 'tv' : 'movie') + ':' + el.id] === true
                }
            })
            hideWatched(comp)
            dedupeCards(comp)

            function loadItems(ok, fail){
                var base = serverUrl()

                if(!base) return fail()

                net.timeout(30000)

                if(tab.mode !== 'tracking'){
                    net.silent(base + '/seasonvar/home?mode=' + tab.mode, function(json){
                        ok((json && json.items) || [])
                    }, fail)

                    return
                }

                var goTrack = function(){
                    net.silent(base + '/seasonvar/tracking?sk=' + encodeURIComponent(svSk()), function(json){
                        if(!json || json.ok === false){
                            Lampa.Noty.show(T('sv_session_dead'), { style: 'error', time: 6000 })
                            return fail()
                        }

                        ok(((json.tabs && json.tabs.new) || []).concat((json.tabs && json.tabs.nonew) || []))
                    }, fail)
                }

                if(svSk()) goTrack()
                else svLogin(false, function(okL){
                    if(okL) goTrack()
                    else{
                        Lampa.Noty.show(T('sv_no_session'), { time: 6000 })
                        fail()
                    }
                })
            }

            comp.create = function(){
                var self = this

                var base = serverUrl()

                if(!base){
                    Lampa.Noty.show(T('need_server'), { time: 6000 })
                    Lampa.Settings.create('top')

                    this.activity.loader(false)
                    this.activity.toggle()

                    return
                }

                this.activity.loader(true)

                loadItems(function(items){
                    // матч-вход: имя + год (год добирает сервер страницей
                    // сезона), season=true — год с допуском сезона
                    var input = items.map(function(it){
                        return { ru: it.ru, orig: it.orig, year: it.year || 0, season: true, src: it }
                    })

                    mapLimit(input, 4, svMatchOne, function(matched){
                        var results = []
                        var seen = {}

                        for(var i = 0; i < matched.length; i++){
                            var el = matched[i]

                            if(!el) continue // нет постера TMDB — карточку не собрать

                            var key = el.media_type + ':' + el.id

                            if(seen[key]) continue
                            seen[key] = true

                            el.source = 'tmdb'
                            el.sv = input[i].src

                            svMapRemember(el)

                            results.push(el)
                        }

                        applyTrackersOnly(results, function(filtered){
                            svShown = filtered

                            if(!filtered.length) comp.empty()
                            else comp.build({ results: filtered, total_pages: 1 })
                        })
                    })
                }, function(a, b){
                    var why = ''

                    if(typeof a === 'object' && a) why = JSON.stringify(a).slice(0, 100)
                    else if(a) why = String(a).slice(0, 100)

                    Lampa.Noty.show(T('server_fail') + (why ? ': ' + why : ''), { style: 'error', time: 8000 })

                    comp.empty()
                })
            }

            comp.onRight = function(){
                filterSheet(function(){
                    var TABS = {}

                    SV_TABS.forEach(function(t){ TABS[t.mode] = t.title })

                    return [
                        {
                            title: T('variants') + ': ' + (TABS[field('top_seasonvar_tab')] || TABS.pop),
                            values: TABS,
                            key: 'top_seasonvar_tab'
                        },
                        { title: T('sv_mark_menu'), custom: svMarkMenu },
                        { title: T('settings_hide_watched') + ': ' + yesNo('top_hide_watched'), toggle: 'top_hide_watched' },
                        { title: '↻ ' + T('apply'), go: true }
                    ]
                }, function(){
                    pushSeasonvar()
                })
            }

            touchFilterChip(comp)

            return comp
        }

        function pushSeasonvar(){
            var tab = svTabSaved()

            Lampa.Storage.set('top_seasonvar_tab', tab)

            Lampa.Activity.push({
                url: '',
                title: T('menu_seasonvar'),
                component: 'top_seasonvar',
                page: 1,
                sv_tab: tab
            })
        }

        //---------- регистрация экранов

        if(!Lampa.Component.get('top_screen')) Lampa.Component.add('top_screen', TopScreen)
        if(!Lampa.Component.get('top_trackers')) Lampa.Component.add('top_trackers', TrackersScreen)
        if(!Lampa.Component.get('top_seasonvar')) Lampa.Component.add('top_seasonvar', SeasonvarScreen)

        //---------- меню

        var ico_top = '<svg viewBox="0 0 36 36" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
            '<line x1="7" y1="21" x2="7" y2="31"/><line x1="18" y1="9" x2="18" y2="31"/><line x1="29" y1="15" x2="29" y2="31"/>' +
            '</svg>'

        var ico_trackers = '<svg viewBox="0 0 36 36" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M8 8 v10 a10 10 0 0 0 20 0 v-10"/><line x1="8" y1="8" x2="8" y2="13"/><line x1="28" y1="8" x2="28" y2="13"/><line x1="13" y1="8" x2="13" y2="11"/><line x1="23" y1="8" x2="23" y2="11"/>' +
            '</svg>'

        Lampa.Menu.addButton(ico_top, T('menu_top'), function(){
            pushVariant(VARIANTS[lastVariantIndex()])
        })

        Lampa.Menu.addButton(ico_trackers, T('menu_trackers'), function(){
            Lampa.Activity.push({
                url: '',
                title: T('menu_trackers'),
                component: 'top_trackers',
                page: 1
            })
        })

        var ico_seasonvar = '<svg viewBox="0 0 36 36" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' +
            '<circle cx="18" cy="18" r="11"/><path d="M18 11 v7 l5 3"/>' +
            '</svg>'

        Lampa.Menu.addButton(ico_seasonvar, T('menu_seasonvar'), function(){
            pushSeasonvar()
        })



        //---------- «Топ» вместо главной

        // свежие бандлы глотают Activity.replace, сделанный сразу на
        // загрузке плагина — навигация готова сильно позже appready
        // (замер: replace срабатывает от ~12с после загрузки) — давим
        // секунду за секундой, пока экран главной действительно не сменится
        // на свежих бандлах (3.5+) плагин грузится РАНЬШЕ построения главной:
        // в момент первого тика active() пуста — прежний ранний return гасил
        // цикл на первом же тике, и «Топ вместо главной» не срабатывал вовсе
        // (замер по таймлайну: 0 вызовов replace за весь старт). Пустую
        // active() пережидаем, дальше как раньше: на главной — replace,
        // ушёл с неё (Топ встал, юзер навигировал) — стоп
        function topAsHome(attempt){
            if(String(Lampa.Storage.field('top_as_home')) !== 'true') return
            if(attempt >= 40) return

            var comp = (Lampa.Activity.active() || {}).component || ''

            if(!comp){
                setTimeout(function(){ topAsHome(attempt + 1) }, 1000)
                return
            }

            if(comp !== 'main') return

            var homeVariant = VARIANTS[lastVariantIndex()]

            try{
                Lampa.Activity.replace({
                    url: '',
                    title: 'Топ · TMDB',
                    component: 'top_screen',
                    page: 1,
                    top_variant: homeVariant.key || 'movie_week',
                    top_method: homeVariant.method,
                    top_params: variantParams(homeVariant)
                })
            }
            catch(e){}

            setTimeout(function(){ topAsHome(attempt + 1) }, 1000)
        }

        if(window.appready) topAsHome(0)
        else Lampa.Listener.follow('app', function(e){
            if(e.type === 'ready') topAsHome(0)
        })

        //---------- настройки

        Lampa.SettingsApi.addComponent({
            component: 'top',
            icon: ico_top,
            name: T('settings_name')
        })

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_server_url',
                type: 'input',
                values: 'string', // обязательный маркер для input в Lampa
                default: '',
                placeholder: 'https://top.0x3654.com'
            },
            field: {
                name: T('settings_server'),
                description: T('settings_server_desc')
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_as_home',
                type: 'trigger',
                default: false
            },
            field: {
                name: T('settings_as_home'),
                description: T('settings_as_home_desc')
            }
        })

        var VOICES = {
            any: 'Любая',
            'Дубляж': 'Дубляж',
            'Многоголосый': 'Многоголосый',
            'LostFilm': 'LostFilm',
            'Кубик в Кубе': 'Кубик в Кубе',
            'HDrezka Studio': 'HDrezka Studio',
            'Red Head Sound': 'Red Head Sound',
            'Jaskier': 'Jaskier',
            'NewStudio': 'NewStudio'
        }

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_min_quality',
                type: 'select',
                values: { any: 'Любое', '720': '720p и выше', '1080': '1080p и выше (вкл. 4K)', '2160': '4K' },
                default: 'any'
            },
            field: {
                name: T('settings_min_quality')
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_voice_1',
                type: 'select',
                values: VOICES,
                default: 'any'
            },
            field: {
                name: T('settings_voice_1')
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_voice_2',
                type: 'select',
                values: VOICES,
                default: 'any'
            },
            field: {
                name: T('settings_voice_2')
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_hide_watched',
                type: 'trigger',
                default: true // «не хочу видеть просмотренные» — базовое ожидание
            },
            field: {
                name: T('settings_hide_watched'),
                description: T('settings_hide_watched_desc')
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_trackers_only',
                type: 'trigger',
                default: true
            },
            field: {
                name: T('settings_trackers_only'),
                description: T('settings_trackers_only_desc')
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_hide_series',
                type: 'trigger',
                default: false // по умолчанию показываем всё
            },
            field: {
                name: T('settings_hide_series'),
                description: T('settings_hide_series_desc')
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_ru_titles',
                type: 'trigger',
                default: true
            },
            field: {
                name: T('settings_ru_titles'),
                description: T('settings_ru_titles_desc')
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_hide_anime',
                type: 'trigger',
                default: true // японская анимация скрыта из топа по умолчанию
            },
            field: {
                name: T('settings_hide_anime'),
                description: T('settings_hide_anime_desc')
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'top',
            param: {
                name: 'top_no_cam',
                type: 'trigger',
                default: true
            },
            field: {
                name: T('settings_no_cam'),
                description: T('settings_no_cam_desc')
            }
        })

        //---------- настройки: Seasonvar

        Lampa.SettingsApi.addComponent({
            component: 'seasonvar',
            icon: ico_seasonvar,
            name: T('sv_settings_name')
        })

        Lampa.SettingsApi.addParam({
            component: 'seasonvar',
            param: {
                name: 'seasonvar_login',
                type: 'input',
                values: 'string',
                default: ''
            },
            field: {
                name: T('sv_login'),
                description: T('sv_login_descr')
            }
        })

        // пароль живёт в закрытом ключе seasonvar_pw; параметр меню —
        // пустая пустышка: SettingsApi при открытии ввода подставляет
        // текущее значение ключа, посему реальный пароль в нём не живёт
        // (никогда не виден, «вью» нет вовсе). Непустой ввод — новый
        // пароль, пустой — не затирает; отображение — только заглушка
        var svPassRow = null

        function svMaskPass(){
            if(!svPassRow) return

            try{
                var filled = String(Lampa.Storage.field('seasonvar_pw') || '')

                svPassRow.find('.settings-param__value').eq(0).text(filled ? '••••••••' : '')
            }
            catch(e){}
        }

        Lampa.SettingsApi.addParam({
            component: 'seasonvar',
            param: {
                name: 'seasonvar_passw',
                type: 'input',
                values: 'string',
                default: '',
                placeholder: '••••'
            },
            field: {
                name: T('sv_passw'),
                description: T('sv_login_descr')
            },
            onRender: function(item){
                svPassRow = item
                svMaskPass()
            },
            onChange: function(v){
                if(v) Lampa.Storage.set('seasonvar_pw', v)

                Lampa.Storage.set('seasonvar_passw', '')
                svMaskPass()
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'seasonvar',
            param: {
                name: 'seasonvar_status',
                type: 'button'
            },
            field: {
                name: T('sv_status'),
                description: '—'
            },
            onRender: function(item){
                var txt = svSk() ? T('sv_ok') : T('sv_no_session')

                try{
                    item.find('.settings-param__descr').eq(0).text(txt)
                }
                catch(e){}
            },
            onChange: function(){
                svLogin(true, function(ok){
                    Lampa.Noty.show(ok ? T('sv_login_ok') : T('sv_login_fail'), { style: ok ? '' : 'error', time: 5000 })
                })
            }
        })

        Lampa.SettingsApi.addParam({
            component: 'seasonvar',
            param: {
                name: 'seasonvar_scrobble',
                type: 'trigger',
                default: true
            },
            field: {
                name: T('sv_scrobble'),
                description: T('sv_scrobble_descr')
            }
        })

        //---------- Seasonvar: слушатели скроббла

        Lampa.Player.listener.follow('start', svPlayerStart)
        Lampa.Listener.follow('state:changed', svTimelineChange)

        setInterval(function(){
            if(svSk() || svField('seasonvar_login').trim()) svFlush()
        }, 5 * 60 * 1000)

    }

    if(window.appready) init()
    else Lampa.Listener.follow('app', function(e){
        if(e.type === 'ready') init()
    })
})()
