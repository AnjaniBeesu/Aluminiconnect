#!/usr/bin/env node
/**
 * Normalize an institution-approved / consent-based alumni CSV.
 * This tool deliberately does not log in to LinkedIn, crawl LinkedIn pages,
 * bypass access controls, or infer missing education details.
 *
 * Usage:
 *   node scripts/import-alumni-csv.mjs input.csv [output.json]
 *
 * Required CSV columns:
 *   full_name,college,linkedin_url,permission
 * Optional:
 *   branch,joining_year,graduating_year,current_company,location
 * permission must be "yes" for every row.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const input = process.argv[2];
const output = process.argv[3] || path.join(root, "public", "data", "alumni.json");
if (!input) {
  console.error("Usage: node scripts/import-alumni-csv.mjs input.csv [output.json]");
  process.exit(2);
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell.length === 0) quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim() !== ""));
}
const raw = fs.readFileSync(input, "utf8").replace(/^\uFEFF/, "");
const [headerRow, ...dataRows] = parseCsv(raw);
if (!headerRow) throw new Error("CSV is empty.");
const headers = headerRow.map(h => h.trim().toLowerCase());
const required = ["full_name", "college", "linkedin_url", "permission"];
for (const key of required) if (!headers.includes(key)) throw new Error("Missing required CSV column: " + key);
const institutions = JSON.parse(fs.readFileSync(path.join(root, "data", "institutions.json"), "utf8"));
const byName = new Map(institutions.map(n => [n.toLowerCase().replace(/[^a-z0-9]/g, ""), n]));
const get = (r, key) => (r[headers.indexOf(key)] || "").trim();
const seen = new Set(), alumni = [], rejected = [];
for (let i = 0; i < dataRows.length; i++) {
  const r = dataRows[i];
  const row = Object.fromEntries(headers.map((h, j) => [h, (r[j] || "").trim()]));
  const name = get(r, "full_name");
  const collegeInput = get(r, "college");
  const collegeKey = collegeInput.toLowerCase().replace(/[^a-z0-9]/g, "");
  const college = byName.get(collegeKey);
  const linkedin = get(r, "linkedin_url");
  const permission = get(r, "permission").toLowerCase();
  const profileMatch = linkedin.match(/^https?:\/\/(?:www\.)?linkedin\.com\/in\/([a-zA-Z0-9_%.-]+)\/?$/i);
  const reason = !name ? "missing full_name"
    : !college ? "college does not exactly match the dropdown"
    : !profileMatch ? "invalid LinkedIn profile URL"
    : permission !== "yes" ? "permission must be yes"
    : "";
  if (reason) { rejected.push({ row: i + 2, reason }); continue; }
  const key = profileMatch[1].toLowerCase();
  if (seen.has(key)) { rejected.push({ row: i + 2, reason: "duplicate LinkedIn profile URL" }); continue; }
  seen.add(key);
  const year = key => {
    const v = get(r, key);
    if (!v) return null;
    const n = Number(v);
    return Number.isInteger(n) && n >= 1950 && n <= 2040 ? n : null;
  };
  alumni.push({
    id: key, full_name: name.slice(0, 100), college,
    branch: get(r, "branch").slice(0, 120) || null,
    joining_year: year("joining_year"),
    graduating_year: year("graduating_year"),
    current_company: get(r, "current_company").slice(0, 160) || null,
    location: get(r, "location").slice(0, 120) || null,
    linkedin_url: "https://www.linkedin.com/in/" + profileMatch[1],
    source: "consent-based-import",
    imported_at: new Date().toISOString()
  });
}
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify({ generated_at: new Date().toISOString(), count: alumni.length, profiles: alumni }, null, 2) + "\n");
console.log("Imported:", alumni.length);
console.log("Rejected:", rejected.length);
for (const item of rejected) console.log("Row " + item.row + ": " + item.reason);
console.log("Output:", output);
