"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { PublicTourOption } from "@/lib/modules/tour-booking";

type Errors = Record<string, string>;

interface ConfirmedBooking {
  bookingCode: string;
  tourName: string;
  travelDate: string;
  guests: number;
  totalAmount: string;
  message: string;
}

/** Dedicated booking form for Tour Packages (separate from the general Contact form). */
export function TourBookingForm({
  tours,
  initialTourSlug = "",
  currencySymbol,
  lockTour = false,
}: {
  tours: PublicTourOption[];
  initialTourSlug?: string;
  currencySymbol: string;
  lockTour?: boolean;
}) {
  const defaultSlug = useMemo(() => {
    if (initialTourSlug && tours.some((t) => t.slug === initialTourSlug)) return initialTourSlug;
    return tours[0]?.slug ?? "";
  }, [initialTourSlug, tours]);

  const [tourSlug, setTourSlug] = useState(defaultSlug);
  const [guests, setGuests] = useState(2);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [confirmed, setConfirmed] = useState<ConfirmedBooking | null>(null);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(""), 1000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const selectedTour = useMemo(
    () => tours.find((t) => t.slug === tourSlug) ?? tours[0] ?? null,
    [tours, tourSlug],
  );
  const minDate = new Date().toISOString().slice(0, 10);
  const safeGuests = Number.isFinite(guests) && guests >= 1 ? Math.min(50, Math.round(guests)) : 1;
  const estimatedTotal = selectedTour
    ? `${currencySymbol}${(selectedTour.price * safeGuests).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
    : "";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      tourSlug: selectedTour?.slug ?? tourSlug,
      customerName: String(form.get("customerName") ?? "").trim(),
      customerEmail: String(form.get("customerEmail") ?? "").trim(),
      customerPhone: String(form.get("customerPhone") ?? "").trim(),
      travelDate: String(form.get("travelDate") ?? "").trim(),
      guests: Number(form.get("guests") ?? safeGuests),
      notes: String(form.get("notes") ?? "").trim(),
    };

    const local: Errors = {};
    if (!body.tourSlug) local.tourSlug = "Please select a tour package.";
    if (!body.customerName) local.customerName = "Please enter your full name.";
    if (!body.customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.customerEmail))
      local.customerEmail = "Enter a valid email address.";
    if (!body.customerPhone || !/^[0-9+\-\s()]{5,30}$/.test(body.customerPhone))
      local.customerPhone = "Enter a valid phone number.";
    if (!body.travelDate || body.travelDate < minDate)
      local.travelDate = "Choose today or a future travel date.";
    if (!Number.isFinite(body.guests) || body.guests < 1 || body.guests > 50)
      local.guests = "Enter between 1 and 50 travelers.";

    setErrors(local);
    if (Object.keys(local).length > 0) return;

    setStatus("sending");
    setError("");
    try {
      const getToken = (window as Window & { siteRecaptchaToken?: () => Promise<string> })
        .siteRecaptchaToken;
      const recaptcha_token = getToken ? await getToken() : "";
      const response = await fetch("/api/tour-bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, recaptcha_token }),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.ok && result.data) {
        setConfirmed(result.data as ConfirmedBooking);
        setStatus("sent");
        return;
      }
      setStatus("idle");
      setError(result?.error?.message || "Could not complete the booking. Please try again.");
    } catch {
      setStatus("idle");
      setError("Could not complete the booking. Check your connection and try again.");
    }
  }

  if (tours.length === 0) {
    return (
      <div className="alert alert-info mb-0">
        No tour packages are currently available to book. Please check back later or{" "}
        <Link href="/contact-us">contact us</Link>.
      </div>
    );
  }

  if (status === "sent" && confirmed) {
    return (
      <div className="tourm-card p-4 p-md-5">
        <div className="d-flex align-items-center gap-2 mb-3" style={{ color: "#14532d" }}>
          <i className="bi bi-check-circle-fill fs-3" style={{ color: "#1ca8cb" }} aria-hidden="true" />
          <h3 className="h4 mb-0" style={{ color: "#113d48" }}>Tour Booking Confirmed</h3>
        </div>
        <p className="mb-4" style={{ color: "#4b5563" }}>{confirmed.message}</p>
        <div className="p-3 rounded-3 mb-4" style={{ backgroundColor: "#e9f6f9", border: "1px solid #d5e8ec" }}>
          <dl className="row mb-0 small g-2">
            <dt className="col-sm-4 text-body-secondary">Booking Reference</dt>
            <dd className="col-sm-8 fw-bold" style={{ color: "#113d48" }}>{confirmed.bookingCode}</dd>
            <dt className="col-sm-4 text-body-secondary">Tour Package</dt>
            <dd className="col-sm-8 fw-semibold">{confirmed.tourName}</dd>
            <dt className="col-sm-4 text-body-secondary">Travel Date</dt>
            <dd className="col-sm-8">{confirmed.travelDate}</dd>
            <dt className="col-sm-4 text-body-secondary">Travelers</dt>
            <dd className="col-sm-8">{confirmed.guests}</dd>
            <dt className="col-sm-4 text-body-secondary">Estimated Total</dt>
            <dd className="col-sm-8 fw-bold" style={{ color: "#1ca8cb" }}>{confirmed.totalAmount}</dd>
          </dl>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className="th-btn style3"
            onClick={() => {
              setConfirmed(null);
              setStatus("idle");
            }}
          >
            Book Another Tour
          </button>
          <Link href="/tour" className="th-btn style4">
            Browse Tours
          </Link>
        </div>
      </div>
    );
  }

  const invalid = (name: string) => (errors[name] ? "is-invalid" : "");
  const note = (name: string) =>
    errors[name] ? <div className="invalid-feedback d-block">{errors[name]}</div> : null;

  return (
    <div className="row g-4 align-items-start">
      <div className="col-lg-8">
        <form onSubmit={submit} className="tourm-card p-4 p-md-4" noValidate>
          <h2 className="h4 mb-3" style={{ color: "#113d48", fontWeight: 700 }}>Book Your Tour Package</h2>
            {error ? (
              <div className="alert alert-danger" role="alert">
                {error}
              </div>
            ) : null}
            <div className="row g-3">
              <div className="col-12">
                <label htmlFor="bookingTour" className="form-label">
                  Tour Package <span className="text-danger">*</span>
                </label>
                {lockTour && selectedTour ? (
                  <input
                    id="bookingTour"
                    type="text"
                    className="form-control bg-light"
                    value={selectedTour.name}
                    readOnly
                  />
                ) : (
                  <select
                    id="bookingTour"
                    name="tourSlug"
                    className={`form-select ${invalid("tourSlug")}`}
                    value={tourSlug}
                    onChange={(e) => setTourSlug(e.target.value)}
                  >
                    {tours.map((tour) => (
                      <option key={tour.slug} value={tour.slug}>
                        {tour.name} ({currencySymbol}
                        {tour.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}/Person)
                      </option>
                    ))}
                  </select>
                )}
                {note("tourSlug")}
              </div>

              <div className="col-md-6">
                <label htmlFor="customerName" className="form-label">
                  Full Name <span className="text-danger">*</span>
                </label>
                <input
                  id="customerName"
                  name="customerName"
                  type="text"
                  className={`form-control ${invalid("customerName")}`}
                  placeholder="Enter your full name"
                  required
                />
                {note("customerName")}
              </div>

              <div className="col-md-6">
                <label htmlFor="customerEmail" className="form-label">
                  Email Address <span className="text-danger">*</span>
                </label>
                <input
                  id="customerEmail"
                  name="customerEmail"
                  type="email"
                  className={`form-control ${invalid("customerEmail")}`}
                  placeholder="you@example.com"
                  required
                />
                {note("customerEmail")}
              </div>

              <div className="col-md-4">
                <label htmlFor="customerPhone" className="form-label">
                  Phone Number <span className="text-danger">*</span>
                </label>
                <input
                  id="customerPhone"
                  name="customerPhone"
                  type="tel"
                  className={`form-control ${invalid("customerPhone")}`}
                  placeholder="+91 98765 43210"
                  required
                />
                {note("customerPhone")}
              </div>

              <div className="col-md-4">
                <label htmlFor="travelDate" className="form-label">
                  Travel Date <span className="text-danger">*</span>
                </label>
                <input
                  id="travelDate"
                  name="travelDate"
                  type="date"
                  min={minDate}
                  defaultValue={minDate}
                  className={`form-control ${invalid("travelDate")}`}
                  required
                />
                {note("travelDate")}
              </div>

              <div className="col-md-4">
                <label htmlFor="guests" className="form-label">
                  Travelers <span className="text-danger">*</span>
                </label>
                <input
                  id="guests"
                  name="guests"
                  type="number"
                  min={1}
                  max={50}
                  value={guests}
                  onChange={(e) => setGuests(Number(e.target.value) || 1)}
                  className={`form-control ${invalid("guests")}`}
                  required
                />
                {note("guests")}
              </div>

              <div className="col-12">
                <label htmlFor="notes" className="form-label">
                  Special Requests / Notes
                </label>
                <textarea
                  id="notes"
                  name="notes"
                  rows={3}
                  className="form-control"
                  placeholder="Pickup preferences, hotel category, dietary notes, etc."
                />
              </div>

              <div className="col-12 pt-2">
                <button type="submit" className="th-btn style3" disabled={status === "sending"}>
                  {status === "sending" ? "Confirming Booking..." : `Confirm Booking (${estimatedTotal})`}
                </button>
              </div>
            </div>
        </form>
      </div>

      {selectedTour ? (
        <div className="col-lg-4">
          <div className="tourm-sidebar-card">
            {selectedTour.image ? (
              // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
              <img
                src={selectedTour.image}
                alt={selectedTour.name}
                style={{ width: "100%", height: 220, objectFit: "cover", display: "block" }}
              />
            ) : null}
            <div className="p-4">
              <h3 className="h5 mb-2" style={{ color: "#113d48", fontWeight: 700 }}>
                <Link href={`/tours/${selectedTour.slug}`} className="text-decoration-none" style={{ color: "#113d48" }}>
                  {selectedTour.name}
                </Link>
              </h3>
              <ul className="list-unstyled small mb-3 d-flex flex-column gap-1" style={{ color: "#6e7070" }}>
                {selectedTour.duration ? <li><i className="bi bi-clock me-2" style={{ color: "#1ca8cb" }} aria-hidden="true" />Duration: {selectedTour.duration}</li> : null}
                {selectedTour.rating ? <li><i className="bi bi-star-fill me-2 text-warning" aria-hidden="true" />Rating: {selectedTour.rating} / 5</li> : null}
              </ul>
              <div className="p-3 rounded-3" style={{ backgroundColor: "#e9f6f9", border: "1px solid #d5e8ec" }}>
                <div className="d-flex justify-content-between align-items-baseline small">
                  <span className="text-body-secondary">Per Person</span>
                  <span className="fw-semibold" style={{ color: "#113d48" }}>
                    {currencySymbol}
                    {selectedTour.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="d-flex justify-content-between align-items-baseline mt-2 small">
                  <span className="text-body-secondary">Travelers</span>
                  <span className="fw-semibold" style={{ color: "#113d48" }}>{safeGuests}</span>
                </div>
                <div className="border-top mt-3 pt-2 d-flex justify-content-between align-items-baseline" style={{ borderColor: "#cde2e7" }}>
                  <span className="fw-semibold" style={{ color: "#113d48" }}>Estimated Total</span>
                  <span className="fs-5 fw-bold" style={{ color: "#1ca8cb" }}>{estimatedTotal}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
