import * as T from "three";
import type { XZ } from "./laneRoute";
export type V = [number, number, number];
export type Maps = Record<string, T.Texture>;
export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export class Faces {
  xyz: number[] = [];
  uv: number[] = [];
  rgb: number[] = [];
  color = new T.Color();
  tri(
    a: V,
    b: V,
    c: V,
    col: number,
    u: XZ = [0, 0],
    v: XZ = [1, 0],
    w: XZ = [1, 1],
  ) {
    this.xyz.push(...a, ...b, ...c);
    this.uv.push(...u, ...v, ...w);
    const { r, g, b: blue } = this.color.setHex(col);
    this.rgb.push(r, g, blue, r, g, blue, r, g, blue);
  }
  quad(
    a: V,
    b: V,
    c: V,
    d: V,
    col: number,
    width = 1,
    height = 1,
    x = 0,
    y = 0,
  ) {
    this.tri(a, b, c, col, [x, y], [x + width, y], [x + width, y + height]);
    this.tri(a, c, d, col, [x, y], [x + width, y + height], [x, y + height]);
  }
  flush(scene: T.Scene, material: T.Material, cast = true) {
    if (!this.xyz.length) return;
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(this.xyz, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute("color", new T.Float32BufferAttribute(this.rgb, 3));
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    scene.add(mesh);
    this.xyz = [];
    this.uv = [];
    this.rgb = [];
    return mesh;
  }
  ring(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    top: number,
    col: number,
    n = 12,
  ) {
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n,
        b = ((i + 1) * 2 * Math.PI) / n;
      const p = (u: number, s: number, e: number): V => [
        x + s * Math.cos(u),
        y + e,
        z + s * Math.sin(u),
      ];
      const A = p(a, r, 0),
        B = p(b, r, 0),
        C = p(b, top, h),
        D = p(a, top, h);
      this.quad(B, A, D, C, col);
      if (top) this.tri(D, [x, y + h, z], C, col);
    }
  }
}
// Coordinates along a wall, vertical, and perpendicular to its outside face.
export function wallPlane(a: XZ, b: XZ, parts: Faces) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 0.001,
    dx = (b[0] - a[0]) / len,
    dz = (b[1] - a[1]) / len;
  const at = (s: number, h: number, d: number): V => [
    a[0] + s * dx + d * dz,
    h,
    a[1] + s * dz - d * dx,
  ];
  function box(
    s: number,
    y: number,
    d: number,
    w: number,
    h: number,
    depth: number,
    c: number,
  ) {
    const l = s - w * 0.5,
      r = s + w * 0.5,
      t = y + h;
    const p = at(l, y, d),
      q = at(r, y, d),
      u = at(r, t, d),
      v = at(l, t, d);
    const P = at(l, y, d + depth),
      Q = at(r, y, d + depth),
      U = at(r, t, d + depth),
      V = at(l, t, d + depth);
    parts.quad(Q, P, V, U, c);
    parts.quad(p, q, u, v, c);
    parts.quad(P, p, v, V, c);
    parts.quad(q, Q, U, u, c);
    parts.quad(V, v, u, U, c);
    parts.quad(p, P, Q, q, c);
  }
  return { box, at, len };
}
export function material(map: T.Texture | null = null) {
  return new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map,
  });
}
