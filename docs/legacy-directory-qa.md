# Existing LSU directory migration batches (review only)

The December 30 legacy import already has three staged batches: 150, 150 and 114
candidates. Do not upload the workbook again, and do not commit or publish those
rows as part of migration testing.

1. Open **Admin → Directory import → Batches**, choose each existing
   `lsu-directory-YYYYMMDD.pNofM` batch, and run **Plan** (or **Plan again**
   if the batch was planned before QA was installed). This saves proposed
   actions only; it does not modify firms.
2. Use **Legacy held** to see source-reference gaps, explicit off-topic
   signals, ambiguous identities/locations, unsupported credential assertions,
   and possible duplicates by site domain/name/city/state across the legacy
   batches or already imported keyed firms. Holds are conservative; they do
   not establish that a business is fraudulent. Do not pick a duplicate
   survivor without corroboration.
3. Download **QA review manifest (JSON)**. It includes batch and company keys,
   proposed actions, reason codes, candidate references and public evidence
   counts. It excludes contact details, workbook contents and source contents.
   Compare across all three batches. Correct/verify held records separately;
   the original staged rows remain, and no server operation deletes them.
4. Treat a candidate as unverified, and inspect referenced source evidence.
   Resolve remaining exact-company match reviews before batch approval. Never
   infer license, authorized representative, claim rights, address accuracy
   or source ownership from the directory category or an AI check.
5. Only when later specifically approved, commit reviewed candidates using
   the existing approve/commit flow. The server requires a current legacy QA
   plan, rechecks on commit, skips held rows, preserves original stable keys,
   and forces newly created legacy listings hidden. No credential assertions
   or shortlist placements from this legacy wave are imported as verified.
   Existing profiles are not automatically unhidden. The confirmation dialog
   explicitly indicates this is a directory mutation, not publication.
6. A separately reviewed listing publication and claim/credential process
   must precede any public directory redirect. Keep the legacy site, old
   URLs and mapping records intact until target URLs have verified equivalents.

The QA heuristics use existing staged payloads and the directory matcher
(no external calls, no fabricated verification). Matching remains indicative,
not exhaustive. The existing AI check is optional and advisory; it does not
replace manual source review. No production batch has been modified by this
patch. Tests use an isolated in-memory database and fixture companies only.
