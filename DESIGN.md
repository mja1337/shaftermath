# SHAFTERMATH

A browser action RPG. Diablo 1's shape (one town, one descent) with Diablo 2's loot, in an infested mining colony.

## Agreed in the interview

| # | Topic | Decision |
|---|-------|----------|
| 1 | View | Isometric. Started as simple drawn shapes; now real-time 3D seen from the same fixed angle, with the 2D version kept as a fallback |
| 2 | Controls | Click to move or WASD, plus full Xbox and PlayStation controller support (Bluetooth or USB), menus included. Thumbs on a phone, added later |
| 3 | Setting | Infested mining colony: frontier town above, alien swarm below |
| 4 | Classes | Marine (guns and melee), Psion (caster), Engineer (drones and turrets). The Hewer (close combat, no guns) came in December 2026 |
| 5 | Dungeon | One descent: 16 random floors in 4 zones, a boss per zone, lifts that unlock. All four are built |
| 6 | Loot rate | D2 style: lots of junk, uniques and set items properly rare |
| 7 | Runewords | "Protocols": data chips socketed in the right order |
| 8 | Inventory | D2 grid with auto-sort |
| 9 | Death | Corpse run, plus optional Hardcore |
| 10 | First version | Zone 1 with every system working, content added after |
| 11 | Co-op | Up to 4 players (6 since December 2026) on the same Wi-Fi or network, Windows and Mac mixed, no game server. Difficulty scales with the players on a floor |

## Defaults chosen without asking

- **No build step.** Plain JavaScript modules, no dependencies. GitHub Pages serves the folder as it is.
- **Saves** live in the browser (localStorage). A backup is one file with everything (`src/core/save.js`). A link carries one character, squeezed into the part of the address after `#`, which browsers never send to a server (`src/core/code.js`). `against()` compares when each copy was last played, and the later one wins.
- **Safari forgets.** It deletes what a page has stored after a week without a visit, unless the game was opened from the Home Screen, which has its own separate store. `src/core/keep.js` knows which browsers do this, asks the others to keep the saves, and decides when the title screen offers a backup.
- **Nothing from outside is trusted.** Every character from a file or a link goes through `sound()` in `src/game/check.js`, which refuses unknown classes, items and skills, impossible numbers, and any text that could be read as part of the page. A new field with free text in it needs a line there.
- **Problem reports** (`src/ui/tell.js`) hold the place, the mine's number, the build, the device, frame times and recent errors. No names.
- **Threat Levels.** Killing the last boss unlocks a harder run of the same floors (4 levels, the last one called Threat Level Midnight), like D2's difficulties. Without it, twenty floors would never reach the item levels where the best loot drops.
- **Scanning** is D2's identify. Magic and better items drop unscanned.
- **Black market** is D2's gambling, with a choice: a crate holds three things, and you keep one. What is in it is saved before the reels turn (`hero.crate`, `src/game/gamble.js`), so closing the game neither loses it nor rolls again.
- **A mine for each Threat Level,** and the same one until you ask for another. Contracts do not change it (see "Contracts"). "New mine, no contract", at Dot's desk, digs a fresh layout with fresh monsters and bosses, and a body left behind is brought up to town.

## The first ten minutes

- **The tutorial** (`src/ui/lessons.js`) is a new character's first trip down and back, in eleven steps: walk, take the lift, fight, use a skill, heal, pick something up, scan it, wear it, open a beacon home, look in the stash, go back down. A card at the top says what to do, with the right buttons for a phone, a keyboard or a controller, and stays until it is done. An arrow points at the thing, or the way to it.
  - **Nothing can block it.** `LESSONS` says for each step where it can be done and when it counts as done, whether anybody asked for it or not. So a friend can pull somebody to another floor, or they can die, and it goes on with whatever makes sense there. What a step uses up is given back. If nothing worth scanning has dropped, something does.
  - **It is kept on the character** (`hero.lesson`), so it survives a reload, and each player in a team has their own. Nothing about it is sent.
  - **Skipping it.** There is a switch when you make a character, a button on the card, and an entry in the menu, which also brings it back. The switch starts at On until somebody has finished or skipped the tutorial in that browser. The hints below then take over. While it runs, only what cannot wait is hinted at.
- **Things put themselves on.** Anything you pick up goes straight into an empty place if you can use it (`placeFor` in `hero.js`). It never replaces what you wear, and it leaves things alone while your own gear is lying on a body somewhere.
- **Click the thing itself.** The item on the ground can be clicked as well as its name. Plain items no better than yours get small, dim names, so good drops stand out.
- **A quiet mark for loot worth taking.** Unique, set and One of a Kind drops keep their beams. Pause or Menu, then Loot, has toggles for Upgrades, Asset Register and Protocol bases (`settings.loot` in `src/core/save.js`). All three start On, and a missing key stays On. A filter only adds a faint floor ring and a small pip on the name plate (`worthCue()` in `src/game/items.js` and `src/game/hero.js`). Every item keeps its name. Pickup, tap-to-loot and the dim names of `dull()` stay as they are. Upgrades mark scanned gear that Fit Check calls better and wearable now, whites included. A white with more armour is not an upgrade if the worn piece wins on its affixes. Unidentified magic and rare drops stay unmarked until they are scanned. The Register toggle marks a unique, set piece, One of a Kind or finished Protocol that is not yet entered, even while it is unscanned. Protocol bases are plain whites whose sockets can still run a Protocol that is not in the Register. A white with one socket never counts, and neither does a white with none.
- **One hint at a time** (`src/ui/hints.js`). Each shows for about seven seconds, when it first matters, and never again for that character. They wait while a panel is open.
- **The Engineer starts with a drone and a turret** (`startSkills` in `classes.js`). With the drone alone, bots died on floor 1 in 6 of 60 runs. With both, in none.
- **Panels open side by side in the middle,** at any width, so nobody on an ultrawide screen has to turn their head.

## Fighting

- **Moving while attacking** (`BRACED` in `src/game/player.js`). With the keys or the stick you keep moving while you shoot, cast or swing, at under half speed and still facing the target. Clicking to move works as it always did.
- **Attack keys.** Space is the main attack, Shift or R the second. Shift with a click still means "attack without moving" for people who walk by clicking, so `second()` in `src/ui/controls.js` waits a moment to see which it is. R exists because five quick taps of Shift open Sticky Keys on Windows.
- **Machines are helpers, not a wall** (`LURE` in `src/data/monsters.js`). Most of the swarm ignores them and goes for a player. Leaders and bosses always do. Only a Siege Walker still draws them, when it is much closer than you are. What machines deal and withstand grows more slowly per skill level (`machineSd`) than spells do.
- **Strong skills recharge** (`cd` in `src/data/classes.js`). The plain attack and the first skill of every fighting branch are always there. Everything that hits harder takes 1 to 6 seconds, and the hardest hitters take longest. Hold the button and it goes off again as soon as it is ready. Cast speed shortens it, at half its strength (`recharge`). At first the Marine died nearly three times as often, because Railshot and Seismic Slam are most of what they do. Those two now hit harder and take 1.6 seconds, and leaders that heal do it 30% more slowly, because nobody can out-hit them with one skill any more.
- **Every skill has two versions** (`src/data/forms.js`, 72 in all). Before, the last new skill came at level 8 of 54, and after that points only made numbers bigger. Now the fifth point in a skill asks how it should work from then on, so there is something new to decide about every five levels, and two Marines need not play alike.
  - **The rules.** Five points of your own, so gear does not bring it forward. The first choice can be made anywhere, down in the mine too. Changing it is free, but only in town. Starting your skills over clears it.
  - **Each version works differently, and you can see it.** It is never only a bigger number. Machines are built from different parts, a small mark on the skill bar says which one you have, and the choice shows both side by side with their numbers.
  - **Where things are.** `forms.js` in `src/data` holds the names, the numbers (`V`, `KIT`) and what the cards say, so the card and the rule cannot disagree. `S.sk(id)` gives a skill as this character has it, and `S.form(id)` is 0, 1 or 2. What happens after the button is pressed (shots that jump or steer, ground that stays behind, being hit) is in `src/game/forms.js`.
  - **In co-op** the player whose skill it is works everything out, as with every hit. Friends are only told which version a machine is, and how high somebody has jumped.
  - **Whose points count.** Only your own, so that taking a ring off in a fight never changes how a skill works. The Skills menu shows the two apart, as 4+1, and says so under a skill that gear has lifted to 5. The choice opens with the fifth point and takes nothing for the first 0.6 seconds: whoever was still pressing the button used to pick the first one without seeing it.
  - **How they were balanced.** The aim: the two versions of a skill about as good as each other, and only a little better than the plain skill. Whole runs were no use for this, because one lucky weapon can halve the deaths. Instead, the same saved characters played their next floor twice with the plain skill and with each version: 15 of each style at levels 15 to 28, and 12 to 16 of each on Midnight. On Threat Level 1, one version means losing about 6 to 11% less life. A full set of them means about 15 to 30% less on Threat Level 1. On Midnight it runs from no difference (Psion, Engineer) to about 40% less (a Brawler with every first version). For scale, 7% more life and damage for every monster takes back about 15 to 18%.
  - **What had to change.** Ricochet and Crusher were far too good. Full Circle and Aftershock were too, because of how long they stunned, not how hard they hit. Heavy Gun was worse than the turrets it replaces until it could knock things back, and Dig In was the wrong choice on Midnight until standing still also protected you. Part of the trouble was the bots: they counted guns left behind in other rooms as still in use.
- **Machines are put together, not conjured** (`setup`). A drone takes 0.8 seconds and a Siege Walker 2, standing still, while it comes up out of the floor. In return both have nearly half as much life again. Longer than that (1.2 and 2.8) and the Engineer died twice as often, nearly always in the middle of a fight with a leader. Walking off or doing something else stops the work, and the energy is only spent once it stands. Turrets, pylons and mines are dropped as before, because they are what an Engineer does when cornered.
- **What wrecks a machine** (`RUIN`, `SEEP` in `src/game/traps.js`): a live cable takes about a third of its life each time and stops it for a moment, steam nearly half of it per burst, and drones are not spared for flying. A Siege Walker that stands still in water starts to leak after four seconds. Wading through does nothing to it.
- **How the Siege Walker moves** (`stroll()` in `src/game/skills.js`, `walker()` in `rig.js`). It follows at your heel, stands still when you do, and takes its time to start, stop and turn. Its steps come from the ground it really covers, so its feet do not slide, and its guns aim apart from its legs.
- **How drones fly** (`hover()` in `src/game/skills.js`, `flight()` in `rig.js`). Each one hangs in its own place in a slow ring around you, like a weight on a soft spring, and goes along with you. Before, they stopped and started inside that ring, and laying a mine made them all swap places. They share the ring between them alone, turn towards a target instead of snapping round, and tip into the way they fly.
- **An Engineer's wrench is a wrench.** Tools are swung, and a hit sends a spark on to one more target.
- **Canisters come from the drones** if any are out. They share the damage, so more drones cover more ground rather than hit harder.
- **Nothing stands inside a wall.** Monsters are placed by their real size (`girth` in `src/game/monsters.js`), and one that still lands inside something picks a way out and keeps to it (`m.exit`). Before this, a crate on the Cutter's spot held it there for good in about one mine in seven.
- **Special rules** (`src/data/rules.js`). A shift can carry up to three, saved with its seed and sent to everyone in co-op. They change light, monsters, hazards or rewards. `G.takeJob(tier, offer)` starts one, and contracts are how a player gets them. They only ever add to a floor (`twist()` in `src/game/mapgen.js`, with its own dice), so the rooms, props and hazards that were there before stay put.

## On a phone

Hold it sideways. For now this is for one person in the first zone: co-op on phones and the balance of zones 2 to 5 have not been looked at. Most of it has only been tried with made-up touches on a computer. The first real iPhone in a co-op game found the shops awkward, and its browser closed the page part-way through, which is where the lists, the memory limits and the Home Screen steps below come from.

With friends, the team is a row along the top, and the speech button under the map opens the gestures, with typing in the middle of the ring.

Touch is a third input beside the mouse and the pad. The first finger on the glass switches to it, and a mouse, key or controller switches back, so nothing on a computer changes.

| To do this | Do that |
|---|---|
| Walk | Left thumb, anywhere on the left side. The stick appears where the thumb lands and follows it |
| Attack | Hold the big button. It aims by itself, the way a controller does |
| Talk, pick up, open | The same button, when it says so. Or tap the thing itself, from any distance |
| Use a skill | Its button, round the big one. It fires for as long as you hold it. Slide off to aim it yourself |
| Throw or place something | Tap and it is aimed for you. Or slide to choose where, further for further, and let go. Slide back to call it off |
| Set up a drone or a walker | Hold its button. The stick is ignored until the machine stands, so a resting thumb cannot spoil it |
| Stim, energy, weapon swap | Three round buttons above the skills |
| Lamp, beacon | The row under your life |
| Whole map | Tap the map |
| Items and skills | Tap one. What it is and what you can do with it (Equip, Sell, Stash, Drop, Learn) are in the column beside it |

