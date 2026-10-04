#!/bin/sh
# Renders every variant × state of index.html to shots/*.png at a true 390×844 phone viewport.
cd "$(dirname "$0")"
SHELL_BIN="$(find "$HOME/Library/Caches/ms-playwright" -name chrome-headless-shell -type f | sort | tail -1)"
mkdir -p shots
shoot() {
  "$SHELL_BIN" --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
    --window-size=390,844 --virtual-time-budget=5000 \
    --screenshot="shots/$1.png" "file://$PWD/index.html?$2&shot=1" >/dev/null 2>&1
}
for v in B C D E F; do
  for s in awake sleep feed; do
    shoot "$v-$s" "variant=$v&state=$s" &
  done
done
shoot "B-sheet" "variant=B&state=awake&sheet=1" &
wait
ls shots
