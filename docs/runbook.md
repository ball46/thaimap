# thaimap runbook

The site is static. A weekly systemd timer on the VPS runs the whole pipeline in a Docker container and
swaps the new site in only if every check passed. nginx serves whatever `/opt/thaimap/current` points to.

## Layout on the VPS

| Path | What it is |
|---|---|
| `/opt/thaimap/src` | git checkout of this repository |
| `/opt/thaimap/data` | raw downloads, interim files, builder state (kept between runs) |
| `/opt/thaimap/webdata` | built `web/data` JSON (kept between runs, so unchanged builders are skipped) |
| `/opt/thaimap/releases/<timestamp>/site` | one directory per successful build; the newest three are kept |
| `/opt/thaimap/current` | symlink to the live release; nginx root |
| `/opt/thaimap/env` | optional, `KUMA_PUSH_URL=...` for the Uptime Kuma push monitor |

Units: `thaimap-refresh.service` (oneshot, runs `deploy/release.sh`) and `thaimap-refresh.timer` (weekly,
persistent, up to one hour random delay). nginx site: `/etc/nginx/sites-available/thaimap`.

## Everyday tasks

- **Ship a code change.** Push `main`, then from the dev machine: `sh deploy/deploy.sh`. It pulls, rebuilds the
  image and runs one release.
- **Refresh the data now.** `systemctl start thaimap-refresh.service`
- **Logs.** `journalctl -u thaimap-refresh -n 100 --no-pager`
- **When is the next run?** `systemctl list-timers thaimap-refresh.timer`
- **Roll back.** `cd /opt/thaimap && ls releases`, then
  `ln -sfn releases/<previous>/site current.new && mv -T current.new current`. No nginx reload is needed.

A failed run leaves the live site untouched and deletes its own release directory; the push monitor then
misses its heartbeat, which is how you hear about it.

## Yearly NESDC update

NESDC publishes a new provincial GDP workbook about once a year (the last one in March). When `check` reports
`WARN newest GPP year is …`, find the new workbook on nesdc.go.th, set `GPP_URL` in
`pipeline/sources/nesdc-gpp.ts`, then locally run `bun run pipeline all`, `bun test` and
`bun tests/smoke/smoke.ts`. Push and run `sh deploy/deploy.sh`. The parser finds rows by label, so a changed
layout fails loudly with `GPP layout: …` instead of publishing wrong numbers.

## First install (done once)

1. `git clone https://github.com/ball46/thaimap /opt/thaimap/src`
2. `cp /opt/thaimap/src/deploy/thaimap-refresh.{service,timer} /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now thaimap-refresh.timer`
3. `cp /opt/thaimap/src/deploy/nginx-thaimap.conf /etc/nginx/sites-available/thaimap && ln -s ../sites-available/thaimap /etc/nginx/sites-enabled/thaimap && nginx -t && systemctl reload nginx`
4. From the dev machine: `sh deploy/deploy.sh`

## DNS and TLS

The domain's DNS is hosted at Hostinger (name servers `ns1.dns-parking.com`, `ns2.dns-parking.com`). Add an
`A` record: name `thaimap`, value the VPS's public IPv4 address. Once
`dig +short thaimap.mysiteonly.tech` returns it, run `certbot --nginx -d thaimap.mysiteonly.tech` and choose
the redirect. Certbot renews on its own timer.

## Monitoring (Uptime Kuma)

- An HTTP monitor on `https://thaimap.mysiteonly.tech/`, expecting 200.
- A push monitor with a heartbeat interval of 8 days. Put its URL in `/opt/thaimap/env` as
  `KUMA_PUSH_URL=https://…/api/push/<token>?status=up&msg=OK`. Each successful release calls it.

## Local development

- `bun install`, then `bun run pipeline all` (add `--offline` to reuse the downloads in `data/raw`).
- `bun pipeline/cli.ts serve` serves `site/` at http://localhost:8765/.
- `bun test` runs the unit tests. `tests/deploy` runs `release.sh` in `sh` (inside WSL on Windows).
- `bun tests/smoke/smoke.ts` drives Chromium at desktop and phone sizes. It needs Node 22.18 or newer and
  `bunx playwright install chromium` once.
