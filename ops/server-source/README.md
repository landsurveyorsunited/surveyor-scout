# Readable server sections

Websim deploys a single `server.js`, cannot import modules from that file,
and rejects files at 1,000,000 bytes. The repository's stricter budget is
985,000 bytes. The Scout migration took the reviewed server to 1,018,517
bytes. Fourteen cohesive sections are now generated inline from the files
in this folder, leaving the deployable server at 970,055 bytes at the time
of this review.

These snippets are **not separate runtime modules**; their shared,
top-level references intentionally resolve in `server.js`. No imports,
new runtime dependencies, function exports, SQL schema, routes or
configuration were changed by packing. The old integrated source can be
reconstructed byte-for-byte using `--expand` (verified on the initial
revision). All unmarked sections of `server.js` remain editable normally.

## Update safely

1. Edit the corresponding readable `ops/server-source/<section>.js` file
   when its function lives between matching `@scout-pack` markers. Do not
   directly edit the generated line in `server.js`.
2. Use **esbuild 0.24.2** (the same pinned version as the Vercel build):
   ```sh
   # If esbuild@0.24.2 is not installed in the checkout:
   toolsdir="$(mktemp -d)"
   npm install --prefix "$toolsdir" --no-save esbuild@0.24.2
   export SCOUT_ESBUILD_MODULE="$toolsdir/node_modules/esbuild/lib/main.js"
   node ops/pack-server.mjs --write
   node ops/pack-server.mjs --check
   node --test tests/*.test.mjs
   ```
   Packing only removes lexical whitespace and shortens local identifiers,
   leaves the module format unspecified, does not enable syntax minification,
   and leaves names in the top-level scope unchanged.
3. Commit the changed readable snippet(s), generated `server.js` and any
   test changes together. The generated source/packed SHA-256 boundary
   markers and the independent integrity test detect stale sources or direct
   packed edits. The pinned transform check is a stronger reproducibility
   check and requires esbuild; the marker hash check does not.
4. For human review, use `node ops/pack-server.mjs --expand /tmp/scout-readable.js`
   (the output path must not already exist). **Do not publish** the expanded
   source to Websim when it exceeds the single-file cap. This is inspectable
   source only. To regenerate, always edit the individual original snippet.

No environment credentials, network or database access are needed to pack,
check or expand the server. All generated and readable sources are required
to stay together; Websim→GitHub sync must not overwrite newer sources or
strip the marker comments. Keep production runtime changes behind the
normal staging/review/deploy gate.
