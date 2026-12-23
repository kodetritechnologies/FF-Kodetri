"use client";

import { FormField, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import { changePasswordAction, updateProfileAction } from "./actions";

export function ProfileForm({
  values,
}: {
  values: { firstName: string; lastName: string; phone: string; email: string; address: { street: string; city: string; state: string; country: string; zip: string } };
}) {
  const [state, action, fieldsKey] = useFormAction(updateProfileAction);
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <div key={fieldsKey} className="u-grid-2 mb-3">
        <FormField
          name="firstName"
          label="First name"
          defaultValue={values.firstName}
          autoComplete="given-name"
          state={state}
          required
        />
        <FormField
          name="lastName"
          label="Last name"
          defaultValue={values.lastName}
          autoComplete="family-name"
          state={state}
        />
        <FormField
          name="email"
          label="Email"
          type="email"
          defaultValue={values.email}
          disabled
          hint="The sign-in email cannot be changed here."
        />
        <FormField
          name="phone"
          label="Phone"
          type="tel"
          defaultValue={values.phone}
          autoComplete="tel"
          state={state}
          hint="With the country code, e.g. +919876543210. SMS and WhatsApp notifications are sent here."
        />
      </div>
      <div key={`address-${fieldsKey}`} className="mb-3">
        <div className="fw-semibold small mb-2">Address</div>
        <div className="mb-2">
          <FormField name="street" label="Street" defaultValue={values.address.street} autoComplete="street-address" state={state} />
        </div>
        <div className="u-grid-2">
          <FormField name="city" label="City" defaultValue={values.address.city} autoComplete="address-level2" state={state} />
          <FormField name="state" label="State" defaultValue={values.address.state} autoComplete="address-level1" state={state} />
          <FormField name="country" label="Country" defaultValue={values.address.country} autoComplete="country-name" state={state} />
          <FormField name="zip" label="ZIP / Postal code" defaultValue={values.address.zip} autoComplete="postal-code" state={state} />
        </div>
      </div>
      <SubmitButton>Update</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useFormAction(changePasswordAction);
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <div className="u-grid-3 mb-3">
        <FormField
          name="currentPassword"
          label="Current password"
          type="password"
          autoComplete="current-password"
          state={state}
          required
        />
        <FormField
          name="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          state={state}
          required
          hint="At least 8 characters, with a letter and a number."
        />
        <FormField
          name="confirmPassword"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          state={state}
          required
        />
      </div>
      <SubmitButton>Change password</SubmitButton>
    </form>
  );
}
