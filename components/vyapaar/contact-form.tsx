"use client";

import { useState } from "react";

declare global {
  interface Window {
    siteRecaptchaToken?: () => Promise<string>;
  }
}

export function VyapaarContactForm({ initialSubject }: { initialSubject?: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState(
    initialSubject === "custom"
      ? "Customised Plan & Bespoke Build"
      : "Informative Website (₹399/mo)",
  );
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);

    if (!name.trim() || !message.trim() || (!email.trim() && !phone.trim())) {
      setStatus({
        ok: false,
        text: "Please enter your name, your message, and an email address or phone number.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const recaptchaToken =
        typeof window.siteRecaptchaToken === "function"
          ? await window.siteRecaptchaToken().catch(() => "")
          : "";

      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          inquiry_type: subject,
          inquiry: message.trim(),
          recaptcha_token: recaptchaToken,
        }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;

      if (res.ok && json?.ok) {
        setName("");
        setEmail("");
        setPhone("");
        setMessage("");
        setStatus({
          ok: true,
          text: "Thank you. Your inquiry has been received by Kodetri Technologies.",
        });
      } else {
        setStatus({
          ok: false,
          text: json?.error || "Could not send your message. Please check your details and try again.",
        });
      }
    } catch {
      setStatus({
        ok: false,
        text: "Network error while sending your message. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {status ? (
        <div
          className={`vy-alert ${status.ok ? "vy-alert--ok" : "vy-alert--err"}`}
          role={status.ok ? "status" : "alert"}
        >
          {status.text}
        </div>
      ) : null}

      <div className="vy-field">
        <label htmlFor="vy-name">Full Name *</label>
        <input
          id="vy-name"
          name="name"
          type="text"
          className="vy-input"
          placeholder="Your full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>

      <div className="vy-grid-2">
        <div className="vy-field">
          <label htmlFor="vy-email">Email Address *</label>
          <input
            id="vy-email"
            name="email"
            type="email"
            className="vy-input"
            placeholder="you@yourbusiness.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="vy-field">
          <label htmlFor="vy-phone">Phone / WhatsApp</label>
          <input
            id="vy-phone"
            name="phone"
            type="tel"
            className="vy-input"
            placeholder="+91 98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
      </div>

      <div className="vy-field">
        <label htmlFor="vy-subject">What do you need?</label>
        <select
          id="vy-subject"
          name="subject"
          className="vy-input"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        >
          <option value="Informative Website (₹399/mo)">
            Business Website (Informative — ₹399/mo)
          </option>
          <option value="E-Commerce Storefront (₹499/mo)">
            Online Store (E-Commerce — ₹499/mo)
          </option>
          <option value="Customised Plan & Bespoke Build">
            Custom Website, Android App or Custom Workflow
          </option>
          <option value="General Inquiry">General Question</option>
        </select>
      </div>

      <div className="vy-field">
        <label htmlFor="vy-message">Tell us about your business *</label>
        <textarea
          id="vy-message"
          name="message"
          className="vy-input"
          rows={5}
          placeholder="Share what kind of shop or service you run and what you need on your website..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
        />
      </div>

      <button
        type="submit"
        className="vy-btn vy-btn--primary vy-btn--block"
        disabled={submitting}
      >
        {submitting ? "Sending..." : "Send Message"}
      </button>
    </form>
  );
}
