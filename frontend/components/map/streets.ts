import * as T from "three";
import type { World, XY, Road } from "./world";
type XYZ = [number, number, number];
const V = T.Vector3;
function batch() {
  const xyz: number[] = [],
    uv: number[] = [],
    rgb: number[] = [];
  function point(p: XYZ, u: number, v: number, c: T.Color) {
    xyz.push(...p);
    uv.push(u, v);
    rgb.push(c.r, c.g, c.b);
  }
  return {
    point,
    face(a: XYZ, b: XYZ, c: XYZ, d: XYZ, col: T.Color, w = 1, h = 1) {
      point(a, 0, 0, col);
      point(b, 0, h, col);
      point(c, w, h, col);
      point(a, 0, 0, col);
      point(c, w, h, col);
      point(d, w, 0, col);
    },
    draw(scene: T.Scene, map: T.Texture | null = null) {
      if (!xyz.length) {
        map?.dispose();
        return;
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
      g.computeVertexNormals();
      const m = new T.Mesh(
        g,
        new T.MeshLambertMaterial({
          map,
          vertexColors: true,
          side: T.DoubleSide,
        }),
      );
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
      return m;
    },
  };
}
function facade(random: () => number) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  rect(0, 0, 512, 256, "#b4a99b");
  for (let j = 0; j < 16; j++)
    for (let i = -1; i <= 8; i++)
      rect(
        i * 64 + (j % 2) * 32,
        j * 16,
        63,
        15,
        "hsl(38,25%," + (88 + random() * 10) + "%)",
      );
  for (let i = 0; i < 2; i++) {
    const x = i * 256 + 64;
    rect(x - 9, 47, 146, 132, "#efe3cd");
    rect(x, 54, 128, 118, "#473e34");
    for (let j = 0; j < 3; j++) {
      const a = x + 6 + j * 40;
      const gr = ctx.createLinearGradient(a, 60, a + 28, 168);
      gr.addColorStop(0, "#608299");
      gr.addColorStop(0.42, "#344654");
      gr.addColorStop(1, "#141b1c");
      ctx.fillStyle = gr;
      ctx.fillRect(a, 60, 36, 105);
      if (random() > 0.52) rect(a, 60, 36, 104, "#dcc5a285");
      rect(a, 86, 36, 4, "#776c58");
    }
    rect(x, 54, 128, 18, "#211e1a6a");
    rect(x - 12, 174, 152, 7, "#fff6e2");
    rect(x - 8, 181, 150, 10, "#43281652");
    if (i === 1) {
      rect(x - 35, 222, 200, 24, "#6b56493b");
      rect(x - 42, 211, 210, 12, "#fff2dc");
      for (let k = -34; k < 166; k += 10) rect(x + k, 152, 3, 59, "#454443");
      rect(x - 36, 147, 203, 6, "#433e35");
      rect(x - 36, 194, 203, 4, "#383430");
    }
  }
  rect(0, 0, 512, 9, "#fffcf6");
  rect(0, 9, 512, 8, "#47312552");
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
// Crossed canopies give trees a soft outline while sharing a single geometry and draw call.
export function canopy(random: () => number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d")!;
  for (let i = 0; i < 104; i++) {
    const t = 6.283 * random(),
      r = Math.sqrt(random()) * 91;
    const x = 128 + r * Math.sin(t),
      y = 130 + r * Math.cos(t);
    const shade = 110 + random() * 78 + (120 - y) * 0.47;
    for (let j = 0; j < 134; j++) {
      const theta = random() * 6.283,
        d = Math.sqrt(random()) * 26;
      const u = x + Math.sin(theta) * d,
        v = y + Math.cos(theta) * d;
      const k = shade + (y - v) * 1.7 + random() * 48;
      c.fillStyle = "rgb(" + k + "," + k + "," + k + ")";
      c.beginPath();
      c.ellipse(
        u,
        v,
        1 + random() * 3,
        1 + random() * 1.9,
        theta,
        0,
        Math.PI * 2,
      );
      c.fill();
    }
  }
  const shape = new T.BufferGeometry(),
    xyz: number[] = [],
    uv: number[] = [];
  for (let i = 0; i < 4; i++) {
    const t = (i * Math.PI) / 3;
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      if (i === 3) xyz.push(x, 0, y);
      else xyz.push(x * Math.cos(t), y, x * Math.sin(t));
      uv.push((x + 1) * 0.5, (y + 1) * 0.5);
    }
  }
  shape.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  shape.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  shape.computeVertexNormals();
  const map = new T.CanvasTexture(canvas);
  map.anisotropy = 2;
  return { shape, map };
}
function surfaceNoise(random: () => number) {
  const size = 512,
    c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const d = ctx.createImageData(size, size);
  for (let i = 0; i < d.data.length; i += 4) {
    d.data[i] = random() * 255;
    d.data[i + 1] = random() * 255;
    d.data[i + 2] = random() * 255;
    d.data[i + 3] = 255;
  }
  ctx.putImageData(d, 0, 0);
  const map = new T.CanvasTexture(c);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};