- **Where it is.** `src/core/touch.js` follows the fingers and knows nothing about the game. `readTouch()` in `src/ui/controls.js` turns them into a pad (left stick, A, right stick), so aiming, picking up and talking are the same code as for a controller. `src/ui/thumbs.js` has the buttons and the panels.
- **Layout** (`css/touch.css`). Every rule is under `body[data-device="touch"]`. Everything you press is at least 44 px and keeps clear of notches, and the bars, the task list and the map stay out from under your thumbs. The squares of the bag are drawn larger so each is a fingertip wide (`gridScale`).
- **One panel at a time.** It fills the screen, with tabs for the ones that sit beside it on a computer. Voss's shop is two lists there instead of two grids, one to buy from and one to sell from (`src/ui/wares.js`): what beats your own gear the most comes first, every row says by how much, and the last sale can be undone. On your own, the game waits while one is open, and while the phone is upright.
- **Nothing to scroll** on the phones it was laid out for: a Galaxy S26 or A27 (780 by 360), a Pixel 10 or 11 (923 by 412) and an 11-inch iPad Air (1180 by 746). Under 560 px high (`SHORT`) panels go in columns: the bag has what you wear beside it until you tap something, the stash shows all its squares at once with its tabs down the side, and Menu is three columns wide. Lists that no screen could hold (Voss, Sable, Quill and Brannigan, the Accident Book, your characters) come a page at a time (`paginate`), with arrows at the top, or slide a finger over them. If what you tapped and what you wear do not fit together, a Compare button swaps them. With the browser's own bars in the way a few of the tallest screens still move, and so do a few under the tutorial's card.
- **An iPad stays in 3D** (`START`, `bear` and `MEND`). Its screen is so large that Auto used to begin at the lowest sharpness a phone may have. With nothing left to save, seven seconds of slightly uneven frames took it to Classic 2D, and it remembered that for three days. Now a tablet has steps of its own, and a phone or tablet gives up 3D only below 25 frames a second. An iPad also takes the graphics chip away from a page in the background. The game builds 3D again by itself when you come back, in under a second on a tablet, which keeps the models in memory (32 MB), and about six on a phone. If it is lost three times in ten minutes while you are looking, it stays in Classic 2D until you pick another setting.
- **Safari copies late.** Drawing from one canvas to another happens later there than the code says. A canvas that is used again at once has to be made with `willReadFrequently`, or every picture is the one after it, as the faces of the classes were.
- **The whole screen.** A browser's own bars take about 80 px, which is a fifth of a phone on its side, so the first tap on a menu asks for the full screen. Leaving it from Menu is remembered (`settings.fill`). iPhones do not allow it, which is what the Home Screen is for.
- **Which skills wait for you to let go** (`placed()`): those that recharge or have to be set up, and need a place or a direction. The rest fire at once.
- **A tap on bare ground does nothing,** because it is nearly always a missed button.
- **Picture.** Auto starts at Medium with 2 million pixels and does not go above it (`START` in `src/render/create.js`). From there it finds its own sharpness, as everywhere else, but stops at the fourth step down: lower than that saves next to nothing on a small screen, and people turn into smudges.
- **Memory.** A phone's browser closes a page that holds too much, without a word. So on a phone the models are a little coarser and made two at a time (`LEAN` in `src/render/gl/assets.js`), textures and stains are half the size, three floors are kept instead of four, two workers stay after the models are made so a late gear sculpt cannot hold up the next floor, and the recorded instruments use half the samples (`thin()` in `src/core/heavy.js`). On an emulated phone that took the page from about 780 MB to 330.
- **Going between floors.** Map generation is cheap. The wait is the 3D mesh (`buildLevel`). On a phone the town, the floor you are on and the one before stay on the graphics card, so going back up does not rebuild. Standing by a lift, stairs or beacon starts the mesh of the floor you are about to enter. `arrive()` starts that mesh at once and saves after the first drawn frame. While a mesh is building, Lighting the lamps follows real progress instead of sitting full.
- **Simple models.** On Medium, which is what a phone starts with, it makes and draws the simple version of nearly every model: about half the triangles in memory and in each frame, and a third off the loading time. `KEPT` in `src/render/gl/assets.js` lists what stays in full: what you wear and hold, because the pictures in the bag are made from it, and models with rails, wires or mesh that go missing when they are made simpler.
- **Sound with some weight** (`desk()` and `weight()` in `src/core/audio.js`). Players found it thin and tinny. Measured, about 80% of a fight was below 180 Hz, which laptops, phones and tablets hardly play, with a hole from 250 to 1,000 Hz above it, so all they got was the hiss on top. Now the bottom of every sound and of the music also goes through a valve that makes overtones, and the ear fills in the low note from those. There is less boom and more middle, the guitars are no longer scooped out, and about 35% is lost on a laptop. It is about 6 dB louder at the same setting, too. Keep the effects a little louder than the fight music: shots and warnings have to be heard.
- **No two shots alike.** Every piece of a sound in the world varies a little each time, and the first shot of a burst is the hard one. The band plays harder the worse it gets.
- **Sound that keeps up** (`src/core/audio.js`). Making sound is work, and a computer that falls behind crackles and then goes silent. So a loop is only plugged in while it can be heard, dials that have nothing new to do are left alone (`glide`), and filters move in small steps. `tend()` compares the sound's clock with the real one: if it falls behind there are fewer sounds at once and no loops, then no echo either, until it has kept up for a while. A phone starts with fewer sounds and shorter echoes. An iPhone also interrupts the sound for a call or a locked screen, and the next touch starts it again.
- **Combat sounds are recorded once** (`bakeCombat()` in `src/core/audio.js`). After sound starts, shots, swings, hits, deaths and explosions are baked into a few `AudioBuffer` takes with `OfflineAudioContext`, the same idea as the heavy soundtrack. A fight then plays one buffer instead of building a graph for every hit. Rare sounds are still made live. On a phone the unique and One of a Kind jingles are shorter, the waveshaper does not oversample, and `tend()` eases strain after about half a second instead of a second and a half. At the first strain a phone also lowers how many sounds may play at once, not only nearby loops. When the voice cap is full, distant hits and far ambience go first; the player's own shots, warnings and loot drops stay. A source that never says it ended does not keep a voice: the scheduled stop is enough (`reclaim()`). A combat hitch does not call `again()`.
- **Sound that comes back** (`tend()`, `again()`, `freshen()` and `sleep()` in `src/core/audio.js`). On an iPhone or an iPad the sound can stop for good after another app, a call or a locked screen, while Safari still says that it is playing. So the game watches the sound's own clock. If it stands still, the sound goes off and on again, and if that does not help, the next touch starts a new one with the same recordings. It is put to sleep whenever the page is hidden, in co-op as well, and opening the menu there starts it again, for the kind of silence that nothing can detect. Notes are unplugged once they are over (`until()`). A report says how the sound is doing. The cause is in Safari and this has only been tried with a clock stopped on purpose, not on an iPad.
- **When it is closed anyway.** While somebody plays on a phone, a note is kept of how long and where (`playing()` in `src/core/keep.js`), and taken away when the page is left in the usual way. If it is still there next time, the title screen says what happened and offers lighter graphics, and the report a player can copy says it too.
- **iPhones and iPads** (`src/ui/iphone.js`). Only a page on the Home Screen fills the screen there and keeps its saves for good, and it has characters of its own that links do not reach. So the game explains it: how to put it there, how to unlock the rotation, and how to answer an invitation from there. Each only shows where it applies.
- **Typing on a phone** (`src/ui/redraw.js`). A menu is drawn again around the box you are typing in, never through it, because a phone closes its keyboard when the box goes, and the keyboard alone is enough to have everything drawn again. A finger on a box is the browser's from start to end: Safari reports the slightest wobble, and does not count it as a tap if the game stops it. A made-up name steps aside when you go to type your own.

## The Hewer

A class for fighting up close. It is called `miner` in the code, because a monster of the Deep Seam, the Collier on screen, was already called `hewer` there. The rules are in `src/game/hewer.js`, the numbers in `src/data/hewer.js`.

- **No guns.** Picks come in four grades, one for each hand, and only the Hewer can use them. Blades and hammers work too. Drops, shops, crates and Protocol tips do not offer guns to a Hewer.
- **Beats** (`RHYTHM`). Every swing that lands adds one, up to six. Each makes you swing 2.5% faster and everything hurt 3% less. After three seconds without a hit they drain away. So the danger is in stopping, not in standing close.
- **The last four beats** come from landing any other skill: two for each, three for a Brace. Each of those adds 12% damage and takes another 2% off what hurts you, and they go after five seconds, however much you swing. Before this a player said that one skill was really all you needed, and bots agreed: Twin Cut and nothing else did as well as the whole bar or better. During a Double Shift swings alone go all the way to ten.
- **What a point is worth** (`PCT`). A point in Twin Cut works on every swing, so it used to be worth five to ten times as much as one in anything that has to recharge. Now the others get far more out of a point, and Breakthrough leaves you your last four beats and hits by how many it spends. The first Neural Reset is free for a Hewer (`resetCost`).
- **Life from swinging** (`WIND`). Second Wind gives life for swings that land. It goes by the swing and not by the damage, so armour does not starve you. There is a most per second that gear cannot raise, and one boss gives no more than one monster.
- **Three branches.** Pickwork is Twin Cut, Hook Line and Breakthrough, for one enemy at a time. Grit is Second Wind, Brace and Double Shift, for staying alive. Rockwork is Scatter, Shoulder Through and Bring It Down, for crowds.
- **Bosses.** No extra damage to them, and no stun. Instead there are ways to keep swinging, and each has to be earned. Brace half a second before a close blow and it does nothing. The hook holds on to a boss for three seconds. Breakthrough with all ten beats opens armour for two seconds, for the whole team.
- **The Board** (`BOARD`), on floor 12, is the exception: three bosses who stay close together suit this class better than any other. On Threat Level 1 they shrug off 40% of what a Hewer does. That leaves 81 wins in a hundred there, alone, for single fights, 98 for Brace and Double Shift, about 52 for Twin Cut and nothing else, and all of them for the crowd skills, whose roof lands on all three. The Marine has about 90. On the other Threat Levels nothing is taken off, because the Hewer is no better off there than anybody else.
- **Falling roof.** Bring It Down hurts players as much as any other fall. It wedges the Contractor's drill only in the middle of a charge, and not twice in a row. There is no roof to pull down in town or in a duel.
- **Breaking fallen stones.** Two swings that hit nobody clear a whole fall (`hack()` in `src/game/hewer.js`), with no button to press first. Swings that do hit somebody leave the stones standing, so a wall brought down on purpose holds in a fight. A whole fall counts as one trap an Engineer disarms. One that the Hewer pulled down is worth nothing, or it would be free experience.
- **The figure.** Short, broad and bare-armed, in moss green, with the lamp on the chest and a coil of chain on the hip. The scarf stays green in every grade of helmet, because the Colliers on floors 13 to 16 wear yellow ones and the two have to be told apart in a crowd. The hook hangs from the coil and is gone while it is thrown. It has its own way of walking, swinging, being hit and falling (`KIT.miner` in `src/render/gl/body.js`), and Classic 2D draws the same figure.
- **Hot picks** (`HEAT`). The picks go from dull steel through red and orange to white with the beats, and sparks and the arc of the swing go with them. That is the only counter there is: nothing on the HUD shows beats. Friends see it too, and nothing extra is sent for it, because the beats already are.
- **Gear of its own** (`src/data/named.js`). Four uniques, a One of a Kind, a set and eight Protocols. A Hewer finds them, and nobody else is ever offered one: `only: HEWER` on the pieces of armour, and picks were theirs already. Without a Hewer, the same seeds drop the same things as before.
  - **They change how you play.** Plus One hooks a second monster. Earworm keeps four beats for the next fight, and never more than four, so a boss is not met with ten for nothing. Tin Opener opens the armour of what the roof lands on. In At Your Own Risk your own roof does you no harm, and standing under it makes you harder to hurt for a moment.
  - **The crowd skills needed it most.** At Your Own Risk and the set, The Works Band, which recharges those three skills with every swing, are what helped them on floors 16 and 20.
  - **Nothing in a duel** (`perk` in `src/game/hewer.js`), like most of what gear does.
- **Sounds.** Each skill has its own in `src/core/sounds.js`, of six parts at most and under a second long, because a Hewer never stops and a busy computer drops sounds.
- **In town** the Hewer hears a few things that nobody else does: a last page on ten of the chapters (`own` in `src/data/story.js`) and a line each from eight people (`src/data/talk.js`). The mine was cut by hewers, and this one slept through the night it happened. No other class has lines of its own.
- **In co-op** the host decides about monsters, scenery and falls, as with everything else. A guest says where they pull the roof or break through, and the host checks that they could.
- **How the ways to play it compare** (bots with saved characters, alone, Threat Level 1). Twin Cut only has nothing else on the bar. Fights are 48 against each of the five bosses:

  | | Twin Cut only | Single fights | Crowds | Stand and answer |
  |---|---|---|---|---|
  | Minutes a floor, floors 6 to 19 | 3.4 (was 2.9) | 3.1 (3.1) | 3.0 (3.7) | 3.1 |
  | Floors without a death | 65% (82%) | 83% (77%) | 73% (65%) | 80% |
  | Boss fights won | 69% (88%) | 83% (78%) | 83% (73%) | 83% |

- **How it compares with the others** (December 2026, before the last four beats, bots with saved characters). Deaths a floor on floors 17 to 19, whole floors, 54 to 108 for each number:

  | | Hewer, single fights | Hewer, crowds | Marine | Brawler | Psion | Engineer |
  |---|---|---|---|---|---|---|
  | Threat Level 1 | 1.5 | 2.6 | 0.8 | 0.7 | 3.4 | 1.5 |
  | Midnight | 0.9 | 2.0 | 0.3 | 0.5 | 3.0 | 2.1 |

  On Threat Level 1 it dies about once in ten floors on the way to floor 15, bosses left out, with the skills for single fights. The skills for crowds make it weaker against the bosses of floors 16 and 20.

## Class balance

`npm run bot` plays eight styles: `marine` (guns), `brawler` (a Marine with blades and hammers), `psion`, `engineer` (drones and turrets), `sapper` (an Engineer with mines and gas), `miner` (a Hewer with the skills for single fights), `rocker` (a Hewer with the skills for crowds) and `bracer` (a Hewer who stands and answers, with Brace and Double Shift). The tables with five columns are from before the Hewer.

- **Check the bot before the class.** For a long time the Marine looked weak and died 6 to 9 times on Threat Level Midnight. In fact its bot threw a one-point grenade at everything, and other bots learned skills that never reached their action bar. The bots now pick whatever does the most damage, going by the numbers in the tooltips, and a test checks that they can press what they spend points on.
- **Last check** (all 20 floors on all three Threat Levels, 5 runs each: 2 without skill versions, 3 with versions picked at random). Deaths in one run went from 7 to 89, so only the big differences mean anything. Runs with versions were no deadlier than runs without.

  | | Marine | Brawler | Psion | Engineer | Sapper |
  |---|---|---|---|---|---|
  | Deaths in a whole run | 26 | 35 | 27 | 44 | 53 |
  | Of those on Midnight | 19 | 20 | 18 | 30 | 36 |
  | Hours of play | 3.3 | 2.1 | 2.8 | 2.3 | 2.2 |

  This is far deadlier than the check before it (4 to 9 deaths, on 16 floors). Since then the swarm keeps pace with you, monsters react sooner, and the strong skills recharge. On Midnight the Engineer and the Sapper now die about half as often again as the others, or more. That is worth a look of its own.
