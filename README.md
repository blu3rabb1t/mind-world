# Mind World

An interactive 3D personal site. My head is a lived-in apartment at night: you start in the living room, and each door leads to one part of my mind: School, Travel, Spotify, Instruments, Volleyball, Rock climbing, Kitchen, Bedroom, and Photo & art. Look around and click anything with a glowing dot to see the details.

Built with [Three.js](https://threejs.org/) (r128 from cdnjs). No build step: open `index.html` or serve the folder.

## Adding content

Everything lives in the `MIND` object near the top of the script in `index.html`.

- `MIND.home` is the living room.
- `MIND.compartments` are the rooms off it. `side` (N, W, E, S) picks the living-room wall the door is on, `at` slides it along that wall, and `w` and `depth` size the room. Optional `slots` places objects by hand. Back walls are floor-to-ceiling windows over the city; set `solidBack: true` to keep a plain back wall (objects in default slots stand along the side walls, so windows stay clear).
- Each compartment has an `id`, `name`, neon `color`, `blurb` and a list of `widgets`.
- Each widget becomes a clickable object in its room. `type` picks how the details render; `prop` picks the 3D object.

Widget types: `stats`, `list`, `progress`, `timeline`, `tags`, `quote`, `now` (now playing), `note`, `places` (globe pins), `calendar`, `resume` (pops out from the living-room workstation, with a private **Job search** tab), `projects` (the mini-projects list that pops out from the sofas).

Props: `desk`, `board`, `shelf`, `frame`, `records`, `guitar`, `drums`, `piano`, `poster`, `speaker`, `covers`, `locker`, `pennant`, `volleyball`, `scoreboard`, `teamwall`, `hoop`, `climbwall`, `globe`, `worldmap`, `suitcase`, `tv`, `neon`, `calendar`, `workstation`, `lounge` (an invisible click area over the living-room sofas).

## Look and feel

All art is generated in code, in a stylised high-end rendering look: filmic (ACES) tone mapping, a soft studio environment for reflections, soft-edged furniture, and a dark, moody palette: charcoal walls, walnut floors and deep fabrics under warm lamplight. Canvas textures cover oak floors, plaster walls, linen, woven rugs and modern prints, with a painted night city outside the windows. Every room gets lived-in decor from `cozyRoom()`: a lounge chair with a throw, side table, plants, lamps, shelves, art, and everyday clutter such as mugs, a laptop and sneakers. The living room has a sectional, travertine coffee table, arc lamp and dining corner. The post-processing and environment scripts load from jsDelivr; if they fail, the page still renders.

## Controls

The site opens on the whole-house view; click a room to step inside, where it is shown on its own like a small diorama. Each room has its own look: herringbone and botanical prints in School, terracotta in Travel, slatted wood in Spotify, acoustic foam and concrete in Instruments, a bright court in Volleyball, brick in Rock climbing, terrazzo in the Kitchen, carpet and fairy lights in the Bedroom, and a white gallery in Photo & art. Pick a room from the bar at the bottom, use the left and right arrow keys (or the number keys), or click the floor plan. Drag to look around, scroll or pinch to zoom. Click a glowing object to zoom in on it and open its details. Esc closes the details, and Esc again (or the house button) shows the whole house, where you click a room to open it. Link straight to a room with `#school`, `#travel`, `#spotify`, `#instruments`, `#volleyball`, `#climbing`, `#kitchen`, `#bedroom`, `#art`, or `#house` for the overview.

## Connect Spotify

The Spotify room shows your top artists, top tracks, saved albums and public playlists, and plays any album or playlist right in the page. A GitHub Action refreshes `data/spotify.json` once a day; the site reads it when it is served from GitHub Pages. (The Claude-hosted copy can't reach Spotify, so it keeps the sample content.)

One-time setup, about 10 minutes:

1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard), log in, and create an app. Spotify requires the app owner to have Premium.
   - Redirect URI: `http://127.0.0.1:8888/callback`
   - API: Web API
2. Copy the app's Client ID and Client secret.
3. On your computer, in this repo, run:
   `SPOTIFY_CLIENT_ID=your_id SPOTIFY_CLIENT_SECRET=your_secret node scripts/spotify-auth.mjs`
   Open the link it prints, log in, and copy the refresh token it shows.
4. In GitHub: Settings → Secrets and variables → Actions → New repository secret. Add `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` and `SPOTIFY_REFRESH_TOKEN`.
5. Actions → "Update Spotify data" → Run workflow. After that it runs daily.

Visitors hear 30-second previews unless they're logged in to Spotify in their browser, in which case albums play in full.

## Connect Google Calendar

The calendar in the living room opens a month view filled from your Google Calendar. Your calendar is never loaded by visitors: a GitHub Action reads it every 3 hours through its secret address and publishes only event names and times to `data/calendar.json` (never places, notes or guests). Events marked "Free" in Google are skipped.

1. In Google Calendar on a computer, open **Settings**, pick your calendar under **Settings for my calendars**, then **Integrate calendar**.
2. Copy **Secret address in iCal format**. Treat it like a password: anyone with it can read that whole calendar.
3. In this repository on GitHub, go to **Settings > Secrets and variables > Actions > New repository secret**. Name it `GCAL_ICS_URL` and paste the address.
4. Go to **Actions > Update calendar > Run workflow**.

**More calendars (up to 4, each in its own colour):** repeat steps 1 to 3 for each extra calendar, naming the secrets `GCAL_ICS_URL_2`, `GCAL_ICS_URL_3` and `GCAL_ICS_URL_4`. The site shows each calendar's own name, except that any email address is left out. To show a different name, add a repository variable `GCAL_NAME`, `GCAL_NAME_2`, `GCAL_NAME_3` or `GCAL_NAME_4`.

Optional repository variables (same page, **Variables** tab): `GCAL_MODE` set to `busy` hides event names and shows only busy times; `GCAL_TZ` changes the time zone (default `America/Chicago`). If the secret address ever leaks, use **Reset** next to it in Google Calendar and update the secret.

## Search recipes and food spots with Google

The kitchen's **Recipes I make** and **Favourite food spots** fill from Google. Searches run in a GitHub Action, so the API keys stay in GitHub secrets and visitors only ever load `data/kitchen.json`.

- **Recipes:** Gemini searches Google for the dish or ingredients you type, then writes one clear recipe and links the pages it used.
- **Food spots:** Google Places Text Search finds up to 8 places for what you type (for example `ramen near Wicker Park`), with rating, price and a Google Maps link.

Setup:

1. **Gemini key:** sign in at [Google AI Studio](https://aistudio.google.com/apikey) and create an API key. The free tier is enough for a few searches a day.
2. **Maps key:** in [Google Cloud Console](https://console.cloud.google.com/), create a project, add a billing account, enable **Places API (New)**, then create an API key under **APIs & Services > Credentials**. Restrict the key to Places API (New). Google gives a monthly allowance of free Text Search calls; a handful of searches costs nothing.
3. In this repository, go to **Settings > Secrets and variables > Actions** and add the secrets `GEMINI_API_KEY` and `GOOGLE_MAPS_API_KEY`. You only need the one for the feature you use.
4. Go to **Actions > Kitchen search > Run workflow**, type a recipe idea, a food-spot search, or both, and run it. This also works from the GitHub mobile app.

The newest 30 recipes and 12 food-spot searches are kept. Treat both keys like passwords; if one leaks, delete it and make a new one.

### Search from the site (private search box)

You can also search straight from the kitchen. A small helper on Cloudflare Workers (free plan) holds the Google keys, and the search box only works after you type your passphrase once on your device. Everyone else just sees the results. The helper allows 25 searches a day (change `DAILY_LIMIT` in `worker/wrangler.toml`) and locks out a day of wrong passphrases after 20 tries.

1. Make a free [Cloudflare](https://dash.cloudflare.com/sign-up) account. Open **Workers & Pages** once so Cloudflare sets up your `workers.dev` address.
2. Copy your **Account ID** from the Workers & Pages overview, and create an API token under **My Profile > API Tokens > Create Token** with the **Edit Cloudflare Workers** template.
3. Add these repository secrets: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `KITCHEN_PASSPHRASE` (at least 12 characters, something you don't use anywhere else). `GEMINI_API_KEY` and `GOOGLE_MAPS_API_KEY` from above are reused.
4. Go to **Actions > Deploy kitchen search helper > Run workflow**. It deploys the helper, hands it the keys, and tells the site where it lives. Run it again whenever you change one of these secrets.
5. On the site, open **Recipes I make** or **Favourite food spots**, tap **Search Google**, and enter your passphrase. **Lock search** forgets it on that device, and **Remove** deletes a result you don't want.


## Travel photo album

The photo album in the Travel room shows trips sorted by year and place.

**From the site (easiest):** once the kitchen search helper is set up (see above), open the album, tap **Add photos** and enter your passphrase. Pick photos, type the year and place, and tap **Add**. Each photo is shrunk and re-saved on your own device first, so location and camera data never leave it. The photos are kept by the helper on Cloudflare, and **Remove this photo** in the photo viewer deletes one. The helper takes up to 100 photos a day and 600 in all.

**Through GitHub:**

1. Before uploading, turn off location on the photos. On iPhone: in the share sheet tap **Options** and switch off **Location**. The album strips location data from what it publishes, but the file you upload stays in the repository's history.
2. In this repository on GitHub, open the `photos-inbox` folder, then **Add file > Upload files**. Type a path such as `2025/Tokyo, Japan/` in front of the file names so they land in a year and place folder.
3. Commit. The **Travel album** action shrinks each photo, strips all its metadata, moves it into `album/` and lists it in `data/photos.json`. It shows up in the album a minute or two later.

A file named like `ramen night.jpg` gets "ramen night" as its caption. Camera names like `IMG_1234.jpg` get no caption. To remove a photo, delete its two files (`<id>.webp` and `<id>-t.webp`) from `album/`. HEIC photos are skipped; export them as JPEG, or set iPhone **Settings > Camera > Formats** to **Most Compatible**.

## Photography and art

The Photo & art room has two pop-outs, **My photography** (by year and place) and **My art** (by year and medium). Your newest photography fills the frames on the gallery wall, and your newest art fills the easel and the framed pieces on the opposite wall.

Add to them the same two ways as the travel album:
- **From the site:** open either pop-out, tap **Add photos** and enter your passphrase.
- **Through GitHub:** upload into `photos-inbox/photography/<year>/<place>/` or `photos-inbox/art/<year>/<medium>/`, for example `photos-inbox/art/2026/Oil/lemons.jpg`.

To choose what hangs in the frames, open either pop-out, unlock with your passphrase and tap **Choose for the wall**. Tap photos in the order you want (the first ones get the biggest frames), then **Save wall**. Frames you don't fill keep the placeholder art. Save with nothing picked to go back to showing your newest.

JPEG (`.jpg`, `.jpeg`, `.jfif`), PNG and WebP all work. On iPhone the site's picker hands over JPEG automatically.

## Volleyball stats and team photos

The Volleyball room has two things to click:

- **Season stats**, the scoreboard behind the net: intramural wins, shirts collected and slunks. Open it, tap **Update stats**, enter your passphrase, and use the minus and plus buttons. The numbers are kept by the helper, so visitors see them on the scoreboard too (they can't change them). Without the helper they are saved in your browser only.
- **Team photos**, the cork board on the wall: pictures of you and your team, by year and event. Add them from the site (**Add photos**, same passphrase), or through GitHub into `photos-inbox/volleyball/<year>/<event>/`, for example `photos-inbox/volleyball/2026/Spring intramurals/finals.jpg`. Your newest five are pinned to the board.

After pulling this change, run **Actions > Deploy kitchen search helper** once so the helper learns to keep the stats and team photos.


## Bedroom collection and closet wishlist

The Bedroom has two trackers, unlocked with the same passphrase as the kitchen search:

- **My collection**, the lit glass cabinet: counts of Smiskis, Hironos, Dimoos, Pop figures and rubber ducks. Tap **Update counts** and use the minus and plus buttons.
- **Closet wishlist**, the closet: clothes you want to buy, each with an optional price and shop link. Check items off when you buy them, or remove them.

Everything is kept by the helper so visitors see it too (they can't change it). Without the helper it is saved in your browser only. After pulling this change, run **Actions > Deploy kitchen search helper** once so the helper learns to keep them.

## Job search (workstation tab)

The resume on the living-room workstation has a second tab, **Job search**, that only opens after you unlock it with your kitchen passphrase. Nothing in it is published. Your phone and email stay in that browser's local storage, and the tracker is kept in the private kitchen helper, which only answers with your passphrase.

- **Recruiter scan:** one click ranks the 20 internships, co-ops and research roles the master CV fits best, with the ATS keywords each one screens for (filled chips are already on the CV, outlined ones are gaps) and LinkedIn/Indeed searches for each title.
- **Master CV:** an ATS-safe, single-column rewrite of the resume. Paste a job description and **Tailor instantly** reorders skills and bullets around the job's keywords, adds them to the summary, and shows the match score and missing keywords. Copy it, download it for Word, or print to PDF.
- **Tracker:** update each job's progress, keep notes, tailor the CV to any saved job, and export to CSV. Once unlocked it syncs with the helper (`POST /jobs`), so it is the same on every device, and new applications appear on their own: `JOBS_SYNC_TOKEN=... node scripts/jobs-sync.mjs tracker.csv` merges rows in by link without moving a job backwards or overwriting your notes, then writes any progress you set on the site back into the CSV. Importing a CSV by hand still works.

  To turn on scripted updates, add a long random `JOBS_SYNC_TOKEN` repository secret and run **Deploy kitchen search helper** again.

To change the CV or the title library, edit `CV` and `JT` in `index.html`.
