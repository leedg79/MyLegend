# LEGEND DEV dialogue pack · schema 1 (foundation)

The DEV engine does not contain the user's authored dialogue archives. Compile them offline. The first release accepts a UTF-8 JSONL installation file of at most 64 MiB, one JSON header and one completed dialogue per following line (max 65,536 characters each). It **does not** accept the source ZIPs. Use the Settings > 대화팩 불러오기 (JSONL) button. The file is stored only on the device in IndexedDB `dialoguePacks`, separate from career saves and images. A failed installation leaves the active generation unchanged. Each body is hashed with SHA-256 at installation and verified before preview. A replacement activates only after all records are committed.

Header example (synthetic, not an authored line):

```json
{"schema_version":1,"pack_id":"legend-dialogues","version":"v1","record_count":1}
```

Record example (synthetic):

```json
{"version":"v1","meta":{"id":"EXAMPLE_1","category":"daily","topic":"example","channels":["call","meeting"],"min_intimacy":0,"min_trust":0,"min_respect":0,"story_safe":false,"tags":["example"]},"opening":{"polite":"Example question?","casual":"Example question?"},"choices":[{"id":"a","text":{"polite":"First answer"},"reaction":{"polite":"Example reply"},"attitude":"listen","stance":"empathy"},{"id":"b","text":{"polite":"Second answer"},"reaction":{"polite":"Another reply"},"attitude":"boundary"}]}
```

- `version` must match header; `id` is stable and unique. Reject drafts (`draft: true`). Do not import the 910 incomplete source records until authored and reviewed.
- `category`: daily, interest, job, values, emotions, romance. Job entries require allowed `groups` and/or `jobs`. `status` may restrict relationship states. `min_age`, `min_npc_age`, `min_intimacy`, `min_trust`, `min_respect` are optional 0–100 constraints. `romantic: true` requires both adults and the current DB romance eligibility. `story_safe` defaults to false. A missing or disallowed entry uses the built-in dialogue.
- Each opening, choice and reaction has `polite` (required) and `casual` (optional). The engine separately chooses each speaker's register. Never invent a register variant from source text without review.
- `stance`: achievement, stability, empathy, autonomy (unknown stance is neutral). `attitude`: neutral, empathy, respect, listen, honesty, responsibility, rude, boundary, decline. Respectful disagreement/declining is not a trust penalty. Do not derive attitudes from choice position alone. The source interest/job stance IDs must be mapped to the actual choice tags and NPC opinion during the later content conversion.
- Current selection supports call and appointment meeting previews. `sms` is reserved for later integration (existing reply behavior remains). A preview token includes person/week/event sequence/channel, so a stale or repeated choice cannot be applied to a different session. Pack data is not included in export; minimal used IDs and resulting reaction/event are stored. Existing built-in follow-up remains; authored pack multi-turn and context-specific greeting/closing integration are upcoming, not claimed complete. Raw source not included in this commit.

## Initial professional goals (DEV tuning)

Use existing social missions for supervisor meetings (24 real training sessions / 4 weeks), coach lessons/analysis (+2 weakest eligible attribute / 6 weeks), language check (+5 applicable language / 8 weeks). Targets constrained by 100 maximum. Proposal expires after 1 week; accepted goal has its own duration. TP +100, trust +3, respect +2 (existing relation elasticity applies); supervised training failure trust -1 only if no injury exemption. Injury or changed employer excuses an incomplete goal; rejection never penalizes. Three simultaneous professional goals maximum. Existing career/story goals and staff handlers remain authoritative. Only the existing handler confirmation executes the operation.

## Tests

`node dev/tests/dialogue-store.test.mjs` generates synthetic records only. Checks 5,495-record installation, recent exclusion, invalid replacement rollback, romance gating and prior-generation cleanup. No private authoring data, DB or career save in repository.
