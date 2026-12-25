# 2017 performance pass — October 30, 2026

These changes apply to **Wormate io 2017**, served at **http://localhost:3000**. The separately optimized 2026 project remains separate.

The 2017 server now starts with 300 bots; `BOTS` can override the initial count. Its existing movement, growth, hitboxes, bot decisions, food/bottle counts and reach, skins, saved stats and admin access are retained. There are no reduced AI or collision update rates.

## Changes

- Spatial grids reject unrelated worms during collision checks, avoidance and death-food collection, with stable candidate order and the original precise checks.
- Reused body snapshots/candidate arrays and cached unchanged bot profile calculations reduce allocation and garbage collection.
- A fine food index reduces ordinary pickup scans while preserving coarse-cell/insertion order, swept pickup checks, and the immediate effect of collecting a magnet mid-tick. Nearby-first bot food searches preserve the same winners and tie order.
- Only nearby bodies are streamed, with conservative bounds for long tails, camera zoom and an exit margin. All 300 bots still run and remain represented in the leaderboard and minimap. Returning bodies receive a complete native-protocol resync.
- The full, thickness-aware minimap rasterizes on a worker thread using the same bitmap rules.
- Records update immediately in memory. Routine leaderboard saves are batched every five seconds. The worker receives changed rows and flushes the replacement file to disk before renaming it. A rolling backup is refreshed at most once a minute during play and immediately after a full leaderboard reset. Startup can recover from that backup if the primary save is unreadable.
- The simulation clock compensates for timer drift without a multi-step catch-up loop.
- The original 2017 canvas renderer skips off-canvas body/glow image operations and body transform calls, preserving the original sample count, positions, angles, sprite order and on-screen pixels.

## Simulation measurement

With 300 configured bots and the existing 55,000-sweet target, the seeded fresh/grown scenarios fell from **51.3 / 91.5 ms median** to **12.7 / 12.1 ms median** per step. The final 95th-percentile times were **21.3 / 18.2 ms**, within the 25 ms step budget. Food counts, active counts and death totals matched the saved baseline. A few slower steps still occurred.

## Validation

An additional optimization pass narrows non-magnet pickup searches, reuses unchanged dense food-grid cell snapshots and sorts only newly visible food for each client. A magnet collected during the current tick still takes effect immediately. In the same seeded 300-bot scenarios before and after this additional pass, fresh/grown median simulation times fell from **14.30 / 22.36 ms** to **8.16 / 13.50 ms** (about **40% less**). The 95th-percentile times fell from **23.60 / 47.01 ms** to **15.61 / 25.00 ms**; active counts, food totals and deaths matched. These measurements concern server simulation cost, not a guaranteed client FPS increase.

The full Node suite and browser suite verify gameplay, private admin access, saved bot progression, power-ups, skins, movement, collisions, huge worms, death/replay and profile resets. Additional tests cover spatial boundaries, fine food indexing, an immediate magnet pickup, worker bitmap equality, exact spline coordinates and seeded old/new simulation parity. Browser tests exercise the native hidden/re-entry protocol after teleporting and growing another player.

Pixel comparisons against the prior 2017 renderer showed **zero changed pixels and zero geometry differences** in five scenes covering normal and giant boosted worms, zoomed in and zoomed out. In the normal comparison scene, draw operations fell from 2,215 to 782 per frame. The comparison intentionally uses a software canvas for deterministic pixels, so those frame timings are not normal GPU-rendered FPS measurements.

## Mature-arena pass — November 5, 2026

The mature benchmark starts 300 bots at 10,000–200,000 score, with many bodies already at the 200-control limit. This exposes costs hidden by fresh-bot benchmarks. It retains the normal delayed respawns, which start at 16 score.

- Safe-spawn searches build body/chunk bounds once per spawn, then retain the same exact nearest-point clearance and candidate selection.
- Long collision spines reuse point buffers. Swept bounds for blocks of 32 body segments reject distant blocks before the original contact tests.
- Tail stacking moves points in place in ascending order; source indices are always ahead of their destinations. Server growth also reuses a typed scratch buffer.
- Spatial and fine pickup indexes use exact packed integer cell keys, with a string fallback outside the supported coordinate range.
- Batch deaths share a drop-budget queue. Old stacked food piles recompute cell insertion minima lazily, avoiding a full pile scan after every deletion.
- Bot search bounds account for the bot's existing skill without changing its chosen target or reaction schedule.

