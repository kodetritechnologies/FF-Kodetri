"use client";

import Link from "next/link";
import {
  FormField,
  FormMessage,
  SubmitButton,
  keptChecked,
  useFormAction,
} from "@/components/admin/form";
import type { FormState } from "@/lib/form-state";
import { ACTIONS, type Action, type GrantableModule, type PermissionSet } from "@/lib/permissions";

const ACTION_LABEL: Record<Action, string> = {
  view: "View",
  create: "Create",
  update: "Edit",
  delete: "Delete",
  trash: "Trash",
};

export function RoleForm({
  action,
  role,
  grantable,
  modules,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  role?: {
    id: string;
    name: string;
    description: string;
    permissions: Record<string, Partial<PermissionSet>>;
  };
  /** "Module:action" pairs the signed-in admin is allowed to hand out. */
  grantable: string[];
  /** Every module that can be granted, Module Builder modules included. */
  modules: GrantableModule[];
}) {
  const [state, formAction, fieldsKey] = useFormAction(action);
  const allowed = new Set(grantable);
  const groups = [...new Set(modules.map((mod) => mod.group))];

  return (
    <form action={formAction} className="u-medium" noValidate>
      <FormMessage state={state} />
      {role ? <input type="hidden" name="id" value={role.id} /> : null}
      <div key={fieldsKey}>
        <div className="card mb-3">
          <div className="card-header bg-white fw-semibold">Role details</div>
          <div className="card-body u-grid-2">
            <FormField name="name" label="Role name" defaultValue={role?.name} state={state} required />
            <FormField name="description" label="Description" defaultValue={role?.description} state={state} />
          </div>
        </div>

        <div className="card mb-3">
          <div className="card-header bg-white fw-semibold">Permissions</div>
          <div className="table-responsive">
            <table className="table mb-0">
              <thead>
                <tr>
                  <th>Module</th>
                  {ACTIONS.map((name) => (
                    <th key={name} className="text-center">
                      {ACTION_LABEL[name]}
                    </th>
                  ))}
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group}>
                  <tr>
                    <td colSpan={ACTIONS.length + 1} className="bg-body-tertiary text-uppercase fw-semibold small text-body-secondary">
                      {group}
                    </td>
                  </tr>
                  {modules.filter((mod) => mod.group === group).map((mod) => (
                    <tr key={mod.key}>
                      <td className="fw-medium">{mod.label}</td>
                      {ACTIONS.map((name) => {
                        const supported = (mod.actions as readonly Action[]).includes(name);
                        const pair = `${mod.key}:${name}`;
                        return (
                          <td key={name} className="text-center">
                            {supported ? (
                              <input
                                type="checkbox"
                                name={`perm:${pair}`}
                                className="form-check-input"
                                defaultChecked={keptChecked(state, `perm:${pair}`, role?.permissions[mod.key]?.[name] === true)}
                                disabled={!allowed.has(pair)}
                                aria-label={`${ACTION_LABEL[name]} ${mod.label}`}
                              />
                            ) : (
                              <span className="text-body-secondary">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
          <div className="card-footer bg-white text-body-secondary small">
            Any permission on a module also gives View. Greyed-out boxes are permissions you do not have yourself.
          </div>
        </div>
      </div>

      <div className="d-flex gap-2">
        <SubmitButton>{role ? "Update" : "Submit"}</SubmitButton>
        <Link href="/admin/roles" className="btn btn-secondary text-white">
          Cancel
        </Link>
      </div>
    </form>
  );
}
