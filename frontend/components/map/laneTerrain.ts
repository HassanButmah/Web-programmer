import * as T from "three";
import { canopy } from "./streets";
import {
  Faces,
  material,
  randomSource,
  wallPlane,
  type Maps,
} from "./laneGeometry";
import { elevation, nearest, type Block, type XZ } from "./laneRoute";
export function terrain(
  scene: T.Scene,
  block: Block,
  maps: Maps,
  small: boolean,
) {
  const ground = elevation(block.dem),
    rand = randomSource(9007);
  const canvas = document.createElement("canvas");
  const size = small ? 2048 : 4096,
    span = 1152;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.scale(size / span, size / span);
  ctx.translate(span / 2 - 400, span / 2 + 275);
  ctx.fillStyle = "#8c0000";
  ctx.fillRect(-176, -851, span, span);
  ctx.lineCap = ctx.lineJoin = "round";
  const path = (p: XZ[]) => {
    ctx.beginPath();
    p.forEach(([x, z]) => ctx.lineTo(x, z));
  };
  for (const p of block.hedges) {
    path(p);
    ctx.fillStyle = "#ee0000";
    ctx.fill();
  }
  for (const p of block.walls) {
    path(p);
    ctx.strokeStyle = "#3b0022";
    ctx.lineWidth = 1.45;
    ctx.stroke();
  }
  for (const border of [2.3, 0.68, 0])
    for (const [width, p] of block.roads) {
      path(p);
      ctx.lineWidth = width + border;
      ctx.strokeStyle =
        border > 1
          ? "#12004f"
          : border
            ? "#008549"
            : width < 2
              ? "#003948"
              : "#00ff43";
      ctx.stroke();
    }
  for (const [, p] of block.houses) {
    path(p);
    ctx.closePath();
    ctx.strokeStyle = "#08006a";
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = "#0000ff";
    ctx.fill();
  }

  // Keep the continuous road above paths and soft contact shadows in the mask.
  path(block.path);
  ctx.strokeStyle = "#00ff43";
  ctx.lineWidth = 5.16;
  ctx.stroke();
  const mask = new T.CanvasTexture(canvas);
  mask.anisotropy = 4;
  const mesh = new T.PlaneGeometry(3072, 3072, 384, 384);
  mesh.rotateX(-Math.PI / 2);
  mesh.translate(400, 0, -275);
  const pos = mesh.attributes.position;
  for (let i = 0; i < pos.count; i++)
    pos.setY(i, ground(pos.getX(i), pos.getZ(i)));
  mesh.computeVertexNormals();
  const surface = new T.MeshLambertMaterial({ map: mask });
  surface.onBeforeCompile = (s) => {
    s.uniforms.road = { value: maps.paving };
    s.uniforms.dust = { value: maps.grass_path_2 };
    s.uniforms.field = { value: maps.aerial_grass_rock };
    s.fragmentShader =
      "uniform sampler2D road,dust,field;\n" +
      s.fragmentShader.replace(
        "#include <map_fragment>",
        `
    vec2 st=(vMapUv-.5)*3072.;
    vec2 q=st/1152.+.5;
    vec3 zone=texture2D(map,q).rgb;
    zone=mix(zone,vec3(.78,0.,0.),smoothstep(525.,576.,max(abs(st.x),abs(st.y))));
    vec3 grass=texture2D(field,st/19.).rgb;
    vec3 soil=texture2D(dust,st/5.).rgb;
    float noise=texture2D(field,st/70.).g;
    vec3 sand=soil*vec3(.92,.88,.83);
    vec3 earth=mix(sand,grass*vec3(.83,1.01,1.22),clamp(zone.r+noise-.14,0.,1.));
    earth*=.79+noise*1.75;
    earth*=1.-smoothstep(.29,.75,zone.b)*.72;
    vec3 paving=texture2D(road,st/5.5).rgb;
    vec3 bitumen=mix(vec3(.156,.155,.152),paving*vec3(1.67,2.,2.43),.73);
    bitumen*=.86+noise*.82;
    bitumen+=smoothstep(.1,.35,zone.g)*(1.-smoothstep(.5,.96,zone.g))*soil*.28;
    diffuseColor.rgb=mix(earth,bitumen,smoothstep(.23,.68,zone.g));
    `,
      );
  };
  surface.addEventListener("dispose", () => mask.dispose());
  const land = new T.Mesh(mesh, surface);
  land.receiveShadow = true;
  scene.add(land);
  const out = new Faces(),
    stone = new Faces();
  for (const p of block.walls) {
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1],
        b = p[i];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > 90) continue;
      const n = Math.ceil(l / 3);
      const point = (j: number): XZ => [
        a[0] + ((b[0] - a[0]) * j) / n,
        a[1] + ((b[1] - a[1]) * j) / n,
      ];
      for (let j = 0; j < n; j++) {
        const v = point(j),
          w = point(j + 1);
        if (nearest(v[0], v[1], block.path) < 4.5) continue;
        const y = ground(...v),
          h = ground(...w);
        stone.quad(
          [v[0], y - 0.4, v[1]],
          [w[0], h - 0.4, w[1]],
          [w[0], h + 0.95, w[1]],
          [v[0], y + 0.95, v[1]],
          0xc6bcaa,
          0.32,
          0.48,
          0.49,
          0.18,
        );
      }
    }
  }
  stone.flush(scene, material(maps["11"]));
  // Split the kerb at intersecting roads and driveways.
  const branches = block.roads.filter(([w]) => w !== 5.4);
  const sides = (p: XZ, q: XZ, side: number): XZ => {
    const x = q[0] - p[0],
      z = q[1] - p[1],
      l = Math.hypot(x, z) || 1;
    return [(z / l) * side, (-x / l) * side];
  };

  const road = block.path;
  const cables: number[] = [];
  let pole: [number, number, number] | undefined;
  let spacing = 14;
  const masonry = new Faces();
  const rail = 0x343c3c;
  for (const side of [-1, 1]) {
    const edge = road.map(([x, z], i): XZ => {
      const [u, v] = sides(
        road[Math.max(0, i - 1)],
        road[Math.min(road.length - 1, i + 1)],
        side,
      );
      return [x + 2.64 * u, z + 2.64 * v];
    });
    for (let i = 1; i < edge.length; i++) {
      const frame = wallPlane(edge[i - 1], edge[i], out);
      const n = Math.ceil(frame.len / 1.6);
      for (let j = 0; j < n; j++) {
        const d = (frame.len / n) * (j + 0.5);
        const [x, , z] = frame.at(d, 0, 0);
        if (branches.some(([w, p]) => nearest(x, z, p) < w / 2 + 0.6)) continue;

        const g = ground(x, z);
        const [u, , v] = frame.at(d, 0, 0.74 * side);
        if (side === -1) {
          spacing += frame.len / n;
          if (
            spacing > 26 &&
            nearest(u, v, road) > 3.12 &&
            !block.houses.some(
              ([, p]) =>
                Math.hypot(p[0][0] - u, p[0][1] - v) < 30 &&
                nearest(u, v, p, true) < 0.68,
            )
          ) {
            const base = ground(u, v),
              h = base + 7.5;
            out.ring(u, base - 0.5, v, 0.151, 8.38, 0.087, 0x817f76, 8);
            out.ring(u, base - 0.25, v, 0.173, 1.21, 0.163, rail, 8);
            frame.box(d, h - 0.14, -1.32, 1.22, 0.085, 0.12, rail);
            frame.box(d, h - 0.12, -0.85, 1.22, 0.085, 0.12, rail);
            frame.box(d, h - 0.74, -0.76, 0.08, 0.086, 1.52, 0x6a7671);
            frame.box(d, h - 0.86, 0.39, 0.34, 0.15, 0.75, 0x465258);
            frame.box(d, h - 0.91, 0.42, 0.295, 0.064, 0.64, 0xfff3cc);
            if (pole) {
              const [x0, y0, z0] = pole;
              for (const offset of [-0.34, 0, 0.34]) {
                const node = (k: number) => {
                  const t = k / 16;
                  return [
                    x0 + (u - x0) * t + offset,
                    y0 +
                      (h - y0) * t -
                      4 * t * (1 - t) * (0.87 + offset * 0.54),
                    z0 + (v - z0) * t + offset,
                  ];
                };
                for (let k = 0; k < 16; k++)
                  cables.push(...node(k), ...node(k + 1));
              }
            }
            pole = [u, h, v];
            spacing = 0;
          }
        }
        // Roadside stonework is illustrative. Keep access at mapped junctions.
        if (
          frame.len > 5 &&
          (side === 1 ? i % 4 === 1 : i % 3 === 0) &&
          nearest(u, v, road) > 3.04 &&
          !block.houses.some(
            ([, p]) =>
              Math.hypot(p[0][0] - u, p[0][1] - v) < 36 &&
              nearest(u, v, p, true) < 1.16,
          )
        ) {
          const w = frame.len / n;
          const edge = (k: number) => {
            const [ex, , ez] = frame.at(d + k * w * 0.5, 0, 0.66 * side);
            return ground(ex, ez);
          };
          const l = edge(-1),
            r = edge(1);
          const h = side > 0 ? 0.78 : 1.08;
          for (const o of [0.46, 0.82]) {
            masonry.quad(
              frame.at(d - w * 0.5, l - 0.32, o * side),
              frame.at(d + w * 0.5, r - 0.32, o * side),
              frame.at(d + w * 0.5, r + h, o * side),
              frame.at(d - w * 0.5, l + h, o * side),
              0xbda88e,
              0.34,
              0.45,
              0.51,
              0.23,
            );
          }
          frame.box(
            d,
            (l + r) * 0.5 + h - 0.12,
            0.64 * side - 0.21,
            w,
            0.22,
            0.42,
            0xc7bda5,
          );
          for (const offset of [-1, 1]) {
            frame.box(
              d + offset * w * 0.5,
              (offset < 0 ? l : r) - 0.18,
              0.64 * side - 0.185,
              0.092,
              h + 0.32,
              0.37,
              0xb8a892,
            );
          }
          if (side > 0) {
            frame.box(
              d,
              (l + r) * 0.5 + h + 0.08,
              0.64 * side - 0.04,
              0.062,
              0.68,
              0.08,
              rail,
            );
            out.quad(
              frame.at(d - w * 0.5, l + h + 0.68, 0.64 * side),
              frame.at(d + w * 0.5, r + h + 0.68, 0.64 * side),
              frame.at(d + w * 0.5, r + h + 0.74, 0.64 * side),
              frame.at(d - w * 0.5, l + h + 0.74, 0.64 * side),
              rail,
            );
          }
        }
        frame.box(
          d,
          g - 0.21,
          -0.105,
          frame.len / n - 0.014,
          0.37,
          0.21,
          rand() < 0.75 ? 0xb7b2a7 : 0xc8c0ad,
        );
      }
    }
  }

  masonry.flush(scene, material(maps["11"]));
  const lines = new T.BufferGeometry();
  lines.setAttribute("position", new T.Float32BufferAttribute(cables, 3));
  scene.add(
    new T.LineSegments(
      lines,
      new T.LineBasicMaterial({
        color: 0x262925,
        transparent: true,
        opacity: 0.68,
      }),
    ),
  );
  const pixels = ctx.getImageData(0, 0, size, size).data;
  const free = (x: number, z: number) => {
    const u = Math.floor(((x - 400) / span + 0.5) * size),
      v = Math.floor(((z + 275) / span + 0.5) * size);
    if (u < 0 || u >= size || v < 0 || v >= size) return false;
    return pixels[(v * size + u) * 4 + 2] < 60;
  };
  const { shape, map } = canopy(rand);
  const leaf = new T.MeshLambertMaterial({
    map,
    side: T.DoubleSide,
    alphaTest: 0.56,
  });
  const clusters = new T.InstancedMesh(shape, leaf, 11000);
  const transform = new T.Object3D();
  const color = new T.Color();
  let count = 0;
  for (let i = 0; i < 1450; i++) {
    const seg = 1 + Math.floor(rand() * (road.length - 1));
    const a = road[seg - 1],
      b = road[seg],
      t = rand();
    const [dx, dz] = sides(a, b, (rand() > 0.5 ? 1 : -1) * (4 + rand() * 10));
    const x = a[0] * (1 - t) + b[0] * t + dx,
      z = a[1] * (1 - t) + b[1] * t + dz;
    if (!free(x, z) || nearest(x, z, road) < 3.9) continue;
    const h = 0.13 + rand() ** 2 * 0.99;
    transform.position.set(x, ground(x, z) + h * 0.47, z);
    transform.scale.set(h * 1.23, h, h * 1.1);
    transform.rotation.y = rand() * Math.PI;
    transform.updateMatrix();
    clusters.setMatrixAt(count, transform.matrix);
    clusters.setColorAt(
      count++,
      color
        .setHex(rand() < 0.15 ? 0xb6a05e : 0x75884c)
        .multiplyScalar(0.55 + rand() * 0.54),
    );
  }
  for (let i = 0; i < 7300; i++) {
    const r = i < 2250 ? 218 : 560,
      x = 400 + r * (rand() * 2 - 1),
      z = -275 + r * (rand() * 2 - 1);
    if (!free(x, z)) continue;
    const dist = nearest(x, z, road);
    if (dist < 4.85) continue;
    const cypress = rand() > 0.79;
    const radius = cypress ? 0.8 + rand() * 0.64 : 1.34 + rand() * 2.28;
    const h = cypress ? radius * 4.3 : radius * 0.89;
    const y = ground(x, z);
    const trunk = cypress ? 0.73 : 1.4 + rand() * 0.7;
    out.ring(x, y - 0.38, z, 0.19, trunk + h, 0.076, 0x584c3a, 5);
    const tint = cypress ? 0x415843 : rand() < 0.59 ? 0xa5af75 : 0x6b8a59;
    for (let j = 0; j < (dist < 58 && !cypress ? 5 : 1); j++) {
      if (count >= clusters.instanceMatrix.count) break;
      const size = j ? 0.5 + rand() * 0.26 : 1;
      transform.position.set(
        x + (j ? Math.cos(j * 1.57) * radius * 0.6 : 0),
        y + trunk + h * 0.78 + (j ? (rand() - 0.52) * h : 0),
        z + (j ? Math.sin(j * 1.57) * radius * 0.6 : 0),
      );
      transform.scale.set(radius * size, h * size, radius * size);
      transform.rotation.y = rand() * Math.PI;
      transform.updateMatrix();
      clusters.setMatrixAt(count, transform.matrix);
      clusters.setColorAt(
        count++,
        color.setHex(tint).multiplyScalar(0.56 + 0.65 * rand()),
      );
    }
  }
  clusters.count = count;
  clusters.castShadow = clusters.receiveShadow = true;
  scene.add(clusters);
  out.flush(scene, material());
}
