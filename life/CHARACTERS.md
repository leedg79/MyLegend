# LEGEND LIFE — Character DB 1.0.0

`characters.json` is the long-term character reference. Since LIFE v0.3.0, `life-schedule.mjs` reads it directly and stores evolving NPC state in the optional `life` field of the existing save.

## Structure
- `people[].id`: stable identity; NPC IDs correspond to v0.2.1. `player` is an optional Gio player template, not a sixth autonomous NPC. For a customized player, father relation resolves to the selected player.
- `profile`, `personality`, `goal`, `relationshipStyle`: persistent characterization; future role/skills and emotional state are not overwritten here.
- `initial`: initial city, home venue ID and phase. The Micu family shares `davidHome` in the new data; the prototype's `ccHome` is retained as an existing location reference, not a separate canonical household. The LIFE schedule engine uses the shared household; the old venue remains available for appointments.
- `phases[]`: role, city, location preferences, habits; future schedule engine decides actual hours, duties, free time, appointments, travel and presence. Locations are namespaced `city:place`; only Cádiz entries exist in the current map. Paris/Madrid and `role:` venue references are semantic placeholders, not navigable doors.
- `history[]`: pre-start background (not replayed as scheduled events).
- `milestones[]`: globally unique event IDs, default target year, policy, prerequisites, optional phase change, choices and qualitative factors. No probability, evaluation thresholds, automatic event firing, or fixture results implied. Null dates are deliberately unknown. A phase with city null follows the actual career/job location selected by the future engine.
- `relationships[]`: initial NPC-to-NPC links and player-family link; no predetermined player romances. External people are references, not scheduled characters.
- `sources`, `notes`: source provenance and conflict resolutions. Character-specific material is paraphrased, not a reproduction of the source story.

## Design rules
Free-life only. Independent career anchors are preserved without needing the protagonist to meet the NPC. Retirement, employment offers, scale of success, relationship choices and schedule conflicts remain conditional. Independently authored career outcomes for the player are prohibited. Exact birth dates are unknown except Lucía; age is a season baseline. The reference date follows existing game state (2018-07-02). No hardcoded football results, compulsory romance or required encounters.

Recent user discussion overrides older character bibles and the old compressed novel outline. The revised 2018 Cádiz background replaces Las Palmas, the player is Korean-Spanish, his mother is deceased, and the father is Seo Kim. Lucía's Paris education and 2028 brand launch, Inés's Madrid education and sports journalism, David's Cádiz rehabilitation/conditional retirement, and Angelina's post-family transition use the newer discussion. Exact school, post-Liverpool club names, future employers and unnamed dates remain flexible. GIO00–159 was not read in full. Ariana/Valeria are outside this initial data scope.

To extend: add a stable ID and profile, initial phase, namespaced locations, background and milestones as needed; link both ends of any internal family/friendship; use external references for unsimulated people. The existing v0.2.1 engine still requires explicitly registering playable NPCs until a generic loader is built.

## Validation
From the repository root run `node life/characters.test.mjs`. This checks JSON, identity and venue links against live prototype modules, reciprocal relationships, life-phase links, event dependencies and cycles, independent anchors and selected canonical invariants. It does not execute multi-year simulation or alter the prototype save. For execution and migration tests use `node life/life-schedule.test.mjs`.
