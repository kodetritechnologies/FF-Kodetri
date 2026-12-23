"use client";

import { useEffect, useRef, useState } from "react";
import { searchCouponCustomersAction } from "./actions";

type Pick = { id: string; name: string; email: string };

/** "Restrict to customers": search by name, email or phone; each pick is sent as a "customers" field. */
export function CustomerPicker({ initial }: { initial: Pick[] }) {
  const [picked, setPicked] = useState(initial);
  const [term, setTerm] = useState("");
  const [found, setFound] = useState<Pick[]>([]);
  const ticket = useRef(0);

  useEffect(() => {
    const text = term.trim();
    if (text.length < 2) return;
    const mine = ++ticket.current;
    const timer = window.setTimeout(async () => {
      const rows = await searchCouponCustomersAction(text).catch(() => []);
      if (mine === ticket.current) setFound(rows);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [term]);

  const options = term.trim().length >= 2 ? found.filter((row) => !picked.some((item) => item.id === row.id)) : [];
  return (
    <div className="position-relative" data-testid="customer-picker">
      {picked.map((row) => (
        <input key={row.id} type="hidden" name="customers" value={row.id} />
      ))}
      <div className="d-flex flex-wrap gap-1 mb-2">
        {picked.map((row) => (
          <span key={row.id} className="badge bg-primary-subtle text-primary d-inline-flex align-items-center gap-1">
            {row.name}
            {row.email && row.email !== row.name ? <span className="fw-normal">({row.email})</span> : null}
            <button type="button" className="btn-close btn-close-sm" style={{ fontSize: "0.5rem" }} aria-label={`Remove ${row.name}`} onClick={() => setPicked((list) => list.filter((item) => item.id !== row.id))} />
          </span>
        ))}
        {!picked.length ? <span className="small text-body-secondary">Everyone can use it.</span> : null}
      </div>
      <input className="form-control form-control-sm" placeholder="Search customers by name, email or phone" aria-label="Search customers" value={term} onChange={(event) => setTerm(event.target.value)} />
      {options.length ? (
        <div className="list-group position-absolute w-100 shadow-sm" style={{ zIndex: 5 }}>
          {options.map((row) => (
            <button
              key={row.id}
              type="button"
              className="list-group-item list-group-item-action small"
              onClick={() => {
                setPicked((list) => [...list, row]);
                setTerm("");
                setFound([]);
              }}
            >
              {row.name} <span className="text-body-secondary">{row.email}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
