"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

const HERO = "/samples/dubai_emirate_ocean_new_20261209_011433.png";

export default function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const target = useRef(0);
  const current = useRef(0);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("is-landing");
    const scroller = root.current;
    const sheet = track.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !scroller || !sheet) {
      return () => html.classList.remove("is-landing");
    }

    let frame = 0;
    let alive = true;
    const limit = () => Math.max(0, sheet.offsetHeight - window.innerHeight);

    const tick = () => {
      if (!alive) return;
      const max = limit();
      target.current = Math.min(max, Math.max(0, target.current));
      current.current += (target.current - current.current) * 0.055;
      if (Math.abs(target.current - current.current) < 0.2) current.current = target.current;
      sheet.style.transform = `translate3d(0, ${-current.current}px, 0)`;
      frame = requestAnimationFrame(tick);
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      let delta = event.deltaY;
      if (event.deltaMode === 1) delta *= 16;
      if (event.deltaMode === 2) delta *= window.innerHeight;
      target.current = Math.min(limit(), Math.max(0, target.current + delta));
    };

    let touchY = 0;
    const onTouchStart = (event: TouchEvent) => {
      touchY = event.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      event.preventDefault();
      const y = event.touches[0]?.clientY ?? touchY;
      target.current = Math.min(limit(), Math.max(0, target.current + (touchY - y)));
      touchY = y;
    };

    const onKey = (event: KeyboardEvent) => {
      const view = window.innerHeight;
      if (event.key === "Home") {
        event.preventDefault();
        target.current = 0;
        return;
      }
      if (event.key === "End") {
        event.preventDefault();
        target.current = limit();
        return;
      }
      const step =
        event.key === "ArrowDown" ? view * 0.16 :
        event.key === "ArrowUp" ? view * -0.16 :
        event.key === "PageDown" ? view * 0.82 :
        event.key === "PageUp" ? view * -0.82 :
        event.key === " " ? (event.shiftKey ? view * -0.82 : view * 0.82) :
        0;
      if (!step) return;
      event.preventDefault();
      target.current = Math.min(limit(), Math.max(0, target.current + step));
    };

    scroller.addEventListener("wheel", onWheel, { passive: false });
    scroller.addEventListener("touchstart", onTouchStart, { passive: true });
    scroller.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("keydown", onKey);
    frame = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      scroller.removeEventListener("wheel", onWheel);
      scroller.removeEventListener("touchstart", onTouchStart);
      scroller.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKey);
      sheet.style.transform = "";
      html.classList.remove("is-landing");
    };
  }, []);

  return (
    <div className="landing" ref={root}>
      <header className="landing-nav">
        <button
          type="button"
          onClick={() => {
            target.current = 0;
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
              window.scrollTo({ top: 0 });
            }
          }}
        >
          DeepTrace
        </button>
        <nav className="explore" aria-label="Explore">
          <Link className="explore-open" href="/home">Explore</Link>
          <div className="explore-menu">
            <Link href="/home">
              <span>home</span>
              <small>The recorded case for this coast.</small>
            </Link>
            <Link href="/oil/job_sar_01">
              <span>OIL</span>
              <small>The slick, outlined from radar.</small>
            </Link>
            <Link href="/debris/job_vid_01">
              <span>DEBRIS</span>
              <small>The pieces, masked in the frame.</small>
            </Link>
          </div>
        </nav>
      </header>

      <div className="landing-track" ref={track}>
        <section className="landing-hero" aria-label="Dubai">
          <img src={HERO} alt="Dubai" />
        </section>

        <section className="landing-statement">
          <p>One coast.</p>
          <p>Three readings.</p>
        </section>

        <section className="landing-lines">
          <p>DeepTrace is one system for the world's oceans.</p>
          <p>Radar, the camera, and drift share a single case.</p>
        </section>

        <section className="landing-waters" aria-label="Clean and dirty water">
          <figure>
            <img src="/samples/dubai_emirate_terracotta_20261209_013239.png" alt="Dubai coast in clear water" />
            <figcaption>Clean</figcaption>
          </figure>
          <figure>
            <img src="/samples/dubai_emirate_terracotta_gery_20261209_012706.png" alt="Dubai coast in laden water" />
            <figcaption>Dirty</figcaption>
          </figure>
        </section>

        <section className="landing-model">
          <p>
            The model works in stages, and each stage keeps the last. Radar outlines the oil on the surface. The camera separates debris in the water, piece by piece. Drift then carries both with the sea, so a sighting becomes the path it will take.
          </p>
          <p>
            That path is the environmental difference. A slick met offshore does not oil a mangrove. Debris taken at sea does not bed into a reef. A coast that can see where the damage is going can still be spared it.
          </p>
        </section>

        <section className="landing-arch" aria-label="Model architecture">
          <figure>
            <OilSlick />
            <figcaption>Oil slick</figcaption>
          </figure>
          <figure>
            <Debris />
            <figcaption>Debris</figcaption>
          </figure>
          <figure>
            <Drift />
            <figcaption>Drift simulation</figcaption>
          </figure>
        </section>

        <section className="landing-mission">
          <p>The only system of its kind.</p>
          <p>No other holds the slick, the debris, and the drift in one approach.</p>
        </section>

        <section className="landing-close">
          <Link className="landing-preview" href="/home">
            Preview
          </Link>
        </section>
      </div>
    </div>
  );
}

