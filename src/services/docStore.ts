/**
 * A small Firestore-shaped client over the project backend's document store
 * (/api/docs). It keeps the secondary features (PDH, mentorship, bookings,
 * contact messages, waitlist, PinProof) working without Firebase. Read and write
 * permissions are enforced by server.js, not here.
 */
import { api } from './api.ts';

export const db = { kind: 'docstore' } as const;
type Db = typeof db;

// ---------- Timestamps ----------
export class Timestamp {
  constructor(public seconds: number, public nanoseconds = 0) {}
  static now() { return Timestamp.fromMillis(Date.now()); }
  static fromDate(d: Date) { return Timestamp.fromMillis(d.getTime()); }
  static fromMillis(ms: number) { return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1e6); }
  toMillis() { return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6); }
  toDate() { return new Date(this.toMillis()); }
  toJSON() { return { __ts: this.toMillis() }; }
}
export const serverTimestamp = () => Timestamp.now();
export const increment = (n: number) => ({ __inc: n });
export const deleteField = () => ({ __delete: true });

function revive(v: any): any {
  if (Array.isArray(v)) return v.map(revive);
  if (v && typeof v === 'object') {
    if (typeof v.__ts === 'number' && Object.keys(v).length === 1) return Timestamp.fromMillis(v.__ts);
    const out: any = {};
    for (const [k, x] of Object.entries(v)) out[k] = revive(x);
    return out;
  }
  return v;
}
const plain = (data: any) => JSON.parse(JSON.stringify(data ?? {}));

// ---------- References & queries ----------
export interface CollectionReference { type: 'collection'; path: string; id: string }
export interface DocumentReference { type: 'document'; collection: string; id: string; path: string; parent: CollectionReference }
type Constraint =
  | { kind: 'where'; field: string; op: string; value: any }
  | { kind: 'orderBy'; field: string; dir: 'asc' | 'desc' }
  | { kind: 'limit'; n: number };
export interface Query { type: 'query'; collection: string; constraints: Constraint[] }

const newId = () => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 20) : Math.random().toString(36).slice(2, 22));

export function collection(_db: Db | DocumentReference, path: string, ...rest: string[]): CollectionReference {
  const full = [path, ...rest].join('_');
  return { type: 'collection', path: full, id: full };
}
export function doc(base: Db | CollectionReference, ...segments: string[]): DocumentReference {
  let col: string;
  let id: string;
  if ((base as CollectionReference).type === 'collection') {
    col = (base as CollectionReference).path;
    id = segments[0] || newId();
  } else {
    const parts = segments.join('/').split('/');
    id = parts.pop() as string;
    col = parts.join('_');
  }
  const parent: CollectionReference = { type: 'collection', path: col, id: col };
  return { type: 'document', collection: col, id, path: `${col}/${id}`, parent };
}
export const where = (field: string, op: string, value: any): Constraint => ({ kind: 'where', field, op, value });
export const orderBy = (field: string, dir: 'asc' | 'desc' = 'asc'): Constraint => ({ kind: 'orderBy', field, dir });
export const limit = (n: number): Constraint => ({ kind: 'limit', n });
export function query(base: CollectionReference | Query, ...constraints: Constraint[]): Query {
  if ((base as Query).type === 'query') return { ...(base as Query), constraints: [...(base as Query).constraints, ...constraints] };
  return { type: 'query', collection: (base as CollectionReference).path, constraints };
}

// ---------- Snapshots ----------
const valueOf = (v: any) => (v instanceof Timestamp ? v.toMillis() : v);
function matches(data: any, c: Extract<Constraint, { kind: 'where' }>) {
  const a = valueOf(data[c.field]);
  const b = valueOf(c.value);
  switch (c.op) {
    case '==': return a === b;
    case '!=': return a !== b;
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
    case 'in': return Array.isArray(b) && b.includes(a);
    case 'not-in': return Array.isArray(b) && !b.includes(a);
    case 'array-contains': return Array.isArray(a) && a.includes(b);
    case 'array-contains-any': return Array.isArray(a) && Array.isArray(b) && b.some((x) => a.includes(x));
    default: return true;
  }
}
function makeDocSnap(collectionName: string, id: string, data: any | null) {
  return {
    id,
    ref: doc(db, collectionName, id),
    exists: () => data !== null,
    data: () => (data === null ? undefined : data),
    get: (f: string) => data?.[f],
  };
}
function makeQuerySnap(collectionName: string, rows: { id: string; data: any }[]) {
  const docs = rows.map((r) => makeDocSnap(collectionName, r.id, r.data));
  return { docs, size: docs.length, empty: docs.length === 0, forEach: (cb: (d: any) => void) => docs.forEach(cb), docChanges: () => [] };
}

