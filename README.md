# Wormate.io 2017 local restoration

A working local game built around the recovered January 2017 Wormate.io canvas engine and archived textures. The downloaded HTML, asset folder and HAR remain untouched.

## Play

Double-click **Start-Game.cmd** to start the server in the background and open **http://localhost:3000**. Closing the browser or launcher leaves the arena running. **Stop-Game.cmd** stops the background server. For development, `npm start` runs in a terminal; Ctrl+C stops that process.

Automatic background startup is installed for your Windows sign-in through the **Wormate 2017** shortcut in your Startup folder (`Win+R`, `shell:startup`). Delete that shortcut to disable automatic startup. The PC must stay awake for the server to run. Closing the game tab ends your worm's run, but the arena and bots continue. Restarting Windows or the server creates a fresh arena. Background logs and a private copy of Node.js are stored in `.runtime`.

Move the mouse to steer. Hold the mouse button, Space or Shift to accelerate; boosting spends mass. Eat food to grow. Hitting another worm or the arena wall ends your run. Click **Continue** after dying to return to the menu. Escape does not leave a match; there are no corner Leave/Admin buttons. F2 still opens the admin panel.

Thickness grows faster with mass, normal turns are wider, and boosting increases the turning radius further. The enlarged forward head hitbox triggers border deaths on contact; those deaths leave no food. Other deaths retain their random 55–70% mass drops. Sweets, bottles and death food stay at least 30 units inside the arena boundary.

Long-session performance uses indexed food expiry, cached food priorities and reusable body buffers. Leaderboard encoding and atomic saves run on a worker, with only changed profiles copied from the game thread during routine saves. Existing JSON score files and reset options remain supported.

The 2017 server now starts with **300 bots**. Set the `BOTS` environment variable to choose another initial count. The original food supply, movement, bot AI, collision rules, skins and admin access are preserved. The latest performance work is described in PERFORMANCE-300.md.

After a death, **Continue** returns to a clean menu. Nickname and skin stay selected; the old socket, powers, size, camera and match overlays are reset, so you can start again immediately.

Rendering skips off-screen food artwork and glow images while preserving native alpha state. Worms skip drawing only when their full displayed body and glow are outside the canvas, using the actual canvas transform and conservative artwork margins. Partially visible worms retain their original drawing order, textures and effects. Remote worms keep their normal prediction and head updates while display-curve and body-angle calculation waits until drawing is needed; canvas-matrix properties are read once per visibility check. Interpolation, the server tick rate, movement, AI, collisions, pickup rules and the other balance settings remain unchanged. The server reuses a food spatial index while preserving pickup/visibility order, rejects clearly distant collision candidates before the existing precise checks, writes binary packets into growing buffers, and shares common worm/minimap data across players within each tick. The food index uses additional memory to avoid repeated full-map scans.

Performance validation includes byte-identical packets, full seeded simulation-state comparisons against a frozen pre-optimization reference, and pixel-identical render comparisons for normal, boosted 80-million-score and zoomed scenes. Run `node tools/benchmark-performance.cjs before` and `node tools/benchmark-performance.cjs after` for the isolated server benchmark; results go to `research/performance/`. The browser rendering benchmark pins its canvas to a consistent software backend for pixel comparison, so its timings are not promised GPU frame rates.

The supplied expanded skin atlas adds 51 patterned skins, for 93 selectable skins total. Only the original four added solid colours (35–38) remain; the extra solid colours (83–98) are no longer selectable or accepted by the server. Patterned saved IDs stay unchanged. Russia, France and Japan (39–41) use the supplied artwork. Added skins include holiday designs, candy/ice cream, flags, curls and geometric patterns. Frame boundaries and order are checked against overlapping pattern pixels; flag motifs cropped midway through a repeat are completed by shifting the supplied artwork over its matching base, with shading reapplied at the destination. Use the existing left/right skin arrows to browse. Bots use the same catalogue. `public/skin-catalog.js` shares valid IDs and sprite sequences between client, server and asset restoration; the supplied image is retained as `public/textures/skins-expanded.png`. Names for previously unknown patterns are descriptive labels, not historical unlock metadata.

