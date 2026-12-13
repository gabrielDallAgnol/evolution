#!/bin/bash
# Turn a character's front and back drawings into an untextured 3D shape with Hunyuan3D-2mv
# (the public tencent/Hunyuan3D-2mv Space; shape only, which needs no account).
#
#   tools/image_to_3d.sh <name> [seed] [octree resolution] [views]
#
# Reads  evolution-3d/raw/<name>_front.png, _back.png (and _left.png when views includes "left")
# Writes evolution-3d/raw/<name>_shape_white.glb
set -euo pipefail
NAME="$1"; SEED="${2:-1234}"; OCTREE="${3:-256}"; VIEWS="${4:-front back}"
HOST="https://tencent-hunyuan3d-2mv.hf.space"
RAW="$(cd "$(dirname "$0")/.." && pwd)/${EVOLUTION_3D_DIR:-evolution-3d}/raw"

upload() {
  curl -sS -m 120 -F "files=@$1" "$HOST/upload" | python3 -c 'import json,sys; print(json.load(sys.stdin)[0])'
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
BODY="{\"data\":[null,null,$FRONT,$BACK,$LEFT,$RIGHT,5,5.0,$SEED,$OCTREE,true,8000,false]}"
EVENT=$(curl -sS -m 60 -H 'Content-Type: application/json' -d "$BODY" "$HOST/call/shape_generation" | python3 -c 'import json,sys; print(json.load(sys.stdin)["event_id"])')
echo "queued as $EVENT" >&2
RESULT=$(curl -sS -N -m 600 "$HOST/call/shape_generation/$EVENT")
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
    sys.exit("the service did not finish")
')
URL="$HOST/file=$URL"
curl -sS -m 300 -o "$RAW/${NAME}_shape_white.glb" "$URL"
ls -la "$RAW/${NAME}_shape_white.glb" >&2