- **Overtime quotas met, fresh from Midnight** (an older check, before those changes): Marine 2.8, Brawler 6.4, Psion 6.4, Engineer 3.9, Sapper 5.5.

- **One dial for the whole game** (`HARDER` in `src/data/monsters.js`). It is at 1, which changes nothing. Play-testing first found the game too easy, so for a while it was 1.15: 15% harder on every floor and Threat Level, with about 7% more life and 7% more damage, because the two multiply. Then the swarm learned to keep pace with you (below), which was the better answer, and the flat 15% was taken back. Healing and experience are not touched by it.
  - **How it was checked.** The same 81 saved characters played the same floors four times in each version. With 7% on each they lost 15 to 18% more life and died 18% more often. With 15% on each they lost 35 to 50% more and died twice as often, so that was too much. One try per character was far too noisy to tell the two apart.
- **The swarm keeps pace with you** (`PACE` and `pace()` in `src/data/monsters.js`). Play-testing still found the game too easy, and more so with every level. The same saved heroes, played on their next floor, showed why: gear and skills multiply, so the life lost on a floor stayed flat on Threat Level 1 and then fell. Now monsters gain strength for every level you are ahead of the floor beyond a few, and for every level you have past 18. It is damage more than life, so fights get more dangerous rather than longer. Bosses get half of the extra damage. What monsters are worth does not change.

  | Lives' worth of health lost on a floor | 1: F3 | F7 | F11 | F15 | 2: F3 | F7 | F11 | F15 | 3: F3 | F7 | F11 | F15 |
  |---|---|---|---|---|---|---|---|---|---|---|---|---|
  | Before | 2.2 | 1.2 | 1.8 | 2.3 | 0.7 | 1.9 | 2.0 | 2.4 | 0.8 | 1.4 | 2.9 | 3.1 |
  | Now | 1.7 | 6.2 | 4.4 | 4.8 | 1.2 | 2.0 | 3.0 | 5.2 | 2.0 | 4.4 | 4.1 | 7.4 |

  - **Who sets the pace.** In a group, whoever has the lowest level, so a new friend is not crushed by a veteran's monsters. Someone who goes to Threat Level 2 early finds it nearly as it was.
  - **In groups of three** the second half of Threat Level 1 costs each player about twice the life it did, and somebody goes down now and then.
  - **In Overtime** only 30% of your level counts, because it gets harder with every floor as it is. Finished heroes meet about 4 quotas, down from 6.5. The table above is from before this.
- **For a small change, compare the same characters.** Whole runs differ too much to show it. Save some heroes at the start of Midnight, then play them through both versions and count the life they lose on each floor.
- **What the Deep Seam needed.** Engineers died there three times as often as anyone else, because their bot stood still in the dynamite. It now steps out of a marked ring after a moment, as it does for charged water, and dynamite hurts about 15% less. Overtime came out about one quota shorter than before, so its floors start two monster levels lower than they first did. The same ten characters then met 5 quotas on average, against 5.3 before zone 4.
- **Midnight, with saved characters** (December 2026, after the flat 15% went). Heroes were saved at the start of Midnight and played all twenty floors, once or twice each. Two full playthroughs had suggested that the Marine was the weakest. This showed that it is not, so nothing was changed.

  | | Marine | Brawler | Psion | Engineer | Sapper |
  |---|---|---|---|---|---|
  | Runs | 8 | 16 | 8 | 8 | 8 |
  | Deaths on Midnight | 12 | 26 | 9 | 28 | 25 |

  Two bosses, the Contractor and the Regulator, account for four in ten of the Brawler's deaths. If melee needs help one day, start there.
- **What to watch.** One bad floor can add ten deaths, so look at how many floors had one as well. The Psion bot runs out of its ten minutes on about one floor in fifteen, mostly against a pack leader that heals faster than it can hurt it.
- **What the Engineer got.** Every other class can stop a crowd, so Tesla Pylons now slow and mines stun (`PYLON_SLOW`, `MINE_STUN`). Machines also grow faster per point and take less extra damage. More life, more armour or simply more machine damage did not help.
- **What was still missing.** In Overtime the drone Engineer died with every machine standing and a full tank of energy: the swarm walks past machines, and there was nothing left to press. So machines now help the person as well.
  - **They share your damage.** With Repair Swarm, the healthiest drone or Siege Walker within reach takes part of every hit (`SHARE`), and loses as much of its life as you would have lost of yours. Turrets do not count, and it does not work in duels, which were tuned without it.
  - **They land hard.** Every machine but a mine hurts and briefly stuns what it comes down on (`LANDING`), so a turret dropped into a crowd buys a moment. It is not an explosion: scenery is left alone, and only what it lands on wakes up. Leaders shake it off sooner and bosses do not feel the stun.
  - **What it did.** Before, drone Engineers met about 2 Overtime quotas and sappers 3. The first version of the share (10%, 1% more per level, at most 35%) left Engineers with hardly a death anywhere, so it was lowered. Play-testing still found them a bit too safe, so it is now 5%, 0.5% more per level and at most 20%. The same Engineers lose about 13% more life on Midnight than before. The landing was left alone because people liked it, and without its stun they lose about 40% more.
- **What the Marine got.** Marines died with an empty tank and the swarm around them. They now gain 1.8 energy a level, up from 1.2, and Hardened Plating gives 11 life a level, up from 7. The same Marines lose about 18% less life on Midnight and meet about 4 Overtime quotas, up from 3. An even bigger tank did not help, and neither did rounds that briefly slow what they hit.

## The Undercity

Zone 1, floors 1 to 4: Lantern Row, the Scrapyard, the Old Railyard and the Foreman's Pit. The company built its city on a steel plate called the Lid, on numbered legs over Cinder Point, and the town lives in its shade. The mine is older than both. Its worked-out top levels became streets, and everything from there down is still called the mine. All names and designs are our own.

- **Layout** (`SLUMS` in `src/game/mapgen.js`): rooms are camps, yards, lockups, railyards and nests, joined by streets. Market stalls, sofas and vending machines stand in town only, and where somebody would have put them: the stalls are one row between two buildings with their counters to the square, and the vending machine has its back to a wall. Down the mine there are none: the floors are underground, so they hold pipes, ore carts, skips, tyres and junk instead. Same number of monsters and about as many chests as the old mine floors they replace.
- **Look** (`src/render/gl/level.js`, `src/render/gl/slums.js`): tin shacks, concrete and piled junk, neon, lanterns, fires in oil drums, and daylight through gaps in the Lid. Classic 2D has its own versions.
- **Lights cost the most.** `fewer()` in `level.js` turns neighbouring lights of about the same colour into one. Wagons and stalls are drawn many times over, so keep their models light too.
- **The Kettle.** Green pipes run down from the streets to a reactor nobody in town has seen. It is only hinted at. A later zone can go there: the Contractor's drill has made the hole.
- **The old mine** look and layouts it replaced are now the Deep Seam, floors 13 to 16.
- **Checked by** `tests/slums.test.mjs`.

## The Waterworks

Zone 2, floors 5 to 8. The pumps stopped when the shift did, so everything under the Foreman's Pit has flooded. Zones, bosses and floor numbers are in `src/data/depth.js`, the monsters in `src/data/monsters.js`, and the water in `src/game/water.js`.

- **How it opens.** The Foreman's death opens the shaft to floor 5 on every Threat Level. The Safety Officer on floor 8 opens the shaft to Head Office. Once the Foreman is dead on a Threat Level, new shifts there start with the lift to floor 5 open. Characters from before zone 2 keep everything they had unlocked (`modernise` in `src/game/hero.js`).
- **Three rules of water.** Wading is slow, wading can be heard, and volts run through it to everything else standing in it. They run through you too, and hurt a quarter more there, but your own never do.
- **Hazards.** A live cable charges the water round it, so it is harmless to anyone on dry ground. A steam vent blows on a beat. Both hurt monsters as well.
- **Monsters.** Nippers come in packs and are quicker in water. A Gulper leaps, and is slow on land. A Drowned Hand killed in water gets up once, so kill it on dry floor or hit it again while it lies there. A Jolter shoots volts. A Shellback is armoured in front and turns slowly. A Clutch hatches nippers until it is broken.
- **The Angler** (floor 6) looks like a unique on the ground, beam and label included, until someone walks up to it. Nothing can aim at it or hit it before that.
- **The Safety Officer** (floor 8) hooks you and drags you in, slams, and puts a charge through all the water at once, with 1.9 seconds of warning to reach dry ground. At 68% and 36% of its life it floods more of the tank. A test checks that dry ground is always within reach.
- **How water is stored.** `L.water` says how high the tide must be before a tile is wet, and `L.tide` is where it stands, so flooding is one number to send in co-op. `L.swell` is what you see, and follows more slowly.
- **Boots that ignore it.** The `wade` stat, on the Last Pair of Waders and on two pieces of the Dive Team, takes away the slowness and the noise.
- **Checked by** `tests/water.test.mjs`, and by comparing 600 floors of zone 1 with the version before zone 2: all the same.

## Head Office

Zone 3, floors 9 to 12. Something under the Settling Tank has been taking in clock cards, and has built an office out of what four hundred workers remember of one. The first two zones are dark, so this one is bright. The numbers are in `src/data/office.js`, the clock and shutters in `src/game/office.js`, the staff in `src/game/staff.js`.

**The rule is time.** Zone 1 is about light, noise and cover, zone 2 about where you stand, and zone 3 about when you act.

| | Office Hours (40 seconds) | After Hours (25 seconds) |
|---|---|---|
| Light | Strip lights on. Under one you are seen from 10 tiles off, lamp or no lamp | Dark. Your lamp and the noise you make matter as usual |
| Staff | At their desks. They leave you alone unless you come close, make noise or hit one | Up and looking for you, and a fifth faster |
| The place | Shutters down, shredders running | Shutters up, which opens short cuts and side rooms |

- **The clock** is `L.clock`, seconds from the start of Office Hours, and -1 on floors without one. A bell and flickering lights give three seconds of warning. The list under the map says which half it is, what that means for you and what the countdown is for, in red After Hours. A banner says it the first time each half begins on a floor, and a hint the first time you ever see the place. In co-op it is one number from the host.
- **You never have to wait.** Every room can be reached in either half. Shutters only hide short cuts and extras, and a test checks it on hundreds of floors. If one shuts you in a store room, a few hits break it.
- **Hidden rooms stay asleep.** Staff call each other, stamp you and pass damage on, but never through the wall of a hidden room (`together()` in `src/game/staff.js`).
- **A strip light that is shot out** leaves its patch dark for good.
- **Hazards.** Shredders in the floor run in Office Hours. Shutters hurt whatever they come down on and push it out. Both hurt monsters too.
- **Temps** come in packs and are let go 15 seconds after they wake, unless they lead one. They are worth nothing then, but in Overtime they count towards the quota.
- **A Clerk's** stamp marks you, so everything within 9 tiles knows where you are for five seconds. **Auditors** shoot, and every hit takes credits. Killing one gives them all back, but it leaves with them after six shots.
- **A Middle Manager** never fights. Whatever hurts it is passed to the staff around it. **Security** walks a round and sees only what its torch lights. If it finds you, After Hours starts early.
- **A Copier** prints weaker copies of the last thing that died near it, up to three at a time, until it is broken. Copies give next to nothing, so they cannot be farmed.
- **The Replacement** (floor 10) is you: your look, your weapon and two of your skills. Every active skill belongs to one of eight kinds of trick (`TRICKS`), so a new skill needs a line there. No hit of its takes more than a quarter of your life. In co-op it copies one of the players.
- **The Board** (floor 12) is three bosses. The Chair shakes the floor, the Treasurer shields whoever is weakest and the Secretary calls in Temps. Each one that dies leaves its power to the others. Every 20 seconds they vote, and the motion is read out three seconds before it applies: lights out, no standing still, or a restructure that shares their life out evenly. The clock stands still meanwhile.
- **Loot.** Nine uniques and a set, The Night Shift. Its `night` stat adds damage After Hours, and anywhere else while your lamp is out and nothing lights you up (`inDark()`), so it works in every zone.
- **Contracts** are the same three jobs in other words (`jobText()`): a generator, a post trolley and the lost property box.
- **Skully** is the secret boss, in a walled-up compliance office on one of floors 9 to 11, a different one each shift (`lairOf()` in `src/data/skully.js`, rules in `src/game/skully.js`). The room is dug after everything else with its own dice (`lair()` in `mapgen.js`), so the rest of the floor stays as it was. About one shift in 25 has no space for it. Near the wall you hear him stamp and mutter.
  - **Out of date:** he withdraws one of your skills for 7 seconds, two near the end, never Attack. **Mandatory training:** be in the green circle when the time is up, or lose a third of your life. If everyone he can see is in it he is at a loss for a moment and takes more damage. **In triplicate:** three sheaves of forms. At two thirds and one third of his life he falls to bits and puts himself together again, and hardly feels anything meanwhile.
  - **In co-op** everyone's own browser settles their training and procedures, the host decides what he makes of it, and the circle grows with the number of players.
  - **How hard:** bots alone on floor 10 won 95 to 100 of 100 on Threat Level 1 and 74 to 100 on Threat Level 2, in 24 to 56 seconds. The first kill is worth a skill point, and everyone in town has a word about it. Checked by `tests/skully.test.mjs`.
- **The Board opens the shaft to the Deep Seam.** It used to open the next Threat Level too. The Contractor does that now.
- **Checked by** `tests/office.test.mjs`, and by comparing floors 1 to 8 with the version before: rooms, props and monsters are all the same.

## The Deep Seam

Zone 4, floors 13 to 16: Pit Bottom, the Stables, Bad Ground and the Breakthrough. This is the real mine, under Head Office, where the night shift never stopped digging. It has the old mine rooms that zone 1 used to have. The numbers are in `src/data/seam.js`, the roof in `src/game/seam.js`, the monsters in `src/game/crew.js`.

**The rule is what you bring down.** Zone 1 is about light, noise and cover, zone 2 about where you stand, zone 3 about when you act, and zone 4 about what is holding the roof up.

