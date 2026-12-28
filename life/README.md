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
