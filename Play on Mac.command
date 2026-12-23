#!/bin/bash
# Double-click to play Shaftermath. Starts the game's local server and opens the game in your browser.
# The server runs on Node.js. If this Mac has none, a copy is put in the .runtime folder here, and nothing else on the Mac changes.
VERSION=v24.24.0
if [ "$(uname -m)" = arm64 ]; then
  ARCH=arm64 HASH=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
else
  ARCH=x64 HASH=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272
fi

cd "$(dirname "$0")" || exit 1
clear
stop() { echo; echo "$1"; echo; echo "Press Return to close."; read -r; exit 1; }
works() { ("$1" -e 'process.exit(parseInt(process.versions.node) < 18 ? 1 : 0)'; exit $?) >/dev/null 2>&1; }
install() {
  local name="node-$VERSION-darwin-$ARCH" file=.runtime/node.tar.gz
  echo "Setting up Shaftermath. This happens once and takes a minute or two."
  echo "It needs Node.js, which is free. Downloading it from nodejs.org into this folder (about 50 MB)."
  echo
  mkdir -p .runtime && curl -fL --retry 2 --progress-bar -o "$file" "https://nodejs.org/dist/$VERSION/$name.tar.gz" \
    || stop "The download did not work. Check your internet connection, then double-click this file again."
  if ! echo "$HASH  $file" | shasum -a 256 -c - >/dev/null 2>&1; then
    rm -f "$file"; stop "The download was damaged, so it was not used. Double-click this file to try again."
  fi
  tar -xzf "$file" -C .runtime --strip-components=2 "$name/bin/node" && rm -f "$file"
  works .runtime/node || stop "Node.js does not run on this Mac. It needs macOS 13.5 or newer."
  clear
}

for NODE in node /usr/local/bin/node /opt/homebrew/bin/node .runtime/node; do works "$NODE" && break; NODE=; done
if [ -z "$NODE" ]; then install; NODE=.runtime/node; fi
"$NODE" tools/serve.mjs --open || stop "The game's server has stopped."
