# Working on Tow foil

The people who own this game do not code. Do the technical work for them and explain it in plain words.

## Always
- Never push to `main`. Make a branch, then open a pull request. One idea per pull request.
- Run `node tests/check.js` before opening it, and don't open it while something is broken.
- In the pull request say, in everyday language: what is different, how to try it, and anything you are unsure about.
- Don't merge or approve pull requests yourself unless the owner asks you to in that chat.
- Never add passwords, keys, analytics or anything that sends data out.

## How the owner likes the game
- Points, multipliers and streaks are part of the game (this replaces the old no-scores rule). No instruction text at the top of the screen. No red triangles on the map.
- One break only, with a real beach behind it. Never a second line of breaking waves further out.
- If the jet ski flips over, the run ends and he starts again at the boat.
- The picture must stay sharp. Never lower the quality to gain speed.
- Difficulty affects the foiler, not the jet ski. The game opens on Medium.
- The arrow keys only ever drive the ski. The ski never drives itself.
- Every board, wing, mast, tail and ski is good at something and pays for it somewhere else.
- All three goals of a mission have to be done before the next mission opens.
- Heats run on a clock (2:30, or 3:00 at Nazaré): as many waves as he can fit in, and the best two count, out of 20, like the WSL. A wave he let go on before the hooter still counts. The table of wave scores is always at the top left.
- Next wave (N) is only in Free Play. In a mission, the tour or today's challenge he has to go and pick the foiler up.
- A fallen foiler is carried along by every broken wave that hits him, a bigger one further, mostly towards the beach and some along the wave. He has a Health bar while the ski is on its way to him. Each wave costs him, big ones a lot, and so does waiting. At nothing he blacks out and the mission starts again (on tour, his heat stops with the waves he has).
- A goal about staying on a wave says "Stay on one wave for 45 seconds", shows "Best 31 s" beside it, and a counter runs while he is on the wave. A goal that adds up over the run shows "2 of 3".
- Waves are judged like the WSL, and strictly: a 9 has to be nearly perfect. A fall never scores more than 3. That is only for a fall on the face. Once he is over the back, or clearly on his way over it, the wave is finished clean: a breach, a touchdown or a fall out there costs nothing. On the soft shoulder in front of the wave he holds it straight to finish. Touching down on the face is not a fall either: he loses speed and can pump back up, and his line carries on.
- Jumps are real, and hard: height only comes from speed turned upward. About 9 ft is a very good foil air. Nothing flies 80 ft.
- The barrel is hard but possible: a good line holds it, a sloppy one gets caught.
- The camera is the one from 28 December: behind him, turning smoothly after him. Two later versions (hung on the wave, and a quicker follow) were tried and he asked for this one back. Don't change how it moves unless he asks.
- Shells need a purpose: the shop, sponsors and swell trips. Sponsors are made-up brands, never real names or logos. Two look at a rookie, more at each tour, all of them at the World Championship. Signing ties him to one: 10 minutes on the water for the small ones, the rest of the tour season for the others.
- The tour is a ladder: Rookie, Amateur, Pro, World Championship. Only winning the season opens the next one. Nothing skips a step.
- After a title he goes straight back to the lobby. No extra screen.
- The campaign and the tour earn shells, and shells buy gear. In Free Play everything is unlocked.
- The riders wear a slim inflatable big-wave vest, not a foam life jacket. Outfits are Wetsuit, Shorty, Rash guard (with board shorts, and hanging over them) and Rash guard and vest; everyone keeps a top on. Each rider has a colour of their own, picked on the Riders page, free. Grayson has no hat.
- No step offs: he gets into waves on the rope.
- Real physics and real-looking water. Don't add things nobody asked for.

## How it fits together
Plain JavaScript and WebGL2. No libraries, no build step. Open `index.html` in a browser to play.

