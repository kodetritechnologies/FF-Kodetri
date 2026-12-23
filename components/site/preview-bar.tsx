/** The strip at the top of a draft preview, so it is never mistaken for the live page. */
export function PreviewBar({ name, isDraft }: { name: string; isDraft: boolean }) {
  return (
    <div style={{ position: "sticky", top: 0, zIndex: 2147483000, padding: "8px 16px", font: "600 14px/1.4 system-ui, sans-serif", color: "#1f2937", background: "#fde68a", textAlign: "center" }} role="status">
      Preview of “{name}”: {isDraft ? "unpublished draft. Visitors do not see these changes until you publish." : "no draft; this is the published page."}
    </div>
  );
}
