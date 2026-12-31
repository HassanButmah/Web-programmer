import * as T from "three";
import {
  Faces,
  material,
  randomSource,
  wallPlane,
  type V,
  type Maps,
} from "./laneGeometry";
import { elevation, nearest, type Block, type XZ } from "./laneRoute";

export function homes(scene: T.Scene, block: Block, maps: Maps) {
  const ground = elevation(block.dem);
  const parts = new Faces(),
    walls = new Faces(),
    distant = new Faces(),
    roofs = new Faces();
  const solid = material(),
    masonry = material(maps.masonry),
    photo = material(maps["14"]),
    roof = material(maps.paving);

  // Keep the relief visible while matching the pale local stone and concrete roofs.
  masonry.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
       vec3 sampleStone = texture2D(map,vMapUv).rgb;
       float weather=texture2D(map, vMapUv*.23).r;
       vec3 limestone=vec3((sampleStone.r+sampleStone.g)*.68+.31+weather*.29);
       diffuseColor.rgb*=limestone*vec3(1.,.992,.965);
     `,
    );
  };
  roof.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      diffuseColor.rgb*=.39+texture2D(map,vMapUv).r*2.2;
     `,
    );
  };
  photo.color.setRGB(1.6, 1.59, 1.58);
  const colors = [
    0xeee1c9, 0xfff8ed, 0xbfb5a7, 0xd9c6af, 0xead3ad, 0xf4efeb, 0xfaf6ef,
    0xd8d3bf,
  ];
  const trim = 0xeee7d9,
    black = 0x2c3437;
  function flush() {
    parts.flush(scene, solid);
    walls.flush(scene, masonry);
    roofs.flush(scene, roof);
    distant.flush(scene, photo);
  }
  for (const [id, outline] of block.houses) {
    const rand = randomSource(id);
    const pick = (items: number[]) => items[Math.floor(rand() * items.length)];
    const p = outline.slice();
    let area = 0,
      x = 0,
      z = 0,
      lowest = Infinity,
      highest = -Infinity;
    p.forEach(([a, b], i) => {
      const [c, d] = p[(i + 1) % p.length];
      area += a * d - b * c;
      x += a / p.length;
      z += b / p.length;
      const h = ground(a, b);
      lowest = Math.min(lowest, h);
      highest = Math.max(highest, h);
    });
    if (area < 0) p.reverse();
    const dist = nearest(x, z, block.path),
      detail = dist < 48,
      near = dist < 23;
    const mosque = id === 406965196;
    const levels = mosque
      ? 2
      : Math.abs(area) < 110
        ? 1
        : rand() < 0.35
          ? 3
          : rand() < 0.8
            ? 2
            : 1;
    const base = (highest + ground(x, z) * 2 + lowest) * 0.25 + 0.16,
      floor = mosque ? 4.3 : 3.17 + rand() * 0.22,
      top = base + levels * floor;
    const wallColor = mosque ? 0xfffae9 : pick(colors),
      shutter = pick([0x3d5e59, 0x394445, 0x664638, 0x747d72, 0xddd5be]);
    const coping = rand() > 0.5 ? 0.65 : 0.34;
    const shape = p.map(([u, v]) => new T.Vector2(u, v));
    for (const tri of T.ShapeUtils.triangulateShape(shape, [])) {
      const [a, b, c] = tri.map((i) => [p[i][0], top, p[i][1]] as V);
      const uv = ([u, , v]: V): XZ => [u / 7, v / 7];
      roofs.tri(a, b, c, 0xeee8dc, uv(a), uv(b), uv(c));
    }
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length];
      const { at, box, len } = wallPlane(a, b, parts);
      if (len < 0.04) continue;
      const bottom = lowest - 2,
        middle = len * 0.5;
      const panel = (
        f: Faces,
        l: number,
        r: number,
        y: number,
        h: number,
        d: number,
        c: number,
        u = 1,
        v = 1,
        x = 0,
        z = 0,
      ) =>
        f.quad(
          at(r, y, d),
          at(l, y, d),
          at(l, y + h, d),
          at(r, y + h, d),
          c,
          u,
          v,
          x,
          z,
        );
      if (!detail && len > 4) {
        panel(
          distant,
          0,
          len,
          base,
          top - base,
          0,
          wallColor,
          0.323,
          0.221,
          0.492,
          0.461,
        );
        panel(parts, 0, len, bottom, base - bottom, 0, 0xb4a595);
        continue;
      }
      panel(
        walls,
        0,
        len,
        bottom,
        top - bottom,
        0,
        wallColor,
        len / (id % 2 ? 3.5 : 2.65),
        (top - bottom) / (id % 2 ? 2.4 : 2.92),
      );
      if (!detail) continue;
      box(
        middle,
        top - 0.15,
        -0.16,
        len + 0.06,
        coping + 0.15,
        0.23,
        wallColor,
      );
      box(middle, top + coping, -0.205, len + 0.13, 0.095, 0.33, trim);
      if (near && len > 3.6) {
        box(0.18, bottom, 0, 0.083, top - bottom, 0.11, 0x929081);
        if (id % 2 === 1) {
          box(middle, top - 0.58, 0, len, 0.13, 0.07, 0xb6aa94);
          box(middle, top - 0.78, 0, len, 0.055, 0.045, 0xae9d87);
        }
      }
      box(middle, top - 0.26, -0.04, len + 0.08, 0.18, 0.21, trim);
      const [u, , v] = at(middle, 0, 1);
      const facesRoad = nearest(u, v, block.path) < dist;
      const columnCount = Math.floor(len / (id % 3 === 0 ? 3.83 : 3.15));
      if (!columnCount) continue;
      if (near) {
        box(middle, base - 0.52, -0.03, len, 0.65, 0.11, 0xb1a492);
        box(middle, base + 0.12, 0, len, 0.09, 0.12, wallColor);
      }
      const balcony =
        near && facesRoad && len > 5.4 && nearest(u, v, block.path) > 1.7;
      const wide = rand() > 0.6;
      const doorIndex = Math.floor(rand() * columnCount);
      for (let j = 0; j < levels; j++) {
        const y = base + floor * j;
        if (j && near)
          box(
            middle,
            y - 0.11,
            -0.02,
            len,
            id % 3 === 0 ? 0.36 : 0.14,
            0.11,
            id % 3 === 0 ? wallColor : trim,
          );
        for (let k = 0; k < columnCount; k++) {
          const m = ((k + 0.5) * len) / columnCount;
          const [dx, , dz] = at(m, 0, 0.4);
          const door =
            !j &&
            Math.abs(base - ground(dx, dz)) < 1.46 &&
            k === doorIndex &&
            len > 4 &&
            (facesRoad || i % 2 === 0);
          const shop =
            !mosque &&
            door &&
            facesRoad &&
            near &&
            len / columnCount > 3.2 &&
            rand() < 0.48;
          const terrace = !mosque && balcony && j > 0 && k === doorIndex;
          const w = shop ? 2.72 : door ? 1.48 : wide ? 1.68 : 1.27;
          const sill = y + (door || terrace ? 0.03 : 0.94),
            h = y + 2.49 - sill;
          const glass = pick([
            0x43545d, 0x293a44, 0x314650, 0x4c5f69, 0x293138,
          ]);
          panel(
            parts,
            m - w / 2 - 0.1,
            m + w / 2 + 0.1,
            sill - 0.07,
            h + 0.18,
            0.018,
            0x796d5c,
          );
          panel(
            parts,
            m - w / 2,
            m + w / 2,
            sill,
            h,
            0.035,
            shop ? 0x99968b : door ? shutter : glass,
          );
          if (!near) continue;
          if (!j && facesRoad) {
            const [px, , pz] = at(m, 0, 0.29),
              behind = base - ground(px, pz);
            if (behind > 1.2) {
              const aw = door ? w + 0.18 : 1.3;
              const depth = Math.min(2.25, behind - 0.26);
              panel(
                parts,
                m - aw * 0.5,
                m + aw * 0.5,
                base - depth - 0.21,
                depth - 0.1,
                0.025,
                0x313a39,
              );
              for (let b = -2; b <= 2; b++)
                box(
                  m + b * aw * 0.18,
                  base - depth - 0.21,
                  0.03,
                  0.037,
                  depth - 0.1,
                  0.1,
                  0x747467,
                );
              box(m, base - 0.33, 0, aw + 0.27, 0.17, 0.19, trim);
            }
            if (door && behind > 0.4 && behind < 1.6) {
              for (let n = 2; n < Math.min(7, Math.ceil(behind / 0.19)); n++)
                box(
                  m,
                  y - 0.27 - n * 0.19,
                  0,
                  w + 0.84,
                  0.21,
                  Math.min(1.63, 0.59 + n * 0.25),
                  0xb5ac99,
                );
            }
          }
          if (!mosque && !door && !terrace && id % 3 === 1) {
            for (const edge of [-1, 1]) {
              const sx = m + edge * (w / 2 + 0.32);
              box(sx, sill, 0.025, 0.41, h, 0.05, shutter);
              for (let n = 0; n < 6; n++)
                box(
                  sx,
                  sill + 0.14 + n * 0.224,
                  0.07,
                  0.4,
                  0.022,
                  0.024,
                  black,
                );
            }
          }
          if (!door && !terrace && id % 4 === 0) {
            for (let n = -3; n <= 3; n++)
              box(m + n * w * 0.14, sill, 0.158, 0.019, h, 0.017, black);
            for (let n = 0; n < 3; n++)
              box(m, sill + 0.14 + n * 0.6, 0.158, w, 0.025, 0.017, black);
          }
          for (const edge of [-1, 1])
            box(
              m + edge * (w / 2 + 0.055),
              sill - 0.1,
              0,
              0.115,
              h + 0.21,
              0.145,
              trim,
            );
          box(m, sill + h, 0, w + 0.36, 0.17, 0.245, trim);
          box(m, sill - 0.14, 0, w + 0.34, 0.14, 0.27, trim);

          if (mosque) {
            const arch = (n: number, r: number, d: number) =>
              at(
                m + Math.cos((n * Math.PI) / 16) * r,
                sill + h + Math.sin((n * Math.PI) / 16) * r,
                d,
              );
            for (let n = 0; n < 16; n++) {
              parts.tri(
                at(m, sill + h, 0.06),
                arch(n, w * 0.5, 0.06),
                arch(n + 1, w * 0.5, 0.06),
                0x436168,
              );
              parts.quad(
                arch(n, w * 0.5, 0.17),
                arch(n + 1, w * 0.5, 0.17),
                arch(n + 1, w * 0.5 + 0.15, 0.17),
                arch(n, w * 0.5 + 0.15, 0.17),
                trim,
              );
            }
            box(m, sill, 0.06, 0.067, h, 0.048, trim);
            box(m, sill + h * 0.62, 0.06, w, 0.056, 0.048, trim);
            continue;
          }
          if (shop) {
            for (let n = 0; n < 19; n++)
              box(m, sill + n * 0.128, 0.04, w, 0.029, 0.02, 0x575959);
            box(m, sill + h + 0.16, 0, w + 0.36, 0.24, 0.77, shutter);
          } else {
            box(m, sill, 0.047, 0.055, h, 0.05, trim);
            box(m, sill + h * 0.77, 0.049, w, 0.05, 0.05, trim);
            if (door) {
              box(m, sill - 0.27, 0, w + 0.6, 0.2, 0.59, 0xc2b9a7);
              box(m, sill - 0.47, 0, w + 0.85, 0.2, 0.86, 0xaea799);
              box(m + 0.19, sill + 1, 0.085, 0.042, 0.3, 0.05, 0xe7c487);
            } else if (rand() < 0.45 && !terrace) {
              const shade = rand() > 0.6 ? shutter : 0xd4cab5;
              const drop = h * (0.24 + 0.76 * rand());
              box(m, sill + h - drop, 0.085, w, drop, 0.045, shade);
              box(m, sill + h - drop, 0.12, w, 0.045, 0.03, black);
            } else {
              panel(
                parts,
                m - w * 0.5,
                m + w * 0.5,
                sill + h * 0.8,
                h * 0.19,
                0.04,
                0x7e959b,
              );
              panel(
                parts,
                m - w * 0.48,
                m - w * 0.31,
                sill,
                h * 0.77,
                0.04,
                0xa9aaa1,
              );
            }
          }
          if (terrace) {
            const width = Math.min(3.44, len / columnCount - 0.1);
            box(m, y - 0.24, -0.07, width, 0.23, 1.25, trim);
            box(m, y - 0.03, 0.98, width, 0.27, 0.19, wallColor);
            box(m, y + 0.94, 1.04, width, 0.063, 0.075, black);
            for (let q = 0; q < 17; q++)
              box(
                m - width * 0.49 + (q * width * 0.98) / 16,
                y + 0.22,
                1.069,
                0.028,
                0.73,
                0.031,
                black,
              );
            for (const edge of [-1, 1]) {
              box(m + edge * (width / 2 - 0.057), y, 0, 0.1, 0.99, 1.12, trim);
              const [px, , pz] = at(m + edge * width * 0.36, 0, 0.77);
              parts.ring(px, y, pz, 0.14, 0.34, 0.223, 0xa55d3b, 7);
              parts.ring(px, y + 0.33, pz, 0.23, 0.42, 0.08, 0x52683b, 7);
            }
          }
        }
      }
    }
    if (mosque) {
      const mx = 334,
        mz = -171;
      parts.ring(mx, top, mz, 1.08, 9, 0.94, trim, 8);
      parts.ring(mx, top + 8.8, mz, 1, 1, 1.73, wallColor);
      parts.ring(mx, top + 9.8, mz, 1.73, 0.52, 1.73, trim);
      parts.ring(mx, top + 10.32, mz, 0.9, 3.2, 0.84, trim);
      parts.ring(mx, top + 13.52, mz, 1.14, 1.36, 0.06, 0xbd9545, 16);
      parts.ring(mx, top + 14.8, mz, 0.055, 1.5, 0.04, black);
      for (let i = 0; i < 8; i++)
        parts.ring(
          329,
          top + 0.3 * i,
          -166,
          3.3 * Math.cos((i * Math.PI) / 16),
          0.3,
          3.3 * Math.cos(((i + 1) * Math.PI) / 16),
          0x9faca4,
          24,
        );
    } else if (dist < 230 && Math.abs(area) > 96) {
      const count = rand() > 0.56 ? 2 : 1;
      for (let n = 0; n < count; n++) {
        const tx = x + n * 1.48;
        parts.ring(tx, top, z, 0.59, 1.38, 0.58, 0x292d2d, 10);
        parts.ring(tx, top + 1.38, z, 0.58, 0.12, 0.31, black, 10);
        if (near)
          for (const y of [0.2, 0.61, 1.07])
            parts.ring(tx, top + y, z, 0.608, 0.053, 0.615, 0x393f40, 10);
      }
      if (detail) {
        const dish = new T.Vector3(x - 1.7, top + 0.97, z + 0.56);
        parts.ring(dish.x, top, dish.z, 0.048, 1, 0.048, black, 6);
        for (let i = 0; i < 12; i++) {
          const tip = (j: number): V => {
            const t = (j * Math.PI) / 6;
            return [
              dish.x + 0.59 * Math.sin(t),
              dish.y + 0.52 * Math.cos(t),
              dish.z - 0.29 * Math.cos(t),
            ];
          };
          parts.tri(
            [dish.x, dish.y - 0.12, dish.z - 0.14],
            tip(i),
            tip(i + 1),
            0xd6d6cd,
          );
        }
      }
    }
    if (parts.xyz.length > 145000) flush();
  }
  flush();
}
