"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Point } from "@/components/map/Flight";
import cities from "../cities.json";
const Flight = dynamic(() => import("@/components/map/Flight"), { ssr: false });
const Cinema = dynamic(() => import("@/components/map/Cinema"), {
  ssr: false,
  loading: () => (
    <div className="cinema">
      <div className="wait3">جارٍ تجهيز الرحلة…</div>
    </div>
  ),
});
const regions: Point[] = cities.map((c) => ({
  ar: c.nameAr,
  en: c.name,
  lat: c.latitude,
  lon: c.longitude,
  kind: "region",
  osm: c.name,
  region: c.name,
}));
const featured = [
  "بيت لحم",
  "بتير",
  "حوسان",
  "الولجة",
  "نحالين",
  "القدس",
  "الخليل",
  "غزة",
  "نابلس",
  "رام الله",
  "مدرّجات بتير",
  "كنيسة المهد",
];
const score = (p: Point) =>
  featured.indexOf(p.ar) < 0 ? 99 : featured.indexOf(p.ar);
const sort = (a: Point, b: Point) =>
  score(a) - score(b) ||
  Number(!a.ar) - Number(!b.ar) ||
  (a.ar || a.en).localeCompare(b.ar || b.en, "ar");
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/[\s'’\-\u064b-\u065f]/g, "");
const names: Record<string, string> = {
  spring: "عين ماء",
  park: "منتزه",
  christian: "موقع ديني",
  muslim: "موقع ديني",
  museum: "متحف",
  viewpoint: "مطلّ",
  ruins: "آثار",
  peak: "قمة",
  archaeological_site: "موقع أثري",
  garden: "حديقة",
  heritage: "تراث عالمي",
  castle: "قلعة",
  monument: "نصب تذكاري",
  nature_reserve: "محمية",
  beach: "شاطئ",
};
function label(p: Point) {
  return p.ar || p.en;
}
type Data = { towns: Point[]; sites: Point[] };
export default function Home() {
  const [data, setData] = useState<Data>({ towns: [], sites: [] }),
    [ids, setIds] = useState<Record<string, string>>({});
  const [error, setError] = useState(false),
    [selected, setSelected] = useState(""),
    [query, setQuery] = useState(""),
    [landmarks, setLandmarks] = useState(false),
    [orbit, setOrbit] = useState(false),
    [tour, setTour] = useState(-1),
    [mini, setMini] = useState(false);
  const [film, setFilm] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const read = () => {
      setFilm(new URLSearchParams(location.search).has("fly"));
      try {
        setSelected(decodeURIComponent(location.hash.slice(1)));
      } catch {
        setSelected("");
      }
      setLandmarks(false);
      setQuery("");
      setTour(-1);
      setOrbit(false);
    };
    read();
    window.addEventListener("popstate", read);
    fetch("/atlas.json")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setError(true));
    api.cities
      .list()
      .then(({ cities }) =>
        setIds(Object.fromEntries(cities.map((c) => [c.name, c.id]))),
      )
      .catch(() => setError(true));
    return () => window.removeEventListener("popstate", read);
  }, []);
  const all = useMemo(() => [...regions, ...data.towns, ...data.sites], [data]);
  const target = all.find((p) => p.osm === selected) || null;
  const region = regions.find((p) => p.en === target?.region);
  const town =
    target?.kind === "place"
      ? target
      : data.towns.find((p) => p.osm === target?.near);
  const site = target && target !== region && target !== town ? target : null;
  const towns = useMemo(
    () => data.towns.filter((p) => p.region === region?.en).sort(sort),
    [data, region],
  );
  const sites = useMemo(
    () =>
      data.sites
        .filter(
          (p) => p.region === region?.en && (!town || p.near === town.osm),
        )
        .sort(sort),
    [data, region, town],
  );
  const rows = useMemo(() => {
    const group = !region
      ? [...regions].sort(sort)
      : town || landmarks
        ? sites
        : towns;
    const key = normalize(query);
    if (!key) return group;
    return (region ? group : all)
      .filter((p) => normalize(p.ar + " " + p.en).includes(key))
      .sort(
        (a, b) =>
          Number(normalize(label(b)) === key) -
            Number(normalize(label(a)) === key) || sort(a, b),
      );
  }, [region, landmarks, town, sites, towns, all, query]);
  const markers = useMemo(
    () => [
      ...(target ? [target] : []),
      ...rows.filter((p) => p !== target).slice(0, 65),
    ],
    [target, rows],
  );
  const cityId = region && ids[region.en];
  function visit(p?: Point, auto = false, openFlight = true) {
    const key = p?.osm || "";
    setFilm(openFlight && !!p && !auto && p.kind !== "region");
    if (!auto) {
      setTour(-1);
      setOrbit(false);
    }
    setQuery("");
    setSelected(key);
    setLandmarks(false);
    setMini(false);
    const url =
      (openFlight && p && !auto && p.kind !== "region" ? "/?fly=1" : "/") +
      (key ? "#" + encodeURIComponent(key) : "");
    if (auto) history.replaceState(null, "", url);
    else if (key !== selected) history.pushState(null, "", url);
    else history.replaceState(null, "", url);
  }
  const bethlehem = useMemo(
    () =>
      [
        "Bethlehem",
        "بتير",
        "مدرّجات بتير",
        "حوسان",
        "عين الهوية",
        "الولجة",
        "نحالين",
        "كنيسة المهد",
      ]
        .map((n) =>
          all.find(
            (p) => p.region === "Bethlehem" && (p.osm === n || p.ar === n),
          ),
        )
        .filter((p): p is Point => !!p),
    [all],
  );
  const route = useMemo(() => {
    if (!region || region.en === "Bethlehem") return bethlehem;
    const route: Point[] = [region];
    const places = data.sites.filter((x) => x.region === region.en);
    const featured = towns
      .filter((p) => places.some((s) => s.near === p.osm))
      .sort(
        (a, b) =>
          Math.hypot(region.lat - a.lat, region.lon - a.lon) -
          Math.hypot(region.lat - b.lat, region.lon - b.lon),
      );
    for (const t of featured.slice(0, 3)) {
      const choices = places.filter((p) => p.near === t.osm);
      const best =
        choices.find(
          (p) =>
            p.ar &&
            /museum|historic|archaeological|castle|monument|spring|viewpoint/.test(
              p.kind,
            ),
        ) ||
        choices.find((p) => p.ar) ||
        choices[0];
      route.push(t, best);
    }
    return route;
  }, [region, bethlehem, towns, data]);
  useEffect(() => {
    if (
      bethlehem.length === 8 &&
      new URLSearchParams(location.search).get("tour") === "Bethlehem"
    ) {
      visit(bethlehem[0], true);
      setTour(0);
      setOrbit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bethlehem]);
  useEffect(() => {
    if (tour < 0) return;
    const timer = setTimeout(() => {
      if (tour + 1 >= route.length) {
        setTour(-1);
        setOrbit(false);
        return;
      }
      visit(route[tour + 1], true);
      setTour(tour + 1);
    }, 6900);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour, route]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [selected, landmarks, query]);
  const stop = () => {
    setOrbit(false);
    setTour(-1);
  };
  if (film && target)
    return (
      <Cinema
        key={target.osm}
        point={target}
        places={(town ? [town, ...sites] : towns).filter((p) => p !== target)}
        choose={(p) => visit(p)}
        exit={() => {
          setFilm(false);
          history.replaceState(null, "", "/#" + encodeURIComponent(target.osm));
        }}
      />
    );
  return (
    <div
      className={
        "journey " + (mini ? "compact " : "") + (tour >= 0 ? "playing" : "")
      }
    >
      <Flight
        target={target}
        markers={markers}
        onSelect={(p) => visit(p)}
        orbit={orbit}
        full={tour >= 0 || mini}
        onStop={stop}
      />
      <section className="explorer" dir="rtl" aria-label="دليل الأماكن">
        <div className="mast">
          <button onClick={() => visit()} className="signature" dir="ltr">
            <svg
              width="27"
              height="32"
              viewBox="0 0 36 42"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M3 39V19Q3 8 18 2Q33 8 33 19V39ZM9 39V20Q9 12 18 8Q27 12 27 20V39M3 30L15 21L33 34M3 37L22 25L33 31" />
              <circle cx="19" cy="17" r="2" />
            </svg>
            <span>
              Balad<em>Verse</em>
            </span>
          </button>
          <button className="fold" onClick={() => setMini(!mini)}>
            {mini ? "إظهار الدليل" : "إخفاء الدليل"}
          </button>
        </div>
        {target && (
          <div className="crumb">
            <button onClick={() => visit()}>فلسطين</button>
            {region && (
              <button onClick={() => visit(region)}>‹　{region.ar}</button>
            )}
            {town && (
              <button onClick={() => visit(town, false, false)}>
                ‹　{town.ar}
              </button>
            )}
          </div>
        )}
        <h1 dir="auto" key={selected}>
          {target ? label(target) : "فلسطين من فوق"}
        </h1>
        <div className="meta">
          {!target
            ? "اختر منطقة، ثم قرية أو معلمًا لبدء الرحلة."
            : site
              ? (names[site.kind] || "معلم") +
                " · " +
                site.lat.toFixed(4) +
                "، " +
                site.lon.toFixed(4)
              : town
                ? sites.length + " معالم مسجّلة في المنطقة"
                : towns.length + " تجمعًا  ·  " + sites.length + " معلمًا"}
        </div>
        {site?.kind === "heritage" && (
          <p className="heritage">
            تمتد مدرّجات الحجر بين وديان بتير، وتروي قنوات الينابيع بعض حقولها.{" "}
            <a
              href="https://whc.unesco.org/en/list/1492/"
              target="_blank"
              rel="noreferrer"
            >
              اليونسكو ↗
            </a>
          </p>
        )}
        {region && !town && (
          <div className="switcher">
            <button
              aria-pressed={!landmarks}
              onClick={() => {
                setLandmarks(false);
                setQuery("");
              }}
            >
              القرى والبلدات
            </button>
            <button
              aria-pressed={landmarks}
              onClick={() => {
                setLandmarks(true);
                setQuery("");
              }}
            >
              المعالم
            </button>
          </div>
        )}
        {!site && (
          <input
            type="search"
            dir="auto"
            aria-label="البحث"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              region ? "ابحث في القائمة…" : "ابحث عن مدينة، قرية أو معلم…"
            }
            onKeyDown={(e) => {
              if (e.key === "Enter" && rows[0]) visit(rows[0]);
            }}
          />
        )}
        {site && (
          <button
            className="back"
            onClick={() => visit(town || region, false, false)}
          >
            → العودة إلى {town?.ar || region?.ar}
          </button>
        )}
        <div className="directory" ref={list}>
          {rows.slice(0, query ? 100 : rows.length).map((p) => (
            <button
              key={p.osm}
              onClick={() => visit(p)}
              className={p === target ? "here" : ""}
            >
              <span dir="auto">{label(p)}</span>
              <small dir="auto">
                {!region && p.kind !== "region"
                  ? regions.find((r) => r.en === p.region)?.ar
                  : p.kind === "region" || p.kind === "place"
                    ? p.en
                    : names[p.kind] || "معلم"}
              </small>
              <b>↖</b>
            </button>
          ))}
          {!rows.length && (
            <p>
              {error
                ? "تعذّر التحميل. حدّث الصفحة للمحاولة من جديد."
                : query
                  ? "لا نتائج، جرّب اسمًا آخر."
                  : !data.towns.length
                    ? "جارٍ التحميل…"
                    : "لا توجد معالم مسجّلة هنا بعد."}
            </p>
          )}
        </div>
        <div className="tools">
          {target && (
            <button
              className="air"
              onClick={() => {
                stop();
                setFilm(true);
                history.replaceState(
                  null,
                  "",
                  "/?fly=1#" + encodeURIComponent(target.osm),
                );
              }}
            >
              طيران 3D
            </button>
          )}
          {!town && route.length > 1 && (
            <button
              className="play"
              onClick={() => {
                visit(route[0]);
                setTour(0);
                setOrbit(true);
              }}
            >
              ▶　جولة {region?.ar || "بيت لحم"}
            </button>
          )}
          {cityId && (
            <>
              <Link href={"/cities/" + cityId}>القصص</Link>
              <Link
                href={
                  "/add?cityId=" +
                  cityId +
                  "&lat=" +
                  target?.lat +
                  "&lng=" +
                  target?.lon
                }
              >
                ＋ ذكرى
              </Link>
            </>
          )}
          {!region && <Link href="/login">دخول</Link>}
        </div>
        <div className="credit" dir="ltr">
          <a href="https://www.arcgis.com/home/item.html?id=409614954a094c43ab5074ffa37bee3d">
            PCBS
          </a>{" "}
          ·{" "}
          <a href="https://www.openstreetmap.org/copyright">
            © OpenStreetMap contributors
          </a>{" "}
          ·{" "}
          <a href="/atlas.json" download>
            ODbL
          </a>
        </div>
      </section>
      {target && (
        <div className="camera" dir="rtl">
          <span>
            {tour >= 0 && (
              <bdi dir="ltr">
                {tour + 1} / {route.length}　
              </bdi>
            )}
            {label(target)}
          </span>
          <button onClick={() => (orbit ? stop() : setOrbit(true))}>
            {orbit ? "■　إيقاف" : "↻　دوران"}
          </button>
          {tour >= 0 && <i key={tour} />}
        </div>
      )}
    </div>
  );
}
