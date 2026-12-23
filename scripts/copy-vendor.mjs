// Copies styles and icons from installed packages into public/, so pages can load them by URL.
import { copyFileSync, cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  ["node_modules/@coreui/icons/sprites/free.svg", "public/vendor/coreui/free.svg"],
  ["node_modules/@coreui/coreui/dist/css/coreui.min.css", "public/vendor/coreui/coreui.min.css"],
  ["node_modules/bootstrap-icons/font/bootstrap-icons.min.css", "public/vendor/bootstrap-icons/bootstrap-icons.min.css"],
];

for (const [from, to] of files) {
  mkdirSync(dirname(join(root, to)), { recursive: true });
  copyFileSync(join(root, from), join(root, to));
}

cpSync(join(root, "node_modules/bootstrap-icons/font/fonts"), join(root, "public/vendor/bootstrap-icons/fonts"), { recursive: true });
