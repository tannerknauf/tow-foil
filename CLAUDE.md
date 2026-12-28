# Working on Tow foil

The people who own this game do not code. Do the technical work for them and explain it in plain words.

## Always
- Never push to `main`. Make a branch, then open a pull request. One idea per pull request.
- Run `node tests/check.js` before opening it, and don't open it while something is broken.
- In the pull request say, in everyday language: what is different, how to try it, and anything you are unsure about.
- Don't merge or approve pull requests yourself unless the owner asks you to in that chat.
- Never add passwords, keys, analytics or anything that sends data out.

## How the owner likes the game
- No points, combos or scores. No instruction text at the top of the screen. No red triangles on the map.
- Difficulty affects the foiler, not the jet ski. The game opens on Medium.
- The arrow keys only ever drive the ski. The ski never drives itself.
- Every board, wing, mast, tail and ski is good at something and pays for it somewhere else.
- No step offs: he gets into waves on the rope.
- Real physics and real-looking water. Don't add things nobody asked for.

## How it fits together
Plain JavaScript and WebGL2. No libraries, no build step. Open `index.html` in a browser to play.

| File | What it does |
| --- | --- |
| `physics.js` | Waves, foil, jet ski and its tricks, rope, jumps, falls, pick-ups. No drawing |
| `gear.js` | Boards, wings, masts, tails and skis, and what each one changes |
| `game.js` | Ties it all together, one frame at a time |
| `engine.js` | Draws the 3D picture |
| `auto.js` | A test driver that plays by itself. Only for testing |
| `mod/ocean.js` `mod/waveglsl.js` | How the water looks, and its shape for the graphics card |
| `mod/spots.js` `mod/land.js` `mod/sky.js` | The three places |
| `mod/hud.js` `mod/radar.js` `mod/screens.js` `mod/locker.js` `mod/riders.js` | Bars, map, menus, locker, and the page where you pick a rider |
| `mod/people.js` `mod/rider-*.js` `mod/rider.js` | The riders (Grayson, Tanner, Caitlin), and how they stand and move |
| `mod/jetski.js` `mod/ski.js` | The jet ski, its sled and how the driver sits. `mod/ski.js` is the shape, built in Blender by `blender/ski.py`. Paint colours are `SKINS` in `gear.js` |
| `mod/emotes.js` | The emotes on the Riders page. Add one by adding a line to `MOVES` and to `LIST` |
| `blender/` | Builds the `mod/rider-*.js` files and `mod/ski.js` in Blender. The game does not need it to run. `people.py` is how each person looks, `head.py` eyes and hair, `clothes.py` the outfits (names for the buttons are in `gear.js`) |
| `mod/camera.js` `mod/input.js` `mod/touch.js` | Views, keys and trackpad, phones |

## Things that trip people up
- The wave formulas live twice, in `physics.js` and in `mod/waveglsl.js`. Change both or the ski will float above the water you can see. The check compares them.
- Units are metres, seconds and radians. y is up, waves travel towards +z, x runs along the wave. Facing `psi` means going `(sin psi, 0, cos psi)`, and his right is `(-cos psi, 0, sin psi)`.
- Physics always steps at 1/240 of a second.
- Every file in `mod/` ends by adding itself to `window.Foil`. A new file also needs a `<script>` line in `index.html`.
- It has to run on ordinary laptops. The water is drawn for every pixel, so anything added to `mod/ocean.js` is expensive.
