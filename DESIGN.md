# SHAFTERMATH

A browser action RPG. Diablo 1's shape (one town, one descent) with Diablo 2's loot, in an infested mining colony.

## Agreed in the interview

| # | Topic | Decision |
|---|-------|----------|
| 1 | View | Isometric. Started as simple drawn shapes; now real-time 3D seen from the same fixed angle, with the 2D version kept as a fallback |
| 2 | Controls | Click to move or WASD, plus full Xbox controller support (Bluetooth or USB), menus included |
| 3 | Setting | Infested mining colony: frontier town above, alien swarm below |
| 4 | Classes | Marine (guns and melee), Psion (caster), Engineer (drones and turrets) |
| 5 | Dungeon | One descent: 16 random floors in 4 zones, a boss per zone, lifts that unlock. Zone 1 first |
| 6 | Loot rate | D2 style: lots of junk, uniques and set items properly rare |
| 7 | Runewords | "Protocols": data chips socketed in the right order |
| 8 | Inventory | D2 grid with auto-sort |
| 9 | Death | Corpse run, plus optional Hardcore |
| 10 | First version | Zone 1 with every system working, content added after |
| 11 | Co-op | Up to 4 players on the same Wi-Fi or network, Windows and Mac mixed, no game server. Difficulty scales with the players on a floor |

## Defaults chosen without asking

- **No build step.** Plain JavaScript modules, no dependencies. GitHub Pages serves the folder as it is.
- **Saves** live in the browser (localStorage), with export and import to a file.
- **Threat Levels.** Killing the zone boss unlocks a harder run of the same floors (3 levels, the last one called Threat Level Midnight), like D2's difficulties. Without it, four floors would never reach the item levels where the best loot drops.
- **Scanning** is D2's identify. Magic and better items drop unscanned.
- **Black market** is D2's gambling.
- **Same mine until you reseed it.** Start a new shift at the lift for a fresh layout and fresh monsters. A body left behind is brought up to town.

## The mine fights back

- **Cover** (`COVER` in `src/game/path.js`). Rocks, chests, machinery and other solid scenery stop shots, yours and the monsters'. Ranged monsters move until they have a clear shot. Pierce is a % chance, rolled for each thing a shot meets, and works on enemies and scenery. The mine's own walls always stop a shot.
- **Breakable scenery** (`src/data/scenery.js`): how many hits each thing takes and what it is made of. Broken things leave rubble you can walk over, and shots leave chips on the floor.
- **Hazards** (`src/game/traps.js`): burning vents, drill spikes and coolant leaks. They hurt monsters too, apart from bosses. None are placed in the start, Cutter or boss rooms.
- **Hidden rooms** (`vaults()` in `src/game/mapgen.js`): about one a floor, behind a cracked wall, with a rich chest and an elite pack that sleeps until the wall comes down. Every other room can be reached without breaking anything, and a test checks that on 300 mines.
- **Elite packs** (`ELITE_MODS` in `src/data/monsters.js`): every floor has at least one named leader and one group of champions. Leaders gain an affix with each Threat Level and on the deeper floors, and pass one on to their pack.
- **Two weapon sets.** Only the set in your hands counts.

## Layout

| Folder | Holds |
|--------|-------|
| `src/data` | Content only: item bases, affixes, uniques, sets, chips, Protocols, classes, monsters |
| `src/game` | Rules: item rolls, hero stats, map generation, combat, skills, AI, world loop |
| `src/render` | Drawing: picks 3D or Classic 2D (`create.js`), labels, bars, minimap, icons, and the Classic 2D look |
| `src/render/gl` | The 3D engine: models, shaders, lighting, effects, and the pictures made from the models |
| `src/net` | Co-op: finding a game (`lobby.js`), the direct link (`link.js`), who decides what (`party.js`), and checks on everything received (`pack.js`) |
| `src/ui` | HUD, panels, title screen, controller menu navigation |
| `src/core` | Input, sound, saves, helpers |
| `tests` | Rule tests, run with `npm test` |
| `Play on Mac.command`, `Play on Windows.bat` | Double-click to start the local server and open the game. They use the computer's Node.js, or download a pinned, checksum-checked copy into `.runtime`. To update it, change the version and the hashes from `SHASUMS256.txt` in both files |
| `tools` | `npm start` runs it locally, `npm run odds` measures the loot, `npm run bot` plays it without a screen to compare classes, `npm run team` does the same with groups of one to four |

To add an item, set, Protocol or monster, add an entry in `src/data`. Nothing else should need to change unless it does something new.

## Co-op

**To play:** the host double-clicks `Play on Mac` or `Play on Windows` (or runs `npm start` and opens the address it prints), picks a character, then Menu, Play with friends, Open to this Wi-Fi. The others open the address shown there in Chrome or Edge and choose Join. Firefox does not allow controllers on plain `http` addresses.

