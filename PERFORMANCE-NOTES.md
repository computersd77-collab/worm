# Performance pass

This pass preserves current balance, simulation timing, movement, bot decisions,
collisions, food values/reach, visuals and skin effects.

## Smooth turning and slowdown correction

The browser now receives the server's configured cruising/boost speeds, rather
than predicting with the archived fixed 4/8 values. Own-worm updates also supply
the authoritative heading, speed, turn velocity, tick and turn limit. Between updates,
the browser predicts the turning arc with the same `moveWorm` function generated
from server source into `public/movement-shared.js`, using the current steering
target. Each authoritative head update resets the prediction reference. Remote
worms retain the native predictor with matching configured speeds and potion
effects. Your displayed control points interpolate between authoritative body
snapshots with a one-tick (about 25 ms) buffer. The render cursor never runs
backward or ahead of the newest snapshot, so late updates cannot rewind an
extrapolated head. Pose history resets on body resync/teleport, and shorter old
bodies pad their tail during growth. The archived binary format and body-follow
formulas remain unchanged; new metadata uses separate JSON messages.

Boosting now widens the spatial turning radius by 20% for players and bots.
Cruising handling, straight-line speeds, agility and mass scaling retain their
existing behavior. `boostTurnRadius: 1.2` controls the new radius factor.

The 25 ms server tick now follows a monotonic deadline and catches up after
brief late timer callbacks. It processes each recovered step and its death
events normally, with at most four catch-up steps after a long stall. It does
not increase the normal simulation rate or run an unbounded catch-up burst.

Regression checks cover matching speeds/potions, exact arc agreement, fresh
heading resets, boost-radius geometry, timer jitter/stalls and a live continuous
boosted turn with no backward head steps beyond a small numerical tolerance.
Refresh the browser after updating so the prediction code and shared movement
script are loaded together.

## 100–150 bot update

Startup population is now 100 bots. Another 50 can be added through F2. The
larger population is the only balance change in this pass; current speed,
turning, hitboxes, food and power-up settings are retained.

Server work now caches each worm's dimensions until its mass changes, skips
food cells and individual AI candidates only when their best possible score
cannot beat the existing choice, and retains the exact original traversal and
tie order. Food-grid snapshots reuse unchanged cell lists. Conservative spline
bounds reject distant collision candidates before constructing the detailed
body samples; the original precise collision test still makes contact decisions.
Old/new body snapshots and invincible wall-clamping order are preserved.
Minimap generation avoids rechecking pixels already occupied.

The client retains every remote worm's native prediction, control-point
interpolation, head position, head angle and fades. It defers only display-curve
and body-orientation construction until the worm is visible. Control bounds
include the spline's negative-weight overshoot before culling. The current
canvas transform is read for each visibility check, with its native getter
values copied once before the point loop. Debug hitbox mode builds all display curves eagerly.
No resolution, sprites, animation quality or effects were reduced.

Validation includes an exact 150-bot seeded comparison of AI, movement, food,
deaths and saved records, including invincible wall-clamping; native Float32
curve/orientation comparisons; transformed pending-curve bounds; the existing
pixel comparisons; and a separate live 150-grown-bot browser benchmark.

Reproduce the server and client workload measurements with:

```powershell
node tools/benchmark-population.cjs before
node tools/benchmark-population.cjs after
npx playwright test --config playwright.population.config.cjs
```

Reports are in `research/performance/population-*.json`. Server workloads use
55,000 target food, natural initial bot masses, real collisions/AI and delayed
respawns. Client workloads hold 150 full-length bots in place to compare the
previous and current display code against the same scene; they measure client
rendering separately from moving-bot server capacity. Short local samples vary
with hardware and load. Dense visible giants, many human connections, death-food
bursts, garbage collection and network latency can still cause slow frames.
The 100-bot default leaves more headroom than 150; zero lag is not guaranteed.

Final local server samples (180 measured ticks per population):

| Bots | Previous median / p95 | Current median / p95 | Ticks above 25 ms, previous → current |
| --- | ---: | ---: | ---: |
| 100 | 13.01 / 24.28 ms | 7.73 / 16.96 ms | 8 → 3 |
| 150 | 20.12 / 32.99 ms | 11.47 / 26.36 ms | 44 → 12 |

Both server benchmark modes share the current food-index helper, so this
comparison isolates simulation changes and excludes part of the index-cache
gain. Active counts, food counts and deaths matched between runs.

Alternating previous/current client rendering with 150 full-length bots measured
16.2/29.8 FPS before and 36.2/61.5 FPS after in two short passes. The baseline is
the actual production renderer before this update, including its earlier
off-screen culling. Five canvas comparisons against that same production
baseline produced zero differing pixels and zero differing display coordinates.
This compares the visuals players currently had, rather than the older 2017
all-worms-drawn reference with a different canvas command workload.