Press **F2** for the small admin panel. Set/add score and size, give any timed power-up (or all with ×100 growth), clear powers, toggle invincibility, or teleport inside the arena. Your worm keeps moving while the panel is open; F2 or Escape closes it. Enable Invincibility explicitly if you want protection. Player controls apply only to the player owning that browser connection. Score and power duration have no configured maximum. Size/teleport changes synchronize the entire body to other tabs too.

Extra F2 options include infinite boost, spawning sweets/bottles, freezing/adding/clearing bots, camera zoom, a fitted hitbox overlay and resetting your worm. Player controls affect your own worm; arena tools change the shared local arena. Zoom and the hitbox overlay affect only your view. Clearing bots also cancels pending respawns; adding bots re-enables respawning. Bot, sweet and bottle amount fields accept custom positive whole numbers, with no configured admin spawn caps.

Steering now sends precise floating-point angles instead of 2.8-degree steps. Turns respond immediately to changes of aim with a bounded angular step, stable U-turn direction and analytic curved movement. Turn radius grows gently with the square root of body size, keeping large worms steerable; boost preserves the same turn geometry. This is reconstructed handling, not a verified copy of the original private server's physics. The server still accepts the old one-byte controls.

The current arena radius is 400 (800 units across), with a target of 55,000 ordinary sweets and 300 startup bots; every player, added bot and respawn starts at 16 score. Additional tabs on the same computer join the same arena. The server listens only on the loopback interface, so it is not exposed to the internet or other computers.

Dead worms leave a dense, scattered ribbon of varied sweets along their drawn body, with the archived orange/white glow. Larger deaths produce richer glow and wider trails. Total dropped nourishment remains 55% of the worm's mass rather than increasing with the number of candy sprites. Drops expire after three minutes, and the oldest are removed if the world exceeds 6,000 death-food pieces, to keep repeated deaths bounded. Density/glow tuning is a visual reconstruction from the supplied videos.

Food from a larger dead worm can be collected farther from the head, including by a small eater. This extra reach follows the source worm's size and is capped; the magnet adds its own reach. Ordinary sweets and bottle pickups retain their normal contact range. The exact original range formula is unknown.

Collect the original bottle pickups for temporary **25% extra speed while holding boost**, **sharper turning**, **magnet collection**, and **×2 / ×5 / ×10 food growth**. Recollecting a bottle refreshes its duration; distinct food multipliers stack multiplicatively (×2 × ×5 × ×10 = ×100), each with its own timer. The original HUD icons blink as effects approach expiration. The blue bottle improves maneuverability; it does not grant free boosting. These effect categories are described in the downloaded historical HTML; exact original durations, handling strength and stacking rules are still unknown.

Movement and collisions now run at 40 Hz, with input sampled every 16 ms. Collisions follow the renderer's subdivided body curve with a smaller head contact area, excluding the decorative glow. Speed-potion prediction runs at the same rate as the server; an unnecessary 100 ms future offset has been removed. The exact historical collision margins and turn limits remain estimates.

## What's recovered

- Original canvas renderer, movement interpolation, skin preview, skins, food artwork, background and eyes.
- Original 2017 guest handshake and binary WebSocket packet format.
- Archived Christmas logo, avatar and PT Sans font.

The main menu, Profile / Leaders / Settings tabs and death card follow the supplied historical screenshots, using the recovered logo, avatar, star, font and store badges. The death card omits Share. Profile totals persist in this browser. The Leaders tab remains available for local profile statistics, but the server does not collect or publish historical bot-score records. The live in-game ranking remains enabled and continues updating from active worms. Local coins/levels use reconstructed progression rules; no historical accounts are connected. Settings includes Logout (return to Guest) and a persistent reduced-effects option. The server simulation is newly implemented: movement, food, growth, timed power-ups, boost mass cost, bot steering, body collisions, deaths, respawns, leaderboard and minimap. Food uses the recovered eaten-by animation. Kill/headshot events are silent; their notification text is disabled. Equal head-on meetings kill both worms; a sufficiently larger head survives. This head-on rule is an estimate, not a recovered historical rule.

