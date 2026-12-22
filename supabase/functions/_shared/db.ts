// PostgreSQL document adapter for the ported WryxHub backend handlers.
//
// The backend rules are written against a small document API: db.query(table)
// with index/filter/order, db.get/insert/patch/delete, auth.getUserIdentity()
// and storage. This adapter maps those calls to normalised PostgreSQL tables
// through the Supabase service-role client. Tables are queried with the service
// role, so every handler must keep its own authorization checks (the same
// checks the Convex deployment enforced).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { SCHEMA, JSON_TEXT_COLUMNS, type TableName } from './schemaMap.ts';

export interface Identity {
  subject?: string;
  email?: string;
  name?: string;
  nickname?: string;
  [key: string]: unknown;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKETS = ['avatars', 'community-images', 'inbox-attachments', 'study-files'];

const camel = (value: string) => value.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

const reverseColumns: Record<string, Record<string, string>> = {};
for (const [table, spec] of Object.entries(SCHEMA)) {
  const reverse: Record<string, string> = {};
  for (const [field, column] of Object.entries(spec.columns)) {
    reverse[column] = field;
  }
  reverseColumns[table] = reverse;
}

function tableSpec(table: string) {
  const spec = (SCHEMA as Record<string, unknown>)[table] as
    | { table: string; columns: Record<string, string>; indexes: Record<string, string[]> }
    | undefined;
  if (!spec) throw new Error(`Unknown table: ${table}`);
  return spec;
}

export function toDoc(table: string, row: Record<string, unknown>) {
  const reverse = reverseColumns[table] ?? {};
  const doc: Record<string, unknown> = { _id: row.id };
  for (const [key, value] of Object.entries(row)) {
    if (key === 'id') continue;
    const field = reverse[key] ?? camel(key);
    doc[field] = value;
  }
  // `payload` is a JSON text column (SDP/ICE objects); `attachment`/`data`
  // are legacy JSON columns. Decode so handlers see the object they wrote,
  // not the text form.
  const jsonFields = new Set<string>([
    ...(JSON_TEXT_COLUMNS[table] ?? []),
    'payload',
    'attachment',
    'data',
  ]);
  for (const field of jsonFields) {
    const value = doc[field];
    if (typeof value === 'string' && /^\s*[\[{]/.test(value)) {
      try {
        doc[field] = JSON.parse(value);
      } catch {
        // keep the original string when it is not valid JSON
      }
    }
  }
  const created = row.created_at ?? row.updated_at ?? row.last_seen_at ?? 0;
  doc._creationTime = typeof created === 'number' ? created : 0;
  return doc;
}

function toRow(table: string, input: Record<string, unknown>, patch = false) {
  const spec = tableSpec(table);
  const row: Record<string, unknown> = {};
  const jsonFields = new Set(JSON_TEXT_COLUMNS[table] ?? []);
  for (const [field, column] of Object.entries(spec.columns)) {
    if (!Object.prototype.hasOwnProperty.call(input, field)) continue;
    const value = input[field];
    if (value === undefined) {
      if (patch) row[column] = null;
      continue;
    }
    row[column] = jsonFields.has(field) ? JSON.stringify(value) : value;
  }
  return row;
}

type Cond = { field: string; op: string; value: unknown };

function makeIndexRange(conds: Cond[]) {
  const q = {
    eq(field: string, value: unknown) {
      conds.push({ field, op: 'eq', value });
      return q;
    },
    neq(field: string, value: unknown) {
      conds.push({ field, op: 'neq', value });
      return q;
    },
    gt(field: string, value: unknown) {
      conds.push({ field, op: 'gt', value });
      return q;
    },
    gte(field: string, value: unknown) {
      conds.push({ field, op: 'gte', value });
      return q;
    },
    lt(field: string, value: unknown) {
      conds.push({ field, op: 'lt', value });
      return q;
    },
    lte(field: string, value: unknown) {
      conds.push({ field, op: 'lte', value });
      return q;
    },
  };
  return q;
}

function matches(doc: Record<string, unknown>, cond: Cond) {
  const value = doc[cond.field];
  const target = cond.value;
  switch (cond.op) {
    case 'eq':
      return value === target;
    case 'neq':
      return value !== target;
    case 'gt':
      return typeof value === 'number' && typeof target === 'number'
        ? value > target
        : String(value ?? '') > String(target ?? '');
    case 'gte':
      return typeof value === 'number' && typeof target === 'number'
        ? value >= target
        : String(value ?? '') >= String(target ?? '');
    case 'lt':
      return typeof value === 'number' && typeof target === 'number'
        ? value < target
        : String(value ?? '') < String(target ?? '');
    case 'lte':
      return typeof value === 'number' && typeof target === 'number'
        ? value <= target
        : String(value ?? '') <= String(target ?? '');
    default:
      return true;
  }
}

function compareValues(a: unknown, b: unknown) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a ?? '').localeCompare(String(b ?? ''));
}

export function createDocumentCtx(supabase: SupabaseClient, identity: Identity | null) {
  const idTable = new Map<string, string>();
  const tableCache = new Map<string, Record<string, unknown>[]>();

  async function fetchAll(table: string) {
    const cached = tableCache.get(table);
    if (cached) return cached;
    const spec = tableSpec(table);
    const { data, error } = await supabase.from(spec.table).select('*');
    if (error) throw new Error(error.message);
    const docs = (data ?? []).map((row) => {
      const doc = toDoc(table, row as Record<string, unknown>);
      idTable.set(String(doc._id), table);
      return doc;
    });
    tableCache.set(table, docs);
    return docs;
  }

  function invalidate(table: string) {
    tableCache.delete(table);
  }

  async function resolveTable(id: string): Promise<string | null> {
    const known = idTable.get(id);
    if (known) return known;
    // entity_registry.id is a uuid column: a non-uuid id (legacy natural key,
    // placeholder, bad client value) would make PostgreSQL throw. Treat it as
    // "not found" instead of failing the whole request.
    if (!UUID_RE.test(id)) return null;
    const { data, error } = await supabase
      .from('entity_registry')
      .select('table_name')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data?.table_name) return null;
    const table = Object.keys(SCHEMA).find(
      (name) => tableSpec(name).table === (data as { table_name: string }).table_name,
    );
    if (table) idTable.set(id, table);
    return table ?? null;
  }

