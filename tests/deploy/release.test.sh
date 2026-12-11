#!/bin/sh
# deploy/release.sh against a stub docker: a good build goes live, a failed one changes nothing,
# old releases are pruned to three, and the push monitor is called when configured.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
RELEASE="$HERE/../../deploy/release.sh"
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
fail() { echo "FAIL: $*"; exit 1; }

cat > "$T/docker" <<'STUB'
#!/bin/sh
for a in "$@"; do case "$a" in *:/out) out=${a%:/out} ;; esac; done
mkdir -p "$out/site" && echo "$MARK" > "$out/site/index.html"
exit "${STUB_EXIT:-0}"
STUB
cat > "$T/curl" <<'STUB'
#!/bin/sh
echo "$@" > "$PUSHED"
STUB
chmod +x "$T/docker" "$T/curl"
B="$T/base"
mkdir -p "$B"
run() { BASE="$B" DOCKER_CMD="$T/docker" CURL_CMD="$T/curl" PUSHED="$T/pushed" sh "$RELEASE" > /dev/null 2>&1; }

MARK=one STUB_EXIT=0 run || fail "a good build exited non-zero"
[ "$(cat "$B/current/index.html")" = one ] || fail "current does not serve the new release"
first=$(readlink "$B/current")

if MARK=two STUB_EXIT=1 run; then fail "a failed build exited 0"; fi
[ "$(readlink "$B/current")" = "$first" ] || fail "a failed build moved current"
[ "$(cat "$B/current/index.html")" = one ] || fail "a failed build changed what current serves"
[ "$(ls "$B/releases" | wc -l)" -eq 1 ] || fail "the failed release directory was left behind"
[ ! -e "$T/pushed" ] || fail "the push monitor was called without KUMA_PUSH_URL"

for m in three four five six; do MARK=$m run || fail "build $m exited non-zero"; done
[ "$(ls "$B/releases" | wc -l)" -eq 3 ] || fail "releases were not pruned to the newest three"
[ "$(cat "$B/current/index.html")" = six ] || fail "current is not the newest release"

echo "KUMA_PUSH_URL=https://kuma.example/api/push/abc?status=up" > "$B/env"
MARK=seven run || fail "build seven exited non-zero"
grep -q "kuma.example/api/push/abc" "$T/pushed" 2>/dev/null || fail "the push monitor was not called"

echo "release.test: ok"