This is a playable restoration, not a recovery of the original private server or its exact balance. Original accounts, social login, ads and historical account progression are not implemented. See `RESTORATION-NOTES.md` for evidence and uncertainties.

No external site is contacted during gameplay. No Wayback connection is needed after restoration.

## Files and development

- `server.cjs`: HTTP server and archived WebSocket protocol.
- `admin.cjs`, `public/admin.js`: bounded player admin actions and F2 panel.
- `simulation.cjs`: arena simulation, ability definitions and documented estimated balance values.
- `geometry.cjs`: original body-centerline subdivision and continuous collision geometry.
- `death-food.cjs`: dense death-food placement along the original body curve.
- `public/original-game.js`: recovered original engine without the archived account/ad/social shell.
- `public/local.js`, `local.css`, `index.html`: local menu and input integration.
- `tools/restore-assets.cjs`: rebuild archived assets from the supplied HAR and downloaded game script (`npm run restore`).
- `tests/simulation.test.cjs`, `tests/geometry.test.cjs`: check ability effects/expiry, geometry, near misses, collision resolution and mass drops.
- `tests/*.spec.cjs`: real-browser checks of loading, movement, eating, boost, two-player joining, death/rejoining, ability packets, native HUD icons, silent kill events, speed-potion prediction and steering response. Run `npm install` and `npm test`; browser checks use installed Google Chrome on separate ports 3100–3102.

Node.js and the `ws` package are required to run. All archived game assets retain their original ownership.

Food spawning uses a scattered baseline plus small patches. Once per second, depleted areas around players are replenished toward 280 ordinary sweets within 35 units, with bounded top-ups. The arena starts with 150 bottles across eight types, with ×5 and ×10 less common; missing bottles refill in batches, and active player areas aim for two nearby bottles. Bottles are spaced apart and new ones stay clear of worm heads. Death drops do not reduce the ordinary food supply.

The blue zoom bottle widens the camera view for 30 seconds. The purple mass bottle instantly adds a random 50–200 score through normal tail growth; food multipliers do not multiply this grant. Bottles use artwork from the supplied `100700_portions.png`; the zoom HUD uses the blue plus icon from `100700_abilities.png`. F2 can grant the timed zoom effect or spawn a mixed set of all eight bottles. The magnet adds 2.2 world units of collection reach, reduced from 2.7.

Bots draw from 100,000 distinct player-style names, shared by initial and admin-spawned bots and shown in the game leaderboard. The pool mixes handles, first names, numbers, clan tags and nickname styles; it generates entries on demand. `BOT-NAMES.txt` lists the full pool and `npm run names:export` regenerates it. Bot names are selected against currently active names; historical bot identities are not stored.

After a bot dies, its replacement has a **97% chance of a new name** and a **3% chance of returning under the same name**. New names exclude active players. Bot high scores and historical bot profiles are not saved after death or server restart. Bots mostly prefer central destinations while retaining outer trips; small bots focus on ordinary food, then improve their food choices and danger awareness as they grow. The protocol's available worm IDs and computer resources constrain very large admin spawns.

All initial worms, joining players, admin-added bots and bot respawns start at exactly 16 score (0.32 mass). Initial bots no longer receive random or pre-grown mass. The original client’s loading/reset mass is synchronized, and tiny float32 score-rounding errors are corrected so a score-16 spawn displays 16.

Above 500,000 score, an additional gradual turning-weight curve widens turns: 1.4× the otherwise calculated radius at 1 million, 1.8× at 2 million. Handling below the threshold stays unchanged, with no sudden step at 500k. Boost and agility preserve their existing relative effects.