  async function getDocById(id: string) {
    const table = await resolveTable(id);
    if (!table) return null;
    const spec = tableSpec(table);
    const { data, error } = await supabase
      .from(spec.table)
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return toDoc(table, data as Record<string, unknown>);
  }

  const db = {
    query(table: string) {
      let indexName: string | null = null;
      const conds: Cond[] = [];
      const filters: Array<(doc: Record<string, unknown>) => boolean> = [];
      let orderDir: 'asc' | 'desc' = 'asc';
      let hasOrder = false;

      const builder = {
        withIndex(name: string, callback: (q: ReturnType<typeof makeIndexRange>) => unknown) {
          indexName = name;
          callback(makeIndexRange(conds));
          return builder;
        },
        filter(predicate: (doc: Record<string, unknown>) => boolean) {
          filters.push(predicate);
          return builder;
        },
        order(direction: 'asc' | 'desc') {
          orderDir = direction;
          hasOrder = true;
          return builder;
        },
        async collect() {
          let docs = await fetchAll(table);
          docs = docs.filter((doc) => conds.every((cond) => matches(doc, cond)));
          if (filters.length) docs = docs.filter((doc) => filters.every((fn) => fn(doc)));
          const spec = tableSpec(table);
          const indexFields = indexName ? spec.indexes[indexName] ?? [] : [];
          const eqFields = new Set(conds.filter((c) => c.op === 'eq').map((c) => c.field));
          let sortFields = indexFields.filter((field) => !eqFields.has(field));
          if (sortFields.length === 0) sortFields = indexFields;
          if (sortFields.length === 0) sortFields = ['_creationTime'];
          if (indexName || hasOrder) {
            docs = [...docs].sort((a, b) => {
              for (const field of sortFields) {
                const cmp = compareValues(a[field], b[field]);
                if (cmp !== 0) return orderDir === 'desc' ? -cmp : cmp;
              }
              return 0;
            });
          }
          return docs.map((doc) => ({ ...doc }));
        },
        async first() {
          const docs = await builder.collect();
          return docs[0] ?? null;
        },
        async unique() {
          const docs = await builder.collect();
          if (docs.length > 1) {
            // Duplicate legacy rows must not take down messaging/calls/parties.
            // Prefer the newest row and log so the data can be cleaned up.
            console.warn(`[db] unique(${table}) matched ${docs.length} rows; using first`);
            docs.sort((a, b) => Number(b._creationTime ?? 0) - Number(a._creationTime ?? 0));
          }
          return docs[0] ?? null;
        },
        async take(count: number) {
          const docs = await builder.collect();
          return docs.slice(0, Math.max(0, count));
        },
      };
      return builder;
    },
    async get(id: string) {
      if (!id) return null;
      return getDocById(String(id));
    },
    async insert(table: string, input: Record<string, unknown>) {
      const spec = tableSpec(table);
      const row = toRow(table, input);
      const { data, error } = await supabase.from(spec.table).insert(row).select('*').single();
      if (error) throw new Error(error.message);
      const id = String((data as Record<string, unknown>).id);
      idTable.set(id, table);
      invalidate(table);
      return id;
    },
    async patch(id: string, input: Record<string, unknown>) {
      const table = await resolveTable(String(id));
      if (!table) throw new Error('Document not found');
      const spec = tableSpec(table);
      const row = toRow(table, input, true);
      if (Object.keys(row).length === 0) return;
      const { error } = await supabase.from(spec.table).update(row).eq('id', id);
      if (error) throw new Error(error.message);
      invalidate(table);
    },
    async delete(id: string) {
      const table = await resolveTable(String(id));
      if (!table) return;
      const spec = tableSpec(table);
      const { error } = await supabase.from(spec.table).delete().eq('id', id);
      if (error) throw new Error(error.message);
      idTable.delete(String(id));
      invalidate(table);
    },
    normalizeId(_table: string, id: string) {
      return typeof id === 'string' && UUID_RE.test(id) ? id : null;
    },
  };

