"use client";

import { FieldNote, FormField, FormMessage, SubmitButton, keptValue, useFormAction } from "@/components/admin/form";
import { inviteMemberAction } from "./actions";

export function InviteForm({ roles }: { roles: Array<{ id: string; name: string }> }) {
  const [state, action, fieldsKey] = useFormAction(inviteMemberAction);
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <div key={fieldsKey} className="u-grid-4 mb-3">
        <FormField name="firstName" label="First name" state={state} required />
        <FormField name="lastName" label="Last name" state={state} />
        <FormField name="email" label="Email" type="email" state={state} required />
        <div>
          <label htmlFor="role" className="form-label">
            Role<span className="text-danger"> *</span>
          </label>
          <select id="role" name="role" className="form-select" defaultValue={keptValue(state, "role", "")}>
            <option value="" disabled>
              Choose a role
            </option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
          <FieldNote state={state} name="role" />
        </div>
      </div>
      <SubmitButton>Send invitation</SubmitButton>
    </form>
  );
}