F2 → **Profiles & leaderboard** provides profile-reset controls. Personal profile resets still work through the browser profile and reset epochs. Historical bot leaderboards are disabled; the live in-game ranking is unaffected.

Progression awards one coin per 2,500 earned score, one XP per 1,000 earned score, plus one survival XP per ten seconds. Level 2 now needs 3,000 XP; each subsequent level costs 3,000 × current level, making leveling three times harder. Existing XP and coins stay intact; player and bot levels are recalculated using the harder curve. Bots earn persistent XP from new score growth and survival across lives, shown in Leaders.

Turning above 5 million is eased: the extra turn-weight curve keeps the 500k–2m tuning, then increases more gently beyond 2m. At 5m its additional radius penalty is about 14% smaller than the previous curve.

After death, the results card appears after three seconds with a 650 ms fade. The connection stays open as a spectator at the death location, so nearby worms, food, leaderboard and minimap keep updating behind the card. Continue closes that connection and resets the menu. The admin panel blocks accidental steering/boost input while editing, but movement and the world continue.

Large-worm death-food pickup reach is capped at 5 world units (previously 4), plus the eater’s radius. Smaller drops retain their existing size-based reach, and the magnet still adds its normal bonus.

Collision accuracy: head/body contact now follows both worms over the same 25 ms interval, rather than sweeping the head against the other worm’s final body position. This prevents contacts between positions occupied at different times and catches moving bodies crossing a head. Regression checks compare server sizes, body following and subdivided centerlines directly with isolated methods from the downloaded January client, across small and giant worms. Turning-rate constants and collision margins remain reconstructed server rules.

## Playing with friends over the internet

Double-click Start-Multiplayer.cmd to start the local server and a temporary Cloudflare public link. Share the HTTPS URL printed in that window; the current URL is also saved in .runtime/public-url.txt. Keep the PC awake and connected. Restarting the tunnel creates a new URL. Double-click Stop-Multiplayer.cmd to close public access while keeping the local game running. The public tunnel does not automatically start at Windows sign-in.

On the public HTTPS game link, press **F2** and sign in using the private key in `.data/admin-key-3000.txt` on the game server. That file is generated automatically, stays outside the public web folder, and must not be shared with players. Sign-in lasts 24 hours in that browser. Signed admin tokens are checked for every WebSocket command; other players cannot gain access by choosing your nickname or modifying the client. To rotate the key and invalidate existing sessions, stop the server, delete that key file, and restart to generate a new one. Direct localhost access on the host computer still opens F2 without login. When moving the game to another computer, transfer the updated source and restart it there; it uses that server's key file. The game remains bound to loopback; no router port forwarding is needed for the tunnel.

**F2 → Profiles & leaderboard → Reset my leaderboard stats** clears only this browser profile's high score, kills and headshots, and excludes its current worm from leaderboard records until the next spawn. XP, coins, survival statistics and other profiles stay intact. This also updates other tabs sharing that browser profile. It does not change the worm's actual mass or the live arena ranking.


## 300-bot checks

`npm run benchmark:300` measures seeded simulation workloads. `npm run benchmark:browser:300` starts an isolated server on port 3117, holds 300 bots alive through immediate test-only replacements, and measures the real 2017 canvas client. Set `BENCH_SCORE=16` for a fresh-worm view; its default score of 1,000,000 exercises a larger body and camera. Raw results are saved under `.runtime/performance-300/`. The regular game retains its usual respawn delay.


### Server variant: no historical bot leaderboard

This build intentionally matches the Warmy-style split: the in-game live top-10 leaderboard is still sent to clients (binary packet type 3 and the JSON `leaderboard` update). Historical bot score collection, bot-record API output, bot-score disk files, and the background bot-score writer are disabled. The client UI and its live leaderboard rendering are not hidden or removed.
