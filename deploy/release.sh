#!/bin/sh
# Build a fresh site in the thaimap container and put it live only if the whole pipeline passed.
# Runs on the VPS from thaimap-refresh.service. Layout under $BASE:
#   src/       git checkout          data/     raw downloads, interim files, builder state
#   webdata/   built web/data JSON   releases/ one directory per build, newest three kept
#   current -> releases/<ts>/site    (nginx root)       env   optional KUMA_PUSH_URL=...
set -eu
BASE=${BASE:-/opt/thaimap}
DOCKER_CMD=${DOCKER_CMD:-docker}
CURL_CMD=${CURL_CMD:-curl}
IMAGE=${IMAGE:-thaimap:latest}
KEEP=3

TS=$(date -u +%Y%m%dT%H%M%S.%N)
REL="$BASE/releases/$TS"
mkdir -p "$BASE/data" "$BASE/webdata" "$REL"

if ! $DOCKER_CMD run --rm \
  -v "$BASE/data:/app/data" -v "$BASE/webdata:/app/web/data" -v "$REL:/out" "$IMAGE"; then
  rm -rf "$REL"
  echo "release: build failed; the live release is unchanged" >&2
  exit 1
fi
if [ ! -f "$REL/site/index.html" ]; then
  rm -rf "$REL"
  echo "release: the build produced no site; the live release is unchanged" >&2
  exit 1
fi

# rename(2) over the old link: readers see the old release or the new one, never neither
ln -sfn "releases/$TS/site" "$BASE/current.new"
mv -T "$BASE/current.new" "$BASE/current"

ls -1 "$BASE/releases" | sort -r | tail -n +$((KEEP + 1)) | while read -r old; do
  rm -rf "${BASE:?}/releases/$old"
done

if [ -f "$BASE/env" ]; then
  push=$(sed -n 's/^KUMA_PUSH_URL=//p' "$BASE/env")
  if [ -n "$push" ]; then
    $CURL_CMD -fsS --max-time 20 "$push" > /dev/null || echo "release: push monitor not reached" >&2
  fi
fi
echo "release: $TS is live"
