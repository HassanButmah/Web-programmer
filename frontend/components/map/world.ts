import { supplement, addClearFootprints } from "./footprints";
import { VectorTile, classifyRings } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import type { Point } from "./Flight";
export type XY = [number, number];
export type Block = {
  rings: XY[][];
  height: number;
  floor: number;
  inferred?: boolean;
};
export type Road = { path: XY[]; width: number; kind: string };
type Parcel = { kind: string; rings: XY[][] };
export type World = {
  parcels: Parcel[];
  partial: boolean;
  blocks: Block[];
  roads: Road[];
  ground: (x: number, z: number) => number;
  photo: HTMLCanvasElement;
  span: number;
  flat: boolean;
  imagery: boolean;
};
const pi = Math.PI;
const makeCanvas = (w: number) => {
  const c = document.createElement("canvas");
  c.width = c.height = w;
  return c;
};
async function load(url: string, signal: AbortSignal) {
  const r = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12500)]),
  });
  if (!r.ok) throw Error("Tile unavailable");
  return r;
}
export async function landscape(
  place: Point,
  signal: AbortSignal,
): Promise<World> {
  const lat = (place.lat * pi) / 180;
  const cx = ((place.lon + 180) / 360) * 16384,
    cy = ((1 - Math.asinh(Math.tan(lat)) / pi) / 2) * 16384;
  const scale = (40075016.69 * Math.cos(lat)) / 16384;
  const span = 2200;
  function tiles(f: number, r: number) {
    const out: XY[] = [];
    for (
      let x = Math.floor((cx - r / scale) / f);
      x <= Math.floor((cx + r / scale) / f);
      x++
    )
      for (
        let y = Math.floor((cy - r / scale) / f);
        y <= Math.floor((cy + r / scale) / f);
        y++
      )
        out.push([x, y]);
    return out;
  }
  const blocks: Block[] = [],
    roads: Road[] = [],
    parcels: Parcel[] = [];
  let partial = false;
  const widths: Record<string, number> = {
    motorway: 12,
    trunk: 11,
    primary: 10,
    secondary: 8,
    tertiary: 7,
    minor: 5.8,
    service: 4,
    track: 3.2,
    path: 1.45,
    pedestrian: 4,
  };
  const vector = async () => {
    const { tiles: urls } = await (
      await load("https://tiles.openfreemap.org/planet", signal)
    ).json();
    const template: string = urls[0];
    if (!template.startsWith("https://tiles.openfreemap.org/"))
      throw Error("Tile source");
    const results = await Promise.allSettled(
      tiles(1, 840).map(async ([x, y]) => {
        const url = template
          .replace("{z}", "14")
          .replace("{x}", String(x))
          .replace("{y}", String(y));
        const res = await load(url, signal);
        const layers = new VectorTile(
          new PbfReader(new Uint8Array(await res.arrayBuffer())),
        ).layers;
        for (const name of [
          "building",
          "transportation",
          "landcover",
          "water",
          "landuse",
        ]) {
          const layer = layers[name];
          if (!layer) continue;
          for (let i = 0; i < layer.length; i++) {
            const feature = layer.feature(i),
              t = feature.properties,
              kind = String(t.class);
            const xy = (p: { x: number; y: number }): XY => [
              (x + p.x / feature.extent - cx) * scale,
              (y + p.y / feature.extent - cy) * scale,
            ];
            if (
              (name === "landcover" ||
                name === "water" ||
                name === "landuse") &&
              feature.type === 3
            ) {
              const use =
                name === "water" ? "water" : String(t.subclass || kind);
              for (const poly of classifyRings(feature.loadGeometry())) {
                const rings = poly.map((r) => r.map(xy));
                if (
                  rings[0].some(
                    ([a, b]) => Math.abs(a) < 1150 && Math.abs(b) < 1150,
                  )
                )
                  parcels.push({ kind: use, rings });
              }
            } else if (
              name === "building" &&
              feature.type === 3 &&
              !t.hide_3d
            ) {
              for (const poly of classifyRings(feature.loadGeometry())) {
                const a = poly[0];
                if (a.length < 4) continue;
                const [px, pz] = xy(a[0]);
                if (Math.hypot(px, pz) > 840) continue;
                const mid = a.reduce(
                  (v, p) => [v[0] + p.x / a.length, v[1] + p.y / a.length],
                  [0, 0],
                );
                if (mid.some((m) => m < 0 || m >= feature.extent)) continue;
                const h = Number(t.render_height) || 5;
                blocks.push({
                  rings: poly.map((r) => r.slice(0, -1).map(xy)),
                  height: Math.min(h, 300),
                  floor: Number(t.render_min_height) || 0,
                });
              }
            } else if (
              name === "transportation" &&
              feature.type === 2 &&
              widths[kind] &&
              t.brunnel !== "tunnel"
            ) {
              for (const line of feature.loadGeometry()) {
                const path = line.map(xy);
                if (
                  path.length > 1 &&
                  path.some(([a, b]) => Math.hypot(a, b) < 870)
                )
                  roads.push({ path, width: widths[kind], kind });
              }
            }
          }
        }
      }),
    );
    partial = results.some((r) => r.status === "rejected");
    if (!results.some((r) => r.status === "fulfilled"))
      throw Error("Map unavailable");
  };
  // Decode packed elevation before filtering. Resizing RGB bands first corrupts heights near byte boundaries.
  const terrain = new Map<string, Float32Array>();
  const raster = async (dem: boolean) => {
    const f = dem ? 2 : 1,
      n = dem ? 256 : 1024,
      c = makeCanvas(n),
      ctx = c.getContext("2d", { willReadFrequently: dem })!;
    const image = makeCanvas(n),
      draw = image.getContext("2d")!;
    draw.fillStyle = "#9a8867";
    draw.fillRect(0, 0, n, n);
    const status = await Promise.allSettled(
      tiles(f, span / 2 + 35).map(async ([x, y]) => {
        const url = dem
          ? "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/" +
            x +
            "/" +
            y +
            ".png"
          : "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/14/" +
            y +
            "/" +
            x +
            ".jpg";
        const bmp = await createImageBitmap(
          await (await load(url, signal)).blob(),
          { colorSpaceConversion: "none" },
        );
        if (dem) {
          ctx.drawImage(bmp, 0, 0);
          const d = ctx.getImageData(0, 0, n, n).data,
            h = new Float32Array(n * n);
          for (let i = 0; i < h.length; i++)
            h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
          terrain.set(x + "," + y, h);
        } else {
          const a = (0.5 + ((x - cx) * scale) / span) * n,
            b = (0.5 + ((y - cy) * scale) / span) * n;
          draw.drawImage(
            bmp,
            a,
            b,
            (scale * n) / span + 0.7,
            (scale * n) / span + 0.7,
          );
        }
        bmp.close();
      }),
    );
    return { canvas: image, ok: status.every((s) => s.status === "fulfilled") };
  };
  const [dem, sat, extra] = await Promise.all([
    raster(true),
    raster(false),
    supplement(tiles(1, 840), cx, cy, scale, signal),
    vector(),
  ]);
  signal.throwIfAborted();
  const data = [...terrain.entries()].map(([key, h]) => {
    const [x, y] = key.split(",").map(Number);
    return { x: x * 256, y: y * 256, h };
  });
  function at(x: number, y: number) {
    for (const a of data)
      if (x >= a.x && x < a.x + 256 && y >= a.y && y < a.y + 256)
        return a.h[(y - a.y) * 256 + x - a.x];
    return 0;
  }
  function sample(a: number, b: number) {
    if (!dem.ok) return 0;
    const x = (cx + a / scale) * 128 - 0.5,
      y = (cy + b / scale) * 128 - 0.5;
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j;
    return (
      (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) +
      (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
    );
  }
  const base = sample(0, 0);
  const ground = (x: number, z: number) =>
    sample(
      Math.max(-1099, Math.min(1099, x)),
      Math.max(-1099, Math.min(1099, z)),
    ) - base;
  addClearFootprints(blocks, roads, extra);
  blocks.sort(
    (a, b) => Math.hypot(...a.rings[0][0]) - Math.hypot(...b.rings[0][0]),
  );
  roads.sort((a, b) => Math.hypot(...a.path[0]) - Math.hypot(...b.path[0]));
  return {
    ground,
    parcels,
    partial: partial || blocks.length > 3800,
    blocks: blocks.slice(0, 3800),
    roads,
    photo: sat.canvas,
    flat: !dem.ok,
    imagery: sat.ok,
    span,
  };
}
