import "server-only";
import fs from "fs";
import path from "path";
import { Reader, type CountryResponse } from "mmdb-lib";
import { isPublicAddress } from "@/lib/http/public-fetch";
import { createLogger } from "@/lib/logger";

const logger = createLogger("geoip");

/**
 * The visitor's country from an IP address, read from a MaxMind-format database file (.mmdb:
 * GeoLite2 / GeoIP2 Country or City, DB-IP Lite, ...). Used when no CDN header (cf-ipcountry and
 * similar) gives the country. The file is named by GEOIP_DB in .env.local; without it nothing is
 * looked up. A replaced file is picked up within a minute, without a restart.
 */
const RECHECK_MS = 60_000;
let state: { file: string; stamp: number; checked: number; reader: Reader<CountryResponse> | null } | null = null;

function databaseFile(): string {
  const value = (process.env.GEOIP_DB ?? "").trim();
  return value ? path.resolve(/* turbopackIgnore: true */ process.cwd(), value) : "";
}

function reader(): Reader<CountryResponse> | null {
  const file = databaseFile();
  if (!file) return null;
  const now = Date.now();
  if (state && state.file === file && now - state.checked < RECHECK_MS) return state.reader;
  let stamp = -1;
  try {
    stamp = fs.statSync(/* turbopackIgnore: true */ file).mtimeMs;
  } catch {
    if (!state || state.file !== file || state.stamp !== -1) logger.warn("The GEOIP_DB file was not found; countries come from CDN headers only.", { file });
    state = { file, stamp: -1, checked: now, reader: null };
    return null;
  }
  if (state && state.file === file && state.stamp === stamp) {
    state.checked = now;
    return state.reader;
  }
  let loaded: Reader<CountryResponse> | null = null;
  try {
    loaded = new Reader<CountryResponse>(fs.readFileSync(/* turbopackIgnore: true */ file));
  } catch (error) {
    logger.warn("The GEOIP_DB file could not be read (is it a .mmdb file?).", { file, error: (error as Error).message });
  }
  state = { file, stamp, checked: now, reader: loaded };
  return loaded;
}

/** Two-letter country code (e.g. "IN") of a public IP address, or "" when unknown. */
export function countryFromIp(ip: string): string {
  const address = String(ip ?? "").trim();
  if (!address || !isPublicAddress(address)) return "";
  const db = reader();
  if (!db) return "";
  try {
    const found = db.get(address);
    const code = String(found?.country?.iso_code ?? found?.registered_country?.iso_code ?? "").toUpperCase();
    return /^[A-Z]{2}$/.test(code) ? code : "";
  } catch {
    return "";
  }
}
