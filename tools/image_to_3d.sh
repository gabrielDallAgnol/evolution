#!/bin/bash
# Turn a character's front and back drawings into an untextured 3D shape with Hunyuan3D-2mv
# (the public tencent/Hunyuan3D-2mv Space; shape only, which needs no account).
#
#   tools/image_to_3d.sh <name> [seed] [octree resolution] [views]
#   tools/image_to_3d.sh --key      save a Hugging Face key, for more free runs a day (asks for it)
#   tools/image_to_3d.sh --check    say whether the saved key works; uses up no run
#   STEPS=30 tools/image_to_3d.sh ...   more steps than Turbo's 5 (the page's Standard mode is 30): slower, finer
#
# The key is kept in ~/.config/spire/hf_key, outside the project, readable by you alone. It is sent
# to Hugging Face and to the Space below, so give it no permissions. With no key it runs as a guest.
#
# Reads  evolution-3d/raw/<name>_front.png, _back.png (and _left.png when views includes "left")
# Writes evolution-3d/raw/<name>_shape_white.glb
set -euo pipefail
KEY_FILE="$HOME/.config/spire/hf_key"
HEADERS="$(mktemp)"
trap 'rm -f "$HEADERS"' EXIT
# (From a file, so that the key is never in a command that other programs can see.)
if [ -s "$KEY_FILE" ]; then
  printf 'Authorization: Bearer %s\nx-hf-authorization: Bearer %s\n' "$(cat "$KEY_FILE")" "$(cat "$KEY_FILE")" > "$HEADERS"
fi
check_key() {
  [ -s "$KEY_FILE" ] || { echo "No key is saved: it runs as a guest."; return 1; }
  local code
  code=$(curl -sS -m 30 -o /dev/null -w '%{http_code}' -H @"$HEADERS" https://huggingface.co/api/whoami-v2)
  if [ "$code" = 200 ]; then echo "The key works."; else echo "Hugging Face does not accept the key (answer $code). Make a new one and run --key again."; return 1; fi
}
case "${1:-}" in
  --key)
    printf 'Paste the key (it starts with hf_ and will not be shown), then press Enter: '
    IFS= read -rs KEY; echo
    KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"
    case "$KEY" in hf_?*) ;; *) echo "That is not a Hugging Face key: it should start with hf_. Nothing was saved."; exit 1;; esac
    mkdir -p "$(dirname "$KEY_FILE")"
    (umask 077; printf '%s' "$KEY" > "$KEY_FILE"); chmod 600 "$KEY_FILE"
    printf 'Authorization: Bearer %s\n' "$KEY" > "$HEADERS"
    echo "Saved."; check_key; exit;;
  --check) check_key; exit;;
esac
NAME="$1"; SEED="${2:-1234}"; OCTREE="${3:-256}"; VIEWS="${4:-front back}"
HOST="https://tencent-hunyuan3d-2mv.hf.space"
RAW="$(cd "$(dirname "$0")/.." && pwd)/${EVOLUTION_3D_DIR:-evolution-3d}/raw"

upload() {
  curl -sS -m 120 -H @"$HEADERS" -F "files=@$1" "$HOST/upload" | python3 -c 'import json,sys; print(json.load(sys.stdin)[0])'
}
file_json() {
  if [[ " $VIEWS " == *" $1 "* ]]; then
    printf '{"path":"%s","meta":{"_type":"gradio.FileData"}}' "$(upload "$RAW/${NAME}_$1.png")"
  else
    printf 'null'
  fi
}
FRONT=$(file_json front); BACK=$(file_json back); LEFT=$(file_json left); RIGHT=$(file_json right)
# caption, image, front, back, left, right, steps, guidance, seed, octree, remove background, chunks, random seed
BODY="{\"data\":[null,null,$FRONT,$BACK,$LEFT,$RIGHT,${STEPS:-5},5.0,$SEED,$OCTREE,true,8000,false]}"
EVENT=$(curl -sS -m 60 -H @"$HEADERS" -H 'Content-Type: application/json' -d "$BODY" "$HOST/call/shape_generation" | python3 -c 'import json,sys; print(json.load(sys.stdin)["event_id"])')
echo "queued as $EVENT" >&2
RESULT=$(curl -sS -N -m 600 -H @"$HEADERS" "$HOST/call/shape_generation/$EVENT")
echo "$RESULT" | tail -c 1500 >&2
URL=$(echo "$RESULT" | python3 -c '
import json, sys
lines = sys.stdin.read().splitlines()
for i, line in enumerate(lines):
    if line.startswith("event: complete"):
        data = json.loads(lines[i + 1][len("data: "):])
        f = data[0]
        f = f.get("value", f)
        print(f["path"])
        break
else:
    sys.exit("the service did not finish. With \"event: error\" and no reason, it is most likely the limit of free runs "
             "for the day (seen 14 December 2026, after 3 shapes in a day). It resets 24 hours after the first use: wait, do not retry.")
')
URL="$HOST/file=$URL"
curl -sS -m 300 -H @"$HEADERS" -o "$RAW/${NAME}_shape_white.glb" "$URL"
ls -la "$RAW/${NAME}_shape_white.glb" >&2
