#!/bin/sh
set -eu

usage() {
    echo "Usage: sh native/macos/install.sh <extension-id> [chrome|chromium|edge|brave]" >&2
    echo "       sh native/macos/install.sh --uninstall [chrome|chromium|edge|brave]" >&2
    exit 1
}

[ "$(uname -s)" = Darwin ] || { echo "This helper requires macOS 13 or later." >&2; exit 1; }
[ "$#" -ge 1 ] && [ "$#" -le 2 ] || usage
action=$1
browser=${2:-chrome}
case "$browser" in
    chrome) browser_path="Google/Chrome" ;;
    chromium) browser_path="Chromium" ;;
    edge) browser_path="Microsoft Edge" ;;
    brave) browser_path="BraveSoftware/Brave-Browser" ;;
    *) usage ;;
esac

support="$HOME/Library/Application Support"
app="$support/Translate-AI/native/$browser"
hosts="$support/$browser_path/NativeMessagingHosts"
name=org.translate_ai.ocr
binary="$app/translate-ai-ocr"
manifest="$hosts/$name.json"

if [ "$action" = --uninstall ]; then
    rm -f "$manifest" "$binary"
    rmdir "$app" 2>/dev/null || true
    echo "Removed Translate-AI OCR for $browser."
    exit 0
fi

case "$action" in *[!a-p]*|'') usage ;; esac
[ "${#action}" -eq 32 ] || usage
major=$(sw_vers -productVersion | cut -d. -f1)
[ "$major" -ge 13 ] || { echo "This helper requires macOS 13 or later." >&2; exit 1; }
compiler=$(xcrun --find swiftc 2>/dev/null) || {
    echo "Swift compiler not found. Install Apple's Command Line Tools with xcode-select --install." >&2
    exit 1
}
source_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)

mkdir -p "$app" "$hosts"
tmp_binary=$(mktemp "$app/.ocr.XXXXXXXX")
tmp_manifest=$(mktemp "$hosts/.ocr.XXXXXXXX")
trap 'rm -f "$tmp_binary" "$tmp_manifest"' EXIT
trap 'exit 1' HUP INT TERM
"$compiler" -O -sdk "$(xcrun --show-sdk-path)" -target "$(uname -m)-apple-macosx13.0" "$source_dir/ocr.swift" -o "$tmp_binary"
chmod 700 "$tmp_binary"
/usr/bin/plutil -create xml1 "$tmp_manifest"
/usr/bin/plutil -insert name -string "$name" "$tmp_manifest"
/usr/bin/plutil -insert description -string "Translate-AI local image OCR" "$tmp_manifest"
/usr/bin/plutil -insert path -string "$binary" "$tmp_manifest"
/usr/bin/plutil -insert type -string stdio "$tmp_manifest"
/usr/bin/plutil -insert allowed_origins -json "[\"chrome-extension://$action/\"]" "$tmp_manifest"
/usr/bin/plutil -convert json "$tmp_manifest"
mv -f "$tmp_binary" "$binary"
mv -f "$tmp_manifest" "$manifest"
echo "Installed Translate-AI OCR for $browser. Check the helper status in extension settings."
