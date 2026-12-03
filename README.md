# Mind World

A walkable 3D personal site. My head is a cozy little house at midnight: you start in the living room, and each door leads to one compartment of my mind (School, Music, Sports, and more to come). Look around, walk up to anything with a glowing dot, and click it to see the details.

Built with [Three.js](https://threejs.org/) (r128 from cdnjs). No build step: open `index.html` or serve the folder.

## Adding content

Everything lives in the `MIND` object near the top of the script in `index.html`.

- `MIND.home` is the living room.
- `MIND.compartments` are the rooms off it, placed north, west, east, then south (up to four for now).
- Each compartment has an `id`, `name`, neon `color`, `blurb` and a list of `widgets`.
- Each widget becomes a clickable object in its room. `type` picks how the details render; `prop` picks the 3D object.

Widget types: `stats`, `list`, `progress`, `timeline`, `tags`, `quote`, `now` (now playing), `note`.

Props: `desk`, `board`, `shelf`, `frame`, `records`, `guitar`, `poster`, `speaker`, `locker`, `trophy`, `scoreboard`, `pennant`, `tv`, `neon`.

## Controls

WASD or arrow keys to walk, Shift to run, drag to look, scroll or pinch to zoom. Click a glowing object (or walk up and press E) to zoom in on it. Esc closes the details. On phones there is an on-screen stick. The room buttons, door labels and floor plan walk you there automatically. Link straight to a room with `#school`, `#music` or `#sports`.
