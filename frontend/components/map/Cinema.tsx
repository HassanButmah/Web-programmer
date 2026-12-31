"use client";
import { useState, useRef, useEffect } from "react";
import Battir from "./Battir";
import * as T from "three";
import Photographs from "./Photographs";
import { landscape } from "./world";
import { renderTown } from "./streets";
import type { Point } from "./Flight";

type TourProps = {
  point: Point;
  places: Point[];
  exit: () => void;
  choose: (p: Point) => void;
};
export default function Cinema(props: TourProps) {
  const [scan, setScan] = useState(props.point.osm === "p243");
  const [street, setStreet] = useState(true);
  if (scan)
    return (
      <Battir
        key={street ? "street" : "hill"}
        street={street}
        switchView={() => setStreet(!street)}
        mapTour={() => setScan(false)}
        exit={props.exit}
      />
    );
  return (
    <MapCinema
      {...props}
      scan={props.point.osm === "p243" ? () => setScan(true) : undefined}
    />
  );
}
function MapCinema({
  scan,
  point,
  places,
  exit,
  choose,
}: {
  scan?: () => void;
  point: Point;
  places: Point[];
  exit: () => void;
  choose: (p: Point) => void;
}) {
  const box = useRef<HTMLDivElement>(null),
    slider = useRef<HTMLInputElement>(null),
    marker = useRef<HTMLDivElement>(null);
  const pause = useRef(false),
    time = useRef(0);
  const [paused, setPaused] = useState(false),
    [loading, setLoading] = useState(true),
    [problem, setProblem] = useState(""),
    [notice, setNotice] = useState(""),
    [show, setShow] = useState(false),
    [retry, setRetry] = useState(0);
  const [includeEstimates, setIncludeEstimates] = useState(true);
  const [sources, setSources] = useState({ drawn: 0, inferred: 0 });
  const [photos, setPhotos] = useState(false),
    [walking, setWalking] = useState(false),
    [count, setCount] = useState(0),
    [route, setRoute] = useState(0),
    [decor, setDecor] = useState(true);
  const lens = useRef({
    walking: false,
    route: 0,
    details: true,
    estimates: true,
    yaw: 0,
    pitch: 0,
    move: 0,
    x: 0,
    y: 0,
    update: 0,
  });
  function setWalk(on: boolean, position: number) {
    if (
      position > 0 &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      box.current?.animate([{ opacity: 0.24 }, { opacity: 1 }], {
        duration: 380,
        easing: "ease-out",
      });
    }
    Object.assign(lens.current, { walking: on, move: 0, yaw: 0, pitch: 0 });
    lens.current.update++;
    time.current = position;
    setWalking(on);
    setShow(false);
  }
  function reveal() {
    lens.current.move = 0;
    pause.current = true;
    setPaused(true);
    setShow(false);
    setPhotos(true);
  }
  const name = point.ar || point.en;
  function play() {
    if (time.current >= 1) {
      time.current = 0;
      pause.current = true;
    }
    pause.current = !pause.current;
    setPaused(pause.current);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (photos) setPhotos(false);
        else if (show) setShow(false);
        else exit();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [exit, photos, show]);
  useEffect(() => {
    const controller = new AbortController(),
      { signal } = controller;
    const container = box.current!;
    let renderer: T.WebGLRenderer | undefined,
      frame = 0;
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(61, 1, 0.4, 2200);
    const resize = () => {
      const w = container.clientWidth,
        h = container.clientHeight;
      if (!w || !h) return;
      cam.aspect = w / h;
      cam.fov = w < h ? 75 : 61;
      cam.updateProjectionMatrix();
      renderer?.setPixelRatio(
        Math.min(1.65, window.devicePixelRatio, Math.sqrt(1900000 / (w * h))),
      );
      renderer?.setSize(w, h);
      renderer?.render(scene, cam);
    };
    const observer = new ResizeObserver(resize);
    setProblem("");
    setLoading(true);
    setNotice("");
    setWalk(false, 0);
    lens.current.route = 0;
    setRoute(0);
    pause.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPaused(pause.current);
    async function init() {
      const world = await landscape(point, signal);
      if (signal.aborted) return;
      const small = container.clientWidth < 800;
      renderer = new T.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.shadowMap.type = T.PCFShadowMap;
      container.appendChild(renderer.domElement);
      renderer.domElement.addEventListener(
        "webglcontextlost",
        () => {
          if (!signal.aborted) {
            cancelAnimationFrame(frame);
            setLoading(false);
            setProblem(
              "توقّف العرض ثلاثي الأبعاد. أعد المحاولة أو افتح الصور الحقيقية.",
            );
          }
        },
        { signal },
      );
      const { pose, walk, distances, details } = renderTown(
        scene,
        world,
        small,
      );
      const inferred = world.blocks.filter((b) => b.inferred).length;
      setSources({ drawn: world.blocks.length - inferred, inferred });
      setCount(distances.length);
      const v = lens.current;
      function keys(e: KeyboardEvent) {
        if (
          !v.walking ||
          document.querySelector(".photoDialog[open]") ||
          e.target instanceof HTMLInputElement ||
          e.altKey ||
          e.ctrlKey ||
          e.metaKey
        )
          return;
        if (["KeyW", "KeyS", "ArrowUp", "ArrowDown"].includes(e.code)) {
          e.preventDefault();
          v.move =
            e.type === "keyup"
              ? 0
              : e.code === "KeyW" || e.code === "ArrowUp"
                ? 1
                : -1;
        }
        if (
          e.type === "keydown" &&
          ["ArrowLeft", "ArrowRight"].includes(e.code)
        ) {
          v.yaw += e.code === "ArrowLeft" ? 0.09 : -0.09;
          v.update++;
        }
      }
      const clear = () => {
        v.move = 0;
      };
      window.addEventListener("keydown", keys, { signal });
      window.addEventListener("keyup", keys, { signal });
      window.addEventListener("blur", clear, { signal });
      container.onpointerdown = (e) => {
        if (v.walking) {
          container.setPointerCapture(e.pointerId);
          v.x = e.clientX;
          v.y = e.clientY;
        }
      };
      container.onpointermove = (e) => {
        if (v.walking && container.hasPointerCapture(e.pointerId)) {
          v.yaw += (e.clientX - v.x) * 0.006;
          v.pitch = Math.max(
            -0.85,
            Math.min(0.85, v.pitch + (e.clientY - v.y) * 0.005),
          );
          v.x = e.clientX;
          v.y = e.clientY;
          v.update++;
        }
      };
      observer.observe(container);
      if (document.querySelector(".photoDialog[open]")) {
        pause.current = true;
        setPaused(true);
      }
      pose(cam, 0);
      resize();
      setLoading(false);
      setNotice(
        [
          world.partial ? "بيانات الخريطة جزئية" : "",
          world.flat ? "التضاريس غير متاحة" : "",
          !world.imagery ? "تغطية الصور جزئية" : "",
          !world.blocks.length ? "لا توجد مبانٍ مرسومة هنا" : "",
          !distances.length ? "لا يتوفّر مسار مشي هنا" : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
      let last = performance.now(),
        previous = -1,
        revision = -1,
        showExtra = true,
        decorated = true;
      const tick = (now: number) => {
        if (!renderer || signal.aborted) return;
        const dt = Math.max(0, Math.min(0.11, (now - last) / 1000));
        last = now;
        const distance = distances[v.route] || 1;
        if (!document.hidden) {
          if (v.walking && v.move) {
            time.current = Math.max(
              0,
              Math.min(1, time.current + (dt * v.move * 3) / distance),
            );
          } else if (!pause.current)
            time.current = Math.min(
              1,
              time.current + dt / (v.walking ? distance / 1.65 : 27),
            );
        }
        if (previous !== time.current || revision !== v.update) {
          revision = v.update;
          const t = (previous = time.current);
          if (v.details !== decorated || v.estimates !== showExtra) {
            decorated = v.details;
            showExtra = v.estimates;
            details(decorated, showExtra);
            renderer.shadowMap.needsUpdate = true;
          }
          if (v.walking) walk(cam, t, v.yaw, v.pitch, v.route);
          else pose(cam, t);
          renderer.render(scene, cam);
          if (slider.current) slider.current.value = String(t * 1000);
          if (marker.current) {
            const pos = new T.Vector3(0, world.ground(0, 0) + 16, 0).project(
              cam,
            );
            marker.current.style.opacity =
              !v.walking && t > 0.67 && pos.z < 1 ? "1" : "0";
            marker.current.style.left = (pos.x * 0.5 + 0.5) * 100 + "%";
            marker.current.style.top = (0.5 - pos.y * 0.5) * 100 + "%";
          }
          if (t === 1) {
            pause.current = true;
            setPaused(true);
          }
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    init().catch(() => {
      if (!signal.aborted) {
        setLoading(false);
        setProblem("تعذّر عرض المشهد. تحقّق من الاتصال ودعم WebGL في المتصفّح.");
      }
    });
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      observer.disconnect();
      container.onpointerdown = null;
      container.onpointermove = null;
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
          if (o instanceof T.InstancedMesh) o.dispose();
        }
        if (o instanceof T.DirectionalLight) o.shadow.dispose();
      });
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement.remove();
      }
    };
  }, [point, retry]);
  return (
    <section
      className={walking ? "cinema walking" : "cinema"}
      dir="rtl"
      aria-label="رحلة ثلاثية الأبعاد"
    >
      <div className="movie" ref={box} />
      <div className="locator" ref={marker}>
        {name}
      </div>
      <header>
        <div>
          <small>BaladVerse　/　{point.region}</small>
          <h1>{name}</h1>
        </div>
        <div className="lensTools">
          {scan && (
            <button className="backToScan" onClick={scan}>
              جولة بتير
            </button>
          )}
          <button onClick={reveal}>صور حقيقية</button>
          <button onClick={exit} aria-label="العودة للخريطة">
            ✕　الخريطة
          </button>
        </div>
      </header>
      {loading && (
        <div role="status" className="wait3">
          <strong>{name}</strong>
          <span />
          جارٍ بناء المشهد من بيانات الخريطة…
        </div>
      )}
      {problem && (
        <div className="wait3" role="alert">
          {problem}
          <button onClick={() => setRetry((r) => r + 1)}>إعادة المحاولة</button>
        </div>
      )}
      {!loading && !problem && (
        <footer>
          {walking && (
            <div className="stride">
              <button
                aria-label="رجوع على المسار"
                onClick={() =>
                  (time.current = Math.max(0, time.current - 0.025))
                }
              >
                −
              </button>
              <span>اسحب للنظر حولك</span>
              {count > 1 && (
                <button
                  className="changeRoad"
                  onClick={() => {
                    const next = (route + 1) % count;
                    lens.current.route = next;
                    setRoute(next);
                    setWalk(true, 0.08);
                  }}
                >
                  بدّل المسار {route + 1}/{count}
                </button>
              )}
              <button
                aria-label="تقدّم على المسار"
                onClick={() =>
                  (time.current = Math.min(1, time.current + 0.025))
                }
              >
                ＋
              </button>
            </div>
          )}
          <div className="movieButtons">
            <button onClick={play}>{paused ? "▶　تشغيل" : "Ⅱ　إيقاف"}</button>
            {count > 0 && (
              <button
                className="walkMode"
                aria-pressed={walking}
                onClick={() => setWalk(!walking, walking ? 0.34 : 0.48)}
              >
                {walking ? "طيران" : "مشي"}
              </button>
            )}
            <button onClick={() => setWalk(false, 0.78)}>من الأعلى</button>
            {places.length > 0 && (
              <button onClick={() => setShow(!show)} aria-expanded={show}>
                الأماكن　{show ? "−" : "＋"}
              </button>
            )}
          </div>
          {show && (
            <div className="morePlaces">
              {places.map((p) => (
                <button
                  key={p.osm}
                  onClick={() => {
                    setShow(false);
                    choose(p);
                  }}
                >
                  {p.ar || p.en}
                </button>
              ))}
            </div>
          )}
          <input
            dir="ltr"
            aria-label="توقيت الرحلة"
            type="range"
            ref={slider}
            min="0"
            max="1000"
            defaultValue="0"
            onInput={(e) => (time.current = +e.currentTarget.value / 1000)}
          />
          <div className="foot3">
            <span>
              محاكاة ·{" "}
              {decor
                ? "المباني والأشجار تقريبية"
                : "حدود المباني وارتفاعاتها تقريبية"}
              {notice && " · " + notice}
            </span>
            <details>
              <summary>المشهد ومصادره</summary>
              <div dir="ltr">
                <p dir="rtl">
                  حدود المباني المتاحة من الخريطة ({sources.drawn})
                  {sources.inferred > 0 && (
                    <> ومن تقديرات آلية لصور جوية ({sources.inferred})</>
                  )}
                  . المسارات حسب بيانات الطرق المتاحة. صور الأرض من ٢٠١٦ و٢٠١٧،
                  وقد تختلف عن واقع اليوم.
                </p>
                <label dir="rtl">
                  <input
                    type="checkbox"
                    checked={decor}
                    onChange={(e) => {
                      lens.current.details = e.target.checked;
                      lens.current.update++;
                      setDecor(e.target.checked);
                    }}
                  />
                  إظهار الواجهات والأشجار التقديرية
                </label>
                {sources.inferred > 0 && (
                  <label dir="rtl">
                    <input
                      type="checkbox"
                      checked={includeEstimates}
                      onChange={(e) => {
                        lens.current.estimates = e.target.checked;
                        lens.current.update++;
                        setIncludeEstimates(e.target.checked);
                      }}
                    />
                    إظهار المباني المستخرجة آليًا من الصور
                  </label>
                )}
                <a href="https://openfreemap.org/">OpenFreeMap</a> ·{" "}
                <a href="https://openmaptiles.org/">© OpenMapTiles</a> ·{" "}
                <a href="https://www.openstreetmap.org/copyright">
                  © OpenStreetMap contributors
                </a>
                <br />
                <a href="https://docs.overturemaps.org/attribution/">
                  Overture Maps Foundation · Microsoft ML Buildings
                </a>{" "}
                ·{" "}
                <a href="https://opendatacommons.org/licenses/odbl/1-0/">
                  ODbL
                </a>
                <br />
                <a href="https://registry.opendata.aws/terrain-tiles/">
                  Terrain Tiles – Mapzen / AWS
                </a>
                <br />
                <a href="https://s2maps.eu">Sentinel-2 cloudless</a> by EOX IT
                Services GmbH (Contains modified Copernicus Sentinel data 2016
                &amp; 2017) · Ground imagery resampled and shaded ·{" "}
                <a href="https://creativecommons.org/licenses/by/4.0/">
                  CC BY 4.0
                </a>
              </div>
            </details>
          </div>
        </footer>
      )}
      {photos && <Photographs point={point} close={() => setPhotos(false)} />}
    </section>
  );
}