- **Pit props** each hold up a patch of bad roof. Anything that breaks scenery breaks a prop: shots, blades, blasts, a charging pony. The roof creaks for a second or so, with a ring on the floor, and then falls on everything under it. It takes a far bigger share of a monster's life than of yours. Point at a prop and the ring shows first.
- **The stones** block the way and the view for about 12 seconds, then slump into rubble you can walk over, so nobody is ever shut in for good. They never land on anybody, or on a lift, a chest or a way out. Tests bring down every prop on whole floors to check that.
- **In co-op** whoever breaks the prop says so once, and every machine works out the same stones from the floor's own numbers. The host decides what happens to monsters, and each player what happens to them. Someone who arrives late is sent the stones that are still standing.
- **Canary** and **Birdcage:** the first Canary to see you tells everybody near. A Birdcage keeps letting more out, up to a limit.
- **Collier:** the ordinary digger. It digs through fallen stones, so a cave-in only holds it up for a moment.
- **Shotfirer:** throws dynamite that lands with a fuse, hurts its own side as well, and breaks props.
- **Pit Pony** (from the Stables down): paws the ground, then charges in a straight line. A wall or a prop stops it and leaves it seeing stars.
- **Timberman:** slow and strong, with a prop on its shoulder. The roof over it falls when it dies.
- **The Mole** (floor 14, always there) reports on you when it first sees you. It travels under the floor, where nothing can touch it, and a mound shows where it is. A fall of roof throws it out and leaves it helpless.
- **The Contractor** (floor 16) drives the drill that broke through. Its front is armoured and its back is not. It charges through props and brings the roof down behind it. Solid rock or falling roof jams the drill, and then all of it is soft. As it loses life, its crew comes in and puts broken props back up, so there is always something left to drop on it.
- **It opens the way to the Kettle.** The drill was cutting straight towards it. It leaves a hole with green light and warm air coming out.
- **Look** (`src/render/gl/seam.js`, `src/render/gl/seambeasts.js`): the old mine, plus timber, seams of glowing chips, stables, and green pipes that get thicker and warmer towards the bottom.
- **Checked by** `tests/seam.test.mjs`.

## The Kettle

Zone 5, floors 17 to 20: Warm Air, the Turbine Hall, the Training Wing and the Kettle itself. Every green pipe in the game leads here. It heats, lights and times the city on the Lid, and it is spotless, with a sign on everything. The numbers are in `src/data/kettle.js`, the rules in `src/game/kettle.js`, the monsters in `src/game/stokers.js`.

**The rule is how much you dare.** One number for the whole floor, the pressure, goes from 0 to 100 and climbs by itself, with every kill, every shot from a Whistler and everything that blows up.

- **Low** is quiet: monsters are slow and tough, and drop the usual. **High** (from 68) is quick and pays: more Rare Tech, more credits, and half as much again falls from ordinary monsters and leaders. **Full** blows the whistle. Four seconds later steam comes up through the grating for four and a half, and scalds everything that stands on it.
- **Solid floor is safe**, and it looks different: enamel, copper, or a green and white patch. No grating is ever more than eight steps from it, and a test measures that on a hundred floors.
- **Relief valves** let 30 out at once, and stop the whistle if you are in time. The steam goes along the wall both ways, and not where you stand. Then the valve is too hot to touch for 18 seconds.
- **Clinker** is brittle rock, hard while it is cool and soft when it is hot. **Boilerhands** go off a moment after they die. **Whistlers** put the pressure up with every shot. **Laggers** are wrapped up until half their life is gone or steam gets at them. **Fire Wardens** breathe in, then call everybody to the assembly point, which is you. **Slow Leaks** let Clinker in until you stop them.
- **The Stoker** (floor 18, always there) runs from furnace to furnace and feeds them. It has no time for you until you have hurt it enough, or it has done its rounds.
- **The Training Wing** (floor 19) is a museum of your own accidents. Each exhibit is about a memo in your Accident Book, with dummies dressed as you. Beat one of your own and that memo is **certified**: the help stays and the catch goes. Die that way again and the certificate is withdrawn. A short book is filled up with standard exhibits, which pay but certify nothing. Together, everybody's books are on show and one room can serve two people.
- **The Regulator** (floor 20) keeps its plates shut unless the pressure is high, so the fight is about letting it climb. At each third of its life it reads out one of your memos, and has the room fitted out to match. An empty book leaves it lost for words, and it uses the standard ones. There are five copper pads to run to, and nothing is ever put on them.
- **It opens what the Contractor used to:** the next Threat Level, and Overtime on Midnight. Characters from before keep what they had (`modernise`). The most levels a character can have went from 50 to 54 then, and later to 70 (see "Level 70").
- **In co-op** the host's browser decides the pressure and when the whistle goes, and everyone works out what steam does to them. `tell()` has to work between steps as well, because that is when a click on a valve is dealt with.
- **Fire works down here.** Everything resisted it at first, which made fire Psions take twice as long as anybody else. Resistances are now 10 to 35%, and steam hurts monsters less to make up for it.
- **Look** (`src/render/gl/kettle.js`, `src/render/gl/kettlebeasts.js`): green enamel, copper and grating with the fire under it. The glass in the walls and the needle on every gauge follow the real pressure.
- **Checked by** `tests/kettle.test.mjs`.

## The Accident Book

The mine learns from how you die, and writes it down. The numbers and texts are in `src/data/memos.js`, the rules in `src/game/memos.js`, the panel in `src/ui/book.js`.

- **Dying files a memo** about whatever did the most harm in the last few seconds. There are ten causes. Dying the same way on a later shift revises it, up to Revision 3, which makes both the help and the catch bigger.
- **Each has a help and a catch,** and shows as things on the floor: masks against gas but bad air where nobody has one, sandbags with somebody already behind them, crowd barriers but bigger crowds. Up to three are in force on a floor (four in a group), your newest first, and the board by the way in says which. It is told in plain words: what helps, where to find it, and what it costs. The things themselves have signs on the map and a hint when you first come near one.
- **The fuse box** turns off everything that runs on electricity, and you can see it: the lights go out from the box outwards, and flicker twice in the last two seconds before they come back (`power()` in `src/game/memos.js`). Live cables, shredders, shutters and the office clock (`MAINS`, `ELECTRIC` in `src/data/office.js`) stop as well. Fire, spikes, ice and steam do not care.
- **They change the place, never a monster.** Nothing gets stronger, rises in rank or learns a trick because it killed you. That stays with Employee of the Month, for the reason given there.
- **Dying on purpose does not pay.** The usual price of dying is higher than any help is worth, and there is always the catch.
- **Not on a daily shift**, in a duel, or in Hardcore. **In co-op** everybody's book counts, and the board says whose memo is whose.
- **Checked by** `tests/memos.test.mjs`.

## The lift and Dot

Both are in `src/ui/shift.js`. They used to be one panel with up to 20 buttons on it, and it confused people.

- **The lift only takes you places.** One big button goes to the floor you most likely want (`nextStop`): where your body is, then where the contract is, then the deepest lift you have found. Other lifts you have found are under it. Floors you cannot go to are not shown.
- **Stairs back up** are on every floor below the first. Where a zone begins, the lift stands where you come in, and `stairsUp` in `mapgen.js` puts the stairs beside it, last of all, so the rest of the floor stays as it was. A shift that starts in Overtime has none on its first floor, because there is nothing above it.
- **A lift has to be switched on** the first time (`liftOn` in `src/data/depth.js`). Until then it is a dark plate with one red lamp, and it has its own sign on the map. Then its posts, walls and lights go up one after the other, so you can tell from across the room which ones are yours.
- **Dot, the Shift Clerk,** stands at a desk beside the lift and starts new shifts. Contracts, the daily shift and Overtime each have a tab. Overtime appears once it is earned, and Threat Levels once there are two to choose from. Starting a shift opens the lift, so the next press takes you down.
- **Nothing jumps.** The details of all three contracts take up the same space, so the buttons under them stay where they are. Anything a new shift would cost you is spelled out above the button.
- **Moving up a Threat Level** used to be a small button over the contracts, and it threw your old mine away with every lift in it. People took a contract by mistake, and felt they had lost their progress. Now:
  - **Every Threat Level has its own mine** (`hero.mines`, `leaveMine()` and `changeMine()`), and so does Overtime. The one you leave waits as it was: lifts, dead bosses and contract. Your body comes up to town with you. A daily shift takes the place of none of them.
  - **The lift changes between them,** with one row of buttons. With friends in the game it asks twice, because it brings everyone up to town.
  - **When the Regulator dies,** the line under the map says the next level is open and where to start it. Back in town a panel says what is new, what you keep and where the old mine is, once (`hero.raised`). Until you have been there, starting it is the big button at the lift (`untried()`).
  - **Dot's contracts stay apart from it.** Her desk says you need no contract to move up. Once a mine is worked out, she offers contracts for the next level first. A new mine only replaces the one on its own level.
- **Pay waiting** turns the line under Dot's name green, and the lift says so too.

## Contracts

The jobs and their pay are in `src/data/contracts.js`, the rules in `src/game/contract.js`.

- **A contract keeps your mine** (`takeJob()` in `src/game/world.js`). It used to dig a new one every time. Somebody took a second contract, went down to floor 1, and found that the map they had uncovered was gone. Now:
  - **What stays:** the rooms, the map you have uncovered, lifts, dead bosses, your body, open beacons and anything left on the ground.
  - **What fills up again:** the floors the contract sends you to, those of the job before it, and any floor with somebody new waiting on it (the Employee of the Month, or a person to rescue). They are dug again from the same seed (`redig()`), so they have the same shape. Every other floor is left alone.
  - **Dead bosses stay dead** until the game is loaded again or a new mine is dug. Dot's desk says so once there is one.
  - **Twists are only on the contract's own floors** (`rulesOn()`), because a floor that is left alone cannot change. On a daily shift they are everywhere.
  - **The seed is the mine, and `shiftOf(run)` is the shift.** A contract changes only the second. What lasts for a shift (a meal, a chapter of a story, one memo for each cause) goes by that. Wick's survey goes by the mine, because its hidden rooms stay where they are.
  - **The uncovered map** is kept in `G.charts` for as long as the game is open, for your other mines too. Saving and closing forgets it, as it always has. A daily shift never keeps it.

- **The choice.** Dot offers one of each job, each with its own twist (a special rule) and its own pay. A job does not come back with a twist it had in its last four shifts. The three stay the same until a shift starts. Threat Level 2 adds one contract with two twists and better pay, Threat Level 3 and Midnight have two. Once the Waterworks is open on a Threat Level, some of the three are down there, but never all of them. Once Head Office is, there is one for each zone.
- **Floors** are counted from the top of the zone, and Head Office has its own words and props for each job (`office` in `JOBS`).
- **Restart the Pumps** (floors 1 to 3): start it, then stay near while it gets going. It is loud, and more of them come up twice.
- **Bring Up the Ore** (floors 2 and 3): the cart rolls along its track to the lift while someone is beside it and nothing is attacking.
- **Lost Property** (floors 1 to 3): a black box with a sleeping leader pack beside it. Nobody waking up pays a bonus on the spot. With the lamp off that works in about 19 mines out of 20, with it on almost never. The placer looks for a dark way in and puts the guards off to one side.
- **Pay** waits with Dot (`hero.owed`), so a full bag or a new shift never loses it. A job left unfinished pays nothing and costs nothing.
- **The mine keeps its shape.** Jobs are placed after the floor is made, with their own random numbers, so a seed gives the same rooms with or without one.
- **In co-op** the host's browser runs every job, on any floor, and everyone gets their own pay.
- **Checked by** walking every job in 150 mines without monsters (all finished), and by the bots: `node tools/bot.mjs 3 1 3 jobs` alone, `node tools/team.mjs 3 2 jobs` in groups.
- **To add a job:** an entry in `JOBS`, a placer in `PLACE`, a step in `tickJob`, and its words in `contract()` in `src/game/goals.js`.

## Employee of the Month

The numbers and lines are in `src/data/star.js`, the rules in `src/game/star.js`.

- **Who gets the job.** Whatever kills you (`hero.star`). It gets a name, one new power on top of any it had, and at least as many as a leader on that floor. The Foreman, the Cutter and brood sacs pass the award to someone on their floor. Traps, barrels, duels and Hardcore deaths promote nobody.
- **One grudge, no ranks.** There is one at a time and it never grows. If it kills you again it only adds to the credits it holds. Keep it that way: Warner Bros. has a patent on ranks of promoted enemies (the "Nemesis" system), so get proper advice before going further, or before selling the game.
- **Where it waits.** Asleep with a few of its kind on the floor where it killed you, in every mine except the one where it happened. It is a leader with 1.4 times the life (less for a Loader, which has plenty) and 1.1 times the damage, and the Foreman's death does not take it along.
- **What it pays.** A leader's loot, a good chip, a rare item that is a set or unique one 40% of the time on floor 1 and always on floor 4, and every credit it took. The deeper floors pay better so that dying on floor 1 on purpose is not worth it.
- **The notice board** in town shows its portrait (`Studio.mugshot`), its powers and its floor.
- **In co-op** everyone has their own. It travels with the player's look, and the host seats everyone's. All on the floor get the bonus, and only the one it had killed gets credits back. Being down promotes nobody until you give up.
- **No stalemates.** `suits()` in `src/data/monsters.js` says which affixes a kind can have. Rogue Loaders are already armoured, so they cannot be Armoured as well, and big monsters heal a smaller share of their life (`HEARTY`), from Mending and from Vampiric bites. Affixes can block at most 75% of one kind of damage (`WALL`), so Molten and Scorching together no longer shut out a Psion who plays with fire. Before that, a healing, armoured Loader healed faster than most players could hurt it. This holds for ordinary leaders too.
- **Checked by** `node tools/bot.mjs 3 1 3 jobs,star`, which has one waiting in every shift, and `node tools/team.mjs 3 2 jobs star` in groups. With one in every shift, a descent gives about a sixth more set and unique items.

## Survivors

Four people are still alive in the mine, one to a floor, each walled into a hidden room. Who they are is in `src/data/folk.js`, and how they are found is in `src/game/folk.js`.

