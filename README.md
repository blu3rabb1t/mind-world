# Mind World

A walkable 3D personal site. Each building on the island is one compartment of my mind (School, Music, Sports, and more to come). Walk up to a door to see what's inside.

Built with [Three.js](https://threejs.org/) (r128 from cdnjs). No build step: open `index.html` or serve the folder.

## Adding a compartment

Edit the `MIND.compartments` array near the top of the script in `index.html`. Each entry needs an `id`, `name`, `kind`, `color`, `blurb` and a list of `widgets`. Known kinds (`school`, `music`, `sports`) get their own building model; any other kind gets a generic hall in its colour. Buildings without a `pos` are placed in a ring around the central plaza automatically.

Widget types: `stats`, `list`, `progress`, `timeline`, `tags`, `quote`, `now` (now playing), `note`.

## Controls

WASD or arrow keys to walk, Shift to run, drag to look, scroll or pinch to zoom, E to enter. On phones there is an on-screen stick. Tap a building name, the dock, or the minimap to walk there automatically. Link straight to a compartment with `#school`, `#music` or `#sports`.
