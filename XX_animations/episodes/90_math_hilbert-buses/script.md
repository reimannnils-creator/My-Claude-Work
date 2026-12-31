# Script - 90_math_hilbert-buses

Voices `river` 0.97, ElevenLabs eleven_multilingual_v2 via Claude Hub.

| id | voice | line | length |
|---|---|---|---|
| h0 | river 0.97 | You asked: what if infinitely many buses arrive, each with infinitely many guests? | 5.04 s |
| h1 | river 0.97 | The hotel is full. First, every guest moves to room two to the power of their room number. | 5.33 s |
| h2 | river 0.97 | Room one goes to two, room two to four, room three to eight. | 3.37 s |
| h3 | river 0.97 | Bus one gets the powers of three: three, nine, twenty-seven. | 3.47 s |
| h4 | river 0.97 | Bus two gets the powers of five. Every bus gets its own prime. | 3.53 s |
| h5 | river 0.97 | Powers of different primes never collide, so everyone gets a room. | 3.71 s |
| h6 | river 0.97 | And rooms like six, ten and twelve even stay empty! | 3.00 s |
| h7 | river 0.97 | Infinitely many buses, and the full hotel still has room. Follow for more! | 4.42 s |

Storyboard: Frame 0: HILBERT'S HOTEL / PART 2 + the comment card. Three buses (BUS 1-3, blue/green/red) roll in, "∞ buses × ∞ guests". Grid of rooms 1-36, all full (yellow). Rule "room n → room 2ⁿ": everyone moves at once, guests 1-5 land in 2, 4, 8, 16, 32, guests 6+ leave for rooms 64, 128, 256, ... Examples 1 → 2, 2 → 4, 3 → 8 as glowing trails. BUS 1 → 3ⁿ: blue guests drop into 3, 9, 27 on the spoken numbers. BUS 2 → 5ⁿ: 5, 25. "Every bus: its own prime": 7 (red) and 11, 13, 17, 19, 23, 29, 31 (white). NO COLLISIONS: every occupied room shows its prime power (2³, 3², 5², ...), "2ᵃ ≠ 3ᵇ ≠ 5ᶜ ≠ 7ᵈ", everyone flashes: EVERYONE GETS A ROOM ✓. AND STILL EMPTY ROOMS!: 6 = 2·3, 10 = 2·5, 12 = 2²·3 marked red, then all empty rooms. Finale ∞ × ∞ guests - STILL ROOM - FOLLOW.
Facts: Hotel guest in room n -> 2^n, bus k guest seat n -> p_(k+1)^n (3, 5, 7, 11, ...). By unique prime factorisation, p^a = q^b with primes p ≠ q and a, b ≥ 1 is impossible, so no two people share a room. Rooms 1..36 in the grid: occupied 2,4,8,16,32 (hotel), 3,9,27 (bus 1), 5,25 (bus 2), 7 (bus 3; 49 is off-grid), 11,13,17,19,23,29,31 (buses 4-10) = 18 rooms; empty 1, 6, 10, 12, 14, 15, 18, ... (every number with two different prime factors, and 1). Asserted with console.assert in `scene.js` (OWNER table built from the rule).
