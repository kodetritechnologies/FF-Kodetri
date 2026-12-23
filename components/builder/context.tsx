"use client";

import { createContext, useContext } from "react";
import type { Selection } from "@/lib/builder/tree";
import type { Device, Section } from "@/lib/builder/types";
import type { LayoutNode } from "@/lib/theme/render";
import type { ThemeSectionDef } from "@/lib/theme/types";

export interface BuilderData {
  sliders: Array<{ slug: string; name: string; image: string }>;
  faqs: Array<{ slug: string; title: string; count: number }>;
  forms: Array<{ slug: string; name: string; fields: number }>;
  fileAccess: { canUpload: boolean; canDelete: boolean; siteUrl: string };
  /** The active theme, when there is one: its sections and its header/footer for the canvas. */
  theme: { name: string; sections: ThemeSectionDef[]; frame: LayoutNode[] } | null;
  /** Renders one theme section with the given values; used by the canvas. */
  renderTheme?: (type: string, props: Record<string, unknown>) => Promise<string>;
  /** Shared sections, with how many pages use each. */
  shared: Array<{ id: string; name: string; section: Section; pages: number }>;
  createShared: (name: string, section: Section) => Promise<{ ok: boolean; message: string; shared?: { id: string; name: string } }>;
  /** AI Page Designer: whether AI is set up, and one conversation turn. */
  aiOn?: boolean;
  aiDesign?: import("./ai-designer").AiDesign;
}

export interface BuilderApi {
  sections: Section[];
  /** The newest layout, for handlers that run after other edits (memoised children read this). */
  getSections: () => Section[];
  selection: Selection;
  device: Device;
  preview: boolean;
  data: BuilderData;
  /** Replaces the layout and records an undo step. Changes with the same key in a row share one step. */
  commit: (next: Section[], coalesceKey?: string) => void;
  select: (selection: Selection) => void;
  /** What is being dragged right now, if anything. */
  drag: DragPayload | null;
  setDrag: (payload: DragPayload | null) => void;
}

export type DragPayload =
  | { kind: "new-block"; type: string }
  | { kind: "move-block"; id: string }
  | { kind: "new-section"; widths?: number[]; template?: string; theme?: string }
  | { kind: "move-section"; id: string };

export const BuilderContext = createContext<BuilderApi | null>(null);

export function useBuilder(): BuilderApi {
  const api = useContext(BuilderContext);
  if (!api) throw new Error("useBuilder must be used inside the visual editor");
  return api;
}
