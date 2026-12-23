/** Shape returned by form Server Actions and read with useActionState. */
export interface FormState {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  /**
   * What the person typed, kept after a failed submit so the form does not come back empty.
   * Filled in by useFormAction in the browser; passwords and secrets are never included.
   */
  values?: Record<string, string>;
  /** Counts failed submits; used to re-create the fields with the kept values. */
  attempt?: number;
}

export const emptyFormState: FormState = {};
