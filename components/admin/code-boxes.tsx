"use client";

import { useRef, useState } from "react";

/**
 * Six one-digit boxes for a verification code. Typing moves to the next box, Backspace to the
 * previous one, and pasting a whole code fills them all. Submits the form when complete.
 */
export function CodeBoxes({ name = "code", autoSubmit = true, disabled = false }: { name?: string; autoSubmit?: boolean; disabled?: boolean }) {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const boxes = useRef<Array<HTMLInputElement | null>>([]);

  function update(next: string[]) {
    setDigits(next);
    if (autoSubmit && next.every(Boolean)) requestAnimationFrame(() => boxes.current[0]?.form?.requestSubmit());
  }

  function fill(index: number, text: string) {
    const clean = text.replace(/\D/g, "");
    if (!clean) return;
    const next = [...digits];
    for (let i = 0; i < clean.length && index + i < 6; i++) next[index + i] = clean[i];
    update(next);
    boxes.current[Math.min(5, index + clean.length)]?.focus();
  }

  return (
    <div className="d-flex justify-content-center gap-2 my-3" role="group" aria-label="6-digit code">
      <input type="hidden" name={name} value={digits.join("")} />
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            boxes.current[index] = element;
          }}
          className="form-control text-center fs-4 fw-semibold code-box"
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={1}
          aria-label={`Digit ${index + 1}`}
          value={digit}
          disabled={disabled}
          autoFocus={index === 0}
          onChange={(event) => {
            const value = event.target.value;
            if (value.length > 1) return fill(index, value);
            const next = [...digits];
            next[index] = value.replace(/\D/g, "");
            update(next);
            if (next[index] && index < 5) boxes.current[index + 1]?.focus();
          }}
          onKeyDown={(event) => {
            if (event.key === "Backspace" && !digits[index] && index > 0) boxes.current[index - 1]?.focus();
          }}
          onPaste={(event) => {
            event.preventDefault();
            fill(index, event.clipboardData.getData("text"));
          }}
        />
      ))}
    </div>
  );
}
