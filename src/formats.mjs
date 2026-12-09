// Formats: each folder under formats/ has a manifest.json (the single source of truth for its slots).
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const FORMATS_DIR = join(ROOT, "formats");
export const MAX_LOOP_SECONDS = 8;

export function loadFormats(dir = FORMATS_DIR) {
  const out = {};
  for (const name of readdirSync(dir)) {
    const m = join(dir, name, "manifest.json");
    if (!existsSync(m)) continue;
    const manifest = JSON.parse(readFileSync(m, "utf8"));
    out[manifest.id] = { ...manifest, dir: join(dir, name) };
  }
  return out;
}
