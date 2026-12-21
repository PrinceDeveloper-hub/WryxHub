#!/usr/bin/env node
/**
 * Migrate an unzipped Convex export into the normalized Supabase schema.
 *
 * Usage:
 *   1. Export from Convex (keep the export and do NOT delete Convex data yet):
 *        npx convex export --path convex-export.zip
 *   2. Unzip it into a folder (for example ./convex-export). Convex exports
 *      contain one JSONL file per table (`<table>/documents.jsonl` or
 *      `<table>.jsonl`). This script accepts both layouts, plus `<table>.json`
 *      arrays.
 *   3. Set credentials in the shell (never commit them):
 *        SUPABASE_URL=https://<ref>.supabase.co
 *        SUPABASE_SERVICE_ROLE_KEY=<service role key>
 *   4. Optional: map old Convex storage ids to Supabase Storage objects
 *      (`{ "storageId": "avatars/<clerkId>/avatar.webp", ... }`):
 *        --storage-map ./storage-map.json
 *   5. Run:
 *        node scripts/migrate-convex-to-supabase.mjs --export ./convex-export [--dry-run]
 *
 * What it does:
 *   - Converts Convex camelCase fields to snake_case columns using the
 *     generated table map (supabase/functions/_shared/schemaMap.ts is
 *     imported at runtime only when present; the map is mirrored below).
 *   - Gives every old `_id` a deterministic UUID so FKs and nested references
 *     (members[].userId, dmUserIds, etc.) resolve to the same new ids.
 *   - Replaces any string field that looks like an old Convex document id with
 *     the new UUID (Convex ids are globally unique).
 *   - Upserts rows (idempotent on re-run) and fills entity_registry so the API
 *     adapter can resolve document ids.
 *   - Reports row counts, storage references that need manual migration, and
 *     any errors. It does not modify the Convex export.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const exportDir = (() => {
  const i = args.indexOf('--export');
  return i >= 0 ? args[i + 1] : null;
})();
const storageMapPath = (() => {
  const i = args.indexOf('--storage-map');
  return i >= 0 ? args[i + 1] : null;
})();

if (!exportDir) {
  console.error('Missing --export <unzipped convex export directory>');
  process.exit(1);
}

const supabaseUrl = (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
if (!dryRun && (!supabaseUrl || !serviceKey)) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or pass --dry-run).');
  process.exit(1);
}

const storageMap = storageMapPath && fs.existsSync(storageMapPath)
  ? JSON.parse(fs.readFileSync(storageMapPath, 'utf8'))
  : {};

const snake = (value) =>
  value
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/__+/g, '_')
    .toLowerCase();

// Table map is kept in the Edge Function bundle; reuse it so the migration and
// the API agree on column names.
const schemaMapPath = path.resolve('supabase/functions/_shared/schemaMap.ts');
const tableMap = {};
if (fs.existsSync(schemaMapPath)) {
  const source = fs.readFileSync(schemaMapPath, 'utf8');
  const entryRe = /^  (\w+): \{\s*\n\s*table: '([^']+)',\s*\n\s*columns: (\{[^\n]+\}),/gm;
  let match;
  while ((match = entryRe.exec(source))) {
    try {
      tableMap[match[1]] = { table: match[2], columns: JSON.parse(match[3]) };
    } catch {
      // ignore malformed entry
    }
  }
}

function tableInfo(convexTable) {
  if (tableMap[convexTable]) return tableMap[convexTable];
  const columns = {};
  return { table: snake(convexTable), columns };
}

function newUuidFor(oldId) {
  const hex = crypto.createHash('sha1').update(`wryxhub:${oldId}`).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function readTableRows(file) {
  const raw = fs.readFileSync(file, 'utf8').trim();
  if (!raw) return [];
  if (file.endsWith('.jsonl')) {
    return raw
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  }
  const parsed = JSON.parse(raw);
  if (Array.isArray(parsed)) return parsed;
  if (Array.isArray(parsed.documents)) return parsed.documents;
  return [parsed];
}

function scanExport(root) {
  const result = [];
  const entries = fs.readdirSync(root, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      const nested = fs
        .readdirSync(full)
        .filter((name) => /\.(jsonl?|ndjson)$/i.test(name))
        .map((name) => path.join(full, name));
      if (nested.length > 0) {
        const preferred = nested.find((file) => /documents\.(jsonl?|ndjson)$/i.test(path.basename(file))) ?? nested[0];
        result.push({ table: entry.name, file: preferred });
      }
    } else if (/\.(jsonl?|ndjson)$/i.test(entry.name)) {
      result.push({ table: path.basename(entry.name).replace(/\.(jsonl?|ndjson)$/i, ''), file: full });
    }
  }
  return result;
}

const sources = scanExport(exportDir);
if (sources.length === 0) {
  console.error(`No table files found in ${exportDir}`);
  process.exit(1);
}

// Pass 1: collect every old id so references resolve even across tables.
const oldIds = new Map();
const loaded = [];
for (const source of sources) {
  const { table, columns } = tableInfo(source.table);
  const rows = readTableRows(source.file);
  loaded.push({ source, sqlTable: table, columns, rows });
  for (const row of rows) {
    if (row._id) oldIds.set(String(row._id), newUuidFor(String(row._id)));
  }
}

const unmappedStorage = new Set();
function convertValue(value, key) {
  if (Array.isArray(value)) return value.map((item) => convertValue(item, key));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = convertValue(v, k);
    return out;
  }
  if (typeof value === 'string') {
    if (oldIds.has(value)) return oldIds.get(value);
    if (key === 'storageId') {
      if (storageMap[value]) return storageMap[value];
      if (value) unmappedStorage.add(value);
      return value;
    }
  }
  return value;
}

function toRow(sqlTable, columns, convexRow) {
  const row = { id: newUuidFor(String(convexRow._id)) };
  for (const [field, value] of Object.entries(convexRow)) {
    if (field === '_id' || field === '_creationTime') continue;
    const column = columns[field] ?? snake(field);
    if (column === 'id') {
      row.track_id = convertValue(value, field);
    } else {
      row[column] = convertValue(value, field);
    }
  }
  return row;
}

async function upsert(table, rows) {
  if (rows.length === 0) return 0;
  const url = `${supabaseUrl}/rest/v1/${table}?on_conflict=id`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(rows),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`${table}: ${response.status} ${detail}`);
  }
  return rows.length;
}

async function registerEntities(rowsByTable) {
  const registry = [];
  for (const [sqlTable, rows] of rowsByTable) {
    for (const row of rows) registry.push({ id: row.id, table_name: sqlTable });
  }
  for (let i = 0; i < registry.length; i += 500) {
    const chunk = registry.slice(i, i + 500);
    const response = await fetch(`${supabaseUrl}/rest/v1/entity_registry?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(chunk),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`entity_registry: ${response.status} ${detail}`);
    }
  }
}

let totalRows = 0;
const summary = [];
const failures = [];
const rowsByTable = new Map();

for (const entry of loaded) {
  const rows = entry.rows.map((row) => toRow(entry.sqlTable, entry.columns, row));
  rowsByTable.set(entry.sqlTable, rows);
  summary.push({ convex: entry.source.table, sql: entry.sqlTable, rows: rows.length });
  totalRows += rows.length;
  if (dryRun) continue;
  try {
    await upsert(entry.sqlTable, rows);
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
  }
}

if (!dryRun && failures.length === 0) {
  try {
    await registerEntities(rowsByTable);
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
  }
}

console.log(JSON.stringify({
  dryRun,
  tables: summary,
  totalRows,
  unmappedStorageReferences: Array.from(unmappedStorage),
  failures,
}, null, 2));

if (failures.length > 0) process.exit(1);
