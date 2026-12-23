"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import { regionOptionsAction, saveWarehouseAction } from "./actions";

export interface WarehouseValues {
  id?: string;
  name: string;
  status: string;
  description: string;
  phone: string;
  email: string;
  emergencyContact: string;
  address: string;
  country: string;
  state: string;
  city: string;
  pincode: string;
  latitude: string;
  longitude: string;
  isDefault: boolean;
}

type Option = { id: string; name: string };

/** A select filled from the regions under `parent` (countries when parent is null). */
function RegionSelect({ name, label, parent, value, onChange, error, disabled }: { name: string; label: string; parent: string | null; value: string; onChange: (value: string) => void; error?: string; disabled?: boolean }) {
  const [options, setOptions] = useState<Option[]>([]);
  useEffect(() => {
    let live = true;
    if (disabled) return;
    void regionOptionsAction(parent).then((rows) => live && setOptions(rows));
    return () => {
      live = false;
    };
  }, [parent, disabled]);
  return (
    <div>
      <label htmlFor={name} className="form-label">
        {label}
        {name === "country" ? <span className="text-danger"> *</span> : null}
      </label>
      {/* The value goes in a hidden field: React resets a named select after a failed submit. */}
      <input type="hidden" name={name} value={disabled ? "" : value} />
      <select id={name} className={`form-select ${error ? "is-invalid" : ""}`} value={disabled ? "" : value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        <option value="">Select {label}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
        {value && !options.some((option) => option.id === value) && !disabled ? <option value={value}>…</option> : null}
      </select>
      {error ? <div className="invalid-feedback">{error}</div> : null}
    </div>
  );
}

const STATUSES = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "maintenance", label: "Under Maintenance" },
  { value: "full", label: "Full" },
];

export function WarehouseForm({ values }: { values: WarehouseValues }) {
  const [state, action, fieldsKey] = useFormAction(saveWarehouseAction);
  const errors = state.fieldErrors ?? {};
  const kept = (name: string, fallback: string) => keptValue(state, name, fallback);
  const [country, setCountry] = useState(values.country);
  const [region, setRegion] = useState(values.state);
  const [city, setCity] = useState(values.city);

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {values.id ? <input type="hidden" name="id" value={values.id} /> : null}
      <div className="row g-3" key={fieldsKey}>
        <div className="col-lg-8">
          <div className="card mb-3">
            <div className="card-header card-header-dark">Warehouse Information</div>
            <div className="card-body row g-3">
              <div className="col-md-8">
                <label htmlFor="name" className="form-label">
                  Warehouse Name <span className="text-danger">*</span>
                </label>
                <input id="name" name="name" className={`form-control ${errors.name ? "is-invalid" : ""}`} placeholder="e.g. Main Hub" maxLength={150} defaultValue={kept("name", values.name)} />
                <FieldNote state={state} name="name" />
              </div>
              <div className="col-md-4">
                <label htmlFor="status" className="form-label">
                  Status
                </label>
                <select id="status" name="status" className="form-select" defaultValue={kept("status", values.status)}>
                  {STATUSES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-12">
                <label htmlFor="description" className="form-label">
                  Description
                </label>
                <textarea id="description" name="description" rows={2} className="form-control" maxLength={1000} defaultValue={kept("description", values.description)} />
              </div>
            </div>
          </div>
          <div className="card mb-3">
            <div className="card-header card-header-dark">Address Information</div>
            <div className="card-body row g-3">
              <div className="col-12">
                <label htmlFor="address" className="form-label">
                  Street Address <span className="text-danger">*</span>
                </label>
                <input id="address" name="address" className={`form-control ${errors.address ? "is-invalid" : ""}`} maxLength={300} defaultValue={kept("address", values.address)} />
                <FieldNote state={state} name="address" />
              </div>
              <div className="col-md-4">
                <RegionSelect
                  name="country"
                  label="Country"
                  parent={null}
                  value={country}
                  error={errors.country}
                  onChange={(value) => {
                    setCountry(value);
                    setRegion("");
                    setCity("");
                  }}
                />
              </div>
              <div className="col-md-4">
                <RegionSelect
                  name="state"
                  label="State"
                  parent={country || null}
                  disabled={!country}
                  value={region}
                  onChange={(value) => {
                    setRegion(value);
                    setCity("");
                  }}
                />
              </div>
              <div className="col-md-4">
                <RegionSelect name="city" label="City" parent={region || null} disabled={!region} value={city} onChange={setCity} />
              </div>
              <div className="col-md-4">
                <label htmlFor="pincode" className="form-label">
                  Pincode <span className="text-danger">*</span>
                </label>
                <input id="pincode" name="pincode" className={`form-control ${errors.pincode ? "is-invalid" : ""}`} maxLength={20} defaultValue={kept("pincode", values.pincode)} />
                <FieldNote state={state} name="pincode" />
              </div>
              <div className="col-md-4">
                <label htmlFor="latitude" className="form-label">
                  Latitude
                </label>
                <input id="latitude" name="latitude" className={`form-control ${errors.latitude ? "is-invalid" : ""}`} defaultValue={kept("latitude", values.latitude)} />
                <FieldNote state={state} name="latitude" />
              </div>
              <div className="col-md-4">
                <label htmlFor="longitude" className="form-label">
                  Longitude
                </label>
                <input id="longitude" name="longitude" className={`form-control ${errors.longitude ? "is-invalid" : ""}`} defaultValue={kept("longitude", values.longitude)} />
                <FieldNote state={state} name="longitude" />
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card mb-3">
            <div className="card-header card-header-dark">Contact Details</div>
            <div className="card-body u-stack">
              <div>
                <label htmlFor="phone" className="form-label">
                  Phone Number <span className="text-danger">*</span>
                </label>
                <input id="phone" name="phone" className={`form-control ${errors.phone ? "is-invalid" : ""}`} maxLength={30} defaultValue={kept("phone", values.phone)} />
                <FieldNote state={state} name="phone" />
              </div>
              <div>
                <label htmlFor="email" className="form-label">
                  Email
                </label>
                <input id="email" name="email" type="email" className={`form-control ${errors.email ? "is-invalid" : ""}`} maxLength={150} defaultValue={kept("email", values.email)} />
                <FieldNote state={state} name="email" />
              </div>
              <div>
                <label htmlFor="emergency_contact" className="form-label">
                  Emergency Contact
                </label>
                <input id="emergency_contact" name="emergency_contact" className="form-control" maxLength={30} defaultValue={kept("emergency_contact", values.emergencyContact)} />
              </div>
              <div className="form-check">
                <input className="form-check-input" type="checkbox" id="is_default" name="is_default" defaultChecked={keptChecked(state, "is_default", values.isDefault)} />
                <label className="form-check-label" htmlFor="is_default">
                  Set as Default Warehouse
                </label>
                <div className="form-text">New stock and website orders use the default warehouse.</div>
              </div>
              <div className="d-flex gap-2">
                <SubmitButton>{values.id ? "Update" : "Create"}</SubmitButton>
                <Link href="/admin/warehouses" className="btn btn-secondary text-white">
                  Cancel
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
