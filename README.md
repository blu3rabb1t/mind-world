# Mind World

A walkable 3D personal site. My head is a cozy little house at midnight: you start in the living room, and each door leads to one compartment of my mind: School, Travel, Spotify, Instruments and Sports, with more to come. Look around, walk up to anything with a glowing dot, and click it to see the details.

Built with [Three.js](https://threejs.org/) (r128 from cdnjs). No build step: open `index.html` or serve the folder.

## Adding content

Everything lives in the `MIND` object near the top of the script in `index.html`.

- `MIND.home` is the living room.
- `MIND.compartments` are the rooms off it. `side` (N, W, E, S) picks the living-room wall the door is on, `at` slides it along that wall, and `w` and `depth` size the room. Optional `slots` places objects by hand. Back walls are floor-to-ceiling windows over the city; set `solidBack: true` to keep a plain back wall (objects in default slots stand along the side walls, so windows stay clear).
- Each compartment has an `id`, `name`, neon `color`, `blurb` and a list of `widgets`.
- Each widget becomes a clickable object in its room. `type` picks how the details render; `prop` picks the 3D object.

Widget types: `stats`, `list`, `progress`, `timeline`, `tags`, `quote`, `now` (now playing), `note`, `places` (globe pins), `calendar`, `resume`.

Props: `desk`, `board`, `shelf`, `frame`, `records`, `guitar`, `drums`, `piano`, `poster`, `speaker`, `covers`, `locker`, `pennant`, `volleyball`, `hoop`, `climbwall`, `globe`, `worldmap`, `suitcase`, `tv`, `neon`, `calendar`, `workstation`.

## Look and feel

All art is generated in code: canvas textures for wood floors, plaster walls, fabric, rugs and poster art, a procedural night city below the apartment, and a soft bloom pass for the neon. Cozy decor (plants, lamps, shelves, art, beanbags, window sills) is added to every room by `cozyRoom()`. The bloom scripts load from jsDelivr; if they fail, the page renders without bloom.

## The avatar

The walking character is `chibi_character.glb`. It is embedded in `index.html` as base64 (inside `<script id="avatar-glb">`) and loaded with three.js's GLTFLoader, which is inlined so the page needs no extra requests. To swap the avatar, re-encode a new GLB with `base64 -w0 your.glb` and replace that script's contents. The animation code looks for nodes named `Body`, `Head`, `LeftArm`, `RightArm`, `LeftLeg`, `RightLeg`, `eye white`, `iris`, `pupil`, `glint`, `upper eyelid`, `brow` (with `-1` and `1` side suffixes) and `mouth`.

## Controls

WASD or arrow keys to walk, Shift to run, drag to look, scroll or pinch to zoom. Click a glowing object (or walk up and press E) to zoom in on it. Esc closes the details. On phones there is an on-screen stick. The room buttons, door labels and floor plan walk you there automatically. Link straight to a room with `#school`, `#travel`, `#spotify`, `#instruments` or `#sports`.
