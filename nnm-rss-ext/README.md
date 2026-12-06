# NNM RSS — расширение Safari для NNM-Club

Кнопка **«В NNM RSS»** в блоке торрента на странице раздачи NNM-Club
(nnmclub.to и зеркала) — под магнетом, рядом с «Скачать». Это подписка, а не
разовое скачивание: тема уходит в ленту «авто» [nnm-rss](https://github.com/0x3654/nnm-rss),
клиент (transmission-rss, NASctl) качает сам, репак или новая версия — новый
item в ленте.

Механика:

- **+ В NNM RSS** — подписка на тему (`POST /api/subs`, `kind=topic`, тумблер
  «авто»); первый клик открывает диалог входа: сервер, логин и пароль сервиса
  (не трекера);
- **✓ В NNM RSS** — тема уже в подписках (проверяется по `/api/me` при
  открытии страницы); ведёт на сервис;
- хранится только токен; при 401 (смена пароля ротирует токен) диалог
  открывается снова, запрос повторяется один раз;
- ссылка темы уходит канонической (`nnmclub.to/forum/viewtopic.php?t=…`) с
  любого зеркала — иначе сервис посчитает зеркало другим трекером;
- разовая раздача, добавленная из Lampa («Добавить в Plex»), узнаётся по
  info-hash — кнопка сразу показывает «✓»;
- настройки (сменить сервер или аккаунт) — ⌘/Shift-клик по кнопке;
- кнопка и диалог — в shadow DOM: трекер стилизует `a`, `input`, `button`
  глобально.

Селекторы сверены по живому снимку страницы раздачи (гость, 06.12.2026):
`table.btTbl` — блок торрента, `a[href^="magnet:"]` — ячейка с «Скачать» и
магнетом. После редизайна NNM сверить с новым снимком (фикстура — в
`../dev/fixtures/`, e2e — `../dev/e2e-nnm-rss.js`).

## Файлы

- `manifest.json` — MV3, content-script для `viewtopic.php` NNM-Club и зеркал;
  разрешение только `storage`
- `content.js` — кнопка, диалог, подписка
- `gen_icon.py` — генератор иконок (stdlib, без Pillow)
- `build.sh` — сборка Xcode-проекта и установка
- Xcode-проект: `../nnm-rss-ext-xcode/NNM RSS/` (bundle id `com.0x3654.nnmrss`)

Запросы — `fetch` из контент-скрипта: сервис отдаёт CORS `*` на `/api/*`,
поэтому ни фоновой страницы, ни host-разрешений не нужно; свой инстанс
nnm-rss работает без пересборки.

## Иконки

```bash
docker run --rm --user "$(id -u):$(id -g)" -e PYTHONDONTWRITEBYTECODE=1 \
  -v "$PWD":/src -w /src python:3.12-alpine python gen_icon.py
```

## Сборка и установка (macOS)

Нужны Xcode и сертификат Apple Development (Xcode → Settings → Accounts →
Manage Certificates…).

```bash
./build.sh --install
```

Скрипт сам берёт первый сертификат «Apple Development» и его команду
(`security find-identity -v -p codesigning`); переопределить —
`SIGN_IDENTITY=… DEVELOPMENT_TEAM=… ./build.sh --install`.

`--install` кладёт `NNM RSS.app` в `~/Applications` и запускает его —
расширение регистрируется в системе
(`pluginkit -m -p com.apple.Safari.web-extension`). Дальше один раз в Safari:

1. Safari → Настройки (⌘,) → **Расширения** → поставить галочку **NNM RSS**.
2. Разрешить доступ к `nnmclub.to`.
3. Обновить вкладку с раздачей — под магнетом появится кнопка.

Без `--install` приложение остаётся в
`../nnm-rss-ext-xcode/NNM RSS/build/Build/Products/Debug/`.

Исходники правятся здесь: Xcode-проект ссылается на файлы этой папки,
синхронизировать ничего не нужно — пересборка подхватывает.

## Проект

Проект создан `xcrun safari-web-extension-converter` один раз (Xcode 27,
формат `project.xcproj`):

```bash
xcrun safari-web-extension-converter nnm-rss-ext --project-location nnm-rss-ext-xcode \
  --app-name "NNM RSS" --bundle-identifier com.0x3654.nnmrss \
  --swift --macos-only --no-open --no-prompt
```

Заново запускать не нужно. Если генерировать — две грабли (унаследованы от
SD Wide):

1. bundle id приложения портится в `com.0x3654.NNM-RSS` (≠ префиксу appex
   `com.0x3654.nnmrss.Extension` → ValidateEmbeddedBinary fail) — править в
   проекте;
2. `REGISTER_APP_GROUPS = YES` тянет entitlement app-group, который личная
   команда не провиженит («No Mac Development certificate found») — ставить NO.
   Команда в `DEVELOPMENT_TEAM` — OU сертификата, не скобки в его имени.

## Chrome, Edge, Firefox

Тот же `manifest.json` грузится как распакованное расширение без сборки:
`chrome://extensions` → «Режим разработчика» → «Загрузить распакованное
расширение» → папка `nnm-rss-ext`; в Firefox — `about:debugging` → «Загрузить
временное дополнение» → `manifest.json`.
