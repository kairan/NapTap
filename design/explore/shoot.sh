#!/bin/sh
# Renders every variant × state of index.html to shots/*.png at a true 390×844 phone viewport.
# Needs Playwright's chrome-headless-shell (not the Next.js app).
# Override: CHROME_HEADLESS_SHELL=/path/to/chrome-headless-shell
cd "$(dirname "$0")"

if [ -n "$CHROME_HEADLESS_SHELL" ]; then
  SHELL_BIN="$CHROME_HEADLESS_SHELL"
else
  SHELL_BIN="$(
    find \
      ${PLAYWRIGHT_BROWSERS_PATH:+"$PLAYWRIGHT_BROWSERS_PATH"} \
      "$HOME/Library/Caches/ms-playwright" \
      "$HOME/.cache/ms-playwright" \
      -name chrome-headless-shell -type f 2>/dev/null | sort | tail -1
  )"
fi

if [ -z "$SHELL_BIN" ] || [ ! -f "$SHELL_BIN" ]; then
  echo "chrome-headless-shell not found." >&2
  echo "Install Playwright Chromium, or set CHROME_HEADLESS_SHELL to the binary." >&2
  echo "Usual caches: ~/Library/Caches/ms-playwright (macOS), ~/.cache/ms-playwright (Linux)." >&2
  exit 1
fi

mkdir -p shots
shoot() {
  "$SHELL_BIN" --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
    --window-size=390,844 --virtual-time-budget=5000 \
    --screenshot="shots/$1.png" "file://$PWD/index.html?$2&shot=1"
}
for v in B C D E F; do
  for s in awake sleep feed; do
    shoot "$v-$s" "variant=$v&state=$s" &
  done
done
shoot "B-sheet" "variant=B&state=awake&sheet=1" &
wait
ls shots
