/**
 * Custom Field groups: extra fields added to the edit screens of Pages or Blogs. Plain data,
 * shared by the admin screens (browser) and the server.
 */
export type CustomFieldType = "text" | "textarea" | "number" | "file";
export type FileReturnType = "url" | "id" | "array";

export interface CustomFieldDef {
  id: string;
  label: string;
  /** Key the value is saved under. Lowercase letters, numbers and "_". */
  name: string;
  type: CustomFieldType;
  default_value: string;
  required: boolean;
  /** Text and textarea: the most characters allowed (0 = no limit). */
  char_limit: number;
  /** File: what the website gets: the file's address, its id, or a list of addresses (gallery). */
  file_return_type: FileReturnType;
  /** File in gallery mode: the most files (0 = 10). */
  upload_length: number;
  /** File: the largest file in MB (0 = no limit beyond the File Manager's own). */
  max_size_mb: number;
}

export const CUSTOM_FIELD_MODULES = [
  { value: "pages", label: "Pages" },
  { value: "blog", label: "Blog" },
  { value: "products", label: "Products" },
] as const;

export type CustomFieldModule = (typeof CUSTOM_FIELD_MODULES)[number]["value"];

export const CUSTOM_FIELD_TYPES: Array<{ value: CustomFieldType; label: string }> = [
  { value: "text", label: "Text" },
  { value: "textarea", label: "Textarea" },
  { value: "number", label: "Number" },
  { value: "file", label: "File Upload" },
];

export const FILE_RETURN_TYPES: Array<{ value: FileReturnType; label: string }> = [
  { value: "url", label: "File URL (Recommended)" },
  { value: "id", label: "File ID" },
  { value: "array", label: "File Array (Gallery Mode)" },
];

export const CF_NAME = /^[a-z][a-z0-9_]{0,49}$/;

/** A custom field as the edit screen of a page or blog shows it. */
export interface CustomFieldInput extends CustomFieldDef {
  /** Saved value: text, or the chosen files. */
  value: string;
  files: Array<{ id: string; url: string; name: string; isImage: boolean }>;
}

export interface CustomFieldGroupView {
  id: string;
  name: string;
  fields: CustomFieldInput[];
}