A paired, unprofiled run kept the previous head size fixed to isolate performance: median step **38.78 → 34.41 ms**, 95th percentile **100.43 → 63.34 ms**, and slowest sampled step **779.46 → 197.67 ms**. Active count (279), food total (71,283) and deaths (92) matched. These scenes still exceed the 25 ms step budget; this is a reduction in stalls, not a claim that all 300 giant worms run without lag.

The requested head hit radius subsequently increased from 0.56 to **0.68** body radii. Border contact uses the same larger head circle. A more severe browser stress fixture can immediately replace every death with another large bot (`BENCH_MATURE=1`), unlike real gameplay. Its 20-second run kept 300 bots active with no client errors, but still reached CPU limits (about 44 client FPS and 11 server ticks/s here). This fixture intentionally sustains crowded large-body deaths and respawns.

New checks cover pooled spline equality, indexed versus exhaustive swept-body contacts, in-place versus copied tail growth, bulk pile deletion order, exact crowded mature-spawn positions, and the enlarged hitbox. The Node suite passes 112 tests.

Use `BENCH_SCENARIOS=mature node tools/benchmark-300.cjs mature` for the seeded mature simulation. `BENCH_MATURE_BASELINE=1` optionally loads the pre-pass snapshots retained in `.runtime/mature-performance/`. Use `BENCH_MATURE=1 BENCH_SCORE=16` with the browser benchmark for the harsher fixture (set these as PowerShell environment variables on Windows).

## Follow-up for the running slow arena

The actual long-running server initially measured roughly **27 ticks/s** against its 40-tick target. A live CPU profile identified full-arena expiry scans, copying old bodies, repeated bounds calculations, repeated bot food-priority scans, and whole-history JSON encoding on the main thread. The captured arena contained 248 live worms, 68,552 foods and 13,239 saved profiles.

Food now uses an indexed expiry heap and a sorted death-food index. Shared food prototypes notify the indexes when expiry, source, kind or nourishment changes; externally inserted plain objects retain a scan fallback. Deleted foods leave the heap immediately, avoiding a growing tombstone queue. Bot search bounds persist for unchanged cell snapshots and invalidate with metadata edits.

Movement writes into a second reusable body buffer, preserving the previous body without copying every control point. Movement calculates its bounds during the same pass; conservative merged bounds retain the precise swept collision checks. The saved arena replay produced an identical full-state SHA-256 hash before and after the changes, including worms, foods and records.

Leaderboard workers load the existing save, apply changed profiles, serialize and replace the JSON file off the game thread. Full resets send a full snapshot. New tests cover changes arriving during saves, history preservation, reset persistence, mutable food lifetimes, deletion and replacement, and priority-cache invalidation. The Node suite passes **119 tests**, plus browser checks for gameplay, movement, large worms, multiplayer streaming and profile resets.

In the captured-world simulation replay, median/p95 step times changed from **9.52 / 16.77 ms** to **5.76 / 10.83 ms** with equal final state. In the real-client replay with the large saved history, server rate rose from **36.8 to 39.9 ticks/s**, and the p95 complete update fell from **32.2 to 16.7 ms**. Browser FPS varied with visible bodies and timing; these measurements do not establish a consistent client FPS increase. A further live check of the updated production server measured approximately **40 ticks/s** with 296 bots.

The local diagnostics are `tools/profile-running-server.cjs PID` (10-second CPU sample) and `tools/profile-running-server.cjs PID snapshot` (aged-world capture). They verify the inspector's process ID and close their inspector session afterwards. `node tools/benchmark-captured-world.cjs` compares a retained capture with the before sources. `BENCH_CAPTURED=1 BENCH_SCORE=16` selects the captured-world browser fixture; add `BENCH_CAPTURED_BEFORE=1` for the before implementation. Set environment variables using PowerShell syntax on Windows. Captures, source baselines and reports remain under `.runtime/slow-profile/`.

## Repeat measurements

- `npm test` runs automated checks.
- `npm run benchmark:300` measures two seeded 300-bot simulation scenarios using the current 65,000-sweet target.
- `npm run benchmark:browser:300` starts an isolated server on port 3117 with all 300 bots alive, using immediate replacements only in the benchmark. It uses the real 2017 canvas client and a 1,000,000-score player. Set `BENCH_SCORE=16` for the fresh-worm view. Normal gameplay retains the existing respawn delay.
- Reports and screenshots are saved in `.runtime/performance-300/`; optional old/new parity checks use the pre-change sources saved there.

Performance depends on the visible scene and hardware. The original canvas renderer is still costly with very large worms and dense glowing food. These changes improve capacity substantially; they do not guarantee zero lag or a fixed frame rate in every scene.
