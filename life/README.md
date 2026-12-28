# LEGEND LIFE v0.1.0 — Cádiz
Standalone browser experiment. Open `life/index.html` through an HTTP server or GitHub Pages. Does not write root or DEV saves; storage key `legend-life-v1`.

## Play
Start at home on 2 July 2018, talk to father, go outside. Use WASD / arrow keys or the touch joystick; E / action enters nearby places. At a venue, talk to residents or wait. The clock advances during walks, activities, conversations and waiting. Meet NPCs in person before calling them. Book an appointment, go to its place within ±60 game minutes. Private homes need a valid appointment. See memories, relationship values, pending/fulfilled/missed appointments and event history in Records.
Five NPC schedules, 10 prototype scenes grouped over the GIO00–19 range, per-character free topics, once-only events, relationship cooldown, save/recovery. Dialogues are new prototype adaptations of the previously discussed character/episode outlines, not an exhaustive or verbatim GIO script. The original full set of branching events and expression/portrait CGs is not included. Characters are temporary low-poly avatars.
  
## Geography and sources
- Cádiz municipal tourist map, May 2017: https://turismo.cadiz.es/system/files_force/documentos/PLANO%20CADIZ%20PDF.pdf?download=1
- Old town coastline, main geographic axes (Alameda Apodaca, Campo del Sur, Avenida de Andalucía, Paseo Marítimo), major landmarks and stadium's 2018 name are referenced. Original game schematic, not a reproduction of map artwork, not a 2018 cadastral or GIS snapshot. Simplified street segments and distances; schools, houses, dojo and training site are fictional placements. Low-poly extruded geometry is projected to 2D Canvas (no external 3D library).
- Optional existing background CG references are read-only relative links to DEV; scene falls back to procedural interior if no asset. No root/DEV modification.

## Tests
`node life/engine.test.mjs` — pure JS state, relationship, event duplication, collision, all 15 doors reachable via walkable flood-fill, event gating, appointment overlap and expiry, save/recovery. 
iPhone landscape responsive CSS supplied with safe area handling, flex transcript scrolling and compact choices. Local Playwright browser launch was blocked by missing Chromium executable; actual viewport/device verification is not certified.

## v0.2.0 — Cádiz city map
The primary playable app remains `/life/`. It now uses the approved 2.5D sprite artwork, rather than its earlier low-poly block renderer. The art-test sandbox remains under `/life/art-test/`.

- Six north-up compressed districts connect the old town, Puerta de Tierra, Santa María del Mar, Victoria, La Laguna/Carranza, and Cortadura. 22 usable place entrances, 30 decorative urban buildings, coastal roads, parks, street furniture, pavement and beach strips.
- Historic landmarks are independent original game sprites: Ramón de Carranza stadium (2018 name), cathedral, Puerta de Tierra, Mercado Central, modern residential building, and training pitch. The stadium is inspired by the 2018 steep blue/yellow stands, not a measured reconstruction. Cathedral/gate/market are likewise artistic approximations.
- Existing public SD character sprites are used in the map and dialogue portraits until separate approval is granted for the revised reference-derived atlas. Previous Hio directional walk cycle is retained. No reference photos are shipped. Public access to third-party sites is not required for map rendering or navigation. Existing optional DEV scene CG paths remain unchanged.
- Click 지도, choose a pin or a place, then 길 따라 이동 (collision-aware walking) or 직접 이동 (manual joystick/WASD). The walking mode may be interrupted by joystick or keyboard. Zoom controls allow closer inspection of buildings. Entrances use the visual street facades; buildings that genuinely obstruct the player fade.
- Original relationship, event, appointment and time systems remain in place. The existing LIFE-only save key is preserved. Older coordinates are migrated to the revised home/active venue entrance; progress, relationships, memories and appointments are retained. The root/DEV game is not modified.

### Geographic basis and limitations
- 2017 Cádiz municipal tourist map: https://turismo.cadiz.es/sites/default/files/documentos/PLANO%20CADIZ%20PDF.pdf
- 2016 provincial beach catalogue: https://www.dipucadiz.es/export/sites/default/transicion-ecologica-y-desarrollo-urbano-sostenible/.galeria_de_ficheros/docu_playas/CATALOGO-DE-PLAYAS-2016.pdf
- September 2018 Carranza stadium feature: https://aegreenkeepers.com/wp-content/uploads/2018/11/AF_GREENKEEPERS_N_68_sep_2018_WEB-1.pdf (p.23)
- Stadium location/2018 naming: https://es.wikipedia.org/wiki/Estadio_Nuevo_Mirandilla
- Real landmarks and coastal order are referenced, but road coordinates, distances, the fictional school, homes, café, dojo, shop, and city practice field are gameplay approximations. No surveyed map or official club training facility is reproduced.
- Existing story venue activities remain prototypes. Three approved interior illustrations (home, cafe, dojo) are actual room sprites; other venues use exterior/open-space art previews rather than complete custom interior rooms or a football match simulation.