  async function parseStorageId(storageId: string) {
    const raw = String(storageId ?? '');
    const slash = raw.indexOf('/');
    const head = slash > 0 ? raw.slice(0, slash) : '';
    if (head && BUCKETS.includes(head)) return { bucket: head, path: raw.slice(slash + 1) };
    return { bucket: 'inbox-attachments', path: raw };
  }

  const storage = {
    async generateUploadUrl() {
      return '';
    },
    async getUrl(storageId: string | undefined | null) {
      if (!storageId) return null;
      if (/^https?:\/\//i.test(storageId)) return storageId;
      const { bucket, path } = await parseStorageId(storageId);
      if (!path) return null;
      const publicBuckets = ['avatars', 'community-images'];
      if (publicBuckets.includes(bucket)) {
        const { data } = supabase.storage.from(bucket).getPublicUrl(path);
        return data.publicUrl;
      }
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60 * 24);
      if (error) return null;
      return data?.signedUrl ?? null;
    },
    async delete(storageId: string | undefined | null) {
      if (!storageId) return;
      const { bucket, path } = await parseStorageId(storageId);
      await supabase.storage.from(bucket).remove([path]);
    },
  };

  const auth = {
    async getUserIdentity() {
      if (!identity?.subject) return null;
      return {
        subject: identity.subject,
        email: identity.email,
        name: identity.name,
        nickname: identity.nickname ?? identity.name,
        tokenIdentifier: identity.subject,
      };
    },
  };

  const ctx = {
    db,
    auth,
    storage,
    runQuery: async (ref: { handler: (ctx: unknown, args: unknown) => unknown }, args: unknown) =>
      await ref.handler(ctx, args),
    runMutation: async (ref: { handler: (ctx: unknown, args: unknown) => unknown }, args: unknown) =>
      await ref.handler(ctx, args),
  };

  return ctx;
}

let cachedServiceClient: { url: string; client: SupabaseClient } | null = null;

export function createServiceClient() {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !serviceKey) throw new Error('Supabase service role is not configured');
  if (cachedServiceClient && cachedServiceClient.url === url) {
    return cachedServiceClient.client;
  }
  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedServiceClient = { url, client };
  return client;
}

export { SCHEMA, type TableName };