- **Who decides what.** Every browser runs its own character completely, so moving and aiming never wait for the network. The host's browser runs the monsters on every floor that has a player on it, and passes messages between the others. Browsers talk directly (WebRTC data channels).
- **The local server** (`tools/lan.mjs`) only hands out the game and introduces the browsers. It answers this computer alone until the host opens the game, then gives the network `index.html`, `css` and `src` and nothing else. It closes when the host stops.
- **Scaling** is `CROWD` in `src/data/monsters.js`, counted per floor. Extra players mean more life and damage, more monsters digging up when a pack wakes, and more help for the boss. Bosses and pack leaders gain less damage per hit, so they do not kill in one blow. Check changes with `npm run team`. On the last check, groups of 2 to 4 took 10 to 12 minutes per Threat Level and went down about once each on Threat Level Midnight. A lone bot goes down far more often there, so company is still a real help.
- **Rewards.** Everyone on the floor gets full experience and rolls their own loot. Items dropped from a bag can be picked up by anyone, first come first served.
- **Going down.** With teammates in the game you are down, not dead, until you give up. Someone standing next to you gets you up. The usual price (credits, gear on your body) is paid only if you give up. In Hardcore, giving up is final.
- **Dueling** (`src/game/duel.js`, `src/net/referee.js`). With company, a fight promoter turns up in town. Challenge any teammates, and everyone who accepts goes to an arena: last one standing wins. Each opponent has a stand-in among the arena's monsters, so every skill works on them with no extra rules. Hits are scaled by `DUEL`, one hit takes a quarter of a life at most, and everyone gets two stims and two cells. Nothing is lost, even in Hardcore, and anyone taken from the mine gets a free beacon back.
- **Bodies left in a host's mine** stay with the character (`hero.away`) and turn up in their own town, so gear is never lost with someone else's game.
- **Characters belong to an address.** A browser keeps saves per address, so if the host's address changes, friends need Export save and Import save to bring a character along.
- **Changing messages?** Raise `VERSION` in `pack.js`, and check every new field there. Never use anything received as it came.
- **Testing.** `tests/coop.test.mjs` and `tests/duel.test.mjs` join real games in memory. `tests/lan.test.mjs` checks what the network can reach.

## Graphics

Everything is made by code when the game starts. There are no image or model files and no libraries.

- **Models** (`gl/models.js`, enemies in `gl/swarm.js`) are sculpted from simple solids by `sculpt.js`, in background workers. To add one, add an entry there. `stain` paints blood, rust or grime onto a shape without changing it.
- **Surfaces** (`gl/bake.js`): 20 painted materials, such as rock, plate, shell, flesh, bone and hide. Flesh also lets some light through.
- **Movement.** `gl/rig.js` poses heroes, townsfolk and machines. `gl/beasts.js` moves the enemies: no recorded animation, each one keeps its own speed, recoil and foot positions, so planted feet stay put. It also handles how they fall when killed. A new enemy `look` needs a pose there.
- **Smoothness.** Each frame is joined with the ones before it (`JOIN_FS` in `shaders.js`), which smooths edges and adds detail. Anything that moves must be drawn between `own(it)` and `own()` in `renderer.js`, or it will smear.
- **Lighting** (`shaders.js`, `renderer.js`): every lamp, shot and spell casts real light, with a shadow-casting lantern on the hero, fog, glow and reflections.
- **Fire, smoke, blood and sparks** (`effects.js`) are Gaussian splats: thousands of soft, lit blobs. Solid things stay as models, because those have to move, change colour and take light.
- **Quality** is a setting: Auto, Ultra, High, Medium, Low, Classic 2D. Auto lowers itself if frames arrive late. If 3D is missing or fails, the game carries on in Classic 2D.
- **Interface.** `studio.js` photographs the 3D models. That gives the item icons, the class portraits and the metal of the HUD, panels and buttons (`src/ui/skin.js`). `skillart.js` paints the skill icons, and `src/ui/orbs.js` draws the liquid in the life and energy orbs. Slot positions in `css/style.css` must match `HUD_SLOTS` in `gl/models.js`.

When testing, don't draw hundreds of frames back to back: call `gl.finish()` after each one. Without that, a test filled the graphics memory and macOS had to restart the graphics chip.

## Next up

- Co-op on real hardware: a second computer, Windows, and a controller on each
- Zone 2 (floors 5-8), with its own monsters, tiles and boss
- Fourth skill tier per branch, more uniques and sets
- Balance from real play. The bot says the Engineer is too safe: it hardly ever dies, even at Threat Level Midnight
