// Right-handed local metres. X east, Y up (650 m datum), Z south.
export type XZ = [number, number];
export interface Block {
  houses: [number, XZ[]][];
  roads: [number, XZ[]][];
  path: XZ[];
  dem: number[];
  walls: XZ[][];
  hedges: XZ[][];
}
const { min, max, hypot, atan2, cos, sin } = Math;
export function smooth(t: number) {
  t = max(0, min(1, t));
  return t * t * (3 - 2 * t);
}
export function elevation(dem: number[]) {
  return (x: number, z: number) => {
    const u = min(191.999, max(0, (x - 400) / 16 + 96)),
      v = min(191.999, max(0, (z + 275) / 16 + 96));
    const a = Math.floor(u),
      b = Math.floor(v),
      i = b * 193 + a;
    const dx = u - a,
      dz = v - b;
    return (
      ((dem[i] * (1 - dx) + dem[i + 1] * dx) * (1 - dz) +
        (dem[i + 193] * (1 - dx) + dem[i + 194] * dx) * dz) *
      0.1
    );
  };
}
export function nearest(x: number, z: number, path: XZ[], closed = false) {
  let best = Infinity;
  for (let i = closed ? 0 : 1; i < path.length; i++) {
    const [a, b] = path[i ? i - 1 : path.length - 1],
      dx = path[i][0] - a,
      dz = path[i][1] - b;
    const t = min(
      1,
      max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)),
    );
    best = min(best, (x - a - dx * t) ** 2 + (z - b - dz * t) ** 2);
  }
  return Math.sqrt(best);
}
export function flight(block: Block) {
  const y = elevation(block.dem);
  // Come down the approach, follow twelve connected ways, then pull up over the bend.
  const path: XZ[] = [[599, -407], ...block.path];
  const dist = [0];
  for (let i = 1; i < path.length; i++)
    dist.push(
      dist[i - 1] +
        hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]),
    );
  const length = dist[dist.length - 1];
  function sample(d: number) {
    let i = 1;
    while (i < dist.length - 1 && d > dist[i]) i++;
    const t = (d - dist[i - 1]) / (dist[i] - dist[i - 1] || 1);
    return path[i - 1].map((n, j) => n + (path[i][j] - n) * t);
  }
  // Smooth bends in metres, independent of the irregular spacing of map nodes.
  const track = Array.from({ length: Math.ceil(length) + 71 }, (_, index) => {
    const d = index - 35;
    const sigma = 2.65 + smooth((d - 342) / 35) * 5;
    let x = 0,
      z = 0,
      h = 0,
      weight = 0;
    for (let k = -24; k <= 24; k++) {
      const [a, b] = sample(d + k),
        w = Math.exp(-0.5 * (k / sigma) ** 2);
      x += w * a;
      z += w * b;
      h += w * y(a, b);
      weight += w;
    }
    return [x / weight, z / weight, h / weight];
  });
  function at(d: number) {
    const i = Math.floor(d) + 35,
      t = d - Math.floor(d);
    return track[i].map((a, j) => a + t * (track[i + 1][j] - a));
  }
  function heading(d: number) {
    const [x, z] = at(d - 7),
      [u, v] = at(d + 10);
    return atan2(v - z, u - x);
  }
  function delta(a: number, b: number) {
    return atan2(sin(b - a), cos(b - a));
  }
  return (t: number) => {
    const d = t * length,
      [a, b, h] = at(d);
    const drop = 1 - smooth(d / 62),
      rise = smooth((d - 356) / (length - 351));
    const heading0 = heading(d + 2);
    const bank = delta(heading(d - 10), heading(d + 9));
    const drift = 0.32 * sin(0.055 * d) + 0.11 * sin(0.15 * d);
    const x = a - drift * sin(heading0),
      z = b + drift * cos(heading0);
    const height =
      3.25 +
      23 * drop +
      51 * rise +
      0.38 * sin(0.05 * d) +
      0.47 * cos(0.075 * d);
    const pitch =
      Math.atan((at(d + 13)[2] - at(d - 6)[2]) / 19) * 0.68 -
      0.035 -
      0.39 * drop -
      0.51 * rise +
      0.12 * Math.exp(-(((d - 360) / 19) ** 2));
    // Unwrap around west before the final turn back toward the rooftops.
    const forward = Math.PI + delta(Math.PI, heading0);
    const turn = smooth((d - 387) / (length - 387));
    return {
      x,
      z,
      y: h + height,
      pitch,
      angle: forward + (Math.PI * 2 - 0.45 - forward) * turn,
      roll: -0.125 * bank + 0.007 * sin(0.072 * d),
    };
  };
}
