#!/usr/bin/env bash
# Showcase images and PDF guides for Magento modules.
#
#   ./run.sh images <showcase> [--template <name>] [--only <id,id>] [--no-capture]
#   ./run.sh guide  <showcase> [--template <name>] [--images <template>] [--compact]
#   ./run.sh export <showcase> [--images <template>] [--dry-run]   images + README section in the module
#   ./run.sh preview <showcase> [--pages 1-4] [--dpi 60]
#   ./run.sh templates
#
# <showcase> is a folder name in showcases/ (or a path to a showcase.json). Output goes to output/<showcase>/.
# Dependencies live in SHOWCASE_HOME (default ~/.cache/module-showcase), outside this folder.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
[ -f "$here/local.env" ] && { set -a; . "$here/local.env"; set +a; }
export SHOWCASE_HOME="${SHOWCASE_HOME:-$HOME/.cache/module-showcase}"
export SHOWCASE_DIR="$here"

if ! command -v node >/dev/null && [ -f "$HOME/.nvm/nvm.sh" ]; then . "$HOME/.nvm/nvm.sh"; fi
command -v node >/dev/null || { echo "Node.js is missing (nvm install 24)." >&2; exit 2; }

mkdir -p "$SHOWCASE_HOME"
if ! cmp -s "$here/package.json" "$SHOWCASE_HOME/package.json" || [ ! -d "$SHOWCASE_HOME/node_modules/playwright" ]; then
    cp "$here/package.json" "$SHOWCASE_HOME/"
    (cd "$SHOWCASE_HOME" && npm install --no-audit --no-fund --loglevel=error)
fi
ls "$HOME/.cache/ms-playwright"/chromium_headless_shell-* >/dev/null 2>&1 || (cd "$SHOWCASE_HOME" && npx playwright install chromium)
export NODE_PATH="$SHOWCASE_HOME/node_modules"

command="${1:-}"; shift || true
case "$command" in
    images) exec node "$here/scripts/images.cjs" "$@" ;;
    guide) exec node "$here/scripts/guide.cjs" "$@" ;;
    export) exec node "$here/scripts/export.cjs" "$@" ;;
    preview) exec node "$here/scripts/preview.cjs" "$@" ;;
    templates) exec node "$here/scripts/templates.cjs" "$@" ;;
    *) sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
