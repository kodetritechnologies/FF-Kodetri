"use client";

import Image from "next/image";
import { useState } from "react";

export interface VyapaarExampleItem {
  id: string;
  title: string;
  category: string;
  filterKey: string;
  image: string;
  alt: string;
  summary: string;
}

const FILTERS = [
  { key: "all", label: "All Categories" },
  { key: "fashion", label: "Fashion & Saree" },
  { key: "healthcare", label: "Healthcare & Dental" },
  { key: "fmcg", label: "Grocery & FMCG" },
  { key: "travel", label: "Travel & Booking" },
];

export function PortfolioFilterGrid({ items }: { items: VyapaarExampleItem[] }) {
  const [filter, setFilter] = useState("all");

  const visible =
    filter === "all"
      ? items
      : items.filter((item) => item.filterKey.toLowerCase().includes(filter));

  return (
    <>
      <div className="vy-filters" role="group" aria-label="Filter design examples by industry">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className={`vy-filter-btn ${filter === f.key ? "is-active" : ""}`}
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="vy-grid-3">
        {visible.map((item) => (
          <article key={item.id} className="vy-example-card">
            <div className="vy-example-card__img">
              <Image
                src={item.image}
                alt={item.alt}
                width={1248}
                height={640}
                loading="lazy"
                sizes="(max-width: 640px) 100vw, (max-width: 960px) 50vw, 33vw"
              />
            </div>
            <div className="vy-example-card__body">
              <span className="vy-example-card__tag">{item.category}</span>
              <h3>{item.title}</h3>
              <p>{item.summary}</p>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
