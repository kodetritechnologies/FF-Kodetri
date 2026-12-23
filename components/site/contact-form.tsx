"use client";

import { useEffect, useRef, useState } from "react";

type Errors = Record<string, string>;

/** The website's contact form. Each message arrives in the admin panel under Inquiry. */
export function ContactForm({ type = "General" }: { type?: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    if (status !== "sent") return;
    const timer = window.setTimeout(() => setStatus("idle"), 1000);
    return () => window.clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(""), 1000);
    return () => window.clearTimeout(timer);
  }, [error]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const root = event.currentTarget;
    const form = new FormData(root);
    const body = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      phone: String(form.get("phone") ?? ""),
      inquiry_type: String(form.get("inquiry_type") ?? type),
      inquiry: String(form.get("inquiry") ?? ""),
    };
    const local: Errors = {};
    if (!body.name.trim()) local.name = "Please enter your name";
    if (!body.inquiry.trim()) local.inquiry = "Please write a message";
    if (!body.email.trim() && !body.phone.trim())
      local.email = "Enter an email address or a phone number so we can reply";
    setErrors(local);
    if (Object.keys(local).length > 0) return;

    setStatus("sending");
    setError("");
    try {
      // Set by /site/recaptcha.js while reCAPTCHA is switched on.
      const getToken = (window as Window & { siteRecaptchaToken?: () => Promise<string> })
        .siteRecaptchaToken;
      const recaptcha_token = getToken ? await getToken() : "";
      const response = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, recaptcha_token }),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.ok) {
        formRef.current?.reset();
        setErrors({});
        setStatus("sent");
        return;
      }
      setStatus("idle");
      if (
        result?.error?.details &&
        typeof result.error.details === "object" &&
        !("retryAfterSeconds" in result.error.details)
      ) {
        setErrors(result.error.details as Errors);
      }
      setError(result?.error?.message || "Your message could not be sent. Please try again.");
    } catch {
      setStatus("idle");
      setError("Your message could not be sent. Check your connection and try again.");
    }
  }

  const field = (name: string) => (errors[name] ? "is-invalid" : "");
  const note = (name: string) =>
    errors[name] ? <div className="invalid-feedback d-block">{errors[name]}</div> : null;

  return (
    <form ref={formRef} className="site-contact card card-body" onSubmit={submit} noValidate>
      {status === "sent" ? (
        <div className="alert alert-success" role="status">
          <i className="bi bi-check-circle me-2" aria-hidden="true" />
          Thank you. Your message has been sent. We will get back to you soon.
        </div>
      ) : null}
      {error ? (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      ) : null}
      <input type="hidden" name="inquiry_type" value={type} />
      <div className="row g-3">
        <div className="col-md-6">
          <label htmlFor="contact-name" className="form-label">
            Name <span className="text-danger">*</span>
          </label>
          <input
            id="contact-name"
            name="name"
            className={`form-control ${field("name")}`}
            autoComplete="name"
            maxLength={200}
          />
          {note("name")}
        </div>
        <div className="col-md-6">
          <label htmlFor="contact-email" className="form-label">
            Email
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            className={`form-control ${field("email")}`}
            autoComplete="email"
          />
          {note("email")}
        </div>
        <div className="col-md-6">
          <label htmlFor="contact-phone" className="form-label">
            Phone
          </label>
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            className={`form-control ${field("phone")}`}
            autoComplete="tel"
            maxLength={30}
          />
          {note("phone")}
        </div>
        <div className="col-12">
          <label htmlFor="contact-message" className="form-label">
            Message <span className="text-danger">*</span>
          </label>
          <textarea
            id="contact-message"
            name="inquiry"
            rows={5}
            className={`form-control ${field("inquiry")}`}
            maxLength={5000}
          />
          {note("inquiry")}
        </div>
      </div>
      <div className="mt-3">
        <button type="submit" className="btn btn-primary" disabled={status === "sending"}>
          {status === "sending" ? (
            <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
          ) : null}
          Send Message
        </button>
      </div>
    </form>
  );
}
