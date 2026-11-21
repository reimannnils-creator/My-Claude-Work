# WORKLOG - "Speedrun Race: Stickman vs Minecraft Player" (longform)

## 1. Order
Same feedback as episode 77 (better models, no outlines, better music with a filter, no countdown, the reference style with 3D players, stickmen and depth layers, long).
New idea for the remake: a race against a 3D player instead of a solo run - two characters, a rivalry, a duel in the Nether and a GG at the end.

## 2. Music map
Kevin MacLeod "Shiny Tech" (138 BPM) from 22.6 s of the track, so that a bar downbeat lands on the start (7.0 s). Sections of the track drive the story:
groove 7-45.4 s (overworld), breakdown 45.4 s (Nether arrival, filtered), beat back 60.9 s (blaze + duel), peak 101.4 s (the End), breakdown 116.6 s (the dragon dies,
timer stops 120.0 s), groove 130.4 s (celebration, end card, filter closes). Low-pass sweeps on the intro and both breakdowns (`filter_music`).

## 3. World
Overworld ground with a back wall for tunnels (layer 1) and three more surface layers, `terrain("hills")` with trees behind; Nether netherrack + lava sea, fortress
bridge with pillars and arches in the back layers, a netherrack wall with glowstone far back; stronghold plain moved 40 blocks east (so the Nether wall never shows);
End island in several layers, pillars at layer 2 and `terrain("pillars")` far back.

## 4. Checks
Contact sheets at all event times, fixes: overworld hills showing in the Nether (terrain ranges), `fade(keep=True)` now ends at the next fade, idle gaps filled
(dragon swoop with RED flipping under it, a short duel in the portal room). Not listened to by a human.
