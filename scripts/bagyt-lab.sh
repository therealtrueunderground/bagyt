#!/usr/bin/env bash
# bagyt-lab — one command to prepare and open BAĞYT Desktop.
#
#   bagyt-lab            check/install what is missing, rebuild only if sources changed, open Desktop
#   bagyt-lab --check    do everything except opening the window
#   bagyt-lab web|demo   same preparation, then the Web launcher (scripts/launch.mjs)
#   bagyt-lab together   one task for the whole room: phones on the same Wi-Fi, result on this screen
#   bagyt-lab --rebuild  force a fresh assets + binary build
#
# System packages are installed only with your confirmation (sudo pacman --needed).
# The Rust build itself stays inside apps/native/arch-build.sh (memory-limited scope).
set -euo pipefail

self=$(readlink -f "${BASH_SOURCE[0]}")
root=$(cd "$(dirname "$self")/.." && pwd)
cd "$root"
state=$root/.cache/bagyt-lab
mkdir -p "$state"

mode=desktop check=0 force=0
for arg in "$@"; do
  case $arg in
    --check) check=1 ;;
    --rebuild) force=1 ;;
    desktop|web|demo|unified|together) mode=$arg ;;
    -h|--help) sed -n '2,11p' "$self" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "bagyt-lab: неизвестный параметр «$arg». См. bagyt-lab --help" >&2; exit 64 ;;
  esac
done

say() { printf '\033[1;36m▸\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m✖\033[0m %s\n' "$*" >&2; exit 1; }

# 1. System tools and libraries -------------------------------------------------
missing=()
command -v node >/dev/null || missing+=(nodejs npm)
command -v npx >/dev/null || missing+=(npm)
command -v cargo >/dev/null || missing+=(rust)
command -v pkg-config >/dev/null || missing+=(pkgconf)
command -v cc >/dev/null || missing+=(base-devel)
if command -v pkg-config >/dev/null; then
  pkg-config --exists webkit2gtk-4.1 || missing+=(webkit2gtk-4.1)
  pkg-config --exists gtk+-3.0 || missing+=(gtk3)
  pkg-config --exists openssl || missing+=(openssl)
else
  missing+=(webkit2gtk-4.1 gtk3 openssl)
fi
if ((${#missing[@]})); then
  command -v pacman >/dev/null || die "Не хватает: ${missing[*]}. Установи их пакетным менеджером системы."
  say "Не хватает системных пакетов: ${missing[*]}"
  read -rp "Установить через sudo pacman -S --needed? [y/N] " yes
  [[ $yes == [yYдД]* ]] || die "Без них Desktop не собрать."
  sudo pacman -S --needed "${missing[@]}"
fi
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||a===22&&b>=18?0:1)' ||
  die "Нужен Node.js ≥ 22.18 (сейчас $(node -v))."

# 2. JavaScript dependencies (exact pnpm version from package.json) --------------
want=$(node -p 'require("./package.json").packageManager.split("@")[1]')
if command -v pnpm >/dev/null && [[ $(pnpm -v 2>/dev/null) == "$want" ]]; then pnpm=(pnpm)
else pnpm=(npx --yes "pnpm@$want"); fi
if [[ ! -f node_modules/.modules.yaml || pnpm-lock.yaml -nt node_modules/.modules.yaml ]]; then
  say "Устанавливаю JS-зависимости (pnpm $want)…"
  "${pnpm[@]}" install --frozen-lockfile
  touch node_modules/.modules.yaml
fi

# 3. Rust crates into the project cache used by the offline, frozen build ---------
if [[ ! -d .cache/cargo/registry || Cargo.lock -nt $state/cargo-fetch.stamp ]]; then
  say "Скачиваю Rust-зависимости в .cache/cargo…"
  CARGO_HOME=$root/.cache/cargo cargo fetch --locked
  touch "$state/cargo-fetch.stamp"
fi

# 3b. Bagyt AI key lives only in .env (gitignored). The value is never printed.
if [[ ! -f .env ]]; then
  printf '# Bagyt AI: вставь ключ OpenAI после знака =, без кавычек и пробелов.\n# Файл в .gitignore и в git не попадает.\nOPENAI_API_KEY=\n' > .env
  chmod 600 .env
fi
if grep -qE '^OPENAI_API_KEY=["'"'"']?sk-' .env; then say "Bagyt AI: ключ найден в .env."
else say "Bagyt AI: ключа нет — впиши OPENAI_API_KEY=sk-… в $root/.env (без ключа чат отвечает встроенными подсказками)."; fi

[[ $mode == desktop ]] || { ((check)) && { say "Готово (проверка без запуска)."; exit 0; }
  [[ $mode != together ]] || exec node scripts/together.mjs
  exec node scripts/launch.mjs "$mode"; }

# 4. Desktop build only when something changed since the last good build ----------
binary=$root/target/debug/bagyt-desktop
stamp=$state/desktop-built.stamp
changed() {
  [[ -x $binary && -f $stamp ]] || return 0
  [[ -n $(find apps packages scripts Cargo.toml Cargo.lock package.json pnpm-lock.yaml \
      \( -name node_modules -o -name dist -o -name target -o -name gen -o -name .cache \) -prune -o \
      -type f -newer "$stamp" -print -quit) ]]
}
if ((force)) || changed; then
  say "Собираю интерфейс…"
  NODE_ENV=production VITE_BAGYT_SYNTHETIC_ACCOUNTS=0 node node_modules/vite/bin/vite.js build apps/desktop
  say "Собираю приложение (с ограничением памяти; первый раз может занять долго)…"
  mkdir -p target
  for attempt in $(seq 1 30); do
    set +e; bash apps/native/arch-build.sh --build; rc=$?; set -e
    case $rc in
      0) break ;;
      124) say "Сборка продолжается (шаг $attempt)…" ;;             # guarded 180 s slice; progress is kept
      75) say "Память сейчас под нагрузкой — жду 20 с и пробую снова…"; sleep 20 ;;
      *) die "Сборка не удалась (код $rc)." ;;
    esac
    ((attempt < 30)) || die "Сборка не завершилась за 30 попыток."
  done
  touch "$stamp"
else
  say "Изменений нет — пересборка не нужна."
fi

sha=$(sha256sum "$binary" | cut -d' ' -f1)
if ((check)); then say "Готово: $binary (SHA-256 ${sha:0:12}…). Запуск: bagyt-lab"; exit 0; fi
say "Открываю BAĞYT…"
BAGYT_DESKTOP=$binary BAGYT_DESKTOP_SHA256=$sha exec node scripts/launch.mjs desktop
