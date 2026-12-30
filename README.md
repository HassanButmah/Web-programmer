# BaladVerse

An interactive map of Palestinian cities and memories. Search in Arabic or English, open a city, and share a story with a location and up to five photographs (4 MB total).

## Run locally

Use Node.js 22. From `frontend`, run `npm ci`. Copy `.env.example` to `.env` and provide a dedicated PostgreSQL database URL and a random JWT secret. Run `npm run build` then `npm start`. Use `npm run dev` for subsequent local edits.

## Deployment

Import the repository on Vercel with Next.js and root directory `frontend`. Connect a dedicated Neon PostgreSQL database with DATABASE_URL. The production build applies the Prisma schema without accepting destructive changes and inserts missing cities from cities.json. Set JWT_SECRET to an independent random secret to keep sessions valid across database credential rotations. Without it, signing uses a domain-specific HMAC derived from the database password. Never expose either value to client code.

The Express API runs through pages/api. Photos are resized with Sharp and stored in PostgreSQL as WebP. Monitor storage usage. The city list is public. Only authenticated users can post stories. Check /api/health and /api/cities after deployment.

## Atlas data

The map uses MapLibre GL JS, OpenFreeMap Liberty with OpenMapTiles, Mapzen Terrain Tiles (AWS Open Data) and a CARTO fallback. The downloadable atlas in frontend/public/atlas.json combines locality names and approximate centers from PCBS Localities Palestine (ArcGIS item 409614954a094c43ab5074ffa37bee3d), OpenStreetMap contributors via Geofabrik, and the UNESCO World Heritage Centre's reference location for Battir area 1492-001. OpenStreetMap-derived data is offered under ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/). Landmarks use mapped nodes and approximate averages of way vertices. Places outside the available locality polygons are grouped by proximity to nearby centers. The atlas is for exploration, not surveying, access or navigation. Heights can be approximations.
