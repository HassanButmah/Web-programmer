# BaladVerse

An interactive map of Palestinian cities and memories. Search in Arabic or English, open a city, and share a story with a location and up to five photographs (4 MB total).

## Run locally

Use Node.js 22. From `frontend`, run `npm ci`. Copy `.env.example` to `.env` and provide a dedicated PostgreSQL database URL and a random JWT secret. Run `npm run build` then `npm start`. Use `npm run dev` for subsequent local edits.

## Deployment

Import the repository on Vercel with Next.js and root directory `frontend`. Connect a dedicated Neon PostgreSQL database with DATABASE_URL. The production build applies the Prisma schema without accepting destructive changes and inserts missing cities from cities.json. Set JWT_SECRET to an independent random secret to keep sessions valid across database credential rotations. Without it, signing uses a domain-specific HMAC derived from the database password. Never expose either value to client code.

The Express API runs through pages/api. Photos are resized with Sharp and stored in PostgreSQL as WebP. Monitor storage usage. The city list is public. Only authenticated users can post stories. Check /api/health and /api/cities after deployment.

## Atlas data

The map uses MapLibre GL JS, OpenFreeMap Liberty with OpenMapTiles, Mapzen Terrain Tiles (AWS Open Data) and a CARTO fallback. The downloadable atlas in frontend/public/atlas.json combines locality names and approximate centers from PCBS Localities Palestine (ArcGIS item 409614954a094c43ab5074ffa37bee3d), OpenStreetMap contributors via Geofabrik, and the UNESCO World Heritage Centre's reference location for Battir area 1492-001. OpenStreetMap-derived data is offered under ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/). Landmarks use mapped nodes and approximate averages of way vertices. Places outside the available locality polygons are grouped by proximity to nearby centers. The atlas is for exploration, not surveying, access or navigation. Heights can be approximations.

## Village flights and walks

Use /?fly=1#p243 for Battir, /?fly=1#unesco1492 for its terraces or /?fly=1#Bethlehem for the city. The 2D/3D atlas, stories and /?tour=Bethlehem remain available. The optional Three.js scene requests public OpenFreeMap vector tiles, Mapzen terrain and EOX Sentinel-2 cloudless imagery in the browser. Ground imagery uses modified Copernicus Sentinel data from 2016 and 2017, via EOX IT Services GmbH (https://s2maps.eu, CC BY 4.0). It is resampled and tinted for display. Distant buildings may be omitted to limit memory use.

This is an interpretive model. Road widths, heights, materials, facades and vegetation are estimates. The sources panel lets visitors turn off generated windows and trees. Flight follows a smoothed path. Walking is available only on suitable mapped lines. Drag the view to look around, use W/S or the arrow keys, or use the on-screen controls. These paths do not imply access or safe passage.

The photo viewer uses the Wikimedia Commons API with per-image author, license and source links. It requests six curated Battir images or searches within 1.5 km elsewhere. Nearby images can show different sites and dates. The aerial and Street View links open Google Maps where coverage exists.

As an optional supplement, the viewer reads neighboring zoom-14 Overture Maps building tiles by range request from the public release archive. It considers only Microsoft ML Buildings with confidence of at least 0.8, filtering likely overlaps with the road and building layers. The user can hide these estimates in scene settings. The scene still works without this supplement. Credits and terms: © OpenStreetMap contributors, Overture Maps Foundation, Microsoft ML Buildings (https://docs.overturemaps.org/attribution/, ODbL 1.0).

## Battir street flight and hillside reconstruction

The link /?fly=1#p243 opens a 39-second street flight first. A perspective camera follows about 406 m of mapped ways with a separate aerial approach. The only focal length change happens when switching between portrait and landscape layouts. Use the timeline to seek, drag to look around, and double-click to recenter. The gallery links to ten additional photographs, their licenses, and a silent MP4 alternative. A separate button opens the original hillside reconstruction. The map and walking tour are still available.

The street scene uses an offline OpenStreetMap extract and a 16 m elevation grid derived from Mapzen Terrain Tiles. Building footprints, street centerlines and terrace lines come from mapped features. Heights, facade details, vegetation and street furniture are illustrative. Three local photographs contribute texture samples. No photographic street survey is implied. See frontend/public/battir/lane/credits.txt for provenance, coordinate system and licenses. The interactive flight requires WebGL 2 and runs without a map API key.

### Hillside photo tour

Five Wikimedia Commons photos from 27 September 2018 cover one side of the village. The offline reconstruction used EXIF focal lengths, SIFT correspondences, robust epipolar fitting, triangulation, and a local inverse-depth stereo sweep. The viewer back-projects the smoothed depth grid into a perspective camera. The foreground ridge was traced manually. A fitted distant surface and a second photograph cover some disocclusions. The separate point view shows high-correlation samples before surface smoothing. These measurements have relative scale. Shadows, roofs, occluded areas, and details along the skyline can be incomplete or distorted. The animation does not show present-day street-level geometry.

The photographs, compressed textures and derived Battir scene are CC BY-SA 4.0. See frontend/public/battir/CREDITS.txt for credits, file links and the depth format.
