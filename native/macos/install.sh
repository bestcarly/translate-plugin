#!/bin/sh
set -eu

usage() {
    echo "Usage: sh native/macos/install.sh <extension-id> [browser|user-data-dir]" >&2
    echo "       sh native/macos/install.sh --uninstall [browser|user-data-dir]" >&2
    echo "Browsers: chrome (default), chromium, edge, brave, vivaldi, opera, arc, sunbrowser (AdsPower)." >&2
    echo "For any other Chromium browser, pass its user data directory:" >&2
    echo "the parent folder of the Profile Path shown at chrome://version." >&2
    exit 1
}

[ "$(uname -s)" = Darwin ] || { echo "This helper requires macOS 13 or later." >&2; exit 1; }
[ "$#" -ge 1 ] && [ "$#" -le 2 ] || usage
action=$1
browser=${2:-chrome}
support="$HOME/Library/Application Support"
data_dir=
case "$browser" in
    */*)
        [ -d "$browser" ] || { echo "User data directory not found: $browser" >&2; exit 1; }
        data_dir=$(CDPATH='' cd -- "$browser" && pwd)
        browser="custom-$(printf %s "$data_dir" | cksum | cut -d' ' -f1)"
        ;;
    chrome) data_dir="$support/Google/Chrome" ;;
    chromium) data_dir="$support/Chromium" ;;
    edge) data_dir="$support/Microsoft Edge" ;;
    brave) data_dir="$support/BraveSoftware/Brave-Browser" ;;
    vivaldi) data_dir="$support/Vivaldi" ;;
    opera) data_dir="$support/com.operasoftware.Opera" ;;
    arc) data_dir="$support/Arc/User Data" ;;
    sunbrowser|adspower) browser=sunbrowser ;;
    *) usage ;;
esac

# SunBrowser keeps one user data directory per AdsPower profile, and Chromium
# only looks for native hosts inside the active user data directory.
data_dirs() {
    if [ -n "$data_dir" ]; then
        printf '%s\n' "$data_dir"
        return
    fi
    for dir in "$support"/adspower*/cwd*/source/cache/*/; do
        [ -d "$dir" ] && printf '%s\n' "${dir%/}"
    done
    return 0
}

app="$support/Translate-AI/native/$browser"
name=org.translate_ai.ocr
binary="$app/translate-ai-ocr"

if [ "$action" = --uninstall ]; then
    data_dirs | while IFS= read -r dir; do
        rm -f "$dir/NativeMessagingHosts/$name.json"
    done
    rm -f "$binary"
    rmdir "$app" 2>/dev/null || true
    echo "Removed Translate-AI OCR for $browser."
    exit 0
fi

case "$action" in *[!a-p]*|'') usage ;; esac
[ "${#action}" -eq 32 ] || usage
[ -n "$(data_dirs)" ] || {
    echo "No SunBrowser profiles found. Open the profile once in AdsPower and run this again," >&2
    echo "or pass the profile's user data directory instead of a browser name." >&2
    exit 1
}
major=$(sw_vers -productVersion | cut -d. -f1)
[ "$major" -ge 13 ] || { echo "This helper requires macOS 13 or later." >&2; exit 1; }
compiler=$(xcrun --find swiftc 2>/dev/null) || {
    echo "Swift compiler not found. Install Apple's Command Line Tools with xcode-select --install." >&2
    exit 1
}
source_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)

mkdir -p "$app"
tmp_binary=$(mktemp "$app/.ocr.XXXXXXXX")
tmp_manifest=$(mktemp "$app/.ocr.XXXXXXXX")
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
data_dirs | while IFS= read -r dir; do
    mkdir -p "$dir/NativeMessagingHosts"
    cp -f "$tmp_manifest" "$dir/NativeMessagingHosts/.$name.json"
    mv -f "$dir/NativeMessagingHosts/.$name.json" "$dir/NativeMessagingHosts/$name.json"
    echo "Registered the helper in $dir"
done
echo "Installed Translate-AI OCR for $browser. Check the helper status in extension settings."
if [ "$browser" = sunbrowser ]; then
    echo "Restart open SunBrowser profiles, and run this again after creating a new AdsPower profile."
fi
