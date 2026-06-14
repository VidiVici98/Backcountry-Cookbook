#!/usr/bin/env bash
set -euo pipefail
START="${1:-}"
PREFIX="${2:-pt2}"
if [ -z "$START" ]; then
  echo "Usage: ./use-turn.sh <starting image number>"
  echo "Example: ./use-turn.sh 1"
  echo "Example: ./use-turn.sh 3"
  echo "Example: ./use-turn.sh 5"
  exit 1
fi
for N in "$START" "$((START + 1))" "$((START + 2))" "$((START + 3))"; do
  if [ ! -f "input/${PREFIX}-${N}.png" ]; then
    echo "Missing file: input/${PREFIX}-${N}.png"
    exit 1
  fi
done
cp "input/${PREFIX}-${START}.png" input/current-left.png
cp "input/${PREFIX}-$((START + 1)).png" input/turning-front.png
cp "input/${PREFIX}-$((START + 2)).png" input/turning-back.png
cp "input/${PREFIX}-$((START + 3)).png" input/revealed-right.png
echo "Loaded page turn:"
echo "  current-left    = input/${PREFIX}-${START}.png"
echo "  turning-front   = input/${PREFIX}-$((START + 1)).png"
echo "  turning-back    = input/${PREFIX}-$((START + 2)).png"
echo "  revealed-right  = input/${PREFIX}-$((START + 3)).png"