An actual background-server log also exposed an EPERM failure while Windows
locked the atomic leaderboard rename. Transient EPERM/EACCES/EBUSY save failures
now retain the dirty in-memory records and last complete save, then retry after
250 ms without sleeping or terminating the simulation. A regression verifies
repeated locks, bounded retries, preservation and successful eventual saving.

## Framerate update — October 18, 2026

Worms now skip sprite drawing only when the bounds of their entire displayed
body and glow lie outside the canvas. Visibility uses the actual active canvas
transform, every displayed body point, three radii of artwork allowance and an
eight-pixel margin. Invalid geometry is retained conservatively. Partially
visible worms keep the native draw sequence; names, interpolation, animation,
network updates, collisions and simulation still run for every worm.

The new transform-based check replaces the earlier rejected culling experiment.
The helper is in `tools/renderer-visibility.cjs` and is included inline by the
asset restoration tool. Unit checks cover viewport edges, crossing bodies,
invalid values and 10,000 transformed sprite-bound cases.

Five complete canvas comparisons produced identical pixels: normal play,
80-million-score boosting, 150% zoom, 50% zoom and giant boosting at 50% zoom.
Normal drawing went from 72,877 to 773 image operations in the captured scene.
Other scenes reduced submissions from roughly 74,000–84,000 to 750–2,100.
These counts depend on scene layout and do not remove any simulated worms.

A separate test measures animation frames with the normal browser canvas,
without forcing software rendering or reading pixels. Alternating original and
optimized drawing in the same crowded arena measured 7.7/10.0 FPS before and
35.3/43.2 FPS after. These are short local headless-Chrome samples with 50 bots,
not a promised FPS on another device. Giant overlapping visible bodies can
still be expensive: the software giant-scene timing did not improve despite
fewer off-screen draws. This pass changes neither quality nor resolution.

Reports: `research/performance/framerate-live.json` and
`research/performance/framerate-pixels.json`. The movement regression now reads
the current normal speed from BALANCE instead of assuming an older value of 4.
Current user balance settings were preserved.

## Earlier server/food changes

- The client avoids drawing off-screen food images and glows, with a conservative
  screen margin. Native alpha assignments are retained even for skipped images.
  Worm drawing, interpolation and world updates retain their existing behavior.
  Debug arguments are built only when the hitbox overlay is enabled.
- A persistent food index supplies visibility queries and ordered tick-grid
  snapshots. Query results and cell ordering match the original Map iteration,
  including replaced IDs and overlapping pickups. The index trades some memory
  for fewer scans, coordinate calculations and temporary strings.
- Conservative swept bounds reject distant bodies before the unchanged precise
  collision test. Bot obstacle checks use the same kind of rejection before
  their original distance comparisons.
- Packet fields use a growing binary buffer, retaining the archived bytes.
  Common worm-position payloads, leaderboard sorting and minimap rasterization
  are shared between clients within a tick.
- Bot-record change detection compares fields rather than serializing each
  record twice on every tick. Save timing remains unchanged.

## Isolated server measurement

The same seed, 55,121 food objects, 46 worms and workload were used for both runs.
These are local measurements and vary with hardware and current system load.

| Work | Before | After |
| --- | ---: | ---: |
| Median simulation tick | 15.89 ms | 7.97 ms |
| 95th-percentile tick | 40.30 ms | 12.55 ms |
| 1,000 food-visibility queries | 1,349.88 ms | 264.58 ms |
| 1,000 packet encodes | 291.72 ms | 23.44 ms |

The query result count and encoded byte count match between runs. Commands:

```powershell
node tools/benchmark-performance.cjs before
node tools/benchmark-performance.cjs after
```

## Renderer and behavior validation

Frozen pre-optimization references check packet bytes, complete seeded game
state and canvas pixels. A renderer test draws both implementations against the
same live scene and timestamp. Its canvas uses a consistent software backend to
avoid GPU/readback rounding differences; this is not an FPS forecast.

In the final browser-suite comparison, normal play went from 65,702 to 65,348
image draws per frame. The boosted 80-million-score scene went from 71,817 to
66,392; the zoomed scene went from 77,408 to 65,363. All three produced identical pixels.
Scene layout and therefore counts vary between browser runs. Worm rendering
remains the largest client cost. Whole-worm and segment culling were evaluated
but excluded after the giant-scene comparisons showed visible differences.
The larger measured improvement in this pass is on the server.
The software-canvas timing samples did not demonstrate a rendering speedup;
the renderer result is fewer submitted image operations with pixel equivalence,
not a promised FPS increase. Real browser/GPU timing requires separate profiling.

Detailed reports are saved under `research/performance/`. Gameplay comparisons
cover AI, growth, powers, contested pickups, deaths, body geometry and saved bot
records. `npm test` runs these comparisons and the existing browser suite.
