"use client";

import { useEffect, useRef } from "react";
import type { InlineEditor as InlineEditorType } from "ckeditor5";
import "ckeditor5/ckeditor5.css";

/**
 * One column's text. Shows the HTML; while `active`, CKEditor 5 (inline) edits it in place.
 * `onLive` reports every change (for the hidden form field) and `onDone` the final HTML.
 */
export function CellEditor({
  html,
  active,
  licenseKey,
  onLive,
  onDone,
  pickImage,
}: {
  html: string;
  active: boolean;
  licenseKey: string;
  onLive: (html: string) => void;
  onDone: (html: string) => void;
  /** Opens the File Manager; resolves with the chosen image address, or null. */
  pickImage: () => Promise<string | null>;
}) {
  const element = useRef<HTMLDivElement>(null);
  const editor = useRef<InlineEditorType | null>(null);
  const callbacks = useRef({ onLive, onDone, pickImage });
  useEffect(() => {
    callbacks.current = { onLive, onDone, pickImage };
  });

  useEffect(() => {
    const target = element.current;
    if (!active || !target) return;
    let cancelled = false;

    void import("ckeditor5").then(async (ck) => {
      if (cancelled) return;
      // A toolbar button that inserts an image from this site's File Manager.
      class FileManagerImage extends ck.Plugin {
        init() {
          this.editor.ui.componentFactory.add("fileManagerImage", (locale) => {
            const button = new ck.ButtonView(locale);
            button.set({ label: "Image from File Manager", icon: ck.IconImage, tooltip: true });
            button.on("execute", async () => {
              const url = await callbacks.current.pickImage();
              if (url) this.editor.execute("insertImage", { source: url });
            });
            return button;
          });
        }
      }
      // Starting text of a new column disappears when you start writing, as on the reference editor.
      if (target.textContent?.trim() === "Lorem initius...") target.innerHTML = "<p>&nbsp;</p>";
      const instance = await ck.InlineEditor.create(target, {
        licenseKey,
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
          ck.GeneralHtmlSupport,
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
          toolbar: [
            "imageStyle:inline",
            "imageStyle:block",
            "imageStyle:side",
            "|",
            "toggleImageCaption",
            "imageTextAlternative",
            "linkImage",
          ],
        },
        table: { contentToolbar: ["tableColumn", "tableRow", "mergeTableCells"] },
        link: { addTargetToExternalLinks: true, defaultProtocol: "https://" },
        // Keep the classes and styles already in the page's HTML (Bootstrap utilities and the like).
        htmlSupport: { allow: [{ name: /.*/, classes: true, styles: true }] },
      });
      if (cancelled) {
        await instance.destroy();
        return;
      }
      editor.current = instance;
      instance.model.document.on("change:data", () => callbacks.current.onLive(instance.getData()));
      instance.editing.view.focus();
    });

    return () => {
      cancelled = true;
      const instance = editor.current;
      editor.current = null;
      if (instance) {
        const data = instance.getData();
        void instance.destroy().then(() => callbacks.current.onDone(data));
      }
    };
  }, [active, licenseKey]);

  // React fills the cell only while CKEditor is not in charge of it.
  useEffect(() => {
    if (!active && element.current && element.current.innerHTML !== html)
      element.current.innerHTML = html;
  }, [html, active]);

  return <div ref={element} className="ge-content" />;
}
