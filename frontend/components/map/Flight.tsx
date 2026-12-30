"use client";
import { useRef, useEffect, useState } from "react";
import maplibregl, { Map as GLMap, Marker } from "maplibre-gl";
import type { Map as Leaf } from "leaflet";
export type Point = {
  ar: string;
  en: string;
  lat: number;
  lon: number;
  osm: string;
  kind: string;
  region: string;
  near?: string;
};
type Props = {
  target: Point | null;
  markers: Point[];
  onSelect: (p: Point) => void;
  orbit: boolean;
  full: boolean;
  onStop: () => void;
};
export default function Flight({
  target,
  markers,
  onSelect,
  orbit,
  full,
  onStop,
}: Props) {
  const box = useRef<HTMLDivElement>(null),
    map = useRef<GLMap | null>(null),
    flat = useRef<Leaf | null>(null);
  const [ready, setReady] = useState(false),
    [simple, setSimple] = useState(false);
  const [mobile, setMobile] = useState(() => window.innerWidth < 800);
  useEffect(() => {
    const media = window.matchMedia("(max-width:799px)");
    const adapt = () => setMobile(media.matches);
    media.addEventListener("change", adapt);
    return () => media.removeEventListener("change", adapt);
  }, []);
  const select = useRef(onSelect),
    stop = useRef(onStop);
  select.current = onSelect;
  stop.current = onStop;
  useEffect(() => {
    if (!box.current) return;
    let alive = true;
    if (simple) {
      import("leaflet").then((L) => {
        if (!alive || !box.current) return;
        const m = L.map(box.current, { zoomControl: false }).setView(
          [31.95, 35.1],
          8,
        );
        L.tileLayer(
          "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
          { attribution: "© OpenStreetMap contributors · CARTO" },
        ).addTo(m);
        flat.current = m;
        setReady(true);
      });
      return () => {
        alive = false;
        flat.current?.remove();
        flat.current = null;
      };
    }
    let m: GLMap;
    try {
      m = new GLMap({
        container: box.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [35.1, 31.96],
        zoom: 7.3,
        maxPitch: 75,
        maxZoom: 18,
        attributionControl: false,
        canvasContextAttributes: { antialias: false },
        maxTileCacheSize: 100,
      });
    } catch {
      setSimple(true);
      return;
    }
    map.current = m;
    m.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution:
          '<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen terrain</a>',
      }),
      "bottom-left",
    );
    m.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true }),
      "top-left",
    );
    const timer = setTimeout(() => {
      if (alive && !m.isStyleLoaded() && !m.getSource("openmaptiles"))
        setSimple(true);
    }, 12000);
    m.on("dragstart", () => stop.current());
    m.on("rotatestart", (e) => {
      if (e.originalEvent) stop.current();
    });
    m.once("style.load", () => {
      if (!alive) return;
      clearTimeout(timer);
      for (const l of m.getStyle().layers) {
        if (
          /^label_country|^label_state|^label_city|^label_town|^label_village|^poi_/.test(
            l.id,
          )
        )
          m.setLayoutProperty(l.id, "visibility", "none");
        if (l.type === "fill-extrusion") {
          m.setPaintProperty(l.id, "fill-extrusion-color", "#e4cda6");
          m.setPaintProperty(l.id, "fill-extrusion-opacity", 0.96);
        }
      }
      m.setSky({
        "sky-color": "#9ecdd6",
        "horizon-color": "#faefd9",
        "fog-color": "#eee2cc",
        "fog-ground-blend": 0.35,
        "horizon-fog-blend": 0.55,
        "sky-horizon-blend": 0.65,
      });
      m.addSource("relief", {
        type: "raster-dem",
        tiles: [
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
        ],
        tileSize: 256,
        maxzoom: 13,
        encoding: "terrarium",
      });
      // Shading stays in the tile plane, so delayed DEM tiles never displace close-up views.
      m.addLayer(
        {
          id: "hillshade",
          type: "hillshade",
          source: "relief",
          minzoom: 8,
          paint: {
            "hillshade-exaggeration": 0.46,
            "hillshade-shadow-color": "#426148",
            "hillshade-highlight-color": "#fff2d2",
          },
        },
        "building-3d",
      );
      setReady(true);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      m.remove();
      map.current = null;
    };
  }, [simple]);
  useEffect(() => {
    if (!ready) return;
    const m = map.current,
      small = mobile;
    const center: [number, number] = target
      ? [target.lon, target.lat]
      : [35.14, 31.99];
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const zoom = !target
      ? Math.max(
          6.3,
          Math.min(
            8,
            Math.log2((window.innerHeight * (small ? 0.49 : 0.8)) / 3.05),
          ),
        )
      : target.kind === "region"
        ? 11.25
        : target.kind === "place"
          ? 15.3
          : target.kind === "heritage"
            ? 15.25
            : 16.25;
    if (flat.current) {
      flat.current.flyTo([center[1], center[0]], Math.round(zoom + 1), {
        animate: !reduced,
        duration: 1.4,
      });
      return;
    }
    if (!m) return;
    m.resize();
    const padding =
      small || full
        ? { top: 12, bottom: 0, left: 0, right: 0 }
        : { top: 0, bottom: 0, left: 158, right: 385 };
    const focus = {
      center,
      padding,
      zoom,
      pitch: !target ? 12 : target.kind === "region" ? 42 : 57,
      bearing: !target
        ? 0
        : target.kind === "region"
          ? -12
          : target.kind === "place"
            ? 22
            : -34,
    };
    let running = true;
    const circle = () => {
      if (!running || !target || !orbit || reduced) return;
      m.once("moveend", circle);
      m.easeTo({
        bearing: m.getBearing() + 95,
        duration: 12500,
        easing: (t) => t,
      });
    };
    m.stop();
    if (reduced) m.jumpTo(focus);
    else {
      if (orbit) m.once("moveend", circle);
      m.flyTo({ ...focus, duration: target ? 2200 : 1300, curve: 1.32 });
    }
    return () => {
      running = false;
      m.off("moveend", circle);
      m.stop();
    };
  }, [target, ready, orbit, mobile, full]);
  useEffect(() => {
    if (!ready) return;
    const pins: Marker[] = [];
    if (!map.current && flat.current) {
      const m = flat.current;
      let alive = true;
      const remove: (() => void)[] = [];
      import("leaflet").then((L) => {
        if (alive)
          for (const p of markers) {
            const a = L.circleMarker([p.lat, p.lon], {
              radius: 7,
              color: "#fff4d1",
              fillColor: "#ad491d",
              fillOpacity: 1,
            })
              .addTo(m)
              .on("click", () => select.current(p));
            remove.push(() => a.remove());
          }
      });
      return () => {
        alive = false;
        remove.forEach((f) => f());
      };
    }
    if (!map.current) return;
    for (const p of markers) {
      const el = document.createElement("button");
      el.className = "geoPin";
      el.title = p.ar || p.en;
      el.setAttribute("aria-label", el.title);
      const label = document.createElement("span");
      label.textContent = p.ar || p.en;
      if (
        p === target ||
        (!target &&
          ["Bethlehem", "Gaza", "Haifa", "Nablus", "Hebron"].includes(p.en))
      )
        el.classList.add("named");
      if (p === target) el.classList.add("focusPin");
      el.append(label);
      el.onclick = () => select.current(p);
      pins.push(
        new Marker({ element: el, anchor: "bottom" })
          .setLngLat([p.lon, p.lat])
          .addTo(map.current),
      );
    }
    return () => pins.forEach((marker) => marker.remove());
  }, [markers, ready, target]);
  return <div className="scene" ref={box} aria-label="خريطة فلسطين" />;
}
