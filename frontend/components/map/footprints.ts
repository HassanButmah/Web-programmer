import { PMTiles, FetchSource } from "pmtiles";
import { VectorTile, classifyRings } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import type { Block, Road, XY } from "./world";

// The Overture public catalog rolls over each month. Restrict lookup to its own S3 bucket.
const root = "https://overturemaps-extras-us-west-2.s3.amazonaws.com/";
let current: Promise<PMTiles> | undefined;
async function discover() {
  const r = await fetch(root + "?list-type=2&prefix=tiles/&delimiter=/", {
    signal: AbortSignal.timeout(4500),
  });
  if (!r.ok) throw Error("No building catalog");
  const paths = Array.from(
    (await r.text()).matchAll(
      /<Prefix>(tiles\/\d{4}-\d{2}-\d{2}\.\d+\/)<\/Prefix>/g,
    ),
    (m) => m[1],
  ).sort();
  if (!paths.length) throw Error("No building release");
  const src = new FetchSource(
    root + paths[paths.length - 1] + "buildings.pmtiles",
  );
  return new PMTiles({
    getKey: () => src.getKey(),
    getBytes: (offset, length, signal, etag) => {
      const timer = AbortSignal.timeout(6500);
      return src.getBytes(
        offset,
        length,
        signal ? AbortSignal.any([signal, timer]) : timer,
        etag,
      );
    },
  });
}
export async function supplement(
  tiles: XY[],
  cx: number,
  cy: number,
  scale: number,
  signal: AbortSignal,
) {
  const stop = AbortSignal.any([signal, AbortSignal.timeout(8500)]);
  try {
    current ??= discover();
    const file = await current;
    const group = await Promise.allSettled(
      tiles.map(async ([x, y]) => {
        const tile = await file.getZxy(14, x, y, stop);
        const additions: Block[] = [];
        if (!tile || stop.aborted) return additions;
        const layer = new VectorTile(new PbfReader(new Uint8Array(tile.data)))
          .layers.building;
        if (!layer) return additions;
        for (let i = 0; i < layer.length; i++) {
          const f = layer.feature(i),
            p = f.properties;
          // Overture has already reconciled these polygons with its own OSM snapshot.
          if (
            f.type !== 3 ||
            p.is_underground ||
            p["@geometry_source"] !== "Microsoft ML Buildings"
          )
            continue;
          const confidence = Number(
            /"confidence":([.0-9]+)/.exec(String(p.sources))?.[1] || 0,
          );
          if (confidence < 0.8) continue;
          for (const poly of classifyRings(f.loadGeometry())) {
            const ring = poly[0];
            if (ring.length < 4) continue;
            const u =
              ring.reduce((s, p) => s + p.x, 0) / ring.length / f.extent;
            const v =
              ring.reduce((s, p) => s + p.y, 0) / ring.length / f.extent;
            if (
              u < 0 ||
              v < 0 ||
              u >= 1 ||
              v >= 1 ||
              Math.hypot(x + u - cx, y + v - cy) * scale > 840
            )
              continue;
            const rings = poly.map((r) =>
              r
                .slice(0, -1)
                .map((pt): XY => [
                  (x + pt.x / f.extent - cx) * scale,
                  (y + pt.y / f.extent - cy) * scale,
                ]),
            );
            const h = Number(p.height);
            additions.push({
              rings,
              height: h > 1 && h < 300 ? h : 5,
              floor: 0,
              inferred: true,
            });
          }
        }
        return additions;
      }),
    );
    if (group.every((g) => g.status === "rejected")) current = undefined;
    return group.flatMap((g) => (g.status === "fulfilled" ? g.value : []));
  } catch {
    current = undefined;
    return [];
  }
}

// Use an occupancy grid to reject estimates overlapping current mapped buildings or roads.
export function addClearFootprints(
  blocks: Block[],
  roads: Road[],
  extra: Block[],
) {
  if (!extra.length) return;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1800;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.translate(900, 900);
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const b of blocks) {
    c.beginPath();
    for (const [x, z] of b.rings[0]) c.lineTo(x, z);
    c.closePath();
    c.fill();
    c.stroke();
  }
  for (const road of roads) {
    c.beginPath();
    for (const [x, z] of road.path) c.lineTo(x, z);
    c.lineWidth = road.width * 0.9;
    c.stroke();
  }
  const grid = c.getImageData(0, 0, 1800, 1800).data;
  const used = (x: number, z: number) =>
    grid[4 * (Math.round(x + 900) + 1800 * Math.round(z + 900)) + 3] > 64;
  for (const house of extra) {
    const ring = house.rings[0];
    const mx = ring.reduce((s, p) => s + p[0], 0) / ring.length,
      mz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    if (used(mx, mz)) continue;
    const conflict = ring.some(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length];
      const steps = Math.ceil(Math.hypot(x - u, z - v) / 2);
      for (let k = 0; k < steps; k++)
        if (used(x + ((u - x) * k) / steps, z + ((v - z) * k) / steps))
          return true;
      return false;
    });
    if (!conflict) blocks.push(house);
  }
}