- **Two a shift.** Only the next two can be found (`due()`), and that is settled when the shift starts (`hero.search`), so the town fills up over at least two shifts. Anyone missed is there again next time. Floors always have a hidden room for this. When a cramped floor has no space for one, `vaults()` in `mapgen.js` looks again for a smaller spot (22 of 123,970 mines needed that).
- **Finding them.** You are told of the knocking when you arrive. Within 13 tiles you hear it and see "knock knock" over the wall, so it works without sound. What was walled in with the treasure is asleep outside instead.
- **What they bring.** Wick marks hidden rooms on the map for a shift. Brannigan drills sockets: plain items up to their limit, anything better just one. Auntie Pom sells one meal at a time, which lasts until you die or the shift ends. Quill re-rolls the stats of a magic or rare item. A test checks that neither drilling nor re-rolling can be farmed for credits.
- **The town talks** (`src/data/talk.js`). Whoever you speak to brings up the latest thing you did that they have an opinion on (`news()`), once each. Then they tell the next part of their story, one part a shift, then fall back on lines that suit how things stand.
- **Their stories** (`src/data/story.js`). The first time you speak to anyone in town they tell you what they saw the night it happened, over three short pages, and then their panel opens. They have a second chapter once the Waterworks is open, a third once Head Office is, a fourth once the Deep Seam is and a fifth once the Kettle is, one a visit, so nobody has to sit through all of them at once. The label over their head says "Has a story" while there is one you have not heard. **Story**, at the top of their panel, lists what they have told you and plays the one you pick, with the short lines they have said since at the end. Characters from before this hear each story once too.
  - **Adding to it.** Each person has a list of chapters. One with `zone: 1` is told once the Waterworks is open, `zone: 2` once Head Office is, `zone: 3` once the Board is dead and the Deep Seam is open, and `zone: 4` once the Contractor is dead. What is true in this world is noted at the top of the file, and `talk.js` has to agree with it.
- **Tolliver, the Assayer,** keeps a book of every kind of item: how good each base gets, and from which floor of each Threat Level it drops. Three rare notes add the uniques, the sets and the things there is only one of (`src/data/relics.js`, `src/ui/assay.js`). Notes count for everyone who shares the stash.
- **The Transfer Order** is a form that turns up about once in 130 floors. It is used up, and changes your class: level, gear and credits stay, and every point comes back.
- **The notice board** lists who is missing, and which floor the knocking is on.
- **Co-op.** A person is there if anyone in the game still has to find them, and one rescue counts for everyone. The host checks that whoever claims it is standing there.
- **Checked by** `node tools/bot.mjs 3 1 3 jobs,star,folk`, where the bots break people out.

## Overtime

Endless floors under the Kettle, opened by killing the Regulator on Threat Level Midnight. The numbers are in `src/data/depth.js` and `src/data/overtime.js`, the rules in `src/game/overtime.js`.

- **Floor numbers.** 1 to 20 are the mine, 21 and up are Overtime 1 and on (`nth()`), and 999 is the arena. Overtime starts right after the last floor of the mine, so it moves down when a zone is added. `modernise` converts saved shifts that were in it.
- **Shape.** Each floor borrows the layout, look, sounds and clock of one of the twenty above (`likeness()`, kept as `L.like`). Every fifth is a boss floor with a stand-in for one of the five bosses, in turn. Floors that look like the Kettle have pressure too. Stand-ins give no skill points and unlock nothing.
- **Harder.** Two monster levels a floor (one on the first), and special rules of its own: one, then two from the fourth floor, then three from the eighth. Healing stops growing at level 33 (`FIT` in `src/data/monsters.js`), because players stopped at 54 when it was set, and Mending leaders could not be killed otherwise.
- **The quota.** 60% of a floor's monsters, not counting hidden rooms or anything that turns up later, or just the stand-in on a boss floor. Meeting it opens the way down and pays everyone on the floor, once.
- **It ends when you die.** The next one is dug afresh from the top (`run.dig`), and bodies are brought up to town. That is settled at the moment of death, so closing the page changes nothing. In co-op it lasts as long as anyone is still down there.
- **The record** is `hero.deep`, the deepest quota met. After the first time, Dot can start you there (`G.overShift()`).
- **Checked by** `node tools/bot.mjs 2 1 3 over`. Figures are under Class balance.

## The daily shift

One shift a day that is the same for everyone, with no server: it all comes from the date (`dailyShift()` in `src/data/daily.js`). A test pins one day's result, because changing how it is worked out, or how floors are dug, gives two versions of the game different mines on the same day.

- **Zone 1 only.** It ends with the Foreman, so it stays short and anyone can play it from level 1.
- **The same mine** means layout, props, hazards, contract, special rules and monsters. Monsters are placed with the shared dice set to a seed for a moment (`seeded()`). Loot, and what happens once you are inside, are not the same. The Threat Level is up to you.
- **Nobody of your own is there.** No Employee of the Month and nobody to rescue, because those differ from player to player. They wait for the next ordinary shift.
- **The clock** starts at the first step down and stops once the contract is done and the Foreman is dead. It stops while the game is paused or closed, so a time is a claim between friends, not proof.
- **The record** (`hero.daily`) is the best time for the latest day played. A higher Threat Level beats any time on a lower one. The extra pay comes once a day.
- **The day** changes at midnight on your own computer.

## Light and noise

The numbers are in `src/data/senses.js`, the rules in `src/game/senses.js`.

- **Your lamp gives you away.** Sleeping monsters notice you at about 8 tiles with it on and 3 with it off, and only if they can see you. A brighter lamp is seen from further. With it off, standing by a mine lamp, crystal, glow sac, console, vending machine or fire counts as lit. The strip lights of Head Office show you from further off than your own lamp does. All of those but the fire can be shot out, and a mine lamp takes one hit.
- **Noise draws them.** Every weapon, skill, blast and breaking wall has a reach in tiles. Rock takes away almost half of it. What hears it looks up, and comes at once if you are in view, from further off than usual. Otherwise it goes to look with the rest of its pack (`search`), and settles down where it looked if it finds nobody. Bosses and brood sacs do not come.
- **They call each other.** When one sees you, so does everything within 5.5 tiles that can see it. Not in Office Hours: staff at their desks mind their own business.
- **Ambush.** The first hit on something that has not noticed you does half as much again. Every pellet of the same shot counts.
- **What you see.** The HUD shows your lamp and how loud you are. A dashed ring shows how close is too close while your lamp is off. "?" means it heard something, "!" means it found you.
- **Machines** hold their fire until something has noticed you, so a drone does not spoil an ambush.
- **Coming in** (`src/game/arrive.js`). However you arrive, on foot, by lift or by beacon, nothing is within 9 tiles of you or in sight within 15, and nobody notices you for 10 seconds unless you walk off or make a noise. A pack in the way is moved whole to the nearest free place further off, so none are missing. If nobody is left on a floor, whatever was awake goes home and keeps its wounds. While a friend is still there, only sleeping packs away from them move, and a fight goes on. Bosses, guards on a contract, whoever stands by a walled-in survivor and the Kettle's exhibits stay put. Before this, 1 in 10 people who stood still on floor 1 were dead within 10 seconds, and nearly everybody who came back to a lift they had been chased to.
- **In co-op** each player's lamp and noise count. Browsers send their lamp with their position, and the host's browser works out who hears what (`noise`), refusing noises far from the player who reports them.

## The mine fights back

- **Cover** (`COVER` in `src/game/path.js`). Rocks, chests, machinery and other solid scenery stop shots, yours and the monsters'. Ranged monsters move until they have a clear shot, and so do the Replacement and the Board. Pierce is a % chance, rolled for each thing a shot meets, and works on enemies and scenery. The mine's own walls always stop a shot.
- **Breakable scenery** (`src/data/scenery.js`): how many hits each thing takes and what it is made of. Broken things leave rubble you can walk over, and shots leave chips on the floor.
- **Hazards** (`src/game/traps.js`): burning vents, drill spikes and coolant leaks, in the Waterworks live cables and steam, in Head Office shredders and shutters, in the Deep Seam the roof itself, and in the Kettle the steam from the floor. Whatever hurts you there hurts monsters too, bosses included, and takes a bigger share of their life than of yours, so leading a pack through one pays off. The burning trail of a Scorching leader works the same way on every monster outside its own pack. None are placed in the start, Cutter or boss rooms.
- **Disarming** (`disarm()` in `src/game/traps.js`): an Engineer can walk up to spikes, live cables, a steam vent or a shredder and switch it off for good, in about a second. Moving, attacking or a new order stops the work. It is worth about as much XP as one ordinary monster, to the Engineer who did it, and in co-op it is off for everybody. A trap that is off can no longer be used against monsters either.
- **Stims and energy cells have five grades** (`src/data/supplies.js`), one for each zone. A better one gives more and works faster, but the wait between two is the same. Picking one up, or buying one from Doc Imre, brings all you carry up to that grade, so there are still just two counters and nothing in the bag. Doc sells the best grade this shift has reached. In a duel everyone has grade I. Old saves get the grade their progress would have earned.
- **Shrines** (`src/data/shrines.js`, `src/game/shrines.js`): on about one floor in four or five, never with a boss. Touch one for a boost that lasts a minute: damage, speed, credits or better loot. Teammates within 14 tiles get it too. It works once, and has its own dice, so adding it changed nothing else about a floor.
- **Supplies you have no room for** say so when you touch them ("Stims full"). After about four seconds beside you they dissolve into the floor, so nothing lies there looking like loot you cannot take.
- **Hidden rooms** (`vaults()` in `src/game/mapgen.js`): one or two a floor, behind a cracked wall, with a rich chest and an elite pack. They sleep until the wall comes down, and then all come out at once (`rouse()` in `src/game/senses.js`). Every other room can be reached without breaking anything, and a test checks that on 300 mines.
- **Elite packs** (`ELITE_MODS` in `src/data/monsters.js`): every floor has at least one named leader and one group of champions. Leaders gain an affix with each Threat Level and on the deeper floors, and pass one on to their pack.
- **Two pistols** (`PAIR` in `src/data/bases.js`, `holdsTwo()` in `hero.js`), for Marines only. They take turns, and each shot does the damage of the pistol it came from, so a poor second one holds you back. The pair fires 20% quicker than one, and the other stats of both count. Against the best of a few finds each, in simulated fights, two pistols do about as much as a rifle to 30% more, usually less than a shotgun does up close, and a shield still makes you 50 to 80% tougher. A power that works on your own shots, like Double Entry's, stays with its own pistol. `settleHands()` runs whenever your stats are worked out: a pistol left on its own goes to the main hand, and one that no longer goes with the other hand goes in the bag.
- **Two weapon sets.** Only the set in your hands counts. X swaps them, and a tag on the attack slot says so once both are filled. A two-handed weapon shows in both hands' slots (`filledBy()`), and either one works.
- **The map has signs, not dots** (`src/render/mapicons.js`), one shape for each kind of thing. Supply chests are not on it. Finding those is up to you.
- **Which floor you are on** is painted here and there on the walls, faint and worn (`numbered()` in `src/render/gl/level.js`).
- **Comparing modules** shows both of the ones you wear.
- **More stash** (`TAB_PRICES` in `src/core/save.js`): up to five tabs, for 10,000, 25,000, 60,000 and 150,000 credits. That is about 2, 3, 6 and 12 floors of earnings at the level where you would buy it. Hardcore characters have their own.

## Uniques, sets and One of a Kind

Every unique and every full set does something besides adding numbers. Some have procs, a stat such as `wade` or `minionRegen`, or a **knack**. A test fails if one is only numbers.

- **A knack** is an id and a strength on an item or set in `src/data/named.js`. What it says is in `src/data/knacks.js`, and what it does is in `src/game/knacks.js`. `computeStats` gathers the ones you wear into `S.knack`. Two of the same do not add up. A set's works only when all of it is worn.
- **They belong to whoever wears them.** Each player's own browser works them out and tells the host about hits, stuns and freezes the way it does for any skill, so they add no messages of their own. The exception is how near a monster has to be to notice you (Moleskin), which the host decides, so it travels with your position.
- **One of a Kind** is the top tier: 28 of the 135 uniques, marked `corker`, about one unique in 25 (`CORKER` in `src/game/items.js`), from item level 8 up. They change how you play: a crowd that goes off like fireworks, every shot fired twice, one more of every machine, a blow that should have killed you. They have their own colour, a taller beam, a sound, and a banner when you scan one.
- **To add one:** an entry in `UNIQUES`, and if it needs a new knack, its text and what it does. `tests/knacks.test.mjs` insists that every knack is used and described.
- **How strong they are** was measured with the same saved heroes on the same floors, with the item's knack off and on. `npm run odds` counts how often one drops.

## Level 70

The cap went from 54 to 70, and a fourth Threat Level came with it, so that there is somewhere to earn those levels. What used to be Midnight is now Threat Level 3, unchanged, and the new Midnight is above it. Monsters are 1 to 27, 23 to 42, 38 to 57 and 54 to 73, and Overtime starts at 74.

- **The numbers** are `THREATS` and `MIDNIGHT` in `src/data/depth.js`, `LATER` in `src/data/monsters.js` and `MAX_LEVEL` in `src/data/classes.js`. Nothing else should count to three or four by itself.
- **How fast you level.** Bots that clear every floor are about 35 after Threat Level 1, 50 after 2, 64 after 3, and 70 around floor 12 of Midnight.
- **Old characters** (`oneMore()` in `src/game/hero.js`, once for each). Their Midnight mine carries on as the one on Threat Level 3. Whoever had beaten the Regulator there finds the new Midnight open. Whoever had Overtime keeps it, as a mine of its own, and it starts where it did for them until they beat the new Midnight.
- **Harder in kind, not only in numbers.** From monster level 58 the lesser elites have three powers, where they had two.
- **Engineers on Midnight.** Nothing that protects an Engineer grows as fast as those monsters hit, and bots died there about four times as often as the other classes. So from monster level 58 machines hold back more of the swarm (`hunters()` in `src/data/monsters.js`).
- **Measured** (bots, whole runs, no Employee of the Month, deaths a run): about 3 on Threat Level 1, 2 on 2, 8 on 3 and 14 on Midnight. Teams of two and three have the same shape.
- **Old finds make room.** Uniques and sets more than fifteen levels below what drops turn up less, half as often for every twelve levels more (`fresh` in `src/game/items.js`).
- **Checked by** `tests/midnight.test.mjs`.

## Seven tiers

Every type of item comes in seven tiers (`src/data/bases.js`). The fifth drops from Threat Level 2 on, the sixth from Threat Level 3 on and the seventh only on Midnight: `from` on the base, and `turnsUp(q, threat)` decides. Whatever is made on such a base waits for the same Threat Level, uniques and set pieces alike. Each tier is worth about 1.3 to 1.45 times the damage of the one before it, and 1.1 to 1.3 times the toughness.

