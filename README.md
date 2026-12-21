<div align="center">

# 🔌 Lampa Plugins

**Плагины для [Lampa](https://lampa.mx) и свой бэкенд: топы трекеров, Plex-синк, база отметок**

[![License: MIT](https://img.shields.io/badge/License-MIT-0x3654.svg)](LICENSE) [![Pages](https://img.shields.io/badge/install-GitHub%20Pages-222222.svg)](https://0x3654.github.io/lampa-plugins/) [![tracker-top](https://img.shields.io/badge/ghcr-tracker--top-2496ED.svg)](https://github.com/0x3654/lampa-plugins/pkgs/container/tracker-top) [![marks](https://img.shields.io/badge/ghcr-marks-2496ED.svg)](https://github.com/0x3654/lampa-plugins/pkgs/container/marks) [![Go](https://img.shields.io/badge/Go-1.27-00ADD8.svg)](https://go.dev)

[Установка](#-установка) · [Top](#-top--адекватный-топ-вместо-ленты) · [Torrent Send](#-torrent-send--отправка-в-торрент-клиент) · [NNM RSS](#-nnm-rss--расширение-для-сайта-nnm-club) · [Plex Sync](#-plex-sync--статус-просмотра) · [marks](#-marks--база-отметок) · [t.js](#-tjs--бутстрап) · [tracker-top](#-tracker-top--сервер-топов) · [Планы](#-планы) · [Разработка](#-разработка) · [English](#english)

<img src="docs/header.webp" width="700" alt="Lampa Plugins comic">

</div>



## 📦 Установка

В Lampa: Настройки → Расширения → «+», вставить URL (на каждом устройстве
отдельно; PWA на iPhone — отдельно от вкладки Safari):

| Плагин | URL |
|---|---|
| Top | `https://0x3654.github.io/lampa-plugins/top.js` |
| Torrent Send | `https://0x3654.github.io/lampa-plugins/transmission-send.js` |
| Plex Sync | `https://0x3654.github.io/lampa-plugins/plex-sync.js` |
| всё сразу | `https://0x3654.github.io/t.js` (бутстрап, см. ниже) |

## 🏆 Top — «адекватный топ» вместо ленты

Три пункта в главном меню — основной плагин.

### Топ · TMDB

**Популярное и лучшее по TMDB** — по три смысла на фильмы и сериалы:
**тренды недели**, **лучшее по рейтингу**, **новинки 2025+**. Переключение
варианта — кнопка **вправо**. Карточки и пагинация нативные, запросы идут
через API Lampa (учитывается прокси TMDB из настроек).

### Топ · трекеры

**Топ раздач NNMClub/RUTOR** (только видео-категории) с постерами и
метаданными TMDB. Клик — обычная страница фильма в Lampa; **раздачи одного
фильма схлопываются в одну позицию** — качество и озвучку выбираешь дальше
в парсере. Сортировка (вправо): **по сидам сейчас** или **«классика»** —
завершённость за всё время (NNM `o=6`). Несматчившееся с TMDB (софт, игры,
сборники) не показывается.

Лист фильтров (вправо) повторяет штатный фильтр торрентов: **качество,
озвучки, тумблеры**.

### Seasonvar

**Зеркало [seasonvar.ru](https://seasonvar.ru) + статусы просмотра аккаунта.**
Четыре варианта (кнопка вправо): **Топ**, **Новинки**, **Обновления** — блоки
главной сайта — и **Отслеживаемые** — закладки аккаунта («на чём остановились»)
с плашками прогресса `2/8` и ✓ за целиком просмотренные сезоны. Карточки
нативные: айтем seasonvar матчится с TMDB, клик открывает обычную страницу
сериала — поиск раздач дальше штатный парсер Lampa.

Статусы пишутся в обе стороны:

- **авто-скроббл** — серия, досмотренная в Lampa на ≥90%, отмечается на
  seasonvar.ru (мапа tmdb→seasonvar запоминается при просмотре топа);
- **вручную** — лист фильтров (вправо) → «Отметка просмотра…»: серия N,
  сезон целиком, «хочу смотреть», снять отметку.

Учётка — в Настройки → Seasonvar (e-mail + пароль): сервер единожды логинится
и возвращает устройству куку сессии `svid1` (живёт ~30 дней, обновляется
кнопкой «Сессия»). Креды на сервере не хранятся; у сайта нет CORS, поэтому
всё ходит через tracker-top `/seasonvar/*` тем же origin.

### Настройки

Настройки → Топ:

| Параметр | Что делает |
|---|---|
| Адрес сервера топа | URL tracker-top (рабочий — `https://top.0x3654.com`) |
| «Топ» вместо главной | при запуске открывается последний вариант «Топа» вместо ленты |
| Мин. качество (трекеры) | Любое / 720p+ / 1080p+ / 2160p+ |
| Озвучка 1 / Озвучка 2 (трекеры) | какие плашки озвучки показывать (напр. Дубляж + Многоголосый) |
| Скрывать просмотренные | исключать просмотренное по истории Lampa, на сервере |
| Только с раздачами | в «Топе · TMDB» показывать только фильмы, у которых на трекерах есть раздача под наши фильтры |
| Скрыть сериалы | «Топ · трекеры»: только фильмы |
| Только на русском | скрывать раздачи/карточки совсем без русских букв в названии |
| Скрыть аниме | «Топ · трекеры»: японские аниме прочь, мультики остаются (вкл по умолчанию) |
| Скрывать CAM/TS | камрипы и «звук с TS» вычищаются ДО дедупа: фильм только с такими раздачами исчезает целиком, с нормальной — остаётся с ней (вкл по умолчанию) |

Настройки → Seasonvar: **Логин/Пароль** (e-mail аккаунта seasonvar.ru),
**Сессия · войти/обновить** (статус и перелогин), **Скроббл в Seasonvar**
(тумблер, вкл по умолчанию).

## 📤 Torrent Send — отправка в торрент-клиент

Два способа отправить раздачу из меню долгого нажатия (работает с любым
трекером — магнет парсера уходит как есть):

| Пункт | Когда показывается | Что делает |
|---|---|---|
| **Скопировать магнет** | есть магнет | магнет в буфер обмена |
| **Открыть магнет** | есть магнет | `window.location = magnet:` → системный обработчик схемы |
| **Добавить в Plex** (всегда последним) | есть магнет | раздача → личная лента «авто» [nnm-rss](https://github.com/0x3654/nnm-rss) → transmission-rss качает в библиотеку Plex; повторное добавление — «Уже в ленте» |

Бывший плагин nnm-auto.js влит в Torrent Send и удалён; если он остался в
расширениях со старых установок — удалите его.

> [!NOTE]
> Transmission 4.1.3 убрал CORS-заголовки из RPC, поэтому браузер/PWA не могут
> обращаться к нему напрямую — Torrent Send идёт через системные обработчики
> `magnet:` и нативные клиенты, а не через `fetch`.

> [!TIP]
> Системного UI для схем на macOS нет — обработчик переключается записью в
> LaunchServices (TRG для примера, bundle id `com.transgui`):

```bash
defaults write com.apple.LaunchServices/com.apple.launchservices.secure LSHandlers \
  -array-add '<dict><key>LSHandlerURLScheme</key><string>magnet</string>\
<key>LSHandlerRoleAll</key><string>com.transgui</string></dict>'
killall lsd
```

Проверить: `open 'magnet:?xt=urn:btih:0000000000000000000000000000000000000000'`.
Bundle id любого приложения: `osascript -e 'id of app "Имя"'`.

### «Добавить в Plex» — доступы

Настройки → NNM RSS (nnm.0x3654.com):

| Параметр | Что делает |
|---|---|
| Адрес сервера | URL сервиса nnm-rss (предзаполнен `https://nnm.0x3654.com`) |
| Логин / Пароль | аккаунт на сервисе (регистрация на его главной); пароль лежит в localStorage устройства и в настройках скрыт точками |
| Проверить вход | кнопка: логинится текущим логином/паролем, статус прямо в строке (✓ зелёным / ✗ красным) |

Авторизация: JSON-логин → токен (кэшируется на пару сервер+логин), далее
`Authorization: Bearer`; при 401 (смена пароля ротирует токен) — перелогин и
один повтор.

## 📡 NNM RSS — расширение для сайта NNM-Club

Отдельное расширение браузера ([nnm-rss-ext/](nnm-rss-ext/)) для
[nnmclub.to](https://nnmclub.to) и зеркал: в блоке торрента, под магнетом —
**«В NNM RSS»**. Это подписка, а не разовое скачивание: тема уходит в ленту
«авто» [nnm-rss](https://github.com/0x3654/nnm-rss), клиент (transmission-rss,
NASctl) качает сам, а репак или новая версия раздачи — новый item в ленте.

| Кнопка | Что делает |
|---|---|
| **+ В NNM RSS** | подписка на тему (`POST /api/subs`); первый клик открывает диалог входа — сервер, логин и пароль сервиса, не трекера |
| **✓ В NNM RSS** | тема уже в подписках (проверяется по `/api/me` при открытии страницы); ведёт на сервис |

- Хранится только токен, пароль — нет. При 401 (смена пароля ротирует токен)
  диалог открывается снова, запрос повторяется один раз.
- Настройки (сменить сервер или аккаунт) — ⌘/Shift-клик по кнопке.
- Ссылка на тему уходит канонической (`nnmclub.to/forum/viewtopic.php?t=…`) с
  любого зеркала — иначе сервис посчитает зеркало другим трекером.
- Разовая раздача, добавленная из Lampa («Добавить в Plex»), узнаётся по
  info-hash — кнопка сразу показывает «✓».
- Кнопка и диалог живут в shadow DOM: глобальные стили трекера их не трогают.
- Запросы — `fetch` из контент-скрипта (CORS сервиса открыт): ни фоновой
  страницы, ни host-разрешений — в манифесте только `storage`.

Safari — тем же путём, что расширение SD Wide для Jira: MV3-исходники +
Xcode-проект ([nnm-rss-ext-xcode/](nnm-rss-ext-xcode/)), сборка в `NNM RSS.app`
подписью Apple Development:

```bash
cd nnm-rss-ext && ./build.sh --install
```

Приложение кладётся в `~/Applications` и регистрирует расширение; дальше
Safari → Настройки → Расширения → **NNM RSS** → разрешить `nnmclub.to`.
Chrome, Edge и Firefox грузят ту же папку `nnm-rss-ext` как распакованное
расширение. Подробности — в [nnm-rss-ext/README.md](nnm-rss-ext/README.md).

## 🎬 Plex Sync — статус просмотра

Двусторонний статус просмотра с аккаунтом Plex (Настройки → Plex).
Привязка — кодом plex.tv/link (или ручным X-Plex-Token); сервер аккаунта
определяется сам, ручной LAN-адрес — опционально. До привязки аккаунта
ничего не отправляется.

| Направление | Что происходит |
|---|---|
| Lampa → Plex | досмотрели (≥ 90%) — scrobble на сервере; частичный просмотр — позиция; сняли отметку — unscrobble; ручное «Просмотрено» в карточке — scrobble/unscrobble без плеера (фильм, эпизод, сериал целиком — по индексу библиотеки) |
| Plex → Lampa | «Синхронизировать» переносит просмотренное и позиции в таймлайн Lampa (прогресс на карточках), «Историю просмотров» и отметки «Просмотрено» (скрытие лент читает отметки и не зависит от истории; заодно плагин поднимает сам лимит истории лампы со 100 до 5000) |

Матчинг точный, по TMDB-гуидам (`tmdb://id` — их несут агенты Plex
Movie/Series). Локальная отметка новее входящей не затирается (LWW). С
включённым «Sync Watch State» у аккаунта отметка на одном сервере сама
разъедется по остальным. Адрес сервера по умолчанию — тоннель на ru2 по
https (`https://ru2.0x3654.com/plex`; чистый http с https-страницы браузер
режет как mixed content); очистите поле — плагин возьмёт адрес
из списка серверов аккаунта.

Импорт пишет отметки и локально (обходя «облачную» ветку бандла, где при
аккаунт-синке списки не растут вовсе), и событием в облако — иначе сверка
затирает их своей копией. При включённом аккаунт-синке CUB отметки из Plex
долгое время жили только в таймлайне — теперь и «История», и «Просмотрено»
на месте, а открытый экран топов пересобирается по завершению импорта.

## 🗄 marks — база отметок

Одно стабильное хранилище всех отметок: ручные статусы карточки
(«Смотрю / Просмотрено / Запланировано / Продолжение / Брошено»),
«История», закладки. Локальный кеш расходник, облако CUB оказалось
ненадёжным («Просмотрено» не хранит вообще, историю капит 500, сверка
затирает локальные списки) — поэтому отметки живут в **нашем маленьком
сервисе**, а устройства только зеркалят его.

| Механика | Что происходит |
|---|---|
| pull | при старте + вотчдог каждые 5 минут: недостающие отметки вливаются, снятые (tombstone) убираются, съеденное сверкой восстанавливается |
| push | каждая отметка — ручная, из Plex-импорта, от плеера — уезжает дебаунс-пачкой с карточкой и временем |
| sync-up | при старте локальные отметки, которых нет в базе, доталкиваются сами — база наполняется с первого запуска любого устройства, серверного засева нет |
| LWW | запись с бóльшим временем побеждает; снятие отметки — tombstone, разъезжается тоже |
| на аккаунт | база у каждого своя: ключ — **аккаунт Plex** (uuid/id из `/user`, одинаков на всех устройствах аккаунта — токен не годится, он на каждую привязку свой), плагин дописывает его к адресу из t.js → `/m/<secret>/<ключ>/`; без привязанного Plex синк выключен. До 21.12.2026 стор был один на всех — для публичного bootstrap это смешивало отметки всех, кто его грузит; при переходе история и статусы на устройствах аккаунта **один раз пересобираются из Plex** (закладки и лайки в Plex нет — их не трогаем) |

Хранилище — JSON-файл на аккаунт с атомарной заменой (SQL на личные объёмы
не окупается), доступ по секретному пути + ключу, CORS для браузерного
клиента.
Сборка и тесты в CI → `ghcr.io/0x3654/marks`; публичный инстанс —
`https://marks.0x3654.com`.

> [!NOTE]
> Чистое устройство или снесённый кеш — **всё возвращается первым
> стартом**: boot-pull вольёт базу, sync-up дотолкает остаток.

## 🚀 t.js — бутстрап

Один короткий URL для чистой установки Lampa: ставит плагины выше (плюс
tmdb-proxy), на чистой установке применяет кураторский блок настроек, а при
повышении версии — только адреса и флаги (серверы, парсер, TorrServer, marks):
выбор человека (фильтры Топа, интерфейс, тумблер ЛГБТ) переживает повышение
версии. Выбирает ссылку TorrServer пробой, включает торренты сам (без etor),
мигрирует старые URL плагинов после переименования репозитория и самолечит
глюк детекции платформы Apple TV. Основной парсер — свой JacRed
(`jacred.0x3654.com`, таймаут 30 с), запасной — публичный jac.red.
Источник правды — это репо; копия в user-site (`0x3654.github.io/t.js`) —
зеркало, синхронизировать при каждой правке CONFIG.

## 🖥 tracker-top — сервер топов

Go-сервис экранов «Топ · трекеры» и серверной сборки TMDB-топов: один
статический бинарник в scratch-образе (~11 МБ). Источники: NNMClub
(`tracker.php?o=10`, видео-поддерево категорий парсится со страницы) и rutor
(топы по разделам). Философия: **фильмы для просмотра, а не лента раздач** —
раздачи одного фильма схлопываются в одну позицию.

```
GET /top?src=both|nnm|rut&cat=video|all&pages=1..3&minq=720|1080|2160&audio=all|dub|no_ts
GET /feed?...   серверная сборка TMDB-топов с фильтрами и exclude просмотренного
GET /seasonvar/...  прокси seasonvar.ru: login/home/tracking/serial/search/mark
GET /healthz
```

Кэш в памяти (TTL 600 с), CORS `*`, зеркала — env `NNM_BASE` / `RUTOR_BASE`.
CI собирает multi-arch образ `ghcr.io/0x3654/tracker-top` (deps → test →
build → scratch; сломанный парсер валит сборку; non-root, healthcheck).
Публичный инстанс: `https://top.0x3654.com`.

## 🗺 Планы

- [x] **Синк с seasonvar.ru** — топ Seasonvar в Лампе (блоки главной +
  «Отслеживаемые»), чтение и запись отметок, авто-скроббл досмотренных
  серий (ветка `seasonvar`)
- [ ] **Топы по рейтингу** — вариант NNM с сортировкой по рейтингу (`o=5`)
  рядом с топами по сидам/дате
- [ ] **Фильтры типов релизов** — разрез фильтров в родном меню торрентов
  лампы (на уровень выше нашего Torrent Send): camrip / TS / WEBRIP и
  подобные типы релизов, рядом с существующими фильтрами качества/озвучки
- [ ] **Быстрый сброс фильтров** — одной кнопкой возвращать состояние
  фильтров по умолчанию
- [ ] **Прокси-ротор NNM** — ротация трёх VPS на случай IP-банов
- [ ] Живая проверка исходящего scrobble в Plex (досмотреть ≥ 90 % в
  лампе → отметка на сервере Plex)

Сделано из крупного:

- [x] База отметок marks («одна база»: сервер + клиент + бутстрап)
- [x] Встроенный TorrServer на Apple TV по http
- [x] Срезы cub на клоне (реклама / аналитика / цензура / Shots / tsarea)
- [x] Свободные статусы карточки (премиум-гейт CUB снят)
- [x] Синк Plex↔Lampa (двусторонний, LWW)
- [x] Вырезана реклама и раздел «Синхронизация» CUB из UI клона

## 🛠 Разработка

Разработка и тестирование — локально, против локальной лампы; `main` — прод
(Pages отдаёт плагины устройствам, CI собирает образы tracker-top и marks).

Тесты — в контейнерах (хост не пачкаем):

```bash
docker run --rm -v "$PWD":/src -w /src node:24-alpine node smoke-top.js
docker run --rm -v "$PWD":/src -w /src node:24-alpine node smoke-test.js
docker run --rm -v "$PWD":/src -w /src node:24-alpine node smoke-t.js
docker run --rm -v "$PWD"/tracker-top:/src -w /src golang:1.27-alpine go test ./...
# расширение NNM RSS (кнопка на сайте трекера): снимок страницы + стаб API, Chromium и WebKit
docker run --rm -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.49.0-jammy node dev/e2e-nnm-rss.js
```

### Локальный контур

Два контейнера на маке; остальные устройства в LAN видят его по Bonjour-имени
мака (`scutil --get LocalHostName` → `<имя-мака>.local`). Конфиг nginx с
same-origin-прокси `/topapi` — в репо: [dev/nginx.conf](dev/nginx.conf).

```bash
# tracker-top под тестом (:8355)
docker build -t tracker-top:dev tracker-top
docker run -d --name trackertop-dev -p 8355:8355 \
    -v trackertop-dev-cache:/data tracker-top:dev

# локальная лампа (:8098): официальный вебрут + конфиг nginx, один раз:
git clone --depth 1 https://github.com/yumata/lampa ~/code/lampa
rm -rf ~/code/lampa/.git   # вебрут расходный

docker run -d --name lampa-dev -p 8098:80 \
  -v "$HOME/code/lampa":/usr/share/nginx/html:ro \
  -v "$PWD/dev/nginx.conf":/etc/nginx/conf.d/default.conf:ro \
  nginx:1.27-alpine

# синхронизация правок плагинов в вебрут (после каждой правки; одиночные
# bind-mount файлов цепляют старый inode и отдавали бы устаревший код):
cp top.js transmission-send.js t.js plex-sync.js ~/code/lampa/
```

Опционально: вывод исходящего трафика tracker-top (Jackett-прокси, трекеры,
TMDB) через свой VPS — IP мака при интенсивной отладке быстро набирает
рейт-лимиты. Достаточно чистого SSH-SOCKS-туннеля — HTTP-стек Go понимает
socks5-прокси из окружения. Туннель эпемерный: поднял на сессию отладки —
опусти после; без него дев-контейнер теряет внешние запросы (пулы живут
на дисковом кэше):

```bash
ssh -fN -D 127.0.0.1:1080 <vps>     # любой VPS с ssh-доступом
docker run -d --name trackertop-dev -p 8355:8355 -v trackertop-dev-cache:/data \
    -e HTTP_PROXY=socks5://host.docker.internal:1080 \
    -e HTTPS_PROXY=socks5://host.docker.internal:1080 \
    -e NO_PROXY=localhost,127.0.0.1 \
    tracker-top:dev
```

Однократно после клона вшить в `~/code/lampa/index.html` дев-хук (перед
скриптом с `var lampa_url`) — он помечает бутстрап дев-режимом и грузит
локальный `/t.js`:

```html
<script>
    window.TJS_DEV = true
    ;(function waitLampa(n){
        if(window.appready || window.Lampa || n > 400){
            var s = document.createElement('script')
            // бустер: даже кэшированная страница возьмёт свежий t.js
            s.src = '/t.js?v=' + Math.floor((new Date()).getTime() / 6e4)
            document.head.appendChild(s)
        } else setTimeout(function(){ waitLampa(n + 1) }, 50)
    })(0)
</script>
```

Дальше открываешь страницу — бутстрап делает всё сам:

- **Браузер мака**: `http://localhost:8098` — t.js ставит плагины с того же
  origin, адрес сервера Топа — same-origin прокси `/topapi` (в dev
  прописывается на каждом старте), одна перезагрузка. Руками настраивать
  ничего не надо.
- **Apple TV**: нативная лампа → «Подмена адреса» →
  `http://<имя-мака>.local:8098` — оба адреса выводятся из адреса страницы,
  так что с любого устройства одно и то же (`localhost` на TV — это сам TV).
- **http — принципиально**: https-страница лампы не может грузить http-плагины
  и ходить в http-API (mixed content), поэтому локальный бэкенд тестируется
  только через локально открытую лампу. На http-странице хелпер лампы
  `protocol()` дефолтит в `https` (storage `protocol` пуст) и шлёт
  TLS-хендшейки в http-nginx — дев-бутстрап форсит `protocol=http` на
  каждом старте.
- Лампа грузит плагины на старте — после правки плагина перезапустить
  приложение (или перезагрузить страницу).

Заметки:

- Headless-e2e: `mcr.microsoft.com/playwright:v1.49.0-jammy` (тег именно
  с `.0`), модуль playwright ставить в `/work` контейнера, скрипты монтировать
  в `/work`; контейнер ходит на мак как `host.docker.internal:8098`.
- `dev/e2e-nnm-rss.js` — content-скрипт расширения `nnm-rss-ext` на живом
  снимке страницы раздачи (`dev/fixtures/nnm-viewtopic.html`, windows-1251)
  со стабом API и фейком API расширения (`browser.*` и `chrome.*`), движки
  Chromium и WebKit: первый вход, 401, «уже в подписках», обрыв сети, страницы
  без торрента. Живой прогон — настоящая страница NNM + свой инстанс nnm-rss
  (перед http-инстансом поднимается https-фасад): `--live <тема> --server
  <база> --login … --password … [--register]`.
- Топ-URL NNM обязан быть с префиксом `/forum/`:
  `nnmclub.to/forum/tracker.php?o=10` (200; без `/forum/` — 404).

Деплой: пуш в `main` → Pages публикует плагины, CI собирает образ; публичный
инстанс обновляется из registry.

Точки расширения (сверены по исходникам Lampa 3.3.3): хуки
`Lampa.Listener('torrent'/'torrent_file', onlong)` добавляют пункты в
`e.menu`; экраны — `Lampa.InteractionCategory` (приём плагина collections) +
`Lampa.Api.sources.tmdb.get`; меню `Lampa.Menu.addButton`, настройки
`Lampa.SettingsApi`.

> [!IMPORTANT]
> Неофициальный хобби-проект, никакого отношения к Lampa, NNM Club и rutor
> не имеет. Парсинг трекеров опирается на гостевые страницы и может ломаться
> при редизайнах.

## Лицензия

MIT © [0x3654](https://github.com/0x3654)

# English

</div>

## 📦 Install

In Lampa: Settings → Extensions → «+», paste a URL (per device; on iPhone the
PWA is separate from the Safari tab):

| Plugin | URL |
|---|---|
| Top | `https://0x3654.github.io/lampa-plugins/top.js` |
| Torrent Send | `https://0x3654.github.io/lampa-plugins/transmission-send.js` |
| Plex Sync | `https://0x3654.github.io/lampa-plugins/plex-sync.js` |
| everything at once | `https://0x3654.github.io/t.js` (bootstrap, see below) |

## 🏆 Top

Two menu items instead of the default feed — this is the main plugin.

### Top · TMDB

TMDB popularity screens for movies and series — three flavours each:
weekly trending (what's hot now), best rated (all-time classics) and
new releases of 2025+ (six variants; the day/window tops were dropped —
they overlapped the weekly trending by 78–100% and the premiere windows
held 8–15 films). Switch the variant with the **right** button on the
screen. Cards and pagination are native, requests go through the Lampa
API (your TMDB proxy setting applies), so screens open instantly.

### Top · trackers

Release tops of NNM Club + rutor (video categories only), enriched with TMDB
posters and metadata. A click opens the native film page — quality and voice
are picked later in the Lampa parser, so releases of the same film collapse
into a single position. Sorting (right button): by seeders **now** or
**all-time classics** (NNM `o=6`, rutor doesn't take part in that mode).
Releases that don't match TMDB (software, games, packs) are not shown.

The filter sheet (right button) mirrors the native torrent-filter UI:
quality, up to two voices, toggles, «Show».

### Seasonvar

A mirror of [seasonvar.ru](https://seasonvar.ru) plus the account's watching
statuses. Four variants (right button): **Top**, **New**, **Updates** — the
site's main-page blocks — and **Tracked** — the account's bookmarks
(«where you left off») with `2/8` progress plates and a ✓ for fully watched
seasons. Cards are native: a seasonvar item is matched to TMDB, a click opens
the regular series page — release search continues in the stock Lampa parser.

Statuses flow both ways:

- **auto-scrobble** — an episode finished in Lampa at ≥90% gets marked on
  seasonvar.ru (the tmdb→seasonvar map is remembered while you browse the top);
- **manually** — filter sheet (right button) → «Watching mark…»: episode N,
  whole season, «want to see», remove the mark.

Credentials live in Settings → Seasonvar (e-mail + password): the server logs
in once and hands the device the `svid1` session cookie (~30 days, refreshed
by the «Session» button). Credentials are not stored server-side; the site
has no CORS, so everything goes through tracker-top `/seasonvar/*`,
same origin.

### Settings

Settings → Top:

| Setting | What it does |
|---|---|
| Top server address | tracker-top URL (a working one: `https://top.0x3654.com`) |
| Top as home screen | open the last used Top variant on start instead of the feed |
| Min quality (trackers) | Any / 720p+ / 1080p+ / 2160p+ |
| Voice 1 / Voice 2 (trackers) | voice plates to show (e.g. Dub + Multi) |
| Hide watched | exclude watched by Lampa history, server-side |
| With releases only | in Top · TMDB show only films that have a tracker release under our filters |
| Hide series | Top · trackers: movies only |
| Russian titles only | hide releases/cards with no cyrillic in the title |
| Hide anime | Top · trackers: no Japanese anime, cartoons stay (on by default) |
| Hide CAM/TS | camrips and TS sound are cut before dedup: a film with only such releases disappears entirely, one with a proper release stays (on by default) |

Settings → Seasonvar: **Login/Password** (seasonvar.ru account e-mail),
**Session · sign in / refresh** (status and re-login), **Scrobble to
Seasonvar** (toggle, on by default).

## 📤 Torrent Send

Two ways to send a release from the long-press menu (any tracker — the parser
magnet goes as-is):

| Menu item | When shown | What it does |
|---|---|---|
| **Copy magnet** | magnet present | magnet to clipboard |
| **Open magnet** | magnet present | `window.location = magnet:` → the system handler (a torrent client or a helper app) |
| **Add to Plex** (always last) | magnet present | pushes the release into the personal «auto» feed of [nnm-rss](https://github.com/0x3654/nnm-rss), from which transmission-rss downloads it into the Plex library; duplicate releases answer «already in the feed» |

The former nnm-auto.js plugin is merged into Torrent Send and gone; remove
it from the extension list if it was ever installed.

> [!NOTE]
> Transmission 4.1.3 removed CORS headers from its RPC, so browser/PWA
> clients cannot talk to it directly. That is why Torrent Send routes through
> system `magnet:` handlers and native clients instead of `fetch`.

macOS has no UI for URL schemes; the handler is switched via LaunchServices
(TRG here as an example, bundle id `com.transgui`):

```bash
defaults write com.apple.LaunchServices/com.apple.launchservices.secure LSHandlers \
  -array-add '<dict><key>LSHandlerURLScheme</key><string>magnet</string>\
<key>LSHandlerRoleAll</key><string>com.transgui</string></dict>'
killall lsd
```

Check: `open 'magnet:?xt=urn:btih:0000000000000000000000000000000000000000'`.
Bundle id of any app: `osascript -e 'id of app "Name"'`.

### Add to Plex — credentials

Settings → NNM RSS (nnm.0x3654.com):

| Setting | What it does |
|---|---|
| Server address | nnm-rss URL (prefilled `https://nnm.0x3654.com`) |
| Login / Password | an account on the service (register on its front page); the password stays in device localStorage and is masked with dots |
| Check login | button: logs in with the current credentials, status right in the row (✓ green / ✗ red) |

Authorization: JSON login → token (cached per server+login), then
`Authorization: Bearer`; on 401 (a password change rotates the token) it
re-logins and retries once.

## 📡 NNM RSS — extension for the NNM-Club site

A standalone browser extension ([nnm-rss-ext/](nnm-rss-ext/)) for
[nnmclub.to](https://nnmclub.to) and its mirrors: inside the torrent block,
under the magnet — **«В NNM RSS»**. It is a subscription, not a one-off
download: the topic goes into the «auto» feed of
[nnm-rss](https://github.com/0x3654/nnm-rss), the client (transmission-rss,
NASctl) downloads it on its own, and a repack or a new version of the release
shows up as a new feed item.

| Button | What it does |
|---|---|
| **+ В NNM RSS** | subscribes to the topic (`POST /api/subs`); the first click opens a login dialog — server, login and password of the service, not of the tracker |
| **✓ В NNM RSS** | the topic is already subscribed (checked against `/api/me` when the page opens); links to the service |

- Only the token is stored, never the password. On 401 (a password change
  rotates the token) the dialog opens again and the request is retried once.
- Settings (switch the server or the account) — ⌘/Shift-click on the button.
- The topic link is sent canonical (`nnmclub.to/forum/viewtopic.php?t=…`)
  from any mirror — otherwise the service treats the mirror as another tracker.
- A one-off release pushed from Lampa («Add to Plex») is recognised by its
  info-hash — the button shows «✓» right away.
- The button and the dialog live in shadow DOM: the tracker's global styles
  do not reach them.
- Requests are `fetch` calls from the content script (the service has open
  CORS): no background page, no host permissions — the manifest asks only
  for `storage`.

Safari — the same route as the SD Wide extension for Jira: MV3 sources plus
an Xcode project ([nnm-rss-ext-xcode/](nnm-rss-ext-xcode/)), built into
`NNM RSS.app` with an Apple Development signature:

```bash
cd nnm-rss-ext && ./build.sh --install
```

The app lands in `~/Applications` and registers the extension; then Safari →
Settings → Extensions → **NNM RSS** → allow on `nnmclub.to`. Chrome, Edge and
Firefox load the same `nnm-rss-ext` folder as an unpacked extension. Details —
[nnm-rss-ext/README.md](nnm-rss-ext/README.md) (Russian).

## 🎬 Plex Sync

Two-way watch status with a Plex account (Settings → Plex). Linking is a
plex.tv/link code (or a manual X-Plex-Token); the account's server is
detected automatically, a manual LAN address is optional. Nothing is sent
until an account is linked.

| Direction | What happens |
|---|---|
| Lampa → Plex | finished (≥ 90%) — scrobble on the server; partial — playback position; unmarked — unscrobble; a manual «viewed» on a card — scrobble/unscrobble without the player (movie, episode, a whole show — via the library index) |
| Plex → Lampa | «Sync now» pulls watched items and positions into the Lampa timeline (progress on cards), «Viewing history» and the «Viewed» marks (hiding feeds reads the marks and doesn't depend on history; the plugin also lifts lampa's own history cap of 100 to 5000) |

Matching is exact, by TMDB guids (`tmdb://id` — the Plex Movie/Series
agents carry them). A local mark newer than the incoming one is never
overwritten (LWW). With «Sync Watch State» enabled on the account, a mark
on one server propagates to the others by itself. The server address
defaults to the ru2 tunnel over https (`https://ru2.0x3654.com/plex`;
plain http would be blocked as mixed content from an https page) — clear
the field to let the account's own server list pick the address.

The import writes marks both locally (working around the bundle's
account-sync branch where the lists never grow) and as the cloud event —
otherwise the reconcile wipes them with its own copy. With the CUB
account sync on, imported marks used to survive only in the timeline;
now «History» and «Viewed» land too, and an open Top screen rebuilds
once the import finishes.

## 🗄 marks

The single stable store for every watch mark — manual card statuses
(watching / viewed / planned / continuing / dropped), history, bookmarks.
The local cache is expendable and the CUB cloud proved unreliable (it does
not store «Viewed» at all, caps history at 500 and its reconcile wipes
local lists), so the marks live in **our own tiny service** and every
device just mirrors it.

| Mechanics | What happens |
|---|---|
| pull | on boot + a 5-minute watchdog: missing marks merge in, unmarked (tombstones) drop out, whatever a reconcile ate comes back |
| push | every mark — manual toggles, Plex imports, the player — leaves in a debounced batch with the card and a timestamp |
| sync-up | on boot, local marks missing from the base backfill it — the base fills itself from the first start of any device, no server-side seeding |
| LWW | the newer timestamp wins; unmarking is a tombstone and travels too |
| per account | everyone gets their own store keyed by the **Plex account** (`uuid`/`id` from `/user`, the same on every device of that account — the token will not do, it is issued per linking); the plugin appends it to the address from t.js → `/m/<secret>/<key>/`; without a linked Plex the sync is off. Until 2026-12-21 the store was shared by everyone — with a public bootstrap that mixed the marks of all its users; on the switch, history and statuses on the account's devices are **rebuilt from Plex once** (bookmarks and likes do not exist in Plex — left alone) |

The store is a per-account JSON file with atomic renames (SQL does not
pay off at personal scale), reached over a secret URL path plus the
account key, CORS-open for the browser client. Build and tests in CI → `ghcr.io/0x3654/marks`; the
public instance serves `https://marks.0x3654.com`. A fresh device or a
wiped cache recovers everything on first start.

## 🚀 t.js bootstrap

One short URL for a fresh Lampa install: adds the plugins above (plus the
tmdb-proxy), applies a curated settings block on a fresh install and, on a
version bump, only the addresses and flags (servers, parser, TorrServer,
marks) — the owner's own choices (Top filters, interface, the LGBT toggle)
survive a bump. Picks the TorrServer link by probing (embedded on Apple TV,
the Mac's own TorrServer on desktops, the public ru2 server elsewhere),
unlocks the torrent features natively (no etor cub plugin), migrates old
plugin URLs after the repository rename and self-heals the Apple TV platform
detection glitch. The primary parser is our own JacRed
(`jacred.0x3654.com`, 30 s timeout), the public jac.red is the fallback.
This repo is the source of truth; the copy in the user-site repo
(`0x3654.github.io/t.js`) mirrors it — sync it on every CONFIG change.

On the clone itself the settings UI carries no foreign sync: the
«Синхронизация» (CUB account) section and the head profile button are
removed, and the card statuses are unlocked from the CUB premium gate —
every status flows into the marks base instead.

## 🖥 tracker-top

The Go service behind «Top · trackers» and the server-side TMDB screens: one
static binary in a scratch image (~11 MB). Sources: NNM Club
(`tracker.php?o=10`, the video category subtree parsed from the page) and
rutor (per-category tops). Philosophy: **films for browsing, not a release
feed** — releases of the same film collapse into one position.

```
GET /top?src=both|nnm|rut&cat=video|all&pages=1..3&minq=720|1080|2160&audio=all|dub|no_ts
GET /feed?...   server-side TMDB-top assembly with filters and watched-exclude
GET /healthz
```

In-memory cache (TTL 600 s), CORS `*`, mirror override via `NNM_BASE` /
`RUTOR_BASE`. CI builds a multi-arch image: `ghcr.io/0x3654/tracker-top`
(deps → test → build → scratch; a broken parser fails the build; non-root,
healthcheck). A public instance serves `https://top.0x3654.com`.

## 🗺 Roadmap

- **Rating tops** — an NNM variant sorted by rating (`o=5`) next to the
  seeds/date tops
- **Torrent release-kind filters** — a filter slice in Lampa's own
  torrent menu (one level above our Torrent Send): camrip / TS / WEBRIP
  and similar release kinds, next to the existing quality/voice filters
- **Quick reset-to-defaults** — a fast way to restore the default filter
  state in that menu
- **NNM proxy rotor** — rotating the three user VPSes against IP bans
- Live check of the outgoing Plex scrobble (watch ≥ 90 % in Lampa → the
  mark lands on the Plex server)

Done highlights: the seasonvar.ru sync (a Seasonvar top with read/write
watching marks and auto-scrobble, branch `seasonvar`), the marks single store,
the Apple TV embedded TorrServer
over http, the cub cuts on the clone (ads/analytics/censorship/Shots),
unlocked card statuses, the Plex↔Lampa sync.

## 🛠 Development

Everything is developed and tested locally against a local Lampa; `main`
is production (Pages serves the plugins, CI builds the tracker-top and
marks images).

Tests run in containers (host stays clean):

```bash
docker run --rm -v "$PWD":/src -w /src node:24-alpine node smoke-top.js
docker run --rm -v "$PWD":/src -w /src node:24-alpine node smoke-test.js
docker run --rm -v "$PWD":/src -w /src node:24-alpine node smoke-t.js
docker run --rm -v "$PWD"/tracker-top:/src -w /src golang:1.27-alpine go test ./...
# NNM RSS extension (button on the tracker site): page snapshot + API stub, Chromium and WebKit
docker run --rm -v "$PWD":/work -w /work mcr.microsoft.com/playwright:v1.49.0-jammy node dev/e2e-nnm-rss.js
```

### Local loop

Two containers on the Mac; other devices on the LAN reach it by the Mac's
Bonjour name (`scutil --get LocalHostName` → `<mac-name>.local`). The nginx
config with the same-origin `/topapi` proxy is in the repo —
[dev/nginx.conf](dev/nginx.conf).

```bash
# tracker-top under test (:8355)
docker build -t tracker-top:dev tracker-top
docker run -d --name trackertop-dev -p 8355:8355 \
    -v trackertop-dev-cache:/data tracker-top:dev

# local Lampa (:8098): official webroot + nginx conf, once:
git clone --depth 1 https://github.com/yumata/lampa ~/code/lampa
rm -rf ~/code/lampa/.git   # disposable static webroot

docker run -d --name lampa-dev -p 8098:80 \
  -v "$HOME/code/lampa":/usr/share/nginx/html:ro \
  -v "$PWD/dev/nginx.conf":/etc/nginx/conf.d/default.conf:ro \
  nginx:1.27-alpine

# sync plugin edits into the webroot (after every edit; single-file bind
# mounts would pin the old inode and serve stale code):
cp top.js transmission-send.js t.js plex-sync.js ~/code/lampa/
```

Optional: route the tracker-top container's outbound traffic (Jackett
proxy, trackers, TMDB) through a VPS — the Mac's IP collects rate limits
fast during heavy debugging. A plain SSH SOCKS tunnel is enough; Go's
HTTP stack honours a socks5 proxy from the environment. The tunnel is
ephemeral: raise it for a debugging session and drop it after — with
it down the dev container loses external fetches (pools hold on the
disk cache):

```bash
ssh -fN -D 127.0.0.1:1080 <vps>     # any VPS you can ssh to
docker run -d --name trackertop-dev -p 8355:8355 -v trackertop-dev-cache:/data \
    -e HTTP_PROXY=socks5://host.docker.internal:1080 \
    -e HTTPS_PROXY=socks5://host.docker.internal:1080 \
    -e NO_PROXY=localhost,127.0.0.1 \
    tracker-top:dev
```

One-time, after cloning the webroot, inject the dev hook into
`~/code/lampa/index.html` (before the `var lampa_url` script) — it flags
the bootstrap for dev and loads the local `/t.js`:

```html
<script>
    window.TJS_DEV = true
    ;(function waitLampa(n){
        if(window.appready || window.Lampa || n > 400){
            var s = document.createElement('script')
            // bust: even a cached page always fetches a fresh t.js
            s.src = '/t.js?v=' + Math.floor((new Date()).getTime() / 6e4)
            document.head.appendChild(s)
        } else setTimeout(function(){ waitLampa(n + 1) }, 50)
    })(0)
</script>
```

Open the page and the bootstrap does the rest:

- **Mac browser**: open `http://localhost:8098` — t.js installs the plugins
  from the same origin and points the Top server at the same-origin
  `/topapi` proxy automatically (dev sets it on every boot), then reloads
  once. Nothing to configure by hand.
- **Apple TV**: native Lampa → «Подмена адреса» →
  `http://<mac-name>.local:8098` — both addresses are derived from the page
  address, so the same setup works from any device (`localhost` on the TV
  is the TV itself).
- Plain **http is deliberate**: an https Lampa page cannot load http plugins
  or call a http API (mixed content), so a local Lampa is the only way to
  test a local backend. On an http page Lampa's `protocol()` helper defaults
  to `https` (empty `protocol` storage) and fires TLS handshakes into the
  http nginx — the dev bootstrap forces `protocol=http` on every boot.
- Lampa loads plugins at startup — after editing a plugin, restart the
  app (or reload the page).

Notes:

- Headless e2e: `mcr.microsoft.com/playwright:v1.49.0-jammy` (the tag with
  `.0`), the playwright module installed into `/work` of the container,
  scripts mounted at `/work`; the container reaches the Mac as
  `host.docker.internal:8098`.
- `dev/e2e-nnm-rss.js` runs the `nnm-rss-ext` extension's content script
  against a live snapshot of a release page
  (`dev/fixtures/nnm-viewtopic.html`, windows-1251) with an API stub and a
  fake extension API (`browser.*` and `chrome.*`), in Chromium and WebKit:
  first login, 401, «already subscribed», network drop, pages without a
  torrent block. Live mode — the real NNM page plus your own nnm-rss instance
  (an https facade is raised in front of an http instance):
  `--live <topic> --server <base> --login … --password … [--register]`.
- The NNM top URL must carry the `/forum/` prefix:
  `nnmclub.to/forum/tracker.php?o=10` (200; without `/forum/` — 404).

Deploy: push to `main` → Pages publishes the plugins, CI builds the image;
the public instance updates from the registry.

Extension points (verified against the Lampa 3.3.3 sources): hooks
`Lampa.Listener('torrent'/'torrent_file', onlong)` push menu items into
`e.menu`; screens use `Lampa.InteractionCategory` (the collections-plugin
reception) + `Lampa.Api.sources.tmdb.get`; menus `Lampa.Menu.addButton`,
settings `Lampa.SettingsApi`.

> [!IMPORTANT]
> Unofficial hobby project, no affiliation with Lampa, NNM Club or rutor.
> Tracker parsing follows guest-accessible pages and may break on redesigns.

