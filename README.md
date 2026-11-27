# Meridian Valley Run

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/yorstann/meridian-valley-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/yorstann/meridian-valley-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A 3D flight game built from scratch in hand-rolled WebGL — no libraries, no network, fully offline. One named valley, **Meridian Valley**, runs north to **Mount Meridian** (520 m, snow-capped) and south to the sea: a winding river, patchwork farmland, pine forests on the walls, three villages on the floor, and three lit airfields — **Meridian Field** (Runway 09), **North Field**, and the remote **Far Strip** — joined by the **Meridian Gate** pass. The jet flies *through* the valley, low and close behind a chase camera, never above a flat map.

## What is new in this version

- **Named places you can see.** Lit airfield name boards stand at every field, the Meridian Gate pass is signposted between the peaks, and the river and villages are labelled on the minimap and called out by the tower. The valley has a name everywhere the player looks, not just in the title.
- **A visibly built aircraft.** The jet has a fuselage, swept wings with red/green tip lights, a tail fin, a glinting canopy, an orange livery stripe and an afterburner glow — it reads at chase distance instead of a grey slab.
- **A living golden hour.** A low sun disc with glow, windsocks at every field, runway edge lights, smoke columns rising from the fires, water shimmer on the river and sea, birds over the valley, and a gear-down state on approach.
- **A payoff.** Finishing a mission earns a flyover past the destination and a **MISSION COMPLETE** banner, not a quiet text panel.

## Five missions

1. **Golden Hour Run** — thread 6 gold rings down the valley, land at North Field.
2. **Fire Bomber** — scoop water low over the river, douse 3 wildfires on the east wall, land at North Field. Water weight makes the jet heavier.
3. **Supply Drop** — drop 4 parcels on the valley markers (accuracy scoring), land at North Field.
4. **Crosswind Courier** — a dusk run with a crosswind and a **graded landing** (PERFECT / GOOD / ROUGH).
5. **Night Mail & Rescue** — night rain: land at the remote Far Strip, pick up the hiker, bring them home.

## Systems

- Weight and stall: water and cargo change how the jet climbs; slow + nose-up stalls.
- Fuel, damage and 3 lives; credits and a shop with upgrades between missions (bigger tank, engine tune, handling).
- Cockpit camera (C): a full POV cockpit — six live dials, two glass MFDs (map + engine), throttle and flap levers, yoke, rain on the canopy, speed and altitude tapes.
- Tower radio, live minimap with labelled places, combo scoring, graded landings, procedural WebAudio engine and wind.

## Controls

Arrows steer · Shift / Ctrl throttle · B drop water or parcel · G gear · F flaps · C cockpit · P pause · M sound · Space start / advance.

## Play it

```sh
# serve game/ with any static server, then open http://localhost:8080
python3 -m http.server 8080 --directory game
```

No build step, no network request. Deterministic staged screenshots: `game/index.html?shot=cover&seed=1` (and `cockpit`, `fire`, `landing`) — see `shots.json`.

## Screenshots

![Cover — low chase through Meridian Valley, ring ahead, Mount Meridian beyond](screenshots/01-cover.png)
![Cockpit in night rain over Far Strip](screenshots/02-cockpit.png)
![Fire Bomber — water drop on the east wall](screenshots/03-fire.png)
![Graded landing on final to North Field](screenshots/04-landing.png)
