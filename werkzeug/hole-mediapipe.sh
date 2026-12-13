#!/bin/bash
# AI GESTURE LAB · werkzeug/hole-mediapipe.sh
# Lädt die Hand- und Gesichtserkennung (MediaPipe Tasks Vision, Apache 2.0) nach vendor/mediapipe/.
# Danach läuft das Lab ganz ohne Netz. Die Mac-App bringt diesen Ordner immer mit.
set -euo pipefail
VERSION="0.10.18"
ZIEL="$(cd "$(dirname "$0")/.." && pwd)/vendor/mediapipe"
CDN="https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}"
MODELLE="https://storage.googleapis.com/mediapipe-models"
mkdir -p "$ZIEL/wasm"
hole() { [ -s "$2" ] || { echo "lade $(basename "$2")"; curl -fL --retry 3 -sS -o "$2.teil" "$1" && mv "$2.teil" "$2"; }; }
hole "$CDN/vision_bundle.mjs" "$ZIEL/vision_bundle.mjs"
for f in vision_wasm_internal.js vision_wasm_internal.wasm vision_wasm_nosimd_internal.js vision_wasm_nosimd_internal.wasm; do
  hole "$CDN/wasm/$f" "$ZIEL/wasm/$f"
done
hole "$MODELLE/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task" "$ZIEL/hand_landmarker.task"
hole "$MODELLE/face_landmarker/face_landmarker/float16/1/face_landmarker.task" "$ZIEL/face_landmarker.task"
echo "$VERSION" > "$ZIEL/VERSION"
echo "fertig: $ZIEL ($(du -sh "$ZIEL" | cut -f1))"
