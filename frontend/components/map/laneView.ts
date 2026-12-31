import * as T from "three";
import { homes } from "./laneHomes";
import { terrain } from "./laneTerrain";
import { flight, type Block } from "./laneRoute";
import type { Maps } from "./laneGeometry";

function daylight(scene: T.Scene, maps: Maps, small: boolean) {
  scene.fog = new T.FogExp2(0xe3e4dc, 0.0024);
  scene.add(new T.HemisphereLight(0xcbe5ff, 0xe1c4a1, 1.53));
  const sun = new T.DirectionalLight(0xffeac8, 2.95);
  sun.target.position.set(423, 0, -276);
  sun.position.set(525, 127, -102);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -201,
    right: 201,
    top: 169,
    bottom: -169,
    near: 0.5,
    far: 520,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
  sun.shadow.bias = -0.00014;
  sun.shadow.normalBias = 0.067;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  const sky = new T.Mesh(
    new T.SphereGeometry(1990, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        ridge: { value: maps["18"] },
        sunDirection: {
          value: sun.position.clone().sub(sun.target.position).normalize(),
        },
      },
      vertexShader: `varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray;
    uniform vec3 sunDirection;
    uniform sampler2D ridge;
    void main(){
    vec3 d=normalize(ray);
    float h=max(0.,d.y);
    float glow=max(0.,dot(d,sunDirection));
    vec3 light=mix(vec3(.78,.806,.79),vec3(.115,.409,.764),1.-exp(-4.5*h));
    float az=atan(d.z,d.x);
    vec2 uv=vec2(az*.955,.64+d.y*1.44);
    vec3 valley=texture2D(ridge,uv).rgb;
    light=mix(light,mix(light,valley,.19),smoothstep(-.06,.014,d.y)*(1.-smoothstep(.083,.154,d.y)));
    light+=vec3(1.,.78,.44)*(.37*pow(glow,14.)+1.2*pow(glow,380.));
    gl_FragColor=vec4(light,1.);
    #include <colorspace_fragment>
    }`,
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);
  return { sky, sun };
}
export async function loadStreet(div: HTMLElement, signal: AbortSignal) {
  const maps: Maps = {};
  const read = async (name: string) => {
    const res = await fetch("/battir/lane/" + name, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
    });
    if (!res.ok) throw Error("Missing street data");
    return res;
  };
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(62, 1, 0.12, 2300);
  const small = matchMedia("(max-width: 740px), (pointer:coarse)").matches;
  const textures = [
    "14",
    "11",
    "18",
    "masonry",
    "paving",
    "aerial_grass_rock",
    "grass_path_2",
  ];
  const renderer = new T.WebGLRenderer({
    antialias: !small,
    powerPreference: "high-performance",
    alpha: false,
  });
  let closed = false;
  function dispose() {
    if (closed) return;
    closed = true;
    scene.traverse((o) => {
      if (o instanceof T.DirectionalLight) o.shadow.dispose();
      if (o instanceof T.InstancedMesh) {
        o.dispose();
        o.material.map?.dispose();
      }
      if (o instanceof T.Mesh || o instanceof T.LineSegments) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    for (const tex of Object.values(maps)) {
      tex.dispose();
      (tex.image as ImageBitmap).close();
    }
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  }
  try {
    const [block] = await Promise.all([
      read("block.json").then((r) => r.json() as Promise<Block>),
      Promise.all(
        textures.map(async (name) => {
          const blob = await (await read(name + ".webp")).blob();
          const image = await createImageBitmap(blob, {
            imageOrientation: "flipY",
          });
          if (closed || signal.aborted) {
            image.close();
            throw Error("Cancelled");
          }
          const tex = (maps[name] = new T.Texture(image));
          tex.wrapS = tex.wrapT =
            name === "18" ? T.MirroredRepeatWrapping : T.RepeatWrapping;
          tex.anisotropy = small ? 2 : 6;
          if (name !== "14" && name !== "masonry")
            tex.colorSpace = T.SRGBColorSpace;
          tex.needsUpdate = true;
        }),
      ),
    ]);
    signal.throwIfAborted();
    const pose = flight(block);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const { sky } = daylight(scene, maps, small);
    // The wall material is a detail layer over locally chosen limestone colours.
    terrain(scene, block, maps, small);
    homes(scene, block, maps);
    let budget = small ? 970000 : 2150000;
    let previous = 0,
      elapsed = 0,
      frames = 0;
    function resize() {
      const width = Math.max(div.clientWidth, 1),
        height = Math.max(div.clientHeight, 1);
      renderer.setPixelRatio(
        Math.min(devicePixelRatio, Math.sqrt(budget / (width * height))),
      );
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.fov = camera.aspect < 0.88 ? 78 : 62;
      camera.updateProjectionMatrix();
    }
    function render(t: number, dragX: number, dragY: number) {
      // Drop pixel cost if several consecutive moving frames miss the frame budget.
      const now = performance.now();
      if (previous > 0 && now - previous < 150) {
        frames++;
        elapsed += now - previous;
        if (frames === 36) {
          if (elapsed > 1500 && budget > 520000) {
            budget = Math.max(
              520000,
              Math.min(
                budget,
                renderer.domElement.width * renderer.domElement.height,
              ) * 0.68,
            );
            resize();
          }
          frames = elapsed = 0;
        }
      }
      previous = now;
      const { x, y, z, pitch, angle, roll } = pose(t);
      camera.position.set(x, y, z);
      sky.position.copy(camera.position);
      camera.rotation.set(
        pitch + 0.67 * dragY,
        -Math.PI / 2 - angle - 1.54 * dragX,
        roll,
        "YXZ",
      );
      renderer.render(scene, camera);
    }
    resize();
    div.appendChild(renderer.domElement);
    return {
      canvas: renderer.domElement,
      render,
      resize,
      dispose,
      canInspect: false,
    };
  } catch (e) {
    dispose();
    throw e;
  }
}
