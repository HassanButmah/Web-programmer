"use client";
import { useEffect, useRef, useState } from "react";
import type { Point } from "./Flight";

type Entry = {
  pageid: number;
  title: string;
  imageinfo?: {
    url: string;
    thumburl?: string;
    descriptionurl: string;
    extmetadata?: Record<string, { value: string }>;
  }[];
};
const clean = (s = "") =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .trim();
const battir = [128026354, 124473216, 92847959, 73523332, 73523131, 73523189];
function photo(page: Entry) {
  const img = page.imageinfo?.[0],
    meta = img?.extmetadata;
  const artist = clean(meta?.Artist?.value),
    licence = clean(meta?.LicenseShortName?.value);
  const licenseLink = meta?.LicenseUrl?.value;
  if (
    !img ||
    !artist ||
    !/^((CC BY(-SA)? [\d.]+)|(CC0|Public domain))$/i.test(licence) ||
    !/^File:.*\.(jpe?g|png)$/i.test(page.title)
  )
    return [];
  const url = img.thumburl || img.url;
  if (
    !/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(url) ||
    !img.descriptionurl.startsWith("https://commons.wikimedia.org/")
  )
    return [];
  return [
    {
      url,
      source: img.descriptionurl,
      artist,
      licence,
      licenseLink: licenseLink?.startsWith("https://creativecommons.org/")
        ? licenseLink
        : img.descriptionurl,
      title: page.title
        .slice(5)
        .replace(/\.[a-z]+$/i, "")
        .replaceAll("_", " "),
      year: clean(meta?.DateTimeOriginal?.value).match(/^(19|20)\d\d/)?.[0],
    },
  ];
}
export default function Photographs({
  point,
  close,
}: {
  point: Point;
  close: () => void;
}) {
  const curated = ["p243", "unesco1492"].includes(point.osm);
  const [photos, setPhotos] = useState<ReturnType<typeof photo>>([]),
    [message, setMessage] = useState("جارٍ البحث في ويكيميديا كومنز…"),
    [pos, select] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const controller = new AbortController();
    const query = new URLSearchParams({
      origin: "*",
      action: "query",
      format: "json",
      prop: "imageinfo",
      iiprop: "url|extmetadata",
      iiextmetadatafilter:
        "Artist|LicenseShortName|LicenseUrl|DateTimeOriginal",
      iiurlwidth: "960",
    });
    if (curated) query.set("pageids", battir.join("|"));
    else
      for (const [key, value] of Object.entries({
        generator: "geosearch",
        ggsnamespace: "6",
        ggsradius: "1500",
        ggscoord: point.lat + "|" + point.lon,
        ggslimit: "22",
      }))
        query.set(key, value);
    fetch("https://commons.wikimedia.org/w/api.php?" + query, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
    })
      .then((r) => r.json())
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data.error) throw Error();
        const pages: Entry[] = Object.values(data.query?.pages || {});
        if (curated)
          pages.sort(
            (a, b) => battir.indexOf(a.pageid) - battir.indexOf(b.pageid),
          );
        const list = pages.flatMap(photo);
        setPhotos(list);
        if (!list.length)
          setMessage("ما لقينا صورًا متاحة لهالمنطقة في ويكيميديا كومنز.");
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage(
            "تعذّر تحميل الصور. بإمكانك استكشاف المكان عبر الروابط أدناه.",
          );
      });
    return () => {
      controller.abort();
      el.close();
    };
  }, [point, curated]);
  const current = photos[pos];
  const coords = point.lat + "%2C" + point.lon;
  const maps = "https://www.google.com/maps/@?api=1&map_action=";
  const next = (dir: number) =>
    select((pos + dir + photos.length) % photos.length);
  return (
    <dialog
      ref={dialog}
      className="photoDialog"
      aria-label="صور حقيقية"
      onCancel={close}
      onKeyDown={(e) => {
        if (current && e.key === "ArrowLeft") next(1);
        if (current && e.key === "ArrowRight") next(-1);
      }}
    >
      <div className="imageLine">
        <div>
          <h2>{point.ar || point.en}</h2>
          <p>
            {curated
              ? "صور أرشيفية من بتير"
              : "صور أرشيفية ضمن ١٫٥ كم من المكان"}{" "}
            · Wikimedia Commons
          </p>
        </div>
        <button onClick={close} aria-label="إغلاق الصور">
          ✕
        </button>
      </div>
      {current ? (
        <>
          <div className="photoStage">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={current.url}
              src={current.url}
              referrerPolicy="no-referrer"
              alt={current.title}
              onError={() => {
                select(0);
                setPhotos((prev) => prev.filter((p) => p.url !== current.url));
                setMessage("تعذّر عرض الصور في المتصفّح.");
              }}
            />
          </div>
          <div className="imageLine">
            {photos.length > 1 && (
              <button aria-label="الصورة السابقة" onClick={() => next(-1)}>
                →
              </button>
            )}
            <div dir="auto" className="photoCredit">
              <a href={current.source} target="_blank" rel="noreferrer">
                {current.title}
              </a>{" "}
              {current.year} · {current.artist} ·{" "}
              <a href={current.licenseLink} target="_blank" rel="noreferrer">
                {current.licence}
              </a>
              <div dir="ltr">
                {pos + 1} / {photos.length}
              </div>
            </div>
            {photos.length > 1 && (
              <button aria-label="الصورة التالية" onClick={() => next(1)}>
                ←
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="noPhoto" role="status">
          {message}
        </p>
      )}
      <div className="photoLinks">
        <a
          href={maps + "map&center=" + coords + "&zoom=19&basemap=satellite"}
          target="_blank"
          rel="noreferrer"
        >
          صورة جوية على Google ↗
        </a>
        <a
          href={maps + "pano&viewpoint=" + coords}
          target="_blank"
          rel="noreferrer"
        >
          تجوّل الشوارع إن توفّر ↗
        </a>
      </div>
    </dialog>
  );
}
