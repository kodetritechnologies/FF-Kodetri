"use client";

import { useEffect, useState } from "react";
import { SIZES, srcSetFor } from "@/lib/media/responsive";

export interface Slide {
  heading: string;
  description: string;
  link: string;
  image: string;
  alt: string;
}

/** Image slider: changes every 6 seconds, with arrows and dots. Pauses while hovered. */
export function SiteSlider({ slides, view }: { slides: Slide[]; view: string }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;

  useEffect(() => {
    if (count < 2 || paused) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), 6000);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;
  // "desktop" sliders are hidden on phones and "mobile" sliders on larger screens.
  const visibility =
    view === "desktop" ? "d-none d-md-block" : view === "mobile" ? "d-md-none" : "";

  return (
    <section
      className={`site-slider ${visibility}`}
      aria-roledescription="carousel"
      aria-label="Slides"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {slides.map((slide, position) => {
        const body = (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media */}
            <img src={slide.image} srcSet={srcSetFor(slide.image)} sizes={SIZES.full} alt={slide.alt} loading={position === 0 ? "eager" : "lazy"} fetchPriority={position === 0 ? "high" : undefined} decoding="async" />
            {slide.heading || slide.description ? (
              <div className="site-slide-caption">
                {slide.heading ? <h2>{slide.heading}</h2> : null}
                {slide.description ? <p>{slide.description}</p> : null}
              </div>
            ) : null}
          </>
        );
        return (
          <div
            key={slide.image + position}
            className={`site-slide ${position === index ? "is-active" : ""}`}
            aria-roledescription="slide"
            aria-label={`${position + 1} of ${count}`}
            aria-hidden={position !== index}
          >
            {slide.link ? (
              <a href={slide.link} tabIndex={position === index ? 0 : -1}>
                {body}
              </a>
            ) : (
              body
            )}
          </div>
        );
      })}
      {count > 1 ? (
        <>
          <button
            type="button"
            className="site-slider-arrow is-prev"
            aria-label="Previous slide"
            onClick={() => setIndex((index - 1 + count) % count)}
          >
            <i className="bi bi-chevron-left" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="site-slider-arrow is-next"
            aria-label="Next slide"
            onClick={() => setIndex((index + 1) % count)}
          >
            <i className="bi bi-chevron-right" aria-hidden="true" />
          </button>
          <div className="site-slider-dots">
            {slides.map((slide, position) => (
              <button
                key={slide.image + position}
                type="button"
                className={position === index ? "is-active" : ""}
                aria-label={`Go to slide ${position + 1}`}
                aria-current={position === index}
                onClick={() => setIndex(position)}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
