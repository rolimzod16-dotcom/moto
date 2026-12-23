"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowRight, Pause, Play } from "lucide-react";
import { Link } from "@/i18n/routing";

type Clip = { src?: string; poster: string; focus: string; duration: number; label: { en: string; ru: string } };

// Our own photos from the Pamirs. focus keeps the riders in frame on narrow screens. A scene may also carry a video: set src to a file in /videos.
const clips: Clip[] = [
  { poster: "/images/pamir-rider-plateau.jpg", focus: "30% 48%", duration: 8.5, label: { en: "THE RIDE", ru: "ПОЕЗДКА" } },
  { poster: "/images/pamir-riders-gravel-road.jpg", focus: "55% 48%", duration: 8.5, label: { en: "THE WILDERNESS", ru: "ПРОСТОР" } },
  { poster: "/images/pamir-bikes-valley.jpg", focus: "75% 48%", duration: 8.5, label: { en: "THE FREEDOM", ru: "СВОБОДА" } },
];

export function StitchHero({ locale }: { locale: string }) {
  const ru = locale === "ru";
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [failed, setFailed] = useState<number[]>([]);
  // Video is a desktop extra: it starts loading only after the page has loaded, and never on phones or Save-Data,
  // where the poster photos rotate instead. This keeps the first paint light for mobile search visitors.
  const [videoReady, setVideoReady] = useState(false);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const copy = (en: string, ruText: string) => (ru ? ruText : en);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (window.matchMedia("(max-width: 767px)").matches || connection?.saveData) return;
    let timer = 0;
    const start = () => { timer = window.setTimeout(() => setVideoReady(true), 1200); };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => { window.removeEventListener("load", start); window.clearTimeout(timer); };
  }, []);

  useEffect(() => {
    videos.current.forEach((video, i) => {
      if (!video) return;
      if (i === index && playing && !reduceMotion && !failed.includes(i)) {
        video.play().catch(() => {
          if (video.error) setFailed((previous) => previous.includes(i) ? previous : [...previous, i]);
        });
      } else {
        video.pause();
      }
    });
  }, [index, playing, reduceMotion, failed]);

  useEffect(() => {
    if (!playing || reduceMotion || (clips[index].src && videoReady && !failed.includes(index))) return;
    const timer = window.setTimeout(() => setIndex((current) => (current + 1) % clips.length), 8500);
    return () => window.clearTimeout(timer);
  }, [index, playing, reduceMotion, failed, videoReady]);

  const selectClip = (next: number) => {
    const video = videos.current[next];
    if (video) video.currentTime = 0;
    setIndex(next);
  };

  return (
    <section className="home-hero cinematic-hero" aria-label={copy("Motorcycle and 4×4 rental, guided journeys", "Аренда мотоциклов и 4×4, готовые туры")}>
      {clips.map((clip, i) => (
        <div key={clip.poster} className={i === index ? "home-hero-image scene-active" : "home-hero-image"} aria-hidden="true" style={{ opacity: i === index ? 1 : 0, transition: reduceMotion ? "none" : "opacity .7s ease" }}>
          <Image src={clip.poster} alt="" fill priority={i === 0} sizes="100vw" className="object-cover" style={{ objectPosition: clip.focus }} />
          {clip.src && videoReady && !reduceMotion && !failed.includes(i) && (
            <video
              ref={(element) => { videos.current[i] = element; }}
              className="absolute inset-0 h-full w-full object-cover"
              src={clip.src}
              muted
              playsInline
              preload={i === index ? "auto" : "none"}
              poster={clip.poster}
              onError={() => setFailed((previous) => previous.includes(i) ? previous : [...previous, i])}
              onEnded={() => setIndex((current) => current === i ? (current + 1) % clips.length : current)}
            />
          )}
        </div>
      ))}
      <div className="home-hero-overlay" />
      <div className="shell hero-main relative z-10">
        <div className="hero-copy">
          <p className="hero-kicker">PAMIR MOTO ADVENTURE <span aria-hidden="true">/</span> {copy("BORN IN THE PAMIRS", "РОДОМ ИЗ ПАМИРА")}</p>
          <h1>{copy("Motorcycle rental in Dushanbe.", "Аренда мотоцикла в Душанбе.")}<br /><span>{copy("Choose your road.", "Выбирайте дорогу.")}</span></h1>
          <p className="hero-lede">{copy("Motorcycle rental comes first. Need a 4×4 or a ready-made tour? We arrange those too. Based in Tajikistan, planning journeys across the CIS on request.", "Главное — аренда мотоциклов. Нужен автомобиль 4×4 или готовый тур? Организуем и это. База в Таджикистане, поездки по СНГ — по запросу.")}</p>
          <nav className="hero-services" aria-label={copy("Choose what you need", "Выберите формат поездки")}>
            <Link href="/motorcycles"><span>01</span>{copy("Motorcycles", "Мотоциклы")}</Link>
            <Link href="/cars"><span>02</span>{copy("4×4 rental", "Аренда 4×4")}</Link>
            <Link href="/tours"><span>03</span>{copy("Ready-made tours", "Готовые туры")}</Link>
          </nav>
          <div className="hero-actions">
            <Link href="/motorcycles" className="btn btn-primary hero-primary">{copy("Choose a motorcycle", "Выбрать мотоцикл")} <ArrowRight size={18} /></Link>
            <Link href="/request?type=MOTORCYCLE" className="btn btn-hero-outline">{copy("Check dates & terms", "Узнать условия и даты")} <ArrowRight size={18} /></Link>
          </div>
          <p className="hero-availability">{copy("Based in Tajikistan · CIS travel by arrangement", "База в Таджикистане · поездки по СНГ по согласованию")}</p>
        </div>
        <p className="cinematic-hero-side" aria-hidden="true">MOTORCYCLE RENTAL <span>/</span> CIS JOURNEYS</p>
      </div>
      <div className="shell relative z-10 hero-bottom">
        <div className="clip-bar" aria-label={copy("Choose a scene", "Выберите кадр")}>
          {clips.map((clip, i) => <button key={clip.poster} type="button" className={i === index ? "clip-btn active" : "clip-btn"} aria-pressed={i === index} onClick={() => selectClip(i)}>
            <span className="clip-track" aria-hidden="true">{i === index && playing && !reduceMotion && (!clip.src || (videoReady && !failed.includes(i))) ? <span key={index} className="clip-track-progress" style={{ animationDuration: `${clip.duration}s` }} /> : null}</span>
            <span className="clip-number">0{i + 1}</span> {ru ? clip.label.ru : clip.label.en}
          </button>)}
          <button type="button" className="clip-btn clip-pause" onClick={() => setPlaying((value) => !value)} aria-label={playing ? copy("Pause slideshow", "Остановить смену фото") : copy("Play slideshow", "Включить смену фото")}>{playing ? <Pause size={17} /> : <Play size={17} />}</button>
        </div>
        <a className="hero-scroll" href="#rental-options">{copy("How to ride with us", "Варианты поездки")} <ArrowDown size={17} aria-hidden="true"/></a>
      </div>
    </section>
  );
}
