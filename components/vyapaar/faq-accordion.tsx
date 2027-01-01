"use client";

import { useState } from "react";

export interface VyapaarFaqItem {
  question: string;
  answer: string;
}

export function FaqAccordion({ items }: { items: VyapaarFaqItem[] }) {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <div className="vy-faq-list">
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={item.question} className="vy-faq-item">
            <h3 style={{ margin: 0, fontSize: "1rem" }}>
              <button
                type="button"
                className="vy-faq-trigger"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? -1 : idx)}
              >
                <span>{item.question}</span>
                <span className="vy-faq-icon" aria-hidden="true">
                  {isOpen ? "−" : "+"}
                </span>
              </button>
            </h3>
            {isOpen ? <div className="vy-faq-body">{item.answer}</div> : null}
          </div>
        );
      })}
    </div>
  );
}
