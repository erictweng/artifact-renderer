#!/bin/bash
# bundle -> Playwright setT per frame (scripts/render_showcase.cjs, same as today) -> ffmpeg
set -e; cd "$(dirname "$0")"; ROOT=../../..
./node_modules/.bin/esbuild src/explode.js src/notepad.js src/diagram3d.js --bundle --format=iife --minify --outdir=build --log-level=warning
mkdir -p out
python3 -c "import json;t=open('f13-diagram.tpl.html').read();open('f13-diagram.html','w').write(t.replace('/*SB*/null', json.dumps(json.load(open('f13-storyboard.json')))))"
for f in ${ONLY:-f11-explode f12-notepad f13-diagram}; do
  rm -rf out/frames-$f; s=$(date +%s)
  NODE_PATH=$ROOT/web/node_modules node $ROOT/scripts/render_showcase.cjs $f.html out/frames-$f 30
  ffmpeg -loglevel error -y -framerate 30 -i out/frames-$f/f%04d.png -vf scale=1440:-2:flags=lanczos -c:v libx264 -pix_fmt yuv420p -crf 24 -preset slow -movflags +faststart out/$f.mp4
  echo "$f: $(( $(date +%s) - s ))s"
done