async function runQuery(q: Query | CollectionReference) {
  const qq: Query = (q as Query).type === 'query' ? (q as Query) : query(q as CollectionReference);
  const res = await api<{ docs: { id: string; data: any }[] }>(`/api/docs/${encodeURIComponent(qq.collection)}`);
  let rows = res.docs.map((d) => ({ id: d.id, data: revive(d.data) }));
  for (const c of qq.constraints) if (c.kind === 'where') rows = rows.filter((r) => matches(r.data, c));
  const orders = qq.constraints.filter((c): c is Extract<Constraint, { kind: 'orderBy' }> => c.kind === 'orderBy');
  if (orders.length) {
    rows.sort((x, y) => {
      for (const o of orders) {
        const a = valueOf(x.data[o.field]);
        const b = valueOf(y.data[o.field]);
        if (a === b) continue;
        const cmp = a > b ? 1 : -1;
        return o.dir === 'desc' ? -cmp : cmp;
      }
      return 0;
    });
  }
  const lim = qq.constraints.find((c): c is Extract<Constraint, { kind: 'limit' }> => c.kind === 'limit');
  if (lim) rows = rows.slice(0, lim.n);
  return { collection: qq.collection, rows };
}

export async function getDocs(q: Query | CollectionReference) {
  const { collection: col, rows } = await runQuery(q);
  return makeQuerySnap(col, rows);
}
export async function getDoc(ref: DocumentReference) {
  const res = await api<{ doc: { id: string; data: any } | null }>(`/api/docs/${encodeURIComponent(ref.collection)}/${encodeURIComponent(ref.id)}`);
  return makeDocSnap(ref.collection, ref.id, res.doc ? revive(res.doc.data) : null);
}
export const getDocFromServer = getDoc;
export async function getCountFromServer(q: Query | CollectionReference) {
  const { rows } = await runQuery(q);
  return { data: () => ({ count: rows.length }) };
}

// ---------- Writes ----------
export async function setDoc(ref: DocumentReference, data: any, options?: { merge?: boolean }) {
  await api(`/api/docs/${encodeURIComponent(ref.collection)}/${encodeURIComponent(ref.id)}`, {
    method: 'PUT',
    body: { data: plain(data), __merge: !!options?.merge },
  });
}
export async function addDoc(col: CollectionReference, data: any) {
  const ref = doc(col);
  await setDoc(ref, data);
  return ref;
}
export async function updateDoc(ref: DocumentReference, data: any) {
  await api(`/api/docs/${encodeURIComponent(ref.collection)}/${encodeURIComponent(ref.id)}`, { method: 'PATCH', body: { data: plain(data) } });
}
export async function deleteDoc(ref: DocumentReference) {
  await api(`/api/docs/${encodeURIComponent(ref.collection)}/${encodeURIComponent(ref.id)}`, { method: 'DELETE' });
}
export function writeBatch(_db: Db) {
  const ops: (() => Promise<void>)[] = [];
  return {
    set(ref: DocumentReference, data: any, o?: { merge?: boolean }) { ops.push(() => setDoc(ref, data, o)); return this; },
    update(ref: DocumentReference, data: any) { ops.push(() => updateDoc(ref, data)); return this; },
    delete(ref: DocumentReference) { ops.push(() => deleteDoc(ref)); return this; },
    async commit() { for (const op of ops) await op(); },
  };
}

// ---------- Live listeners (polling) ----------
export function onSnapshot(target: Query | CollectionReference | DocumentReference, onNext: (snap: any) => void, onError?: (e: any) => void) {
  let stopped = false;
  const tick = async () => {
    try {
      const snap = (target as DocumentReference).type === 'document' ? await getDoc(target as DocumentReference) : await getDocs(target as Query);
      if (!stopped) onNext(snap);
    } catch (e) {
      if (!stopped) onError?.(e);
    }
  };
  tick();
  const timer = setInterval(() => { if (!document.hidden) tick(); }, 15000);
  return () => { stopped = true; clearInterval(timer); };
}
