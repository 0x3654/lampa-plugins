#!/bin/bash
# Сборка Safari-расширения NNM RSS (macOS, Xcode).
#   ./build.sh            собрать → ../nnm-rss-ext-xcode/NNM RSS/build/Build/Products/Debug/NNM RSS.app
#   ./build.sh --install  собрать, положить в ~/Applications и запустить (регистрирует расширение)
# Проект ссылается на файлы этой папки — синхронизировать ничего не нужно.
set -euo pipefail

NAME="NNM RSS"
cd "$(dirname "$0")/../nnm-rss-ext-xcode/$NAME"

# первый сертификат Apple Development и его команда (OU сертификата, не скобки в имени)
CERT=$(security find-identity -v -p codesigning | grep -o '"Apple Development: [^"]*"' | head -1 | tr -d '"')
IDENTITY="${SIGN_IDENTITY:-$CERT}"
[ -n "$IDENTITY" ] || { echo "нет сертификата Apple Development — см. security find-identity -v -p codesigning" >&2; exit 1; }
TEAM="${DEVELOPMENT_TEAM:-$(security find-certificate -c "$IDENTITY" -p | openssl x509 -noout -subject | sed -n 's/.*OU=\([A-Za-z0-9]*\).*/\1/p')}"
[ -n "$TEAM" ] || { echo "не удалось определить DEVELOPMENT_TEAM — задайте переменной" >&2; exit 1; }

xcodebuild -quiet -project "$NAME.xcodeproj" -scheme "$NAME" -configuration Debug \
  -derivedDataPath build CODE_SIGN_STYLE=Manual \
  CODE_SIGN_IDENTITY="$IDENTITY" DEVELOPMENT_TEAM="$TEAM" \
  PROVISIONING_PROFILE_SPECIFIER="" REGISTER_APP_GROUPS=NO build

APP="build/Build/Products/Debug/$NAME.app"

if [ "${1:-}" = "--install" ]; then
  BUILD_APP="$(pwd)/$APP"
  mkdir -p "$HOME/Applications"
  rm -rf "$HOME/Applications/$NAME.app"
  cp -R "$APP" "$HOME/Applications/"
  rm -rf build
  open "$HOME/Applications/$NAME.app"
  # иначе Safari показывает расширение дважды: xcodebuild регистрирует продукт
  # сборки в LaunchServices, установленная копия — вторая. Регистрация приходит
  # с задержкой, поэтому снимаем её в конце (для уже удалённого пути это работает)
  LSREG=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
  sleep 3
  "$LSREG" -u "$BUILD_APP" >/dev/null 2>&1 || true
  "$LSREG" -u "$BUILD_APP/Contents/PlugIns/$NAME Extension.appex" >/dev/null 2>&1 || true
  echo "установлено: ~/Applications/$NAME.app — включите в Safari → Настройки → Расширения"
else
  echo "собрано: $(pwd)/$APP"
fi