function OilSlick() {
  return (
    <svg viewBox="0 0 280 200" aria-hidden="true">
      <path
        d="M48 112 C58 62 118 38 176 54 C236 70 258 118 228 152 C190 194 98 184 62 146 C46 128 42 128 48 112 Z"
        fill="rgba(47, 111, 145, 0.08)"
        stroke="#2f6f91"
        strokeWidth="1"
      />
      <path
        d="M92 114 C100 86 142 74 176 88 C210 102 214 136 182 150 C146 166 96 150 88 126 C84 118 88 122 92 114 Z"
        fill="none"
        stroke="#2f6f91"
        strokeWidth="0.75"
      />
    </svg>
  );
}

function Debris() {
  return (
    <svg viewBox="0 0 280 200" aria-hidden="true">
      <rect x="46" y="38" width="188" height="118" fill="none" stroke="#1a3f56" strokeWidth="0.75" />
      <path
        d="M74 122 C78 98 106 86 128 96 C144 78 166 96 156 118 C148 142 108 152 88 136 C76 126 70 132 74 122 Z"
        fill="rgba(138, 112, 62, 0.16)"
        stroke="#8a703e"
        strokeWidth="1"
      />
      <path
        d="M166 90 L200 84 L216 108 L204 134 L174 128 L160 106 Z"
        fill="none"
        stroke="#1a3f56"
        strokeWidth="1"
      />
    </svg>
  );
}

function Drift() {
  const days = [0, 1, 2, 3, 4, 5, 6];
  return (
    <svg viewBox="0 0 280 200" aria-hidden="true">
      <path d="M36 156 H248" fill="none" stroke="#1a3f56" strokeWidth="0.6" opacity="0.35" />
      <path d="M48 132 C100 118 150 96 228 72" fill="none" stroke="#1a3f56" strokeWidth="0.7" opacity="0.4" />
      {days.map((day) => {
        const x = 48 + day * 30;
        const y = 132 - day * 10;
        const spread = 4 + day * 3.2;
        return (
          <g key={day}>
            <circle cx={x} cy={y} r={day === 0 ? 2.4 : 1.7} fill="#1a3f56" />
            {day > 0 ? (
              <circle cx={x} cy={y - spread} r="1.15" fill="none" stroke="#1a3f56" strokeWidth="0.7" />
            ) : null}
            {day > 2 ? (
              <circle cx={x + 7} cy={y + spread * 0.45} r="1.05" fill="none" stroke="#1a3f56" strokeWidth="0.7" />
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
