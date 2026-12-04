# Mind World

An interactive 3D personal site. My head is a lived-in apartment at night: you start in the living room, and each door leads to one part of my mind: School, Travel, Spotify, Instruments, Volleyball, Rock climbing, Kitchen, Bedroom, and Photo & art. Look around and click anything with a glowing dot to see the details.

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

All art is generated in code, in a stylised high-end rendering look: filmic (ACES) tone mapping, a soft studio environment for reflections, soft-edged furniture, and a dark, moody palette: charcoal walls, walnut floors and deep fabrics under warm lamplight. Canvas textures cover oak floors, plaster walls, linen, woven rugs and modern prints, with a painted night city outside the windows. Every room gets lived-in decor from `cozyRoom()`: a lounge chair with a throw, side table, plants, lamps, shelves, art, and everyday clutter such as mugs, a laptop and sneakers. The living room has a sectional, travertine coffee table, arc lamp and dining corner. The post-processing and environment scripts load from jsDelivr; if they fail, the page still renders.

## Controls

The site opens on the whole-house view; click a room to step inside, where it is shown on its own like a small diorama. Each room has its own look: herringbone and botanical prints in School, terracotta in Travel, slatted wood in Spotify, acoustic foam and concrete in Instruments, a bright court in Volleyball, brick in Rock climbing, terrazzo in the Kitchen, carpet and fairy lights in the Bedroom, and a white gallery in Photo & art. Pick a room from the bar at the bottom, use the left and right arrow keys (or the number keys), or click the floor plan. Drag to look around, scroll or pinch to zoom. Click a glowing object to zoom in on it and open its details. Esc closes the details, and Esc again (or the house button) shows the whole house, where you click a room to open it. Link straight to a room with `#school`, `#travel`, `#spotify`, `#instruments`, `#volleyball`, `#climbing`, `#kitchen`, `#bedroom`, `#art`, or `#house` for the overview.
