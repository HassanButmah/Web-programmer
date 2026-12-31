import * as THREE from "three";

type Calibration = {
  w: number;
  h: number;
  focal: number;
  ridge: number[];
  backPlane: number[];
  transfer: number[];
};
const root = "/battir/";
async function read(file: string, signal: AbortSignal) {
  const r = await fetch(root + file, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
  if (!r.ok) throw new Error("Battir model not available");
  return r;
}
const vertex = `varying vec2 coord;
void main(){
  coord=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}`;
const fragment = `varying vec2 coord;
uniform sampler2D slope,other,profile;
uniform mat3 transfer;
uniform bool background;
void main(){
  float horizon=texture2D(profile,vec2((coord.x*576.+.5)/576.,.5)).r;
  if(!background && coord.y<horizon-.004)discard;
  vec3 color=texture2D(slope,coord).rgb;
  if(background && (coord.y>horizon-.002 || coord.x<0. || coord.x>1.)){
    vec3 uv2=transfer*vec3(coord,1.);
    vec2 sampleAt=uv2.xy/uv2.z;
    color=texture2D(other,sampleAt).rgb;
    if(coord.y<.23 && coord.x>.728 && coord.x<.758){
       color=mix(texture2D(slope,vec2(.72,coord.y)).rgb,texture2D(slope,vec2(.76,coord.y)).rgb,smoothstep(.722,.758,coord.x));
    }
  }
  gl_FragColor=vec4(color,background?1.:smoothstep(horizon-.003,horizon+.003,coord.y));
  #include <colorspace_fragment>
}`;

function surface(c: Calibration, depth: Uint16Array, far: boolean) {
  const { w, h, focal } = c;
  const nx = far ? 36 : w - 1,
    ny = far ? 20 : h - 1;
  const geometry = new THREE.PlaneGeometry(1, 1, nx, ny);
  const xyz = geometry.attributes.position,
    uv = geometry.attributes.uv;
  // Back-project an observed surface into the reference camera. Y points down in the photos.
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const index = j * (nx + 1) + i;
      const u = far ? (i / nx) * 1.5 - 0.25 : i / nx;
      const v = far ? (j / ny) * 1.45 - 0.3 : j / ny;
      const [a, b, d] = c.backPlane;
      const inv = far
        ? a * u + b * v + d
        : 0.72 + (0.46 * depth[index]) / 65535;
      xyz.setXYZ(
        index,
        (u - 0.5) / focal / inv,
        ((0.5 - v) * 0.5625) / focal / inv,
        -1 / inv,
      );
      uv.setXY(index, u, v);
    }
  return geometry;
}
function tex(image: ImageBitmap) {
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
export async function loadHillside(
  container: HTMLDivElement,
  signal: AbortSignal,
) {
  const [c, model, main, far, matches] = await Promise.all([
    read("calibration.json", signal).then(
      (r) => r.json() as Promise<Calibration>,
    ),
    read("hillside.bin", signal).then((r) => r.arrayBuffer()),
    read("slope.webp", signal).then((r) => r.blob()),
    read("ridge.webp", signal).then((r) => r.blob()),
    read("points.bin", signal)
      .then((r) => r.arrayBuffer())
      .catch(() => null),
  ]);
  signal.throwIfAborted();
  if (model.byteLength !== c.w * c.h * 2) throw new Error("Incomplete surface");
  const depth = new Uint16Array(model);
  const [a, b] = await Promise.all([
    createImageBitmap(main),
    createImageBitmap(far),
  ]);
  if (signal.aborted) {
    a.close();
    b.close();
    signal.throwIfAborted();
  }
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb4c7d4);
  const lens = new THREE.PerspectiveCamera(4, 1, 0.02, 5);
  const slope = tex(a),
    other = tex(b);
  // Keep a crisp silhouette where the minaret and the far ridge have very different depths.
  const line = new THREE.DataTexture(
    Uint8Array.from(c.ridge, (n) => Math.round(n * 255)),
    c.ridge.length,
    1,
    THREE.RedFormat,
  );
  line.minFilter = THREE.LinearFilter;
  line.magFilter = THREE.LinearFilter;
  line.needsUpdate = true;
  const transfer = new THREE.Matrix3().fromArray(c.transfer).transpose();
  for (const background of [true, false]) {
    const geometry = surface(c, depth, background);
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: !background,
      side: THREE.FrontSide,
      uniforms: {
        slope: { value: slope },
        other: { value: other },
        transfer: { value: transfer },
        profile: { value: line },
        background: { value: background },
      },
    });
    scene.add(new THREE.Mesh(geometry, material));
  }

  // The confidence-gated stereo samples are distinct from the interpolated surface used for the flyover.
  const points = new THREE.Scene();
  points.background = new THREE.Color(0x071816);
  let cloud:
    THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined;
  const canInspect = matches?.byteLength === 1152 * 648;
  function makePoints(buffer: ArrayBuffer) {
    const depth = new Uint8Array(buffer);
    const size = depth.reduce((n, d) => n + Number(d !== 0), 0);
    const p = new Float32Array(size * 3),
      texcoord = new Float32Array(size * 2);
    for (let i = 0, k = 0; i < depth.length; i++) {
      if (!depth[i]) continue;
      const u = (i % 1152) / 1152,
        v = Math.floor(i / 1152) / 648;
      const z = 1 / (0.72 + ((depth[i] - 1) * 0.46) / 254);
      p[k * 3] = ((u - 0.5) * z) / c.focal;
      p[k * 3 + 1] = ((0.5 - v) * 0.5625 * z) / c.focal;
      p[k * 3 + 2] = -z;
      texcoord[k * 2] = u;
      texcoord[k * 2 + 1] = v;
      k++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(texcoord, 2));
    const mat = new THREE.ShaderMaterial({
      uniforms: { photo: { value: slope }, size: { value: 1.8 } },
      vertexShader:
        "varying vec3 c;uniform sampler2D photo;uniform float size;void main(){c=texture2D(photo,uv).rgb;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(size*.32/(-mv.z),1.,3.5);}",
      fragmentShader:
        "varying vec3 c;void main(){if(distance(gl_PointCoord,vec2(.5))>.5)discard;gl_FragColor=vec4(c*1.2,1.);\n#include <colorspace_fragment>\n}",
    });
    const obj = new THREE.Points(geo, mat);
    points.add(obj);
    return obj;
  }
  container.appendChild(renderer.domElement);
  function resize() {
    const w = Math.max(1, container.clientWidth),
      h = Math.max(1, container.clientHeight);
    lens.aspect = w / h;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3000000 / (w * h))),
    );
    renderer.setSize(w, h);
  }
  resize();

  // Conservative bounds: the available baseline covers a single side of the village.
  function render(t: number, dragX: number, dragY: number, inspect: boolean) {
    const u = t * t * (3 - 2 * t);
    if (inspect && canInspect && matches) {
      cloud ??= makePoints(matches);
      const radius = 0.32,
        angle = 0.42 * Math.sin(2 * Math.PI * u) + dragX * 0.66;
      const tilt = 0.085 + 0.13 * Math.sin(Math.PI * u) + dragY * 0.28;
      lens.position.set(
        radius * Math.sin(angle) * Math.cos(tilt),
        -0.013 + radius * Math.sin(tilt),
        -0.985 + radius * Math.cos(tilt) * Math.cos(angle),
      );
      lens.lookAt(0, -0.013, -0.985);
      lens.fov = THREE.MathUtils.radToDeg(
        2 * Math.atan(Math.max(0.123, 0.209 / lens.aspect) / 0.64),
      );
      lens.updateProjectionMatrix();
      cloud.material.uniforms.size.value = Math.max(
        1.25,
        Math.min(2.6, renderer.domElement.width / 750),
      );
      renderer.render(points, lens);
      return;
    }
    const approach = Math.sin(Math.PI * u);
    const eyeX = 0.0001 + 0.003 * u + 0.0042 * approach + dragX * 0.001;
    const eyeY = 0.0006 + 0.0028 * approach + 0.0014 * u + dragY * 0.0005;
    const eyeZ = 0.002 + 0.046 * approach + 0.009 * u;
    const wide = lens.aspect >= 1.12;
    const aspect = (lens.aspect * 9) / 16;
    const zoom = wide ? 0.898 - 0.332 * approach : 0.9 - 0.18 * approach;
    const height = zoom / Math.max(1, aspect);
    const width = height * aspect;
    const hw = width * 0.505,
      hh = height * 0.505;
    const limitX = 0.482 - hw,
      limitY = 0.48 - hh;
    const cx =
      0.5 +
      limitX * Math.tanh((u - 0.446) * (wide ? 4.7 : 1.46) + dragX * 1.25);
    const cy =
      0.5 +
      limitY * Math.tanh(0.7 * Math.cos(Math.PI * u) - 0.37 + dragY * 1.4);
    lens.position.set(eyeX, -eyeY, -eyeZ);
    lens.fov = THREE.MathUtils.radToDeg(
      2 * Math.atan((height * 0.5625) / (2 * c.focal * (1 - eyeZ))),
    );
    lens.updateProjectionMatrix();
    lens.lookAt((cx - 0.5) / c.focal, ((0.5 - cy) * 0.5625) / c.focal, -1);
    renderer.render(scene, lens);
  }
  function dispose() {
    for (const node of scene.children)
      if (node instanceof THREE.Mesh) {
        node.material.dispose();
        node.geometry.dispose();
      }
    cloud?.geometry.dispose();
    cloud?.material.dispose();
    for (const map of [slope, other, line]) map.dispose();
    a.close();
    b.close();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  }
  return { render, resize, dispose, canInspect, canvas: renderer.domElement };
}