- **Old items stay as they were.** Chips and Protocols ask for more levels than they used to (`chipLevel` in `src/game/items.js`), and an item that was made before keeps the level it had.
- **Gear for one way of playing.** Three stats exist for every skill, made in a loop at the end of `src/data/classes.js`: `lv_mine` adds levels, `sd_mine` damage and `cd_mine` recharging. A level from gear needs a point of your own in the skill first. Each class has three ways to build, each with a unique, a Protocol and a power that changes how the skill works, and a set that goes with one of them. What hits goes through `S.boost(id)`, and Fit Check counts it. `tests/builds.test.mjs` tries every skill and every power.
- **The Asset Register** (`src/game/register.js`, `src/ui/register.js`) is a list on the shared stash, one for normal and one for Hardcore characters: 368 things, and 100% only when all of them are in.
- **Which pieces you have** (`src/ui/pieces.js`). A set piece says how many of its set you own and where each one is: worn, in your bag, or in which stash tab. Pointing at one lights up the others.

## Kills in a row

`src/game/spree.js`. Everybody on a floor counts the same kills. Ten names, and up to 30% more speed at a hundred (`PACES`). It ends after eight seconds without a kill or when you die. Fighting something big stops the clock, and so do the town and the arena.

## Skills break things

Whatever a skill does to a monster it does to the furniture as well (`hitProps` in `src/game/combat.js`). Wooden props that hold up a roof are spared by anything that is not aimed, so nobody brings a roof down by accident. `tests/scenery.test.mjs`.

## Protocols

107 of them (`src/data/named.js`). Thirteen are for picks. Eighteen are **epic**: three or four of the best chips, for the last levels, and more than one power each. A plain item with the right chips, in the right order, runs one.

- **Fusing** (`fuse()` in `src/game/hero.js`). The Fabricator turns three of a kind into the next one up. It counts every stash tab as well as your bag and takes them straight from there, your bag first. The new chip goes where the first of the three came from, so a stash of chips can be worked through without the bag filling up.
- **Four bands.** Two cheap chips from the first floors, three by the middle, then ones that need chips you only see deep down. Every class has several in each band, for weapon, off-hand, helmet and armour.
- **70 of them change how you play,** and do it through the same knacks as uniques: standing still to aim, a first shot that counts double after a pause, plating that soaks up the first blows, a hit that pulls everything together, machines that go for what you hit last.
- **Chips keep up.** The low ones fade as you go deeper (`chipOdds` in `src/game/items.js`), which makes room for the high ones.
- **Sable's page** puts what you hold chips for first, for your class, and says which of your items would take it. An item that could still run one says so when you point at it.
- **Old items** that already hold the right chips start running when the save is loaded.

## What to do next

The list under the map (`src/game/goals.js`) says what to do in plain words: the contract, somebody to rescue, the way to the next boss, the Overtime quota and the daily clock. There is always at least one entry until the last boss is dead, and at most four. An entry stays put while its numbers change, and lights up when it is new.

The strip on the small map says which floor you are on, and whether the lift and the way down have been found (`ways` in `goals.js`). The full map says the same in words.

## Fit Check

`src/game/fit.js` answers one question: would wearing this be better for this character? It puts the thing on a copy of them, works out all their stats again (`computeStats`), and compares two numbers, damage and toughness. Set bonuses, both modules and a two-handed weapon taking the place of two things need no rules of their own.

- **Damage** is the best mix of the skills on your bar that your energy and their recharging allow, plain attacks for the rest, and machines on top.
- **Toughness** is how much monsters of your level have to throw at you: life, armour, block, resistances, healing, and a share for machines that draw fire.
- **The verdict** is better, trade-off, about the same, worse, or not for your build. Anything that goes up in one and down in the other is a trade-off unless one side is tiny. Movement speed and rare finds have no number, but losing them is enough to stop it saying better.
- **Special powers are named, never counted.** Nothing with a power you do not have is called worse, only a trade-off. A power for a skill you have never learned is no gain (`NEEDS` in `src/data/knacks.js`).
- **For a Hewer** it reckons with seven beats, which is what they keep up in a fight, and with the life that Second Wind gives for every swing.
- **Unscanned things say nothing**, so scanning keeps its surprise.
- **Checked against fights.** `node tools/fit.mjs marine 16` puts random things on a bot and fights with and without them, next to what Fit Check says. Over five builds at levels 6, 16 and 32 it was wrong 3 times in 195, and the one of those that came up twice held up in a longer test. `tests/fit.test.mjs` keeps a small version of this. If you change what a skill does, change its line in `USE` or `CREW` too.

Settings call it `advice`: `fit` or `classic`, which is the cards as they were before.

## Stash, and putting things on
- **The Chips tab** (`src/game/tray.js`) is always there and always first. It stacks up to 99 of each chip. Old stashes are stacked as they are read, on a copy that is counted before and after: if the two do not agree, nothing is changed. Nothing is ever fused by itself.
- **Tabs can have a name** of up to 8 letters, with marks that could be read as part of the page taken out (`cleanName()`).
- **One press puts an upgrade on.** Pick up something that Fit Check calls better and a small card offers it for 9 seconds: G, up on the D-pad, or a tap. What you wore goes into the bag.
- **Things dropped on top of each other** spread out, so every one of them can be picked up.

## Saves

- **Damaged saves** are set aside, never overwritten (`src/core/save.js`). Two tabs of the game add to the same stash instead of undoing each other.
- **Loot filters** (`settings.loot`) are kept with the other settings. Upgrades, Asset Register and Protocol bases start On, and a missing key stays On.
- **Restore points** (`src/core/restore.js`) are in IndexedDB, apart from the saves: one every five minutes of play, the last six, and one for each of the last three days. A Hardcore character who died does not come back with one.
- **Closing the tab** asks first whenever a character is in play (`beforeunload`). Browsers choose the words, and phones do not ask.

## Layout

| Folder | Holds |
|--------|-------|
| `src/data` | Content only: zones, item bases, affixes, uniques, sets, chips, Protocols, classes, monsters |
| `src/game` | Rules: item rolls, hero stats, map generation, combat, skills, AI, world loop |
| `src/render` | Drawing: picks 3D or Classic 2D (`create.js`), labels, bars, minimap, icons, and the Classic 2D look |
| `src/render/gl` | The 3D engine: models, shaders, lighting, effects, and the pictures made from the models |
| `src/net` | Co-op: finding a game (`lobby.js`), inviting by link (`invite.js`), the direct link (`link.js`), who decides what (`party.js`), and checks on everything received (`pack.js`) |
| `src/ui` | HUD, panels, title screen, controller menu navigation, and the phone version (`thumbs.js`). The lift and Dot's desk are in `shift.js` |
| `src/core` | Input, touch, sound, music, saves, links, helpers |
| `tests` | Rule tests, run with `npm test` |
| `Play on Mac.command`, `Play on Windows.bat` | Double-click to start the local server and open the game. They use the computer's Node.js, or download a pinned, checksum-checked copy into `.runtime`. To update it, change the version and the hashes from `SHASUMS256.txt` in both files |
| `tools` | `npm start` runs it locally, `npm run odds` measures the loot, `npm run bot` plays it without a screen to compare classes, `npm run team` does the same with groups of one to four. `tools/photos` makes the pictures of items |

To add an item, set, Protocol or monster, add an entry in `src/data`. Nothing else should need to change unless it does something new.

## Co-op

**To play with QR codes**, face to face: Menu, Play with friends, Invite with QR codes or links. A phone can host this way as well. The camera has to be on before there is a code: until a page may use it, a browser only gives out a made-up name instead of its address on the network, and a device that cannot look that name up never even tries (measured in Chrome 159). Then the friend scans the host's screen with the phone's own camera and picks a character. Then the friend's screen has a code, which the host's camera reads (`codeSteps`, `replyScreen` and `src/ui/eye.js`).

**To play with a link**, from the website or anywhere else: the same screen, Send links instead. It has a link for each friend, up to five, and says who has been sent theirs and who is in. Each friend sends one back, and the host opens it in the same browser as the game, or pastes it in. A friend can paste their invitation too, under Join a friend on the title screen (`joinInScreen`), which the Home Screen version of the game on an iPhone needs: a tapped link opens in the browser instead. In a new tab it is handed to the tab with the game in it (`passedScreen` says what became of it).

**To play from the host's computer:** the host double-clicks `Play on Mac` or `Play on Windows` (or runs `npm start` and opens the address it prints), picks a character, then Menu, Play with friends, Open to this Wi-Fi. The others open the address shown there in Chrome or Edge and choose Join. Firefox does not allow controllers on plain `http` addresses.

- **Who decides what.** Every browser runs its own character completely, so moving and aiming never wait for the network. The host's browser runs the monsters on every floor that has a player on it, and passes messages between the others. Browsers talk directly (WebRTC data channels).
- **Six digits** (`src/net/digits.js`, `src/net/knock.js`). The code is the host's address on the network, written shorter: its last two numbers, and one of fifteen usual kinds of home network. So nothing keeps a list of codes. It only works on port 5173, and on other networks the host's screen shows the address instead. A page from the web may not ask another computer on the network anything, so the friend's click opens a small window there (`knock.html`, `src/net/window.js`), which asks for a way in, hands the answer back, and closes. It only hands it to the game itself. The friend then picks a character over the open line, and has about five minutes for it.
- **Hosting from the website.** The page asks the local server on its own computer (`HELPER` in `lobby.js`) to open the game. That server listens to its own page and to the public one, and to no other. Safari does not let a page do that, so there the host plays on the local page.
- **Online rooms** (`src/net/online.js`). A room code goes through a signaling server, and the browsers then talk over WebRTC, using TURN when 4G or Wi-Fi cannot meet directly. Connection details keep arriving after the first handshake, and the signaling line stays open, so a phone that stalls while coming back from a duel can rebuild the line instead of dropping both players into their own games.
- **The log** (`src/net/trace.js`). Every attempt to connect writes down where each device can be found, what was tried and what came back. From that the screen gets one plain sentence and steps for this way of failing, and Copy the details gives all of it. An address that the whole internet can see is never written down. A browser gives up on an address after 15 to 30 seconds, so `insist` in `src/net/invite.js` gives it the same one again until the reply has been used.
- **Links** (`src/net/invite.js`). Two browsers can only connect once each has the other's connection details. The local server passes them on, and without it people do, as a link in each direction. An `Invitation` is one offer for one friend, so six players need five. No outside service is asked for anything (`iceServers` is empty), so each browser knows only its own address on the network, and it does not work between homes. Browsers hide that address behind a made-up `.local` name. On a network that does not pass those on, the host can type in the real one. The friend's browser starts trying before the host has the reply, and a failed try is not the end until they have been connected once (`Link`). Whoever opens the encrypted line gives up after about three minutes without an answer, so `listen()` leaves that to the host, who only starts once the reply is there. `UI.fill()` keeps one invitation ready for everybody still to come, and makes a new one when a friend leaves or a try fails. A reply opened as a page of its own hands itself to the tab with the game in it. A phone can host with QR codes, since nobody has to leave the page. Switching to another app pauses it, and with it the game for everyone, so a computer is better.
- **QR codes** are the same links, drawn and read by the game itself, so there is no library. `src/net/slim.js` sends only what differs from one connection to the next: about 200 letters instead of 700, which makes a code small enough for a webcam. Anything unusual goes the long way. `src/core/qr.js` draws them (ISO 18004, sizes 1 to 20), and `src/core/scan.js` finds and reads them, turned, tilted, soft or partly covered. `Eye` turns the camera on when asked, and off as soon as its picture is not on the screen. Browsers only allow a camera on a safe page, so a page from the helper's address offers links alone. Together it is about 25 KB of code.
- **Six at most** (`SEATS` in `src/net/digits.js`). In a made-up fight a host with six players had no more to work out than with four, and sent about 44 KB a second instead of 21. The slowest phones draw a blurrier picture with six on the screen. A host's helper from before December 2026 still stops at four.
- **The local server** (`tools/lan.mjs`) only hands out the game and introduces the browsers. It answers this computer alone until the host opens the game, then gives the network `index.html`, `css` and `src` and nothing else. It closes when the host stops.
- **Scaling** is `CROWD` in `src/data/monsters.js`, counted per floor. Extra players mean more life and damage, more monsters digging up when a pack wakes, and more help for the boss. Bosses and pack leaders gain less damage per hit, so they do not kill in one blow. Check changes with `npm run team`. On an earlier check (one run of each size), groups of 2 to 4 took 19 to 22 minutes for the twelve floors of Threat Level Midnight. Players went down about once each in the group of three, all in Head Office, and never in the others. A lone bot took 47 minutes, so company is still a real help.
- **Four, five and six players** (`CROWD.fewer`, December 2026). A team of six lost no more life each than a team of three, but in much bigger single blows, which feels unfair. So from the fourth player on, each one adds half the damage the one before added. Life grows as it did, and up to three players nothing changed.

  | Players | Life | Hits | Hits before | A boss's life | A boss's hits | Before |
  |---|---|---|---|---|---|---|
  | 3 | ×2.6 | ×2 | ×2 | ×3.1 | ×1.5 | ×1.5 |
  | 4 | ×3.4 | ×2.25 | ×2.5 | ×4.15 | ×1.63 | ×1.75 |
  | 5 | ×4.2 | ×2.38 | ×3 | ×5.2 | ×1.69 | ×2 |
  | 6 | ×5 | ×2.44 | ×3.5 | ×6.25 | ×1.72 | ×2.25 |

  - **How it was measured.** New characters played floors 1 to 10 of Threat Level 1, eight runs for each number (four for five and six players now), with half the team wandering off on its own. A big hit is half your life or more gone within half a second.

    | A player, on one floor | 3 | 4 before | now | 5 before | now | 6 before | now |
    |---|---|---|---|---|---|---|---|
    | Lives' worth of health lost | 2.3 | 2.0 | 1.9 | 2.0 | 1.7 | 1.9 | 1.7 |
    | Big hits | 0.44 | 0.60 | 0.41 | 0.70 | 0.42 | 0.80 | 0.33 |
    | Times down | 0.15 | 0.16 | 0.10 | 0.17 | 0.12 | 0.21 | 0.11 |
    | Minutes | 2.5 | 2.4 | 2.5 | 2.5 | 2.5 | 2.5 | 2.6 |
  - **Also tried.** At 40% the big teams had it easier than small ones (about 1.5 lives lost). 60% was as good for five and six, but not for four. At 70% six players still took nearly as many big hits as before. More monsters with softer hits came out no fairer for six, and would cost phones and the network more. These are few runs, so only the big differences mean anything, and five and six players may now have it slightly easier than three.
