"use client";

import { useEffect, useRef, useState } from "react";
import type { ClassicEditor as ClassicEditorType } from "ckeditor5";
import "ckeditor5/ckeditor5.css";

/**
 * A form field edited with CKEditor 5 (toolbar on top). The HTML is kept in a hidden input
 * named `name`; the server sanitises it again when saved.
 */
export function CkField({
  name,
  defaultValue = "",
  licenseKey,
  pickImage,
  ariaLabel,
  invalid = false,
  onChange,
}: {
  name: string;
  defaultValue?: string;
  licenseKey: string;
  /** Opens the File Manager; resolves with the chosen image address, or null. */
  pickImage: () => Promise<string | null>;
  ariaLabel?: string;
  invalid?: boolean;
  /** Called with the HTML after every change. */
  onChange?: (html: string) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const picker = useRef(pickImage);
  const changed = useRef(onChange);
  const [ready, setReady] = useState(false);
  // Kept in state: a hidden input's value set by hand would be reset whenever the form re-renders.
  const [data, setData] = useState(defaultValue ?? "");
  useEffect(() => {
    picker.current = pickImage;
    changed.current = onChange;
  });

  useEffect(() => {
    const target = holder.current;
    if (!target) return;
    let cancelled = false;
    let instance: ClassicEditorType | null = null;

    void import("ckeditor5").then(async (ck) => {
      if (cancelled) return;
      class FileManagerImage extends ck.Plugin {
        init() {
          this.editor.ui.componentFactory.add("fileManagerImage", (locale) => {
            const button = new ck.ButtonView(locale);
            button.set({ label: "Image from File Manager", icon: ck.IconImage, tooltip: true });
            button.on("execute", async () => {
              const url = await picker.current();
              if (url) this.editor.execute("insertImage", { source: url });
            });
            return button;
          });
        }
      }
      const mount = document.createElement("div");
      target.replaceChildren(mount);
      const editor = await ck.ClassicEditor.create(mount, {
        licenseKey,
        initialData: defaultValue,
        plugins: [
          ck.Essentials,
          ck.Paragraph,
          ck.Heading,
          ck.Bold,
          ck.Italic,
          ck.Underline,
          ck.Strikethrough,
          ck.Link,
          ck.List,
          ck.BlockQuote,
          ck.Alignment,
          ck.Table,
          ck.TableToolbar,
          ck.HorizontalLine,
          ck.Image,
          ck.ImageToolbar,
          ck.ImageCaption,
          ck.ImageStyle,
          ck.ImageResize,
          ck.ImageInsertViaUrl,
          ck.LinkImage,
          ck.AutoLink,
          ck.MediaEmbed,
          ck.RemoveFormat,
          ck.SourceEditing,
          ck.PasteFromOffice,
          FileManagerImage,
        ],
        toolbar: {
          items: [
            "undo",
            "redo",
            "|",
            "heading",
            "|",
            "bold",
            "italic",
            "underline",
            "strikethrough",
            "removeFormat",
            "|",
            "link",
            "bulletedList",
            "numberedList",
            "alignment",
            "|",
            "blockQuote",
            "insertTable",
            "horizontalLine",
            "fileManagerImage",
            "insertImageViaUrl",
            "mediaEmbed",
            "|",
            "sourceEditing",
          ],
          shouldNotGroupWhenFull: false,
        },
        image: {
          toolbar: ["imageStyle:inline", "imageStyle:block", "imageStyle:side", "|", "toggleImageCaption", "imageTextAlternative", "linkImage"],
        },
        table: { contentToolbar: ["tableColumn", "tableRow", "mergeTableCells"] },
        link: { addTargetToExternalLinks: true, defaultProtocol: "https://" },
      });
      if (cancelled) {
        await editor.destroy();
        return;
      }
      instance = editor;
      if (ariaLabel) editor.editing.view.change((writer) => writer.setAttribute("aria-label", ariaLabel, editor.editing.view.document.getRoot()!));
      editor.model.document.on("change:data", () => {
        setData(editor.getData());
        changed.current?.(editor.getData());
      });
      setReady(true);
    });

    return () => {
      cancelled = true;
      void instance?.destroy();
    };
    // The editor is created once; later prop changes do not recreate it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={`ck-field ${invalid ? "is-invalid" : ""}`}>
      <input type="hidden" name={name} value={data} readOnly />
      {ready ? null : <div className="form-control text-body-secondary">Loading editor…</div>}
      <div ref={holder} />
    </div>
  );
}