export function renderTown(scene: T.Scene, world: World, small: boolean) {
  const { ground, blocks, roads, photo, span } = world;
  let seed = 727;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  scene.background = new T.Color("#b1d0e0");
  scene.fog = new T.FogExp2("#e1dacf", 0.0023);
  const sky = new T.Mesh(
    new T.SphereGeometry(1600, 32, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        "varying vec3 d; void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 d;void main(){vec3 n=normalize(d);float s=max(0.,dot(n,normalize(vec3(-.65,.40,-.6))));vec3 c=mix(vec3(.91,.84,.76),vec3(.29,.60,.84),pow(clamp(n.y*1.65,0.,1.),.55));c+=vec3(.20,.12,.05)*pow(s,12.)+vec3(1.,.8,.6)*pow(s,1600.);gl_FragColor=vec4(c,1.);}`,
    }),
  );
  scene.add(sky);
  scene.add(new T.HemisphereLight(0xfff5ed, 0xa3a6ac, 1.65));
  const sun = new T.DirectionalLight(0xffebca, 2.32);
  sun.position.set(-280, 330, -190);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -310,
    right: 310,
    top: 310,
    bottom: -310,
    near: 2,
    far: 1100,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  sun.shadow.normalBias = 0.13;
  sun.shadow.bias = -0.00015;
  scene.add(sun);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(photo, 0, 0, 2048, 2048);

  const landcover = document.createElement("canvas");
  landcover.width = landcover.height = 1024;
  const cover = landcover.getContext("2d", { willReadFrequently: true })!;
  cover.translate(512, 512);
  cover.scale(1024 / span, 1024 / span);
  const types: Record<string, string> = {
    forest: "#ff0000",
    wood: "#ff0000",
    orchard: "#00ff00",
    vineyard: "#00aa00",
    farmland: "#004000",
    scrub: "#770000",
    grass: "#005500",
    park: "#aa5500",
    water: "#0000ff",
  };
  for (const { kind, rings } of world.parcels) {
    if (!types[kind]) continue;
    cover.fillStyle = types[kind];
    cover.beginPath();
    for (const ring of rings) {
      cover.moveTo(...ring[0]);
      for (const [x, z] of ring) cover.lineTo(x, z);
      cover.closePath();
    }
    cover.fill("evenodd");
  }
  const areas = cover.getImageData(0, 0, 1024, 1024).data;
  const px = ctx.getImageData(0, 0, 2048, 2048);
  for (let i = 0; i < px.data.length; i += 4) {
    const n = i >> 2,
      idx = ((n >> 12) * 1024 + ((n % 2048) >> 1)) * 4;
    const water = areas[idx + 2] === 255;
    const greens = Math.max(areas[idx], areas[idx + 1]) * 0.00165;
    const k = (rand() - 0.5) * 23;
    px.data[i] = (water ? 62 : px.data[i] * (1 - greens * 0.93)) + k;
    px.data[i + 1] = (water ? 108 : px.data[i + 1] * (1 - greens * 0.15)) + k;
    px.data[i + 2] = (water ? 117 : px.data[i + 2] * (1 - greens * 0.52)) + k;
  }
  ctx.putImageData(px, 0, 0);
  ctx.translate(1024, 1024);
  ctx.scale(2048 / span, 2048 / span);
  ctx.lineJoin = ctx.lineCap = "round";
  const clear = new Set<number>(),
    nearby = new Map<number, number>();
  const cell = (x: number, z: number) =>
    Math.floor(x / 5) * 5000 + Math.floor(z / 5);
  const models = [
    { walls: batch(), solid: batch() },
    { walls: batch(), solid: batch() },
  ];
  // Paint the road surface onto the terrain mesh, including the shoulder through bends.
  const pavement = document.createElement("canvas");
  pavement.width = pavement.height = small ? 2048 : 3072;
  const paint = pavement.getContext("2d")!;
  paint.translate(pavement.width / 2, pavement.width / 2);
  paint.scale(pavement.width / 768, pavement.width / 768);
  paint.lineJoin = paint.lineCap = "round";
  function stroke(road: Road, brush: CanvasRenderingContext2D, edge: boolean) {
    const { path, width: w } = road;
    brush.beginPath();
    for (const [x, z] of path) brush.lineTo(x, z);
    brush.lineWidth = edge ? w + 1.4 : w;
    brush.strokeStyle = edge
      ? "#bcb29c"
      : w < 4
        ? "#bba486"
        : w >= 7
          ? "#565655"
          : "#77736f";
    brush.stroke();
  }
  for (const edge of [true, false])
    for (const road of roads) {
      stroke(road, paint, edge);
      stroke(road, ctx, edge);
    }
  paint.setLineDash([2.6, 4.5]);
  paint.lineWidth = 0.21;
  paint.strokeStyle = "#e8e1d0";
  for (const r of roads)
    if (r.width >= 7) {
      paint.beginPath();
      for (const [x, z] of r.path) paint.lineTo(x, z);
      paint.stroke();
    }
  for (const b of blocks) {
    if (b.inferred || !b.rings[0]?.length) continue;
    ctx.beginPath();
    for (const [x, z] of b.rings[0]) ctx.lineTo(x, z);
    ctx.closePath();
    ctx.strokeStyle = "rgba(49,37,25,0.26)";
    ctx.lineWidth = 2.1;
    ctx.stroke();
  }
  const streetTexture = new T.CanvasTexture(pavement);
  streetTexture.colorSpace = T.SRGBColorSpace;
  streetTexture.anisotropy = 4;

  const choices: { path: XY[]; score: number }[] = [];
  const sampled: XY[][] = [];
  for (const road of roads) {
    const { path, width: w, kind } = road;
    let points: XY[] = [];
    const finish = () => {
      if (points.length > 12) sampled.push(points);
      points = [];
    };
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [u, v] = path[i],
        len = Math.hypot(u - x, v - z);
      if (!len) continue;
      if (len > 3000) {
        finish();
        continue;
      }
      const count = Math.ceil(len / 4);
      const dx = (v - z) / len,
        dz = (x - u) / len;
      for (let k = 0; k < count; k++) {
        const a = x + ((u - x) * k) / count,
          b = z + ((v - z) * k) / count;
        if (Math.hypot(a, b) > 890) {
          if (points.length) finish();
          continue;
        }
        for (let r = -w / 2 - 2; r < w / 2 + 4; r += 2)
          clear.add(cell(a + dx * r, b + dz * r));
        if (
          kind !== "motorway" &&
          kind !== "trunk" &&
          kind !== "primary" &&
          kind !== "track"
        )
          points.push([a, b]);
      }
    }
    finish();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const g = new T.PlaneGeometry(
    span,
    span,
    small ? 280 : 440,
    small ? 280 : 440,
  );
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++)
    pos.setY(i, ground(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  const land = new T.Mesh(g, new T.MeshLambertMaterial({ map: tex }));
  land.receiveShadow = true;
  const grain = surfaceNoise(rand);
  land.material.addEventListener("dispose", () => grain.dispose());
  land.material.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.uniforms.street = { value: streetTexture };
    shader.fragmentShader =
      "uniform sampler2D street;uniform sampler2D grain;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
    vec2 page=(vMapUv-0.5)*(2200.0/768.0)+0.5;
    vec4 ink=texture2D(street,page);
    float inside=1.0-smoothstep(0.46,0.5,max(abs(page.x-0.5),abs(page.y-0.5)));
    vec2 st=vMapUv*2200.0;
    vec3 grit=texture2D(grain,st/6.0).rgb-.5;
    vec3 rough=texture2D(grain,st/48.0).rgb-.5;
    float mottling=texture2D(grain,st/190.0).r-.5;
    diffuseColor.rgb*=1.0+grit.x*.30+rough.y*.31+mottling*.18;
    diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb*(1.+grit.z*.22+rough.x*.09+mottling*.04),ink.a*inside);
  `,
      );
  };
  land.material.addEventListener("dispose", () => streetTexture.dispose());
  scene.add(land);
  const shades = [
    "#e8d4b3",
    "#fff4db",
    "#e3d4bf",
    "#fff6e4",
    "#dac7ad",
    "#ccc5b6",
  ];
  for (const block of blocks) {
    const { walls, solid } = models[block.inferred ? 1 : 0];
    const ring = block.rings[0];
    if (ring.length < 3) continue;
    let x = 0,
      z = 0,
      base = -Infinity,
      low = Infinity;
    for (const [u, v] of ring) {
      x += u;
      z += v;
      const y = ground(u, v);
      base = Math.max(y, base);
      low = Math.min(low, y);
    }
    x /= ring.length;
    z /= ring.length;
    const close = Math.hypot(x, z) < 410;
    const h = block.height,
      top = base + h,
      bt = block.floor ? base + block.floor : low - 1.2;
    const tone = new T.Color(shades[Math.floor(rand() * shades.length)]);
    const roof = new T.Color("#c9bfb3").multiplyScalar(0.9 + rand() * 0.2);
    const rings = block.rings.filter((r) => r.length >= 3);
    const pts = rings.flat(),
      contours = rings.map((r) => r.map(([a, b]) => new T.Vector2(a, b)));
    const triangles = T.ShapeUtils.triangulateShape(
      contours[0],
      contours.slice(1),
    );
    for (const tri of triangles)
      for (let i = 2; i >= 0; i--) {
        const [u, v] = pts[tri[i]];
        solid.point([u, top, v], 0, 0, roof);
      }
    for (const r of rings)
      for (let i = 0; i < r.length; i++) {
        const [a, b] = r[i],
          [u, v] = r[(i + 1) % r.length],
          len = Math.hypot(u - a, v - b);
        if (len < 0.1) continue;
        const face = (
          mesh: ReturnType<typeof batch>,
          l: number,
          t: number,
          col: T.Color,
        ) =>
          mesh.face(
            [a, l, b],
            [a, t, b],
            [u, t, v],
            [u, l, v],
            col,
            Math.max(0.5, Math.round(len / 3.4) * 0.5),
            Math.max(1, Math.round((t - l) / 3.3)),
          );
        if (close && len >= 2.6 && h > 3) face(walls, bt, top, tone);
        else face(solid, bt, top, tone);
        if (close) {
          face(solid, top, top + 0.42, tone);
          for (let j = 0; j <= len; j += 2.5) {
            const key = cell(a + ((u - a) * j) / len, b + ((v - b) * j) / len);
            clear.add(key);
            nearby.set(key, Math.max(top + 0.5, nearby.get(key) ?? -Infinity));
          }
        }
      }
    if (!close) continue;
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1]);
    for (let i = Math.min(...xs); i <= Math.max(...xs) + 3; i += 4)
      for (let j = Math.min(...zs); j <= Math.max(...zs) + 3; j += 4) {
        clear.add(cell(i, j));
        nearby.set(
          cell(i, j),
          Math.max(top + 2, nearby.get(cell(i, j)) ?? -Infinity),
        );
      }
  }
  const facades = models.map(({ walls, solid }) => {
    const fronts = walls.draw(scene, facade(rand)),
      windows = fronts?.material.map;
    if (fronts)
      fronts.material.addEventListener("dispose", () => windows?.dispose());
    return { fronts, windows, shell: solid.draw(scene) };
  });
  const vegetation: T.InstancedMesh[] = [];
  function instances(
    shape: T.BufferGeometry,
    items: number[][],
    palette: string[],
    cast = true,
    map?: T.Texture,
  ) {
    if (!items.length) return;
    const mesh = new T.InstancedMesh(
        shape,
        map
          ? new T.MeshLambertMaterial({
              map,
              alphaTest: 0.45,
              side: T.DoubleSide,
              emissive: 0x0a0d06,
            })
          : new T.MeshLambertMaterial(),
        items.length,
      ),
      dummy = new T.Object3D();
    items.forEach(([x, y, z, a, b, c, angle = 0, tilt = 0], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(a, b, c);
      dummy.rotation.set(tilt, angle, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(
        i,
        new T.Color(palette[Math.floor(rand() * palette.length)]),
      );
    });
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    scene.add(mesh);
    vegetation.push(mesh);
  }
  const leaves: number[][] = [],
    trunks: number[][] = [];
  for (let i = 0; i < (small ? 13000 : 21000); i++) {
    const x = (rand() - 0.5) * 1100,
      z = (rand() - 0.5) * 1100,
      key = cell(x, z);
    if (clear.has(key)) continue;
    const ix = Math.floor(2048 * (0.5 + x / span)),
      iz = Math.floor(2048 * (0.5 + z / span)),
      off = (ix + iz * 2048) * 4;
    const [red, green, blue] = [
      px.data[off],
      px.data[off + 1],
      px.data[off + 2],
    ];
    const a = ((iz >> 1) * 1024 + (ix >> 1)) * 4,
      forest = areas[a],
      orchard = areas[a + 1];
    if (areas[a + 2] > 30 || green < 25 || green > 173) continue;
    if (
      !forest &&
      !orchard &&
      (blue >= green || red > green + 12 || rand() > 0.32)
    )
      continue;
    if (orchard && orchard < 120 && rand() > 0.1) continue;
    if (orchard >= 120 && rand() > 0.58) continue;
    clear.add(key);
    const y = ground(x, z),
      r = 1.1 + rand() * 1.7,
      tall = rand() < 0.1;
    trunks.push([x, y + 1, z, 0.25, 3, 0.25]);
    leaves.push([
      x,
      y + 2 + r * 0.45,
      z,
      tall ? 1 : r,
      tall ? r * 2 : r * 0.9,
      tall ? 1 : r,
      rand() * 3,
    ]);
  }
  instances(new T.BoxGeometry(), trunks, ["#534836"]);
  if (leaves.length) {
    const { shape, map } = canopy(rand);
    instances(
      shape,
      leaves,
      ["#798150", "#52643b", "#758050", "#4b5940", "#7f8d60"],
      true,
      map,
    );
  }
  for (const line of sampled)
    for (let i = 0; i < line.length - 11; i += 6) {
      const chunk = line.slice(i, i + 80);
      let value = 0;
      for (const [a, b] of chunk) {
        const d = Math.hypot(a, b);
        value += Math.max(-5, 1 - d / 240);
        if (d < 310)
          for (const r of [-18, 0, 18])
            for (const j of [-18, 0, 18])
              if (nearby.has(cell(a + r, b + j))) value += 0.19;
      }
      const [u, v] = chunk[0],
        [a, b] = chunk[chunk.length - 1];
      value +=
        Math.hypot(u - a, v - b) / 6 -
        Math.hypot(a, b) * 0.08 -
        Math.hypot(...chunk[Math.floor(chunk.length * 0.5)]) * 0.22;
      if (
        Math.hypot(u - a, v - b) > 45 &&
        Math.hypot(a, b) < 310 &&
        chunk.every(([x, z]) => Math.hypot(x, z) < 370)
      ) {
        choices.push({ path: chunk, score: value });
      }
    }
  // Separate roads so that the walk selector offers distinct parts of the village.
  const routes: XY[][] = [];
  for (const item of choices.sort((a, b) => b.score - a.score)) {
    const mid = item.path[Math.floor(item.path.length / 2)];
    if (
      routes.some((path) =>
        path.some(([x, z]) => Math.hypot(mid[0] - x, mid[1] - z) < 48),
      )
    )
      continue;
    routes.push(item.path);
    if (routes.length === 5) break;
  }
  const best = routes[0] || [
    [-160, 180],
    [-75, 110],
    [0, 30],
    [40, -50],
  ];
  const curve = (points: XY[]) =>
    new T.CatmullRomCurve3(points.map(([x, z]) => new V(x, ground(x, z), z)));
  const fly = curve(best.filter((_, i) => i % 2 === 0));
  const paths = routes.map(curve);
  const distances = paths.map((path) => path.getLength());
  const safe = (x: number, z: number) => {
    let y = ground(x, z) + 10;
    for (let a = -5; a <= 5; a += 5)
      for (let b = -5; b <= 5; b += 5)
        y = Math.max(y, (nearby.get(cell(x + a, z + b)) ?? -Infinity) + 4);
    return y;
  };
  const track = Array.from({ length: 121 }, (_, i) => {
    const p = fly.getPointAt(i / 120);
    p.y = safe(p.x, p.z);
    return p;
  });
  const path = new T.CatmullRomCurve3(
    track.map((p, i) => {
      const q = p.clone();
      for (let j = Math.max(0, i - 10); j <= Math.min(120, i + 10); j++)
        q.y = Math.max(q.y, track[j].y - Math.pow((i - j) * 0.28, 2));
      return q;
    }),
  );
  const origin = new V(0, safe(0, 0) - 3, 0);

  const walk = (
    cam: T.PerspectiveCamera,
    t: number,
    yaw: number,
    pitch: number,
    index: number,
  ) => {
    const route = paths[index];
    const p = route.getPointAt(t),
      ahead = route.getPointAt(Math.min(1, t + 0.02)),
      behind = route.getPointAt(Math.max(0, t - 0.02));
    const dir = ahead.sub(behind);
    const bob = 0.028 * Math.sin(t * distances[index] * 7);
    cam.position.set(p.x, ground(p.x, p.z) + 1.72 + bob, p.z);
    cam.rotation.order = "YXZ";
    cam.rotation.set(
      Math.max(
        -0.95,
        Math.min(
          0.95,
          pitch + Math.atan2(dir.y, Math.hypot(dir.x, dir.z)) * 0.55,
        ),
      ),
      Math.atan2(-dir.x, -dir.z) + yaw,
      0,
    );
    sky.position.copy(cam.position);
  };
  function pose(cam: T.PerspectiveCamera, t: number) {
    const f = Math.min(0.999, t / 0.74),
      u = f * 120;
    const eye = path.getPoint(u / 120),
      ahead = path.getPoint(Math.min(1, f + 0.145)),
      dir = ahead.clone().sub(eye).setY(0).normalize();
    const approach = 1 - smooth(t / 0.29),
      lift = smooth((t - 0.45) / 0.28);
    eye.addScaledVector(dir, -approach * 82);
    eye.y += approach * 110 + lift * 85;
    eye.y = Math.max(eye.y, safe(eye.x, eye.z));
    const aim = eye.clone().addScaledVector(dir, 45 + approach * 90);
    aim.y = ground(aim.x, aim.z) + 7;
    aim.lerp(origin, smooth((t - 0.46) / 0.24));
    const angle = Math.atan2(eye.x, eye.z) + (t - 0.73) * 4.7;
    const circle = new V(
      Math.sin(angle) * 145,
      origin.y + 94,
      Math.cos(angle) * 145,
    );
    eye.lerp(circle, smooth((t - 0.65) / 0.14));
    eye.y = Math.max(eye.y, safe(eye.x, eye.z));
    cam.position.copy(eye);
    cam.lookAt(aim);
    sky.position.copy(eye);
  }
  function details(show: boolean, includeInferred: boolean) {
    for (const mesh of vegetation) mesh.visible = show;
    facades.forEach(({ fronts, windows, shell }, i) => {
      const visible = i === 0 || includeInferred;
      if (shell) shell.visible = visible;
      if (fronts) {
        fronts.visible = visible;
        fronts.material.map = show && windows ? windows : null;
        fronts.material.needsUpdate = true;
      }
    });
  }
  return { pose, walk, distances, details };
}