- **Chat and gestures** (`src/game/talk.js`, `src/data/motes.js`, `src/ui/talk.js`). Lines are cleaned and cut to 140 letters on arrival, always shown as plain text, and never written to the log. The host has its own limit on how many each player can send, whatever their browser thinks. A gesture is seen on the same floor, and "Over here" and "Help" reach every floor and mark the map. Gestures change nothing in a fight.
- **Levels** (`glory` in `fx.js`). A friend who gains a level gets a small ring of light and a quiet chime, and a line for those on other floors.
- **Rewards.** Everyone on the floor gets full experience and rolls their own loot. While you are down you get no experience (`reward` in `world.js`), so it pays to get a friend up. Your loot still drops, and a boss still gives its skill points, as those come only once. Items dropped from a bag can be picked up by anyone, first come first served.
- **Going down.** With teammates in the game you are down, not dead, until you give up. Someone standing next to you gets you up. The usual price (credits, gear on your body) is paid only if you give up. In Hardcore, giving up is final, and once everybody is down the whole team is lost (`lastStand` in `party.js`). It takes 1.5 seconds, for somebody who has just been brought round. It has to be the mine that did it: if the last one standing leaves or drops out, the others stay down, and whoever joins can still help them.
- **Whose beacon is it?** (`BEACON_HUES` in `src/data/supplies.js`.) Each player's beacon has its own colour: blue for the host, then orange, green and pink. The ring, its light, its name and its sign on the map all use it, and everybody sees the same colours. Alone, yours is blue as before.
- **Dueling** (`src/game/duel.js`, `src/net/referee.js`). With company, a fight promoter turns up in town. Challenge any teammates, and everyone who accepts goes to an arena: last one standing wins. The invitation can be answered at any time, also over an open window or the menu: click it, Y or N, D-pad up or down, or RT and LT while a window is open. Each opponent has a stand-in among the arena's monsters, so every skill works on them with no extra rules. Hits are scaled by `DUEL`, one hit takes a quarter of a life at most, and everyone gets two stims and two cells. Nothing is lost, even in Hardcore, and anyone taken from the mine gets a free beacon back.
- **Bodies left in a host's mine** stay with the character (`hero.away`) and turn up in their own town, so gear is never lost with someone else's game.
- **Characters belong to an address.** A browser keeps saves per address, so if the host's address changes, friends bring a character along with a link from Saves.
- **Changing messages?** Raise `VERSION` in `pack.js`, and check every new field there. Never use anything received as it came.
- **Staying in step.** Every four seconds each player sends a six-number summary of their floor. If the same difference turns up three times running, the host sends them the floor again (`check` and `mend` in `party.js`). In a normal game this should hardly ever happen, so each time is a line in the log.
- **Nothing is lost on the way.** An item handed over is kept by the sender until the other side confirms it. If the connection drops in between, the sender gets it back. In the worst case an item is copied rather than lost. Someone who comes back after a crash takes over their own place at once.
- **Repairs.** A floor that stays different from the host's for three checks is sent again (`resend` in `src/net/party.js`), and so is the floor of anyone who asked for one that was shut, because they stop listening while they wait. What a player broke, opened or switched off is kept for a few seconds and done again on top of a repair (`redo`), as the host may not have heard of it when the repair was sent. Anything new that changes a floor for good belongs in `LASTING`.
- **The log.** While a game is open, the host's page writes down who joins and leaves and why, floor changes, traded items, deaths, bosses, connection and frame times every ten seconds, repairs, and errors on any player's computer (`src/net/journal.js`). The local server keeps it in the `logs` folder on the hosting computer, one file for each game, the newest 20. It holds character names and browser versions, but no addresses. The folder is not shared with the network or with git.
- **Send only what is listed.** The picture code keeps its own things on monsters, scenery and stains. Sending a stain whole once made a floor over 4 MB, and the other browser hung up. `packFloor` names every field it sends, and `Link` reports any message that is far too big.
- **Testing.** `tests/coop.test.mjs`, `tests/together.test.mjs` and `tests/duel.test.mjs` join real games in memory. `tests/lan.test.mjs` checks what the network can reach, and `tests/invite.test.mjs` the links. `node tools/stress.mjs 3 20` plays twenty sessions of three players, five zones on four Threat Levels, for 20 minutes each on a bad line, with crashes, reloads, lag, trades and duels, and compares what everyone sees. It has no pictures and no real connection, so also try a change in real browsers.

## Graphics
- **Strong graphics cards start on Ultra** (`strong()` in `src/render/guess.js`), with room to step down if they cannot keep up. Everyone else starts where they did.
- **The frame round life and energy** is made of worn iron and brass, like something off a miner's belt: rust, dents and bolts, and no spikes, lantern tops or taps. It is a model (`hudOrb` in `models.js`) that is drawn once, and costs nothing while you play.

Everything is made by code, and there are no libraries. All of it is made when the game starts, except the pictures of items: those take too long, so they are made beforehand and are the only three image files, `img/items.webp`, `img/items2.webp` and `img/items3.webp`.

One bad frame never stops the game (`frame()` in `src/main.js`). If the picture keeps failing for half a second, it saves and switches to Classic 2D. Anything that shows how worn scenery is goes through `wear()`, because rubble has no toughness to look up, and that once froze the game.

- **Models** (`gl/models.js`, enemies in `gl/swarm.js`, the Waterworks in `gl/tide.js`, Head Office in `gl/office.js`, the Deep Seam in `gl/seam.js`, the Kettle in `gl/kettle.js`, what the memos put up in `gl/fittings.js`) are sculpted from simple solids by `sculpt.js`, in background workers. To add one, add an entry there. `stain` paints blood, rust or grime onto a shape without changing it.
- **Surfaces** (`gl/bake.js`): 30 painted materials, such as rock, plate, shell, flesh, carpet and plaster. Flesh also lets some light through.
- **Players** (`gl/heroes.js` has the parts, `gl/body.js` puts them together and moves them). There is nothing recorded here either.
  - **What you wear is what is drawn.** Each part has a bare, a light (tiers 1 and 2) and a heavy (3 and 4) shape in `KIT`, and `dye()` colours every item by its own tier: gold for uniques and Protocols, green for sets. A second weapon rides on the back or the hip. Paint marked `keep` hardly wears, because worn armour turned to bare silver under the lamps.
  - **The last three tiers have models of their own**, for every class, weapon, shield and relay: molten iron (5), glacier ice (6) and black starlight (7). They are in `apex.js`, `tundra.js` and `forge.js`, which are only fetched and sculpted once somebody near you wears, holds or drops such a thing (`Assets.have`). Until then, or if that fails, it is drawn as tier 4. Uniques turn their light gold and sets green. `tests/figures.test.mjs` and `tests/body.test.mjs` check them.
  - **Running.** Speed is measured from where somebody was last drawn, so friends and the Replacement move just like you do. The legs follow the ground really covered: a foot that is down stays exactly where it is, and it touches down as it stops. Hips, chest and head turn separately, and past a right angle the legs run backwards. A test checks this for six directions and three speeds.
  - **Set pieces** (`MOVES`) are short lists of poses, with the blow always at 0.4. The game says when it lands (`fireAt`), and the piece is stretched to fit. The body trails a set piece by a moment, so the piece runs ahead by just as much. `SKILL` says which piece goes with which skill, and plain swings take turns.
  - **Hits** push away from where they came from (`p.hitA`). Whoever dies is seen to fall, in what they had on, though the game has already moved it to the body.
  - **Swinging things**, such as the Psion's robe, the aerial and the Engineer's spare arm, are weights on springs (`spring()`).
  - **Haze from the lamps** covers a player only a third as much as anything else, so your colours stay clear. Players are marked by 4 added to their roughness.
- **Movement.** `gl/rig.js` poses townsfolk and machines. `gl/beasts.js` moves the enemies: no recorded animation, each one keeps its own speed, recoil and foot positions, so planted feet stay put. It also handles how they fall when killed. A new enemy `look` needs a pose there, in `gl/officebeasts.js` for the staff, in `gl/seambeasts.js` for the night shift, or in `gl/kettlebeasts.js` for the hands.
- **Water** is part of the floor (`uWater` in `FLOOR_FS`): a small map of what is wet and how deep, with ripples, light patterns, foam at the edge and the glow of a charge. Whoever stands in it is sunk by `DIP` in `renderer.js`, which differs by body so that small ones do not vanish.
- **Strip lights** are not lights of their own, because a real one for each would be far too slow. The whole floor shares one light level (`L.glow`) and a small map of where the strips shine (`uStrips`).
- **Smoothness.** Each frame is joined with the ones before it (`JOIN_FS` in `shaders.js`), which smooths edges and adds detail. Anything that moves must be drawn between `own(it)` and `own()` in `renderer.js`, or it will smear.
- **Lighting** (`shaders.js`, `renderer.js`): every lamp, shot and spell casts real light, with a shadow-casting lantern on the hero, fog, glow and reflections.
  - **Wet and polished floors** (`uCoat` in `FLOOR_FS`, `ZONES` in `gl/bounce.js`) are on every 3D setting, because they cost nothing. Each zone says how wet or polished its four kinds of floor are: rain in town and the Undercity, wet tiles in the Waterworks, polished lino in Head Office, damp rock in the Deep Seam, clean tiles in the Kettle.
  - **Light that bounces** (`gl/bounce.js`) is on Ultra only. On a coarse grid, every spot sends out two rays to see what lights it and one to see what it mirrors. What they meet lends its colour from the frame before, so nothing off the screen can be reflected. The rays are few, so they are added up over about a quarter of a second. Smooth floors then read their reflection from the full-size picture, but only where neighbouring spots agree how far away it is, or thin lights break into pieces. Until the graphics card has built it all, the picture is lit the old way.
  - **It is only looks.** `dim` takes away about as much flat light as the bouncing brings, so dark places are as dark on Ultra as on High. Compare the two again after changing `ZONES`: with the lamp off, with the power off, and after hours.
  - **What it costs** (M4 MacBook Air, one picture at 5120 x 1440 with every pixel drawn): 3.9 ms in town, 2.0 in the Undercity.
  - **The town takes turns.** Little moves there, so light rays and glow are worked out on one frame and the lamps' shadows on the next (`turn` in `paint()`). Whatever is a frame old is moved along with the camera (`uGone`). That saves about 2.5 ms a picture at 5120 x 1440, and the pictures differ by less than 1 in 255. In town, lamp shadows also take 9 samples instead of 14 (`soft()`), and the grid for bounced light is coarser (`CALM` in `gl/bounce.js`).
  - **Down the mine only two things take turns,** and only on Ultra: light rays on one frame, glow on the next (`swap`). That saves 2 ms at 5120 x 1440, about what the bounced light costs there. The shadows of lamps are always fresh, because monsters move through them.
  - **Air that moves** (`gl/air.js`) is on Ultra only, and only down the mine: the town has the least time to spare, so it keeps its drifting haze. Mist and smoke live on a grid on the floor around you, 0.17 tiles to a spot. Every other frame the air flows on, goes round walls and evens out its pressure, which makes it swirl. Lamps light it, shadows included. It is then drawn on the same coarse grid as the bounced light and laid over the surfaces, before lamps, sparks and warnings.
  - **What pushes it** comes from `stirs()`: whoever walks, shots, and blasts (`puff()` in `gl/effects.js`). Anything hidden or out of sight leaves it alone, or the mist would give it away. `tests/air.test.mjs` holds that rule. `hot()` makes the air shimmer over fire and steam.
  - **`MISTS` says what the air of each zone is like.** Head Office has no mist, only smoke. It never covers more than about a third of what is behind it (`uLook` in `draw()`). After changing any of it, compare the same frozen moment of a fight with and without it. It costs about 0.3 ms a picture at 5120 x 1440.
  - **Walls with real tops** (`gl/dress.js`) are on Ultra only, and only down the mine (`shapely()`). The level builder leaves out the flat lids (`lid()`) and makes a mesh of its own instead: coping stones, broken plaster round a brick core, cover plates, boards, and pipes and cables that run along a whole wall. What runs where depends on the wall line, so it never jumps from tile to tile. Changing the setting builds the floor again in the background. Nothing may hang over the floor, and `tests/shape.test.mjs` holds that rule.
  - **Depth for nothing** (`gl/shape.js`). The camera never turns, so what a rough surface hides from it never changes. `CARVE_FS` works that out once for each surface of a zone, about 0.1 s while the floor loads, and drawing it costs the same as a flat picture. It is only right for level floors and for the two upright faces the camera sees, so models, rock and wall tops use the plain pictures. `FLOORS` and `WALLS` say how deep each surface is, and at what height it lies level.
  - **Gratings, missing tiles and cracks** are worked out in `FLOOR_FS` under `DEEP`. Under a grating are pipes both ways and a dark, sometimes wet, bed. Keep it darker than the monsters: a bright grating hid the grey crawlers on floor 8. `cell` in `PLACES` says how the tiles of each floor are laid and how easily they come loose.
  - **What lies below** is one picture for each zone, painted once by `FAR_FS`, a little out of focus and very dim. It slides past at about half the speed of the floor. It is the same everywhere in a zone and says nothing about rooms you have not found. `JOIN_FS` has to know that speed (`uSlow`), or the picture smears as you walk. `murk` in `beyond()` hides where it repeats, which an ultrawide would otherwise show.
  - **Fights** (`gl/fights.js`, `gl/looks.js`) are on Ultra only, and only down the mine. The game labels an effect with the skill it belongs to (`as`, in `game/fx.js`), and the look of that name takes the place of the plain ring or flash. Every other setting ignores the label and draws what it always has. Labels travel in co-op too, so friends see each other's skills properly. To add a look: a label in the game, and an entry in `LOOKS`. `tests/fights.test.mjs` plays all of them.
  - **Marks** (`MARK_FS`) are drawn onto whatever surface is there, wall, floor or machine: glowing hits, cracks, frost, scorched ground, waves of light. Sparks bounce, light what they pass and stay out of the rock. Broken pieces tumble and come to rest exactly where the other settings show them.
  - **Warnings come first.** Round markers are drawn after every mark, and a ring labelled `tell` is left alone. Give that label to any thick ring that tells the player something before it happens.
  - **Bright things pile up.** A blast needs dark lobes among the bright ones, or it burns out to a flat yellow disc. Several claps of lightning at once are dimmed for the same reason. Compare a skill frame by frame after changing it.
  - **Tiny things get tiny models.** A name that ends in `~` (`put()`) is for bits a few dots wide that lie about by the hundred: they get the simplest model there is and throw no shadow. With full shadows and 2,500 triangles for each pebble, the stones alone cost 0.5 ms, more than everything else in a fight together.
  - **What it costs:** a fight is as sharp as it was without any of this. At 5120 x 1440 on floor 2, with a big skill every third of a second, Ultra draws 5.8 million dots a picture either way. Compare such things in turns, several each: the Mac warms up, and one run says little.
  - **People and monsters** (`gl/figures.js`) have a shader of their own on Ultra, in town as well. Everybody who is drawn gets a column in a small table: `dress()` in the renderer asks for one, the pose (`rig.js`) puts its number on every part of them, and the shader looks it up. Crates and barrels keep the plain shader, and so does every other setting.
  - **The edge of light** takes its colour from the lamps behind somebody (`edgeAt`). Players and townsfolk have a little of it anywhere. **Monsters have none where no lamp reaches,** so one in the dark is no easier to see than on High. Elites get half, because the colour round them means something. On Ultra the glow round a lamp no longer hides townsfolk.
  - **Cloth, metal and skin.** Cloth has creases and a nap, plates have dents and a shine, and polished metal shows the lamp behind it. The models have no more triangles than before: their smallest details are already about the size of a dot on the screen.
  - **What a place leaves on you** (`wear`). Water comes up to a line and dries in 40 seconds, and it washes the rest off. The seam blackens you in two minutes, the Kettle leaves ash, and you bring it home, where it goes in a few minutes. Fire leaves soot that glows for a second. It is kept outside the game (`worn`), is never sent or saved, and is capped (`dust` in `KINDS`) so that you can still tell who is who.
  - **What it costs:** 0.2 to 0.35 ms in a heavy fight at 5120 x 1440. In town it is about 0.4 ms, and drawing the moon's shadows every third frame gives half of that back. Send the table before the first pass begins: halfway through, the graphics card stops and starts again.
  - **Tried in town and dropped:** joining only every other block of pixels (a mosaic round anyone who walks), working out each pixel's neighbours once for all four finished pixels (nothing saved), and sharpening more the less is drawn (no closer to the full picture).
  - **The last coat** (`gl/coat.js`) gives every place colours of its own on Ultra: what the dark leans towards, what the light leans towards, and how rich pale things get. It is part of the last pass (`COAT` in `FINAL_FS`), so it costs nothing that can be measured. **It changes the colour of a dot and never how bright it is**, so nothing gets easier or harder to see. Overtime has its own, whatever floor it is built like.
  - **Camera moves** (`gl/moves.js`) are on Ultra only: when a boss wakes or the last one falls, on arriving, and when you are down alone. They enlarge the finished picture a little and slide it, **never past the edges of the view you had**, so they show nothing new and cost nothing. `toWorld` and `toPage` know about it (`push`, `lean`), so aiming stays exact. Every browser tells from its own monsters, so guests get them too. The switch is under Performance, and starts off if the system asks for less motion.