### Verification
`node life/engine.test.mjs` and `node life/navigation.test.mjs`: existing story state, walkability, all 22 routes, migration; `node life/art-test/depth.test.mjs`: 60 facade tests. Chromium mobile touch emulation at 390×740 and 844×390: home exit, map selection, physical automated walking to the stadium, entry, art and JS checks. Real iPhone/Safari hardware and sustained performance not yet verified.

### Interior design direction
Building entry will use scene CGs and character portraits with conversation and activity choices rather than explorable floorplans. Per-venue CG integration is a future step.

## v0.2.1 — Facade-aligned street projection
- Existing artwork is preserved. The ground and urban streets share a measured asymmetric projection (32.7° / 12.1°), fitted to the building base edges. The coastline retains its natural shape, and the overview remains north-up.
- Shared footprint geometry aligns ground shadows, doorway positions, collision and depth sorting; screen-based joystick and keyboard inputs use the inverse projection. The southern street grid is regularized, preserving 22 destinations across six districts, with 36 decorative buildings. Existing v0.2.0 outdoor save coordinates migrate to the updated grid.
- `node life/projection.test.mjs`, `node life/navigation.test.mjs`, and `node life/engine.test.mjs` passed, including 54 aligned urban road segments, all 22 destination routes and save migration. Chromium mobile viewport checks (390×740 and 844×390) passed at home, Alameda and stadium; real iPhone/Safari hardware is not verified. Individual sprite angles remain approximate.

## v0.3.0 — Autonomous NPC life
- Loads the independent character JSON (same origin; HTTP server required). Five autonomous NPCs, not the player template. Daily routines cover sleep, meals, duties, school terms, summer workshops, weekends, hobbies and role-specific work. The calendar is a gameplay approximation, not a historical Spanish school/holiday database.
- NPCs travel for ten game minutes between local destinations; outdoor rendering follows cached collision-aware paths. Distant cities are simulated semantically; no Paris/Madrid playable map yet. While no panel/dialogue is open the clock advances at one minute per five idle seconds, or one minute per walking second. Panels pause the clock; existing explicit wait actions remain.
- Dated independent anchors run on day boundaries; major education/job transitions use September 1, other dated anchors January 1. Undated anchors are not fabricated. The temporary retirement rule treats continuous unresolved rehabilitation through 2020 (at least 600 days) as grounds for retirement unless explicitly prevented; the real football engine may supply recovery/retirement facts. No actual match outcomes are generated. The default sports reporter employer is Marca; no romance/relationship outcomes are forced.
- Protected work/school/sleep and authoritative commitments block new appointments. Existing appointments are retained for legacy save compatibility; official commitments can cancel conflicting appointments. Use `addLifeCommitment(state,{id,npc,start,end,city,place,activity})` for future external fixture/work inputs; `setLifeFact(state,key,value)` for career decisions. No fixture feed is currently integrated. Distant NPCs can still be phoned, but cannot physically meet in Cádiz.
- Existing schema 1 and key remain unchanged. `state.life` adds the NPC phases/cities, event log, facts and commitments; legacy saves reconstruct deterministic past milestones without rewriting player history, and invalid NPC substate is rebuilt. The life clock is game time, not wall-clock elapsed while the game is closed.
- Run `node life/life-schedule.test.mjs`, `node life/characters.test.mjs`, `node life/engine.test.mjs`, `node life/navigation.test.mjs`, and `node life/projection.test.mjs`.

## v0.3.1 — Street life
- Optional 20-minute excursions during free periods (minute 25–45 of selected daytime hours): walk from the scheduled venue, pause in the street, return. Existing appointments, work, sleep and scheduled transit take priority. Indoor occupants and street interaction use the same deterministic actor positions. Named NPCs living outside Cádiz are not spawned.
- CC/Inés and David/Angelina share an excursion only when both are free at the same venue. The companions walk together, pause with short ambient dialogue, then return. This does not yet model evolving NPC-to-NPC relationship scores.
- Nearby NPCs are interactable through E / action; when a door or more than one NPC is nearby, choose the target from the interaction panel. Reach is limited to 14 map units with a clear line between actors. Busy commuters offer a quick greeting; casual encounters use existing response, contacts and affinity logic without consuming venue story events. Familiar NPCs (affinity >=20) and initially outgoing CC can greet first; the 180-minute per-person cooldown is saved. A greeting does not force dialogue or grant affinity.
- Up to 20 anonymous citizens by day, 10 in early/late hours and 4 overnight use prevalidated short sidewalk segments local to the camera area; they aren't saved or romance/contact NPCs. Walking and standing cycles are deterministic game-time behavior. Named NPC art retains the existing individual sprites with lightweight procedural bob, body sway and facing; unique eight-direction walk sheets remain future asset work.
- Bounded route cache (256 entries), local crowd-cell cache (64 cells), one-time sidewalk validation and off-screen render culling. No crowd A* per frame. These are workload limits, not a measured iPhone FPS guarantee.
- Existing storage schema/key and world coordinates retained; a v0.3.0 save adds the optional greeting cooldown only when needed. No new story assets required.
- Tests: `node life/street.test.mjs` covers street behavior, collision, proximity, crowd and save migration; `node life/street-ui.test.mjs` runs production module startup and interactions against a minimal DOM/canvas adapter (not a real device or visual test). Previous five regression suites still apply.
