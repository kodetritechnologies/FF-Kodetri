"use client";

import { useEffect, useMemo, useState } from "react";
import { regionChildrenAction } from "@/app/admin/(panel)/dynamic-module/[slug]/actions";
import { regionLevelOf, type ModuleField, type RegionLevel } from "@/lib/modules/fields";

export interface Choice {
  id: string;
  name: string;
  parent?: string;
}

/** Several values from a list: chosen ones as chips, the rest in a dropdown. Submits one hidden input per value. */
export function MultiPick({
  name,
  options,
  initial = [],
  value,
  onChange,
  placeholder = "Add…",
  invalid,
  disabled,
  id,
}: {
  /** Without a name no hidden inputs are written (the parent submits the values). */
  name?: string;
  options: Choice[];
  initial?: string[];
  /** Controlled use: the chosen values and a callback. */
  value?: string[];
  onChange?: (values: string[]) => void;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  id?: string;
}) {
  const [own, setOwn] = useState<string[]>(initial.filter((item) => options.some((option) => option.id === item)));
  const picked = value ?? own;
  const setPicked = (change: (current: string[]) => string[]) => {
    const next = change(picked);
    if (value === undefined) setOwn(next);
    onChange?.(next);
  };
  const rest = options.filter((option) => !picked.includes(option.id));
  const label = (value: string) => options.find((option) => option.id === value)?.name ?? value;
  return (
    <div className={`dm-multipick form-control ${invalid ? "is-invalid" : ""}`}>
      {name ? picked.map((item) => <input key={item} type="hidden" name={name} value={item} />) : null}
      <div className="d-flex flex-wrap gap-1 align-items-center">
        {picked.map((item) => (
          <span key={item} className="badge text-bg-primary d-inline-flex align-items-center gap-1">
            {label(item)}
            <button type="button" className="btn-close btn-close-white" style={{ fontSize: "0.55rem" }} aria-label={`Remove ${label(item)}`} onClick={() => setPicked((current) => current.filter((entry) => entry !== item))} />
          </span>
        ))}
        <select
          id={id}
          className="form-select form-select-sm border-0 w-auto flex-grow-1 shadow-none"
          value=""
          disabled={disabled}
          aria-label={placeholder}
          onChange={(event) => event.target.value && setPicked((current) => [...current, event.target.value])}
        >
          <option value="">{rest.length ? placeholder : options.length ? "All chosen" : "Nothing to choose"}</option>
          {rest.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

/** Categories as a tree of tick boxes (radio buttons when only one may be chosen). */
export function CategoryTree({ name, nodes, initial, multiple }: { name: string; nodes: Choice[]; initial: string[]; multiple: boolean }) {
  const [picked, setPicked] = useState<string[]>(initial);
  const children = useMemo(() => {
    const map = new Map<string, Choice[]>();
    const ids = new Set(nodes.map((node) => node.id));
    for (const node of nodes) {
      const parent = node.parent && ids.has(node.parent) ? node.parent : "";
      map.set(parent, [...(map.get(parent) ?? []), node]);
    }
    return map;
  }, [nodes]);

  const branch = (parent: string) => (
    <ul>
      {(children.get(parent) ?? []).map((node) => (
        <li key={node.id}>
          <label className="form-check-label">
            <input
              type={multiple ? "checkbox" : "radio"}
              className="form-check-input me-1"
              name={multiple ? undefined : `${name}__radio`}
              checked={picked.includes(node.id)}
              onChange={(event) =>
                setPicked((current) => (multiple ? (event.target.checked ? [...current, node.id] : current.filter((item) => item !== node.id)) : [node.id]))
              }
            />
            {node.name}
          </label>
          {children.has(node.id) ? branch(node.id) : null}
        </li>
      ))}
    </ul>
  );

  if (nodes.length === 0) return <div className="form-control text-body-secondary">No categories of this type yet (Master → Category).</div>;
  return (
    <div className="dm-tree">
      {picked.map((value) => (
        <input key={value} type="hidden" name={name} value={value} />
      ))}
      {branch("")}
      {!multiple && picked.length ? (
        <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setPicked([])}>
          Clear
        </button>
      ) : null}
    </div>
  );
}

export interface RegionNode {
  id: string;
  name: string;
  type: string;
  parent: string;
}

const LEVEL_LABEL: Record<RegionLevel, string> = { country: "Country", state: "State", city: "City" };

/**
 * Country → State → City. "Tag" shows one dropdown per level (several values each in Multiple
 * mode); "Tree" shows the regions as a tree of tick boxes that opens level by level.
 * Submits one hidden input per chosen region.
 */
export function RegionPicker({ field, name, initial, invalid }: { field: ModuleField; name: string; initial: RegionNode[]; invalid?: boolean }) {
  const levels = field.region_levels?.length ? field.region_levels : (["country"] as RegionLevel[]);
  const [known, setKnown] = useState<RegionNode[]>(initial);
  const [picked, setPicked] = useState<string[]>(initial.map((node) => node.id));
  const [loaded, setLoaded] = useState<Set<string>>(new Set());
  const [openNodes, setOpenNodes] = useState<Set<string>>(new Set());

  function remember(rows: RegionNode[], parents: string[]) {
    setKnown((current) => {
      const ids = new Set(current.map((node) => node.id));
      return [...current, ...rows.filter((row) => !ids.has(row.id))];
    });
    setLoaded((current) => new Set([...current, ...parents]));
  }

  /** Loads the children of these regions (once each). */
  async function load(parents: string[]) {
    const missing = parents.filter((parent) => !loaded.has(parent));
    if (missing.length === 0) return;
    remember(await regionChildrenAction(missing), missing);
  }

  // Countries, and the children of what is already chosen.
  useEffect(() => {
    void (async () => {
      const chosen = initial.map((node) => node.id);
      const [countries, more] = await Promise.all([regionChildrenAction([]), chosen.length ? regionChildrenAction(chosen) : Promise.resolve([])]);
      remember([...countries, ...more], ["root", ...chosen]);
    })();
    // Runs once when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const levelOf = (node: RegionNode) => regionLevelOf(node.type);
  const node = (id: string) => known.find((item) => item.id === id);
  const pickedAt = (level: RegionLevel) => picked.filter((id) => {
    const found = node(id);
    return found ? levelOf(found) === level : false;
  });

  /** Sets the choice at one level; deeper choices that no longer sit under it are dropped. */
  function setLevel(level: RegionLevel, ids: string[]) {
    const index = levels.indexOf(level);
    const next = new Set<string>();
    for (const id of picked) {
      const found = node(id);
      const at = found ? levels.indexOf(levelOf(found) as RegionLevel) : -1;
      if (at >= 0 && at < index) next.add(id);
      if (at > index) {
        let parent = found;
        while (parent && levelOf(parent) !== level) parent = node(parent.parent);
        if (parent && ids.includes(parent.id)) next.add(id);
      }
    }
    ids.forEach((id) => next.add(id));
    setPicked([...next]);
    if (index + 1 < levels.length && ids.length) void load(ids);
  }

  const hidden = picked.map((id) => <input key={id} type="hidden" name={name} value={id} />);

  if (field.display === "tree") {
    const branch = (parent: string, depth: number): React.ReactNode => {
      const rows = known.filter((item) => (parent ? item.parent === parent : levelOf(item) === "country")).filter((item) => levels.includes(levelOf(item) as RegionLevel));
      if (rows.length === 0)
        return parent ? (
          <ul>
            <li className="small text-body-secondary">Nothing below</li>
          </ul>
        ) : null;
      return (
        <ul>
          {rows.map((item) => {
            const canOpen = depth + 1 < levels.length;
            const open = openNodes.has(item.id) && loaded.has(item.id);
            return (
              <li key={item.id}>
                {canOpen ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-link p-0 me-1 text-decoration-none"
                    aria-label={open ? `Close ${item.name}` : `Open ${item.name}`}
                    onClick={async () => {
                      await load([item.id]);
                      setOpenNodes((current) => {
                        const next = new Set(current);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      });
                    }}
                  >
                    <i className={`bi bi-${open ? "dash" : "plus"}-square`} aria-hidden="true" />
                  </button>
                ) : (
                  <span className="d-inline-block me-1" style={{ width: 16 }} />
                )}
                <label className="form-check-label">
                  <input
                    type={field.multiple ? "checkbox" : "radio"}
                    className="form-check-input me-1"
                    name={field.multiple ? undefined : `${name}__radio`}
                    checked={picked.includes(item.id)}
                    onChange={(event) =>
                      setPicked((current) => (field.multiple ? (event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id)) : [item.id]))
                    }
                  />
                  {item.name}
                </label>
                {open ? branch(item.id, depth + 1) : null}
              </li>
            );
          })}
        </ul>
      );
    };
    return (
      <div className={`dm-tree ${invalid ? "border-danger" : ""}`}>
        {hidden}
        {known.length === 0 ? <div className="small text-body-secondary">No regions yet (Master → Region).</div> : branch("", 0)}
      </div>
    );
  }

  return (
    <div className="row g-2">
      {hidden}
      {levels.map((level, index) => {
        const parentLevel = levels[index - 1];
        const parents = parentLevel ? pickedAt(parentLevel) : [];
        const options = known.filter((item) => levelOf(item) === level && (!parentLevel || parents.includes(item.parent)));
        const disabled = Boolean(parentLevel) && parents.length === 0;
        const placeholder = disabled ? `Choose a ${LEVEL_LABEL[parentLevel!]} first` : `Select ${LEVEL_LABEL[level]}`;
        return (
          <div key={level} className={`col-md-${12 / levels.length}`}>
            {field.multiple ? (
              <MultiPick options={options} value={pickedAt(level)} onChange={(ids) => setLevel(level, ids)} placeholder={placeholder} disabled={disabled} invalid={invalid} />
            ) : (
              <select
                className={`form-select ${invalid ? "is-invalid" : ""}`}
                aria-label={LEVEL_LABEL[level]}
                value={pickedAt(level)[0] ?? ""}
                disabled={disabled}
                onChange={(event) => setLevel(level, event.target.value ? [event.target.value] : [])}
              >
                <option value="">{placeholder}</option>
                {options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        );
      })}
    </div>
  );
}
