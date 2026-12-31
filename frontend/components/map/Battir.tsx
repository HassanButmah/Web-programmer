"use client";
import { useEffect, useRef, useState } from "react";
import { loadHillside } from "./battirView";
const duration = 22;
const photos = [
  "Battir8794",
  "Battir8780",
  "Batir8774",
  "Battir8781",
  "Battir8787",
];
function clock(t: number) {
  return "0:" + String(Math.floor(t)).padStart(2, "0");
}
export default function Battir({
  exit,
  mapTour,
}: {
  exit: () => void;
  mapTour: () => void;
}) {
  const area = useRef<HTMLDivElement>(null),
    track = useRef<HTMLInputElement>(null),
    timer = useRef<HTMLSpanElement>(null);
  const source = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<
    "loading" | "playing" | "paused" | "end" | "still"
  >("loading");
  const [inspect, setInspect] = useState(false),
    [available, setAvailable] = useState(false);
  const model = useRef({
    inspect: false,
    t: 0,
    play: false,
    x: 0,
    y: 0,
    revision: 0,
  });
  function toggle() {
    const s = model.current;
    if (s.t >= duration) s.t = 0;
    s.play = !s.play;
    setState(s.play ? "playing" : "paused");
  }
  function explain() {
    if (model.current.play) {
      model.current.play = false;
      setState("paused");
    }
    source.current?.showModal();
  }
  useEffect(() => {
    const controller = new AbortController(),
      { signal } = controller;
    const div = area.current!,
      s = model.current;
    let view: Awaited<ReturnType<typeof loadHillside>> | undefined,
      frame = 0,
      observer: ResizeObserver | undefined;
    let px = 0,
      py = 0,
      dx = 0,
      dy = 0;
    function still() {
      cancelAnimationFrame(frame);
      s.play = false;
      setState("still");
      observer?.disconnect();
      view?.dispose();
      view = undefined;
    }
    async function start() {
      view = await loadHillside(div, signal);
      if (signal.aborted) {
        view.dispose();
        return;
      }
      view.canvas.addEventListener(
        "webglcontextlost",
        () => {
          if (!signal.aborted) still();
        },
        { signal, once: true },
      );
      observer = new ResizeObserver(() => {
        view?.resize();
        s.revision++;
      });
      observer.observe(div);
      div.onpointerdown = (e) => {
        div.setPointerCapture(e.pointerId);
        px = e.clientX;
        py = e.clientY;
        dx = s.x;
        dy = s.y;
      };
      div.onpointermove = (e) => {
        if (!div.hasPointerCapture(e.pointerId)) return;
        s.x = Math.max(
          -1,
          Math.min(1, dx + ((px - e.clientX) * 2) / div.clientWidth),
        );
        s.y = Math.max(
          -1,
          Math.min(1, dy + ((py - e.clientY) * 2) / div.clientHeight),
        );
        s.revision++;
      };
      div.ondblclick = () => {
        s.x = s.y = 0;
        s.revision++;
      };
      setAvailable(view.canInspect);
      s.play =
        !matchMedia("(prefers-reduced-motion: reduce)").matches &&
        !source.current?.open;
      setState(s.play ? "playing" : "paused");
      let last = performance.now(),
        previous = -1,
        revision = -1;
      function animate(now: number) {
        if (!view || signal.aborted) return;
        if (s.play && !document.hidden)
          s.t = Math.min(
            duration,
            s.t + Math.max(0, Math.min(0.09, (now - last) / 1000)),
          );
        last = now;
        if (s.t !== previous || s.revision !== revision) {
          previous = s.t;
          revision = s.revision;
          view.render(s.t / duration, s.x, s.y, s.inspect);
          if (track.current) track.current.value = String(s.t);
          if (timer.current) timer.current.textContent = clock(s.t);
          if (s.t >= duration) {
            s.play = false;
            setState("end");
          }
        }
        frame = requestAnimationFrame(animate);
      }
      frame = requestAnimationFrame(animate);
    }
    start().catch(() => {
      if (!signal.aborted) still();
    });
    return () => {
      controller.abort();
      observer?.disconnect();
      cancelAnimationFrame(frame);
      div.onpointermove = null;
      div.onpointerdown = null;
      div.ondblclick = null;
      view?.dispose();
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (source.current?.open) return;
      if (e.key === "Escape") exit();
      if (
        e.code === "Space" &&
        !(e.target instanceof HTMLButtonElement) &&
        state !== "loading" &&
        state !== "still"
      ) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [exit, state]);
  return (
    <section
      className="battirScene"
      aria-label="جولة فوتوغرامترية في بتير"
      dir="rtl"
    >
      <div className="battirCanvas" ref={area} />
      <div className="battirHead">
        <div>
          <span dir="ltr">BALADVERSE　 /　 01</span>
          <h1>بتير</h1>
          <p>بيت لحم　·　٢٧ أيلول ٢٠١٨</p>
        </div>
        <div className="battirTools">
          <button onClick={exit} aria-label="العودة للخريطة">
            الخريطة　✕
          </button>
          {available && state !== "still" && (
            <button
              className="cloudMode"
              aria-pressed={inspect}
              onClick={() => {
                const s = model.current;
                s.inspect = !inspect;
                s.x = s.y = 0;
                s.revision++;
                setInspect(!inspect);
                if (s.t >= duration) toggle();
              }}
            >
              {inspect ? "عرض الصور" : "سحابة النقاط"}
            </button>
          )}
        </div>
      </div>
      <div className="battirDock">
        <div className="battirLine">
          <div className="battirLabel">
            <i />
            {state === "loading"
              ? "جارٍ تحميل المشهد…"
              : state === "still"
                ? "صورة ثابتة · تعذّر العرض ثلاثي الأبعاد"
                : inspect
                  ? "النقاط ثلاثية الأبعاد"
                  : "السفح من الجنوب الغربي"}
          </div>
          <button onClick={mapTour}>جولة الخريطة والمشي　←</button>
        </div>
        {state !== "still" && (
          <div className="battirTransport" dir="ltr">
            <button
              className="battirPlay"
              disabled={state === "loading"}
              onClick={toggle}
              aria-label={
                state === "end"
                  ? "إعادة الجولة"
                  : state === "playing"
                    ? "إيقاف مؤقت"
                    : "تشغيل"
              }
            >
              {state === "end" ? (
                "↻"
              ) : state === "playing" ? (
                <svg
                  width="16"
                  height="18"
                  viewBox="0 0 16 18"
                  fill="currentColor"
                >
                  <path d="M2 1h4v16H2zm8 0h4v16h-4z" />
                </svg>
              ) : (
                <svg
                  width="16"
                  height="18"
                  viewBox="0 0 16 18"
                  fill="currentColor"
                >
                  <path d="M2 1L16 9 2 17Z" />
                </svg>
              )}
            </button>
            <span ref={timer}>0:00</span>
            <input
              aria-label="وقت الجولة بالثواني"
              type="range"
              ref={track}
              defaultValue={0}
              min={0}
              max={duration}
              step={0.01}
              disabled={state === "loading"}
              onInput={(e) => {
                const s = model.current;
                s.t = Number(e.currentTarget.value);
                if (!s.play) setState("paused");
              }}
            />
            <span>{clock(duration)}</span>
          </div>
        )}
        <div className="battirByline">
          <button onClick={explain}>كيف بُني المشهد؟</button>
          <a
            href="/battir/CREDITS.txt"
            target="_blank"
            rel="noreferrer"
            dir="ltr"
          >
            <bdi>יעקב</bdi> · Wikimedia Commons · CC BY-SA 4.0
          </a>
        </div>
      </div>
      <dialog className="battirInfo" ref={source} aria-label="مصادر مشهد بتير">
        <button onClick={() => source.current?.close()} aria-label="إغلاق">
          ✕
        </button>
        <h2>بتير من خمس زوايا تصوير</h2>
        <p>
          التُقطت الصور في ٢٧ أيلول ٢٠١٨ من الجهة الجنوبية الغربية. قارنّا مواقع
          التفاصيل المشتركة بين الصور لحساب العمق النسبي وبناء سطح ثلاثي الأبعاد
          للسفح.
        </p>
        <p>
          حدّدنا حواف الأفق يدويًا وقدّرنا العمق في الفراغات. تظلّ الأجزاء المحجوبة
          وخلفيات المباني خارج مجال التصوير. قد تظهر تشوّهات قرب الحواف، وقد تغيّر
          المكان منذ التصوير.
        </p>
        <p>
          في عرض سحابة النقاط، تظهر أماكن القياس وتتّضح الفراغات بين النقاط عند
          الدوران. اسحب لتغيير زاوية النظر قليلًا، وانقر مرتين لإعادتها. للتنقّل
          على الطرق، اختَر جولة الخريطة والمشي.
        </p>
        <p>
          الصور الأصلية من تصوير <bdi>יעקב</bdi> على ويكيميديا كومنز. الصور
          والمشهد المشتق منها متاحان بموجب{" "}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY-SA 4.0
          </a>
          .
        </p>
        <div dir="ltr">
          {photos.map((p) => (
            <a
              href={"https://commons.wikimedia.org/wiki/File:" + p + ".JPG"}
              target="_blank"
              rel="noreferrer"
              key={p}
            >
              {p}
            </a>
          ))}
        </div>
      </dialog>
    </section>
  );
}
