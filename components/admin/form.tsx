"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { emptyFormState, type FormState } from "@/lib/form-state";

const NEVER_KEPT = /password|secret|token/i;

/**
 * useActionState for our forms. After a submit the browser resets every field, so on a failed
 * submit this keeps what was typed (see FormState.values) and the fields show it again.
 * Put the returned `fieldsKey` as `key` on the element that wraps the fields.
 */
export function useFormAction(action: (prev: FormState, formData: FormData) => Promise<FormState>) {
  const [state, formAction, pending] = useActionState(async (prev: FormState, formData: FormData) => {
    const result = (await action(prev, formData)) ?? {};
    if (result.ok) return result;
    const values: Record<string, string> = {};
    for (const [name, value] of formData.entries()) {
      if (typeof value === "string" && !NEVER_KEPT.test(name)) values[name] = value;
    }
    return { ...result, values, attempt: (prev.attempt ?? 0) + 1 };
  }, emptyFormState);
  return [state, formAction, `fields-${state.attempt ?? 0}`, pending] as const;
}

/** The value a field should start with: what was typed last time, else the saved value. */
export function keptValue(state: FormState | undefined, name: string, fallback: string): string {
  return state?.values ? (state.values[name] ?? "") : fallback;
}

export function keptChecked(state: FormState | undefined, name: string, fallback: boolean): boolean {
  return state?.values ? state.values[name] === "on" : fallback;
}

export function SubmitButton({
  children,
  variant = "default",
  size = "default",
  className,
  name,
  value,
}: {
  children: ReactNode;
  variant?: "default" | "outline" | "destructive" | "secondary" | "ghost" | "light" | "success";
  size?: "default" | "sm" | "lg";
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} disabled={pending} className={className} name={name} value={value}>
      {pending ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
      {children}
    </Button>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  const text = state.error || (state.ok && state.message ? state.message : "");
  const isError = Boolean(state.error);
  const sig = `${isError ? "e" : "s"}:${text}:${state.attempt ?? 0}`;
  const [hiddenSig, setHiddenSig] = useState("");

  useEffect(() => {
    if (!text) return;
    const timer = window.setTimeout(() => setHiddenSig(sig), 2000);
    return () => window.clearTimeout(timer);
  }, [sig, text]);

  if (!text || hiddenSig === sig) return null;

  return (
    <div className={`alert ${isError ? "alert-danger" : "alert-success"}`} role="alert">
      {text}
    </div>
  );
}

/** Error text under a field, or its hint when there is no error. */
export function FieldNote({ state, name, hint }: { state?: FormState; name: string; hint?: string }) {
  const error = state?.fieldErrors?.[name];
  if (error) {
    return (
      <div className="invalid-feedback d-block" role="alert">
        {error}
      </div>
    );
  }
  return hint ? <div className="form-text">{hint}</div> : null;
}

export function FormField({
  name,
  label,
  state,
  type = "text",
  defaultValue,
  required,
  autoComplete,
  hint,
  disabled,
  placeholder,
  maxLength,
}: {
  name: string;
  label: string;
  state?: FormState;
  type?: "text" | "email" | "password" | "tel" | "url" | "number" | "date" | "datetime-local";
  defaultValue?: string;
  required?: boolean;
  autoComplete?: string;
  hint?: string;
  disabled?: boolean;
  placeholder?: string;
  maxLength?: number;
}) {
  const error = state?.fieldErrors?.[name];
  return (
    <div>
      <label htmlFor={name} className="form-label">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        className={`form-control ${error ? "is-invalid" : ""}`}
        defaultValue={disabled ? defaultValue : keptValue(state, name, defaultValue ?? "")}
        autoComplete={autoComplete}
        disabled={disabled}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
      />
      <FieldNote state={state} name={name} hint={hint} />
    </div>
  );
}

export const selectClass = "form-select";