| File | What it does |
| --- | --- |
| `physics.js` | Waves, foil, jet ski and its tricks, rope, jumps, falls, pick-ups. No drawing |
| `mod/health.js` | How he holds up in the water after a fall, and when he blacks out |
| `gear.js` | Boards, wings, masts, tails and skis, and what each one changes |
| `game.js` | Ties it all together, one frame at a time |
| `engine.js` | Draws the 3D picture |
| `auto.js` | A test driver that plays by itself. Only for testing |
| `mod/ocean.js` `mod/waveglsl.js` | How the water looks, and its shape for the graphics card |
| `mod/shore.js` | The beach and the sea floor |
| `mod/tricks.js` | Names each trick and gives it points, for the foil and for the ski |
| `mod/judge.js` | The score out of ten: the five things judges look for, and what the ending does to it. `leave` in `physics.js` decides what a clean pull-out is |
| `mod/campaign.js` `mod/tutorial.js` | Missions, shells, prices, saved progress, and the lessons |
| `mod/shop.js` | The shop page (gear, sponsors, trips) and the shells line on the result card. Prices of gear and boat upgrades are in `mod/campaign.js`, looks in `mod/style.js` |
| `mod/sponsors.js` `mod/trips.js` | What each made-up sponsor asks and pays, and the swell trips |
| `tests/economy.js` | Three made-up players, to see how fast shells come in. Run it after changing any price or pay |
| `mod/lobby.js` `mod/scoreboard.js` | Campaign, Tour and Free Play boxes, today's challenge, and the wave scores and points on screen |
| `mod/rivals.js` `mod/tour.js` | The seven other surfers, how a heat is scored, and the seasons of the tour |
| `mod/field.js` `mod/podium.js` | A rival riding the wave in front, and the look at him that opens a heat |
| `mod/daily.js` `mod/trophies.js` `mod/honours.js` | Today's challenge, records and trophies, and the page that shows them |
| `mod/quality.js` | Keeps the picture sharp and smooth |
| `mod/spots.js` `mod/land.js` `mod/sky.js` | The three places |
| `mod/hud.js` `mod/radar.js` `mod/screens.js` `mod/locker.js` `mod/riders.js` | Bars, map, menus, locker, and the page where you pick a rider |
| `mod/people.js` `mod/rider-*.js` `mod/rider.js` | The riders (Grayson, Tanner, Caitlin), and how they stand and move |
| `mod/jetski.js` `mod/ski.js` | The jet ski, its sled and how the driver sits. `mod/ski.js` is the shape, built in Blender by `blender/ski.py`. Paint colours are `SKINS` in `gear.js` |
| `mod/emotes.js` | The emotes on the Riders page. Add one by adding a line to `MOVES` and to `LIST` |
| `blender/` | Builds the `mod/rider-*.js` files and `mod/ski.js` in Blender. The game does not need it to run. `people.py` is how each person looks, `head.py` eyes and hair, `clothes.py` the wetsuit and vest. Then run `surf.py`, `dress.py` and `vest.py` in that order (plain Python, no Blender): they cut the other surf outfits, tidy them and give Grayson hair, and slim the vest. `hem.py` comes last: it hangs the rash guard over the shorts and brings the shorts in. Names for the buttons are in `gear.js` |
| `mod/camera.js` `mod/input.js` `mod/touch.js` | Views, keys and trackpad, phones |
| `mod/replay.js` | Replays: a tape of the last 100 seconds, four filmed cameras, the best moment behind the card after a ride, and the Watch screen (W). It draws a copy; the real game stands still until the card is gone |

## Things that trip people up
- The wave formulas live twice, in `physics.js` and in `mod/waveglsl.js`. Change both or the ski will float above the water you can see. The check compares them.
- Units are metres, seconds and radians. y is up, waves travel towards +z, x runs along the wave. Facing `psi` means going `(sin psi, 0, cos psi)`, and his right is `(-cos psi, 0, sin psi)`.
- Physics always steps at 1/240 of a second.
- Every file in `mod/` ends by adding itself to `window.Foil`. A new file also needs a `<script>` line in `index.html`.
- It has to run on ordinary laptops. The water is drawn for every pixel, so anything added to `mod/ocean.js` is expensive.
