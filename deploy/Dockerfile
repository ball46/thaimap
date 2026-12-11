# One weekly run of the whole pipeline: fetch, process, build, check, site. The site is copied to /out
# only when the run succeeds (any FAIL from check exits non-zero), and release.sh swaps it live.
FROM oven/bun:1.3.13
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile --production
COPY . .
CMD ["sh", "-c", "bun run pipeline all && rm -rf /out/site && cp -r site /out/site"]
