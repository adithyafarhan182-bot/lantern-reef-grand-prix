# Lantern Reef Grand Prix

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![make.fun rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/adithyafarhan182-bot/lantern-reef-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![make.fun reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/adithyafarhan182-bot/lantern-reef-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

A sunset kart racer for the browser, built for the make.fun bounty
[best-kart-racer-game-20261222-1600](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
New to make.fun? Join with my referral: https://make.fun/r/mgwpv082

Eight karts race three laps around a lighthouse reef at dusk. Drift the
bends to charge a two-tier boost, snatch lantern crates for items, collect
coins for top speed, and risk the rickety pier shortcut across the bay.

## Items

- **Paper Rocket** — homes in on the kart ahead and spins it out once.
- **Bubble Shield** — absorbs one hit.
- **Ink Slick** — a slippery puddle dropped behind you.
- **Coin Magnet** — pulls nearby coins into your kart.
- **Lantern Boost** — a burst of lantern light.

Trailing racers draw stronger items, so comebacks stay alive to the line.

## Controls

- `W`/`↑` accelerate, `S`/`↓` brake/reverse, `A` `D`/`←` `→` steer
- `SHIFT` drift — hold through a bend, release for boost
- `SPACE` use item, `P` pause, `M` mute
- Mouse: click START, hold and drag to steer

## Play

Serve the `game/` folder with any static file server and open
`index.html`, or just open the file in desktop Chrome. No build step, no
network requests: every script, style and sound is local (audio is
synthesised with WebAudio).

## Layout

- `game/index.html` + `game/css/style.css` — page, HUD and overlays
- `game/js/track.js` — circuit spline, pier shortcut, crates, coins, scenery
- `game/js/karts.js` — racer roster and the driving/drift model
- `game/js/items.js` — item draw, rockets, slicks, pickups, particles
- `game/js/ai.js` — rival drivers: racing line, braking, drifts, item use
- `game/js/render.js` — canvas scene: reef, track, karts, effects
- `game/js/hud.js` — lap/position/timer, standings, minimap, results
- `game/js/audio.js` — WebAudio synth for engine and effects
- `game/js/main.js` — race states, input, camera, game loop
- `main.ts` — copies `game/` + `screenshots/` to the output directory and
  writes `dossier.json` via `vendor/makefun-game.ts`

## Screenshots

`screenshots/` holds four real browser renders: the countdown grid, an
item fight by the pier, a final-lap drift boost, and crossing the finish
line in the lead.

## License

MIT — see [LICENSE](LICENSE).