- **The mouse wheel** (`render/near.js`) looks closer on every setting, up to 1.9 times, and never further out than the usual view, so nobody sees more of the mine than anybody else. While it turns, the finished picture is enlarged. Once it has been still for a moment the mine is drawn at that size, and what was gathered over many frames is enlarged with it (`recast`), so nothing flickers. Classic 2D redraws on the way, or once at the end if the processor paints. The benchmark always uses the usual view.
- **What you have, wherever you pay.** Every counter that takes credits shows them beside the cross (`PAID` and `withPurse` in `ui/panels.js`), on a phone too.
- **Fire, smoke, blood and sparks** (`effects.js`) are Gaussian splats: thousands of soft, lit blobs. Solid things stay as models, because those have to move, change colour and take light.
- **Loading.** `index.html` holds the loading screen itself, so it shows before anything else has arrived. It stays until the first picture is up and the interface and skill icons are painted, so the title screen is smooth from the start.
  - **Files** used to arrive in six rounds, each asking for the next. Now the page asks for all of them at once, from a list that `npm run files` writes. Run it after adding or removing a file in `src` (a test fails until you do).
  - **Nothing long in one go.** Building the shaders used to freeze the page, on a first visit for most of a second here and longer on slower computers. `wake()` in the 3D renderer now asks whether the graphics card is done instead of waiting for it, and paints one surface at a time. The bar's shine is a plain CSS shift, which browsers keep moving even while the page is busy.
  - **If it fails**, a missing file gives a message and a Try again button, and without 3D the game starts in Classic 2D as before.
- **Quality** is a setting: Auto, Ultra, High, Medium, Low, Classic 2D. If 3D is missing or fails, the game carries on in Classic 2D.
- **Where Auto starts** (`src/render/guess.js`). Browsers name the graphics chip. Built-in chips from before about 2015 and small laptop ones start on Low, a computer without one starts in Classic 2D, and everything else starts on High. After that only the real frame rate counts. If even Low at its smallest cannot hold 60, Classic 2D takes over. What it came down to is kept in this browser for three days, so the next visit starts there. Nothing is sent anywhere, and there is no benchmark to sit through. Pressing − or + on the graphics setting makes Auto forget.
- **Low loads less.** It never draws the detailed models, so it does not wait for them: about a third of the wait on a computer with two cores. They are made in the background if somebody picks a higher setting.
- **Classic 2D on old computers** (`src/render/flat.js`). An old graphics card chokes on the hundreds of small curves in every frame, which the processor hardly notices. So the card starts, and when an average frame takes longer than `SWITCH.slow` for three seconds, the processor takes over on a canvas of its own (a canvas can never change its painter).
  - **What it does differently.** Floors, walls and props are made to size once and then copied to whole pixels. The darkness is painted at an eighth of the size with the lamps' colour in it, so both go over the screen in one go. Then `Pace` picks how many pixels (`SHARES`), names and numbers included. The picture is the same to the eye.
  - **If it is no better** after `SWITCH.prove`, the card gets the page back with fewer pixels. What worked is remembered for that window. A computer that keeps up never sees any of this. **P** shows who is painting.
  - **Measured** on an emulated graphics card without any speed of its own, 14 monsters in view: 11 frames a second before and 60 after at 1920 x 1080. With the processor slowed three times as well, at 2560 x 1440, 6 before and 60 after with three quarters of the pixels each way. Never tried on a real old computer.
- **Sixty frames a second** (`src/render/pace.js`). At 5120 x 1440 the picture has 7.4 million pixels, and just finishing those took half of the time there is. So both sizes now change with the load: the picture as it is drawn, and the finished one that several of those are joined into (`RUNGS`, eight steps). Names, numbers and the HUD are a separate layer and always sharp.
  - **The town has steps of its own** (`CALM`). There, what one frame leaves out has turned up a few frames later, so only the drawn picture gets smaller, and the finished one stays at full size until the last three steps. Each of the two kinds of place remembers its own step. The town always asks about the same of a computer, so once it has found its step it stays there: every try for more costs a few late frames. The last step, which does blur, is only taken in town when a frame takes longer than `PACE.slow` on average (about 40 a second): down the mine speed comes first, in town the picture does. Phones use `RUNGS` everywhere.
  - **How it decides.** It goes by the screen's own clock, because the graphics card's timer is far off on a Mac. Late frames mean fewer pixels within half a second. A quiet spell means a step up, and a step that turns out too much is taken back within a fifth of a second and tried again later and later. Slow script or a screen that only shows 30 a second is recognised, since fewer pixels would not help. In Auto, the quality goes down only when there are no steps left, and from Low to Classic 2D only after about three seconds of that.
  - **What was measured** (M4 MacBook Air, High, one picture at 5120 x 1440): floor and walls 3.4 ms, joining 2.8, models 1.8, finishing 1.2, lights 0.9, glow 0.8, shading 0.2, shadows 0.2. Simpler models and reused shadows would save too little to be worth it. The interface cost 1.5 ms, nearly all of it the liquid in the orbs, which now moves on every second frame.
- **Measuring** (`src/ui/perf.js`). **P** shows frames a second, the slowest hundredth, script time, sizes and the graphics card. Menu, Performance has a benchmark: four fixed places on High, at 1920 x 1080 and at the size of the window. It draws each picture several times per frame, because a screen hides anything quicker than its own beat. A laptop without a fan loses about a fifth once it is warm, so compare cold with cold. One reading can be 1.7 ms off, so to judge a change, measure it between two readings of what it replaces, five times or more. Measure at 5120 x 1440 with one pixel per point, as on the screen it is for: imitating a Retina screen of the same size gave better numbers than are true there.
- **Pictures of items** come from `tools/photos`, a studio that only runs when they need to be made again. `gear.js` sculpts every item, each tier with its own shape, plus versions for sets and uniques; the fifth and seventh tier are in `deep.js` and the sixth in `frost.js`. `camera.js` traces them with soft shadows and reflections. After changing one, run `npm start`, open `/tools/photos/`, and save the files it makes over the sheets in `img` and `src/data/pictures.js`. The second sheet holds the fifth and seventh tier and the third the sixth. Each is only fetched when something on it is first shown, so nobody on Threat Level 1 pays for it. The first loads in the background, and until it is there, or without it, items are drawn the old way.
- **Interface.** `studio.js` photographs the 3D models. That gives the class portraits and the metal of the HUD, panels and buttons (`src/ui/skin.js`). `skillart.js` paints the skill icons, and `src/ui/orbs.js` draws the liquid in the life and energy orbs. Slot positions in `css/style.css` must match `HUD_SLOTS` in `gl/models.js`.

When testing, don't draw hundreds of frames back to back: call `gl.finish()` after each one. Without that, a test filled the graphics memory and macOS had to restart the graphics chip.

## Music

Everything you hear is made by code as well. There are two soundtracks, and the menu switches between them (`settings.score`): Heavy, which is what a new player gets, and Baroque, the original score. Both use the same tunes, at the same loudness.

### Baroque

`src/core/music.js`. Town has plucked strings. The mine has layers that come and go with how much trouble you are in: drone and bells, then bass, drums and brass. Lift music, the nursery tune of the Kettle and its ticking gauge play over that. A dubstep version of this one was tried in December 2026 and taken out again: this score should stay small.

- **The pieces** (`src/data/songs.js`). Each zone has one, so have bosses, and the main theme belongs to the title screen, town and Overtime. A piece is a ground, as around 1700: four bars of bass that go round, and three strains (tune, answer, running notes) that all fit over it. The score plays one strain, or two, or lets the place speak for itself. `PASSES` says when, and about four bars in ten are left empty.
- **In a fight** the ground carries on under the drums, the organ takes the tune and the harpsichord the running notes. So trouble can start on any bar line without the music jumping. During Office Hours only the lift music plays until then.
- **The eerie part.** `ghosts` is a far-off choir, recorded once in the background when sound starts. `halo` is a high note, slightly out of tune with itself, that slides a half step away and comes back. Everything except the harpsichord runs through `wow`, a tape that does not run straight. It gets worse with depth and After Hours.
- **Writing one.** Notes are steps from the key note with a length. The tests check that bars are full, that voices land on their chords, and that no two of them rub or march in fifths. Tunes must be our own.
- **Loudness.** About -35 dB in peace and -32 dB in a fight, the same as before the pieces, so that shots and warnings stay on top. Measure a change by rendering it (`parts()` in `src/core/audio.js` gives the pieces to a test). The whole score needs less than 1 ms of script a second.

### Heavy

Progressive metal with room in it. `src/data/riffs.js` holds the parts, `src/core/heavy.js` makes the sounds and decides what comes when. Real-sounding drums and guitars, no machine noise.

- **A piece for every floor.** All 20 have their own riff, groove, breakdown and clean part, with the tune of their zone. The deeper, the lower the tuning, the thicker the guitars and the busier the drums (`depth`). Overtime goes round the last four, and bosses have one of their own.
- **While nothing is wrong** clean guitars pick through two rounds of four chords, mostly in odd time, with a bass, a light drummer and a voice the second time. As trouble comes nearer, the low guitars can be heard behind a wall.
- **In a fight** there are four parts. The `riff` is in odd time and at least eight bars long. The `groove` is short and stuttering over a straight four, for at least twelve. The `chorus` is the tune on a lead guitar. The `drop` is a breakdown, always 4/4 at half speed. No four bars are like the four before.
- **Joins.** A fight opens with two beats that lead into it (`build`), and after that every part is played to its end, with a fill into the next. When it is over the last chord rings on under the clean guitar. Another floor fades the old piece out first.
- **Writing one.** One letter is a sixteenth, so the length of a line is the time it is in. The kick drum follows the low string by itself. The tests count every bar, and play every floor without sound.
- **The sounds.** Each is recorded once, in the background: a plucked string, damped with the palm for most notes, through two stages of amplifier, a closed cabinet, a compressor and a gate. The low end is taken off before the distortion and put back after it, which keeps a string this low tight. The two guitars play different takes, which makes them wide.
- **Room for the game.** Cymbals and guitars are held back between 1500 and 6000 Hz, where shots and warnings are heard. Measure that again after changing a sound.
- The Kettle's gauge ticks in both, and Office Hours keep their lift music in both.

## Next up

- A Psion alone against a leader that heals: it can take longer than the fight is worth
- A real PlayStation controller: names and signs have only been tried with a made-up one
- Co-op on real hardware: a second computer, Windows, and a controller on each
- Six-digit codes between two real computers, from a phone, and from an iPhone's Home Screen, where the window may not be able to pass anything back and the player copies and pastes instead
- Invite links between two real computers, and from a phone: sending the reply means leaving the page for a moment, and a phone may pause it
- A real phone: how fast it runs, how warm it gets, whether the buttons suit real thumbs, and whether an iPhone still closes the page
- Real laptops from 2011 to 2015: the guess, and whether Low or Classic 2D holds 60 there
- The Engineer on Midnight, with drones or with mines: both die much more often there than the other classes
- Fourth skill tier per branch. With two versions of every skill it is less needed than it was
- What is under the Kettle: there is another floor below the fire, with a lamp on
- A Hardcore death could give new characters an ‘In memory of’ memo
- Balance from real play. The bots aim perfectly and never panic, so they compare classes well and say little about how hard the game is for people
