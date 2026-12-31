export const schema = [
  'CREATE TABLE IF NOT EXISTS zx_revision (id INTEGER PRIMARY KEY, rev INTEGER NOT NULL CHECK(rev >= 0))',
  'INSERT OR IGNORE INTO zx_revision VALUES (1,0)',
  'CREATE TABLE IF NOT EXISTS zx_records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS zx_records_kind ON zx_records(kind,id)',
  'CREATE TABLE IF NOT EXISTS zx_audit (id TEXT PRIMARY KEY, record_id TEXT NOT NULL, actor TEXT, at TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS zx_audit_record ON zx_audit(record_id,at)',
  'CREATE TABLE IF NOT EXISTS zx_delivery (id TEXT PRIMARY KEY, user TEXT NOT NULL, title TEXT NOT NULL, email TEXT, sent INTEGER NOT NULL DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS zx_delivery_pending ON zx_delivery(sent,id)',
  'CREATE TABLE IF NOT EXISTS zx_command (id TEXT PRIMARY KEY, result TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS zx_files (id TEXT PRIMARY KEY, parent TEXT NOT NULL, label TEXT NOT NULL, mime TEXT NOT NULL, photo INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS zx_files_parent ON zx_files(parent,id)',
  'CREATE TABLE IF NOT EXISTS zx_chunks (file_id TEXT NOT NULL, part INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(file_id,part))',
];
const schemaReady = new WeakMap();
// Additive and idempotent: every table uses IF NOT EXISTS, so existing exchange data is kept.
function ensureSchema(db) {
  if (!schemaReady.has(db)) schemaReady.set(db, db.batch(schema.map(sql => db.prepare(sql))).catch(error => { schemaReady.delete(db); throw error; }));
  return schemaReady.get(db);
}

const CONDITIONS = ['Tested and working', 'Working with known issues', 'Untested', 'Repair needed', 'Parts only'];
const TYPES = ['School', 'Technical college', 'University', 'Apprenticeship program', 'Nonprofit', 'Public institution', 'Surveying firm'];
const CATEGORIES = ['Total station', 'GNSS receiver', 'Controller or data collector', 'Level', 'Prism and target', 'Tripod and mount', 'Power and cables', 'Software or license', 'Other'];
const METHODS = ['Pickup', 'Local delivery', 'Shipping'];
const FACTORS = ['Technical fit', 'Readiness', 'Need and timing', 'Handoff and cost', 'Use plan', 'Waiting time'];
const SPECS = ['Controller', 'Firmware', 'Radio', 'Connector', 'Mount', 'GNSS corrections', 'Transferable license'];
const COSTS = ['Freight', 'Repair', 'Calibration', 'Missing components', 'License'];
const USES = ['Field labs', 'Apprenticeship training', 'Community surveying', 'Equipment-loss recovery', 'Crew restoration', 'Other'];
const CHECKS = ['Included components inventoried', 'Condition and known issues recorded', 'Inspection responsibilities agreed', 'Project files, credentials and stored data removed or absent'];
const TERM_KEYS = ['pickup', 'shipping', 'packing', 'inspection', 'calibration', 'meeting', 'donorContact', 'recipientContact'];
const PUBLIC_FIELDS = ['title', 'summary'];
const DEFAULT_POLICY = { version: 1, published: false, eligibility: '', firmCriteria: '', evidence: '', categories: CATEGORIES, restrictions: ['Recipient types', 'Regions'], weights: [30, 20, 20, 15, 10, 5], hours: 168, publishImpact: false };
const LIFE = ['reserved', 'ready', 'picked_up', 'shipped', 'disputed', 'cancellation', 'completed'];
const HELD = LIFE.filter(status => status !== 'completed');
const ARCHIVED = ['completed', 'expired', 'cancelled', 'declined'];
const PROPOSABLE = ['eligible', 'needs_review', 'proposed'];
const day = 86400000;
const own = (o, key) => Object.hasOwn(o || {}, key);
const select = (o, fields) => Object.fromEntries(fields.map(key => [key, o?.[key]]));
const values = (x, max = 24) => Array.isArray(x) ? x.slice(0, max) : [];
const words = (x, max = 180) => typeof x === 'string' ? x.trim().slice(0, max) : '';
const list = (x, max = 24) => [...new Set(values(x, max).map(s => words(s)).filter(Boolean))];
const allowed = (x, options) => list(x).filter(v => options.includes(v));
const date = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x ? x : '';
const cents = x => x == null || x === '' || !Number.isFinite(Number(x)) || Number(x) < 0 || Number(x) > 1e6 ? null : Math.round(Number(x) * 100);
const count = x => Number.isInteger(Number(x)) && Number(x) > 0 && Number(x) <= 10000 ? Number(x) : 0;
const object = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const norm = s => words(s).toLowerCase();
const token = s => typeof s === 'string' && /^[a-zA-Z0-9:_-]{1,100}$/.test(s);
const stamp = t => new Date(t).toISOString();
const publicText = (value, max) => words(value, max)
  .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[contact removed]')
  .replace(/(?:\+?\d[\s().-]*){7,}\d/g, '[number removed]')
  .replace(/https?:\/\/\S+/gi, '[link removed]');
const assert = (ok, message, status = 422) => { if (!ok) throw Object.assign(new Error(message), { status }); };
const response = (x, status = 200) => Response.json(x, { status, headers: { 'cache-control': 'private, no-store' } });
const kinds = (state, kind) => [...state.records.values()].filter(r => r.kind === kind);
const get = (state, id, kind) => {
  const row = state.records.get(id);
  return row && (!kind || row.kind === kind) ? row : null;
};
const must = (state, id, kind) => {
  const row = get(state, id, kind);
  assert(row, 'Record unavailable.', 404);
  return row;
};
const scopeFor = (kind, id) => kind + ':' + id;
const policyOf = state => get(state, 'policy', 'policy')?.data || DEFAULT_POLICY;
const put = (state, row) => { state.records.set(row.id, row); state.changes.set(row.id, row); return row; };
const event = (state, id, action, detail = {}) => state.audit.push({
  id: crypto.randomUUID(), record_id: id, actor: state.me.id, at: state.at, action, detail,
});
const revision = (state, row, updates) => put(state, { ...row, ...updates, rev: row.rev + 1, updated: state.at });
const managedFirm = (state, id) => state.me.firms.find(f => f.id === id);
const scopeParts = scope => [scope?.slice(0, scope.indexOf(':')), scope?.slice(scope.indexOf(':') + 1)];

function manages(state, scope) {
  const [kind, id] = scopeParts(scope);
  if (!state.me.id || !id) return false;
  if (kind === 'user') return id === state.me.id;
  if (kind === 'firm') return !!managedFirm(state, id);
  const org = get(state, id, 'org');
  return kind === 'org' && !!org && (org.owner === state.me.id || org.staff.some(s => s.id === state.me.id));
}

function recipient(state, scope) {
  const [kind, id] = scopeParts(scope);
  const org = get(state, id, 'org');
  if (kind === 'org' && org) return org;
  if (kind === 'firm') return get(state, 'verification:' + id, 'org');
  return null;
}

function notify(state, row, topic, title) {
  const org = recipient(state, row.scope);
  const actors = org ? [org.owner, ...org.staff.map(staff => staff.id)] : [row.owner];
  for (const user of new Set(actors)) {
    if (!user) continue;
    const address = user === row.owner && row.data.emailUpdates ? row.data.email : '';
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? address : null;
    state.delivery.push({ id: 'zenith:' + row.id + ':' + topic + ':' + user, user, title, email });
  }
}

function orgFields(data, firm) {
  return {
    name: firm ? words(firm.name) : words(data.name), type: firm ? 'Surveying firm' : (TYPES.includes(data.type) && data.type !== 'Surveying firm' ? data.type : ''),
    region: region(data.region), serviceLocation: words(data.serviceLocation), contact: words(data.contact), email: words(data.email), website: words(data.website), evidence: words(data.evidence, 2200),
  };
}

function region(value) {
  const name = words(value, 40).toUpperCase();
  return /^[A-Z][A-Z .-]{1,39}$/.test(name) ? name : '';
}

function saveOrg(state, body) {
  const firm = body.firm ? managedFirm(state, body.firm) : null;
  assert(!body.firm || firm, 'Company owner or manager access is required.', 403);
  assert(token(body.id), 'An organization ID is required.');
  const id = firm ? 'verification:' + firm.id : body.id;
  const old = get(state, id);
  assert(!old || old.kind === 'org' && (firm || old.owner === state.me.id), 'Organization unavailable.', 404);
  assert(!old || old.rev === body.rev, 'This organization changed. Refresh before saving.', 409);
  assert(!old || !['verified', 'pending'].includes(old.status), 'The current verification is pending or verified. Ask program staff to reopen it before editing.', 409);
  const data = orgFields(object(body.data), firm);
  const status = body.submit ? 'pending' : 'draft';
  if (body.submit) assert(data.name && data.type && data.region && data.serviceLocation && data.contact && data.email && data.evidence, 'Add the organization identity, region, service location, contact and verification evidence.');
  const row = revision(state, old || { id, kind: 'org', owner: state.me.id, rev: 0, staff: [], created: state.at }, { scope: firm ? scopeFor('firm', firm.id) : scopeFor('org', id), data, status });
  event(state, id, status === 'pending' ? 'submit verification' : 'save organization', { before: old?.status, after: status });
  return { id: row.id };
}

function lines(input) {
  const ids = new Set();
  return values(input, 20).map(raw => {
    const item = object(raw);
    assert(token(item.id) && !ids.has(item.id), 'Each requested item needs a unique ID.');
    ids.add(item.id);
    return {
      id: item.id, category: words(item.category), quantity: count(item.quantity), model: words(item.model),
      essential: item.essential !== false, partial: item.partial === true, minimum: words(item.minimum, 700),
      substitutes: list(item.substitutes), conditions: allowed(item.conditions, CONDITIONS),
      components: list(item.components), available: list(item.available), requirements: specFields(item.requirements),
    };
  });
}

function specFields(raw) {
  const input = object(raw);
  return Object.fromEntries(SPECS.map(key => [key, words(input[key])]).filter(([, value]) => value));
}

function submissionData(kind, raw, policy) {
  const data = object(raw);
  const shared = {
    title: words(data.title), summary: words(data.summary, 1200),
    region: region(data.region), privateLocation: words(data.privateLocation), email: words(data.email),
    contact: words(data.contact), emailUpdates: data.emailUpdates === true, handoff: allowed(data.handoff, METHODS),
    deadline: date(data.deadline), instructions: words(data.instructions, 1000),
    cost: Object.fromEntries(COSTS.map(key => [key, cents(data.cost?.[key])])),
    intent: words(data.intent, 250),
  };
  if (kind === 'offer') return {
    ...shared, category: words(data.category), maker: words(data.maker), model: words(data.model), quantity: count(data.quantity),
    form: ['Item', 'Identical units', 'Kit'].includes(data.form) ? data.form : 'Item',
    condition: CONDITIONS.includes(data.condition) ? data.condition : '', testDate: date(data.testDate),
    testNotes: words(data.testNotes, 800), issues: words(data.issues, 800), calibration: date(data.calibration),
    included: list(data.included), missing: list(data.missing), spec: specFields(data.spec), serial: words(data.serial, 800),
    keepTogether: data.keepTogether === true, split: data.split === true, dependencies: list(data.dependencies),
    types: policy.restrictions.includes('Recipient types') ? allowed(data.types, TYPES) : [],
    regions: policy.restrictions.includes('Regions') ? list(data.regions).map(region).filter(Boolean) : [],
    freight: words(data.freight), packing: words(data.packing), authority: data.authority === true,
  };
  return {
    ...shared, use: USES.includes(data.use) ? data.use : '', purpose: words(data.purpose, 1600),
    outcome: words(data.outcome, 1200), unitsSupported: count(data.unitsSupported), planOwner: words(data.planOwner),
    planDate: date(data.planDate), evidence: words(data.evidence, 2000), current: words(data.current, 1000),
    inspect: data.inspect === true, repair: data.repair === true, calibrate: data.calibrate === true,
    radius: data.radius === '' || data.radius == null ? null : Math.max(0, Math.min(10000, Number(data.radius))) || 0,
    freight: data.freight === true, budget: cents(data.budget),
    visibility: ['public', 'anonymized', 'private'].includes(data.visibility) ? data.visibility : 'private',
    lines: lines(data.lines),
  };
}

function validateSubmission(state, kind, data, scope) {
  const policy = policyOf(state);
  assert(policy.published, 'The pilot policy must be published before submissions can be reviewed.');
  assert(data.title && data.region && data.handoff.length && data.contact && data.email, 'Add a title, state or broad region, handoff option and contact details.');
  assert(!data.deadline || data.deadline >= state.at.slice(0, 10), 'Enter a deadline today or later.');
  if (kind === 'offer') {
    assert(policy.categories.includes(data.category) && data.quantity && data.condition && data.authority && data.summary && data.maker && data.model, 'Add equipment details, a condition and confirmation of your authority to donate.');
    assert(data.form !== 'Item' || data.quantity === 1, 'Choose identical units or kit for a quantity above one.');
    assert(data.dependencies.every(x => data.included.some(y => norm(x) === norm(y))), 'Every dependent component must be included in the offer.');
  } else {
    assert(recipient(state, scope), 'Create your organization and submit it for verification first.');
    assert(data.use && data.purpose && data.outcome && data.lines.length, 'Describe the intended use and outcome and add at least one item.');
    assert(data.lines.every(l => policy.categories.includes(l.category) && l.quantity && l.conditions.length && l.minimum), 'For each item add a category, quantity, minimum functionality and acceptable condition.');
    assert(data.visibility === 'private' || data.summary, 'Add a proposed public summary or choose private visibility.');
    assert(!data.handoff.includes('Shipping') || data.freight, 'Confirm the organization can receive freight, or remove Shipping.');
  }
}

function quantities(state, row, line) {
  const related = state.allocations?.get(line ? row.id + '|' + line.id : row.id) ||
    kinds(state, 'match').filter(m => line ? m.request === row.id && m.line === line.id : m.offer === row.id);
  let received = 0, reserved = 0;
  for (const match of related) {
    if (match.status === 'completed') received += match.received;
    else if (HELD.includes(match.status)) reserved += match.terms.quantity;
  }
  const total = line ? line.quantity : row.data.quantity;
  const retired = line ? 0 : related.reduce((sum, match) => sum + (match.resolution?.retired || 0), 0);
  return { total, reserved, received, retired, outstanding: Math.max(0, total - reserved - received - retired) };
}

function saveSubmission(state, body) {
  const { id, kind, scope } = body;
  assert(token(id) && ['offer', 'request'].includes(kind) && typeof scope === 'string' && manages(state, scope), 'You cannot submit for that account or organization.', 403);
  assert(kind === 'offer' || !scope.startsWith('user:'), 'Equipment requests need an organization.');
  const old = get(state, id);
  assert(!old || old.kind === kind && old.scope === scope, 'Record unavailable.', 404);
  assert(!old || old.rev === body.rev, 'This submission changed. Refresh before saving.', 409);
  assert(!old || old.status !== 'withdrawn', 'This submission was withdrawn.');
  const data = submissionData(kind, body.data, policyOf(state));
  const history = kinds(state, 'match').filter(m => (kind === 'offer' ? m.offer : m.request) === id && LIFE.includes(m.status));
  assert(!history.some(m => HELD.includes(m.status)), 'Resolve active reservations before revising this submission.', 409);
  if (kind === 'offer' && old) {
    const oldQuantity = quantities(state, old);
    assert(data.quantity >= oldQuantity.received + oldQuantity.retired, 'Quantity cannot be below completed donations and retired units.');
  }
  if (kind === 'request' && old) {
    const usedLines = new Set(history.map(m => m.line));
    assert([...usedLines].every(key => data.lines.some(l => l.id === key && l.quantity >= quantities(state, old, l).received)), 'Keep fulfilled line items and their received quantities.');
  }
  if (body.submit) validateSubmission(state, kind, data, scope);
  assert(!old || !['approved', 'paused'].includes(old.status) || body.submit, 'Submit changes for review to revise a published record.');
  const row = revision(state, old || { id, kind, scope, owner: state.me.id, rev: 0, created: state.at, closed: [] }, {
    data, status: body.submit ? 'pending' : 'draft', published: null, review: null,
  });
  event(state, id, body.submit ? 'submit for review' : 'save draft', { before: old?.status, after: row.status, revision: row.rev });
  return { id: row.id };
}

function changeSubmission(state, body) {
  const row = must(state, body.id);
  assert(['offer', 'request'].includes(row.kind) && manages(state, row.scope), 'Record unavailable.', 404);
  assert(row.rev === body.rev, 'This submission changed. Refresh before continuing.', 409);
  const type = body.action;
  const active = kinds(state, 'match').filter(m => HELD.includes(m.status) && (m.offer === row.id || m.request === row.id && (type !== 'closeLine' || m.line === body.line)));
  if (type === 'closeLine') {
    assert(row.kind === 'request' && ['approved', 'paused'].includes(row.status) && row.data.lines.some(line => line.id === body.line), 'This line cannot be closed.');
    assert(!active.length, 'Resolve the active transfer for this line first.', 409);
    if (row.closed.includes(body.line)) return { id: row.id };
    revision(state, row, { closed: [...row.closed, body.line] });
  } else {
    const target = { pause: 'paused', resume: 'approved', withdraw: 'withdrawn' }[type];
    assert(type === 'resume' ? row.status === 'paused' : type === 'pause' ? row.status === 'approved' : row.status !== 'withdrawn', 'That status change is unavailable.');
    assert(type !== 'withdraw' || !active.length, 'Request cancellation on each active transfer first.', 409);
    if (type === 'resume') validateSubmission(state, row.kind, row.data, row.scope);
    revision(state, row, { status: target });
  }
  event(state, row.id, type, { line: body.line || null, before: row.status });
  return { id: row.id };
}

function review(state, body) {
  const row = must(state, body.id);
  const reason = words(body.reason, 1200);
  assert(reason && row.rev === body.rev, 'Record a reason and confirm you are reviewing the current revision.', 409);
  assert(['org', 'offer', 'request'].includes(row.kind), 'Record unavailable.', 404);
  const approval = body.action === 'approve';
  const reopening = body.action === 'reopen';
  assert(reopening ? row.kind === 'org' && ['verified', 'pending'].includes(row.status) : row.status === 'pending', 'This record is not waiting for that review.', 409);
  const status = reopening ? 'rejected' : approval ? row.kind === 'org' ? 'verified' : 'approved' : 'rejected';
  let published = null;
  if (approval && row.kind !== 'org') {
    validateSubmission(state, row.kind, row.data, row.scope);
    assert(row.kind !== 'request' || recipient(state, row.scope)?.status === 'verified', 'Verify the recipient organization first.');
    const curated = Object.fromEntries(PUBLIC_FIELDS.map(key => [key, publicText(body[key], key === 'title' ? 130 : 1200)]));
    if (row.kind !== 'request' || row.data.visibility !== 'private') {
      assert(curated.title && curated.summary && body.checked === true, 'Review the public text and confirm it contains no private details.');
      published = { ...curated, photos: row.kind === 'offer' ? list(body.photos, 8) : [] };
    }
  }
  revision(state, row, {
    status, published, review: { by: state.me.id, at: state.at, reason, needEvidence: body.needEvidence === true },
    eligibleAt: approval ? row.eligibleAt || state.at : row.eligibleAt,
  });
  event(state, row.id, body.action, { before: row.status, after: status, reason, revision: row.rev });
  notify(state, row, 'review:' + row.rev, 'Equipment Exchange review updated');
  return { id: row.id };
}

function savePolicy(state, body) {
  const old = policyOf(state);
  assert(body.version === old.version, 'The policy changed. Refresh before publishing.', 409);
  const weights = values(body.weights, 6).map(Number);
  const hours = count(body.hours);
  const categories = list(body.categories);
  const eligibility = words(body.eligibility, 5000), firmCriteria = words(body.firmCriteria, 3000), evidence = words(body.evidence, 3000);
  assert(weights.length === 6 && weights.every(n => Number.isInteger(n) && n >= 0) && weights.reduce((a, b) => a + b, 0) === 100, 'Enter six whole-number weights totaling 100.');
  assert(hours && hours <= 1440 && categories.length && eligibility && firmCriteria && evidence, 'Enter categories, a reservation period, eligibility, firm criteria and verification evidence rules.');
  const data = { version: old.version + 1, published: true, hours, categories, eligibility, firmCriteria, evidence, weights,
    restrictions: allowed(body.restrictions, ['Recipient types', 'Regions']), publishImpact: body.publishImpact === true };
  put(state, { id: 'policy', kind: 'policy', data });
  event(state, 'policy', 'publish policy', { previous: old, current: data });
  return { id: 'policy' };
}

function delegate(state, body, target) {
  const row = must(state, body.id, 'org');
  assert(row.owner === state.me.id && row.scope.startsWith('org:') && row.status === 'verified', 'Only the verified organization representative can manage delegated staff.', 403);
  assert(target && target !== state.me.id, 'Enter a different existing Surveyor Scout username.');
  const staff = row.staff.filter(s => s.id !== target);
  if (!body.remove) staff.push({ id: target, username: words(body.username), added: state.at });
  assert(staff.length <= 20, 'This organization already has 20 delegated staff.');
  if (JSON.stringify(staff.map(s => s.id).sort()) === JSON.stringify(row.staff.map(s => s.id).sort())) return { id: row.id };
  revision(state, row, { staff });
  event(state, row.id, body.remove ? 'remove staff' : 'delegate staff', { target });
  return { id: row.id };
}

function readiness(offer) {
  return [1, 0.75, 0.45, 0.25, 0.1][CONDITIONS.indexOf(offer.condition)] || 0;
}

function evaluate(state, offer, request, line, assessment = {}, proposedQuantity) {
  const policy = policyOf(state);
  const o = offer.data, r = request.data, org = recipient(state, request.scope);
  const conflicts = [], questions = [], reasons = [];
  const conflict = (condition, text) => { if (condition) conflicts.push(text); };
  const unknown = (key, text) => questions.push({ key, text });
  const today = state.at.slice(0, 10);
  conflict(!policy.published || offer.status !== 'approved' || request.status !== 'approved', 'Both submissions must be approved and available.');
  conflict(org?.status !== 'verified', 'Recipient organization must be verified.');
  conflict(offer.scope === request.scope || offer.owner === request.owner, 'Donor and recipient must be separate parties.');
  conflict(request.closed.includes(line.id), 'The recipient closed this line.');
  conflict(!policy.categories.includes(o.category) || !policy.categories.includes(line.category), 'An equipment category is outside the current policy.');
  const model = norm(o.model);
  const modelMatches = !line.model || model === norm(line.model);
  const substitute = line.substitutes.some(s => norm(s) === model || norm(s) === norm(o.category));
  conflict((o.category !== line.category || !modelMatches) && !substitute, 'Equipment category or model is outside the accepted options.');
  conflict(o.types.length && !policy.restrictions.includes('Recipient types') || o.regions.length && !policy.restrictions.includes('Regions'), 'Donor restrictions require review under the new policy.');
  conflict(o.types.length && !o.types.includes(org?.data.type), 'Recipient type is outside the donor restrictions.');
  conflict(o.regions.length && !o.regions.includes(r.region), 'Recipient region is outside the donor restrictions.');
  conflict(!line.conditions.includes(o.condition), 'The donor condition is outside the recipient’s accepted range.');
  conflict(o.condition === 'Repair needed' && !r.repair, 'The recipient did not confirm repair capacity.');
  conflict(o.condition === 'Untested' && !r.inspect, 'The recipient did not confirm inspection capacity for an untested item.');
  conflict(o.deadline && o.deadline < today || r.deadline && r.deadline < today, 'An availability or need deadline has passed.');
  const offerLeft = quantities(state, offer).outstanding;
  const requestLeft = quantities(state, request, line).outstanding;
  const bundle = o.keepTogether ? o.quantity : !o.split ? offerLeft : null;
  const minimum = line.partial ? 1 : requestLeft;
  const quantity = proposedQuantity == null ? bundle ?? Math.min(offerLeft, requestLeft) : proposedQuantity;
  conflict(!quantity || quantity > offerLeft || quantity > requestLeft || quantity < minimum || bundle != null && quantity !== bundle, 'Available quantities do not meet the requested split or complete-kit rules.');

  const components = new Set([...o.included, ...line.available].map(norm));
  for (const component of line.components) {
    if (components.has(norm(component))) {
      reasons.push('Required ' + component + (line.available.some(x => norm(x) === norm(component)) ? ' is already available to the recipient.' : ' is included.'));
    } else if (o.missing.some(x => norm(x) === norm(component))) {
      conflict(true, 'Required component is missing: ' + component + '.');
    } else {
      unknown('component:' + norm(component), 'Confirm the required component: ' + component + '.');
    }
  }
  const assessedSpecs = object(assessment.spec);
  for (const [key, required] of Object.entries(line.requirements)) {
    const declared = o.spec[key];
    const observed = norm(declared) && norm(declared) !== 'unknown' ? declared : assessedSpecs[key];
    if (!observed || norm(observed) === 'unknown' || norm(required) === 'unknown') unknown('spec:' + key, 'Confirm essential ' + key.toLowerCase() + ' compatibility.');
    else if (norm(observed) !== norm(required)) conflict(true, key + ' does not meet the recipient specification.');
    else reasons.push(key + ' compatibility confirmed for ' + required + '.');
  }
  if (assessment.minimum === true) reasons.push('A reviewer confirmed the equipment meets the stated minimum functionality.');
  else if (!modelMatches || ['Untested', 'Working with known issues', 'Parts only', 'Repair needed'].includes(o.condition)) unknown('minimum', 'Confirm minimum functionality for the intended use.');

  const common = o.handoff.filter(method => r.handoff.includes(method) && (method !== 'Shipping' || r.freight));
  const handoff = assessment.method || (common.includes('Shipping') ? 'Shipping' : common[0]) || '';
  conflict(!common.includes(handoff), 'No shared handoff method is available.');
  if (handoff === 'Pickup' || handoff === 'Local delivery') {
    if (assessment.miles == null) unknown('distance', 'Confirm the pickup or delivery distance and both parties’ ability to meet.');
    else if (r.radius != null && assessment.miles > r.radius) conflict(true, 'The handoff exceeds the recipient’s pickup radius.');
    else reasons.push(handoff + ' was reviewed at ' + assessment.miles + ' miles.');
  } else if (handoff) reasons.push('Both sides accept freight delivery.');
  const handoffDate = assessment.handoffDate || '';
  if (handoffDate) conflict(handoffDate < today || o.deadline && handoffDate > o.deadline || r.deadline && handoffDate > r.deadline, 'The proposed handoff date is outside the allowed window.');

  const costs = {}, missingCosts = [];
  for (const key of COSTS) {
    const donor = o.cost[key], recipientCost = r.cost[key];
    const fact = assessment.cost?.[key];
    const confirmed = fact != null && Number.isInteger(fact) && fact >= 0;
    const amount = confirmed ? fact : donor == null ? recipientCost : recipientCost == null ? donor : Math.max(donor, recipientCost);
    if (amount == null) missingCosts.push(key);
    else costs[key] = amount;
  }
  const knownCost = Object.values(costs).reduce((sum, cost) => sum + cost, 0);
  conflict(r.budget != null && knownCost > r.budget, 'Known placement costs exceed the recipient’s budget.');
  if (r.budget != null && missingCosts.length) unknown('budget', 'Confirm costs within the hard budget. Estimates missing for ' + missingCosts.join(', ') + '.');
  if (!o.calibration && o.category !== 'Software or license') reasons.push('Confirm calibration needs before putting the equipment into service.');
  const needDays = r.deadline ? Math.round((Date.parse(r.deadline) - Date.parse(today)) / day) : Infinity;
  const waiting = Math.max(0, (state.time - Date.parse(request.eligibleAt || request.created)) / day);
  const ratios = [
    (modelMatches ? 0.65 : 0.5) + 0.2 * (Object.keys(line.requirements).length > 0) + 0.15 * (line.components.length > 0),
    readiness(o) * 0.7 + (o.missing.length ? 0 : 0.15) + (o.calibration || o.testDate ? 0.15 : 0),
    (request.review?.needEvidence ? 0.6 : 0) + (needDays <= 30 ? 0.4 : needDays <= 90 ? 0.25 : r.deadline ? 0.1 : 0),
    (handoff === 'Shipping' ? 0.42 : 0.55) + (missingCosts.length ? 0 : 0.15) + (knownCost === 0 && !missingCosts.length ? 0.3 : r.budget && knownCost <= r.budget / 2 ? 0.2 : 0.08),
    (USES.includes(r.use) ? 0.2 : 0) + (r.unitsSupported ? 0.35 : 0) + (r.planDate ? 0.25 : 0) + (r.planOwner ? 0.2 : 0),
    Math.min(waiting / 90, 1),
  ];
  const factors = FACTORS.map((name, index) => ({ name, weight: policy.weights[index], points: Math.round(policy.weights[index] * ratios[index]) }));
  return {
    status: conflicts.length ? 'ineligible' : questions.length ? 'needs_review' : 'eligible',
    version: policy.version, factors, score: factors.reduce((sum, factor) => sum + factor.points, 0), quantity,
    conflicts, questions, reasons, handoff, common, knownCost, missingCosts, costs, eligibleAt: request.eligibleAt || request.created,
  };
}

const matchKey = (offer, request, line) => [offer, request, line].join('|');
const activeSource = (row, today) => row.status === 'approved' && (!row.data.deadline || row.data.deadline >= today);
const expired = (m, at) => ['reserved', 'ready'].includes(m.status) && m.deadline <= at;
const stableMatch = result => JSON.stringify({ ...result, factors: undefined, score: undefined });

function reconcile(state) {
  for (const m of kinds(state, 'match')) {
    if (!expired(m, state.at)) continue;
    reviseMatch(state, m, { status: 'expired', accepted: {} }, 'Reservation expired and quantities were released');
  }
  const today = state.at.slice(0, 10);
  const offers = new Map();
  for (const offer of kinds(state, 'offer').filter(o => activeSource(o, today))) {
    const bucket = offers.get(offer.data.category) || [];
    offers.set(offer.data.category, [...bucket, offer]);
  }
  state.allocations = new Map();
  for (const m of kinds(state, 'match').filter(m => LIFE.includes(m.status) || m.resolution?.retired)) {
    for (const id of [m.offer, m.request + '|' + m.line]) {
      const bucket = state.allocations.get(id) || [];
      bucket.push(m);
      state.allocations.set(id, bucket);
    }
  }
  const candidates = new Set();
  const byModel = new Map();
  for (const o of [...offers.values()].flat()) {
    const models = byModel.get(norm(o.data.model)) || [];
    models.push(o);
    byModel.set(norm(o.data.model), models);
  }
  for (const request of kinds(state, 'request').filter(r => activeSource(r, today) && recipient(state, r.scope)?.status === 'verified')) {
    for (const line of request.data.lines.filter(l => !request.closed.includes(l.id) && quantities(state, request, l).outstanding)) {
      const compatible = new Set(offers.get(line.category) || []);
      for (const substitute of line.substitutes) {
        for (const offer of byModel.get(norm(substitute)) || []) compatible.add(offer);
        for (const [category, bucket] of offers) if (norm(category) === norm(substitute)) for (const offer of bucket) compatible.add(offer);
      }
      for (const offer of compatible) {
        const id = matchKey(offer.id, request.id, line.id);
        const old = get(state, id, 'match');
        if (old && LIFE.includes(old.status) && old.status !== 'completed') continue;
        // Completed history remains immutable; subsequent allocations use the next sequence.
        let current = old;
        let key = id;
        let sequence = 1;
        while (current && ARCHIVED.includes(current.status)) {
          if (current.status === 'declined' && current.source === offer.rev + '|' + request.rev) break;
          key = id + '|' + ++sequence;
          current = get(state, key, 'match');
        }
        if (current?.status === 'declined') continue;
        if (current && HELD.includes(current.status)) continue;
        const same = current && current.source === offer.rev + '|' + request.rev;
        const assessment = same ? current.assessment : {};
        const keepTerms = same && current.status === 'proposed';
        const result = evaluate(state, offer, request, line, assessment, keepTerms ? current.terms.quantity : undefined);
        if (result.status === 'ineligible' && !current) continue;
        candidates.add(key);
        if (keepTerms && result.status === 'eligible' && stableMatch(result) === stableMatch(current.result)) continue;
        if (current && same && current.status === result.status && stableMatch(result) === stableMatch(current.result) && result.score === current.result.score) continue;
        if (current?.status === 'proposed') {
          reviseMatch(state, current, { status: result.status, result, assessment, source: offer.rev + '|' + request.rev, terms: null, accepted: {} }, 'Match proposal updated after an eligibility change');
        } else {
          revision(state, current || { id: key, kind: 'match', rev: 0, offer: offer.id, request: request.id, line: line.id, created: state.at }, {
            status: result.status, result, assessment, source: offer.rev + '|' + request.rev, terms: null, accepted: {},
          });
        }
      }
    }
  }
  for (const m of kinds(state, 'match')) {
    if (!PROPOSABLE.includes(m.status) || candidates.has(m.id)) continue;
    const offer = get(state, m.offer, 'offer'), request = get(state, m.request, 'request');
    const line = request?.data.lines.find(l => l.id === m.line);
    const result = offer && request && line ? evaluate(state, offer, request, line, m.assessment) : m.result;
    reviseMatch(state, m, { status: 'ineligible', result, terms: null, accepted: {} }, m.status === 'proposed' ? 'Match proposal is no longer available' : null);
  }
  state.allocations = null;
}

function reviseMatch(state, m, updates, title, detail = {}) {
  const next = revision(state, m, updates);
  event(state, m.id, title || 'match status updated', { previous: m.status, status: next.status, quantity: m.terms?.quantity || next.terms?.quantity || null, ...detail });
  if (title) {
    notify(state, must(state, m.offer, 'offer'), next.id + ':' + next.rev, title);
    notify(state, must(state, m.request, 'request'), next.id + ':' + next.rev, title);
  }
  return next;
}

function matchRecords(state, id) {
  const m = must(state, id, 'match');
  const offer = must(state, m.offer, 'offer'), request = must(state, m.request, 'request');
  const line = request.data.lines.find(l => l.id === m.line);
  const side = manages(state, offer.scope) ? 'donor' : manages(state, request.scope) ? 'recipient' : '';
  return { m, offer, request, line, side };
}

function reviewMatch(state, body) {
  const { m, offer, request, line } = matchRecords(state, body.id);
  const reason = words(body.reason, 1600);
  assert(line && PROPOSABLE.includes(m.status) && m.rev === body.rev && reason, 'Use a current candidate and record a reason or supporting evidence.', 409);
  if (body.action === 'assess') {
    const data = object(body.assessment);
    const distance = data.miles == null || data.miles === '' ? null : Number(data.miles);
    assert(distance == null || Number.isFinite(distance) && distance >= 0 && distance <= 10000, 'Enter a valid handoff distance.');
    const assessment = {
      method: METHODS.includes(data.method) ? data.method : '', miles: distance,
      cost: Object.fromEntries(COSTS.map(key => [key, cents(data.cost?.[key])])),
      spec: specFields(data.spec), minimum: data.minimum === true, handoffDate: date(data.handoffDate), evidence: reason,
    };
    const result = evaluate(state, offer, request, line, assessment);
    reviseMatch(state, m, { assessment, result, status: result.status, terms: null, accepted: {} }, m.status === 'proposed' ? 'Match terms changed and require reconfirmation' : null, { reason, assessment });
    return { id: m.id };
  }
  const draft = object(body.terms);
  const quantity = count(draft.quantity);
  const result = evaluate(state, offer, request, line, m.assessment, quantity);
  assert(result.status === 'eligible', [...result.conflicts, ...result.questions.map(q => q.text)].join(' ') || 'Candidate is not eligible.', 409);
  const terms = {
    ...Object.fromEntries(TERM_KEYS.slice(0, 6).map(key => [key, words(draft[key], 700)])),
    quantity, method: result.handoff, date: m.assessment.handoffDate || '',
    knownCost: result.knownCost, missingCosts: result.missingCosts, costs: result.costs,
    group: words(body.group, 100),
  };
  assert(terms.packing && terms.inspection && terms.calibration && (terms.method === 'Shipping' ? terms.shipping : terms.pickup), 'Record who will handle packing, inspection, calibration and the agreed handoff.');
  if (terms.group) {
    const group = must(state, terms.group, 'group');
    assert(group.matches.some(x => x.id === m.id && x.offerRev === offer.rev && x.requestRev === request.rev), 'Confirm the coordinated kit against the current offer and request revisions.', 409);
  }
  const priority = Number(body.priority || 0);
  assert(Number.isInteger(priority) && priority >= -100 && priority <= 100, 'Enter a priority adjustment from -100 to 100.');
  reviseMatch(state, m, { result, terms, status: 'proposed', accepted: {}, termsVersion: null, reason, priority }, 'A proposed equipment match is ready to review', { reason, terms, priority });
  return { id: m.id };
}

function coordinate(state, body) {
  const reason = words(body.reason, 1600);
  const ids = list(body.matches, 12);
  assert(token(body.id) && !get(state, body.id) && ids.length >= 2 && reason, 'Select at least two candidates and document how the combined equipment works.');
  const matches = ids.map(id => matchRecords(state, id));
  assert(new Set(matches.map(x => x.offer.id)).size >= 2 && new Set(matches.map(x => x.request.id)).size === 1 &&
    matches.every(x => x.line && ['eligible', 'proposed'].includes(x.m.status)), 'Use eligible offers from multiple donors for one request.');
  put(state, { id: body.id, kind: 'group', request: matches[0].request.id, reason,
    matches: matches.map(x => ({ id: x.m.id, offerRev: x.offer.rev, requestRev: x.request.rev })), created: state.at });
  event(state, body.id, 'confirm combined kit', { reason, matches: ids });
  return { id: body.id };
}

function suggest(state, body) {
  const offer = must(state, body.offer, 'offer'), request = must(state, body.request, 'request');
  const line = request.data.lines.find(l => l.id === body.line);
  const reason = words(body.reason, 1600);
  assert(line && reason, 'Select a request line and record why you are suggesting this offer.');
  const key = matchKey(offer.id, request.id, line.id);
  let current = get(state, key, 'match');
  let sequence = 1;
  while (current && ARCHIVED.includes(current.status)) current = get(state, key + '|' + ++sequence, 'match');
  if (current) return { id: current.id };
  const id = sequence === 1 ? key : key + '|' + sequence;
  const result = evaluate(state, offer, request, line);
  revision(state, { id, kind: 'match', offer: offer.id, request: request.id, line: line.id, rev: 0, created: state.at }, {
    result, status: result.status, assessment: {}, source: offer.rev + '|' + request.rev, terms: null, accepted: {}, reason,
  });
  event(state, id, 'staff suggestion', { reason, result });
  return { id };
}

function transfer(state, body) {
  const { m, offer, request, line, side } = matchRecords(state, body.id);
  const action = body.action;
  const note = words(body.note, 1800);
  const adminResolution = action === 'resolve' && state.me.admin;
  assert(side || adminResolution, 'Transfer unavailable.', 404);
  assert(m.rev === body.rev, 'The match or its terms changed. Refresh before continuing.', 409);
  const has = (...statuses) => statuses.includes(m.status);
  if (action === 'accept' || action === 'decline') {
    assert(line && has('proposed'), 'This proposal is no longer available.', 409);
    if (action === 'decline') {
      reviseMatch(state, m, { status: 'declined', accepted: {}, note }, 'The equipment match was declined');
      return { id: m.id };
    }
    assert(body.termsVersion === m.termsVersion || body.termsVersion === m.rev && !Object.keys(m.accepted).length, 'The proposed terms changed. Review them again.', 409);
    if (m.accepted[side]) return { id: m.id, status: 'proposed' };
    const accepted = { ...m.accepted, [side]: { by: state.me.id, at: state.at } };
    const termsVersion = m.termsVersion || m.rev;
    const live = evaluate(state, offer, request, line, m.assessment, m.terms.quantity);
    if (live.status !== 'eligible' || stableMatch(live) !== stableMatch(m.result)) {
      reviseMatch(state, m, { status: live.status, result: live, accepted: {}, terms: null, termsVersion: null }, 'Equipment availability or eligibility changed');
      return { id: m.id, conflict: 'Availability or eligibility changed. The program will refresh this match.' };
    }
    if (accepted.donor && accepted.recipient) {
      const deadline = stamp(state.time + policyOf(state).hours * 3600000);
      reviseMatch(state, m, { accepted, termsVersion, status: 'reserved', deadline, reservedAt: state.at, checklist: [],
        contacts: { donor: { contact: offer.data.contact, email: offer.data.email, location: offer.data.privateLocation }, recipient: { contact: request.data.contact, email: request.data.email, location: request.data.privateLocation } },
      }, 'Equipment reserved. Private handoff details are available');
    } else {
      reviseMatch(state, m, { accepted, termsVersion }, 'One party accepted the equipment match');
    }
    return { id: m.id };
  }
  if (action === 'cancel') {
    assert(has('reserved', 'ready', 'picked_up', 'shipped') && note, 'Enter a cancellation reason for an active reservation.');
    reviseMatch(state, m, { status: 'cancellation', previousStatus: m.status, note }, 'Equipment cancellation requested');
  }
  if (action === 'ready') {
    assert(side === 'donor' && has('reserved'), 'Only the donor can mark a reservation ready.', 403);
    const checklist = allowed(body.checklist, CHECKS);
    assert(checklist.length === CHECKS.length, 'Complete all four transfer checklist items.');
    reviseMatch(state, m, { status: 'ready', checklist, readyAt: state.at }, 'Equipment is ready for handoff');
  }
  if (action === 'handoff') {
    assert(side === 'donor' && has('ready'), 'Only the donor can record handoff of ready equipment.', 403);
    reviseMatch(state, m, { status: m.terms.method === 'Shipping' ? 'shipped' : 'picked_up', handoffAt: state.at, tracking: note }, 'Equipment handoff recorded');
  }
  if (action === 'receive') {
    assert(side === 'recipient' && has('picked_up', 'shipped'), 'Only the recipient can confirm a handoff.', 403);
    const actual = body.quantity === 0 ? 0 : count(body.quantity);
    assert((actual || body.quantity === 0) && actual <= m.terms.quantity && CONDITIONS.includes(body.condition), 'Enter the actual quantity and condition.');
    const discrepancy = actual !== m.terms.quantity || body.condition !== offer.data.condition || body.discrepancy === true;
    assert(!discrepancy || note, 'Describe the quantity, condition or component discrepancy.');
    const receipt = { quantity: actual, condition: body.condition, note, by: state.me.id, at: state.at };
    if (discrepancy) reviseMatch(state, m, { status: 'disputed', previousStatus: m.status, receipt, note }, 'Equipment discrepancy needs resolution', { receipt });
    else complete(state, m, receipt, actual);
  }
  if (action === 'resolve') {
    assert(adminResolution && has('disputed', 'cancellation') && note, 'Staff must record a resolution for this case.', 403);
    const available = body.quantity === 0 ? 0 : count(body.quantity);
    assert((available || body.quantity === 0) && available <= m.terms.quantity, 'Enter the resolved received quantity.');
    const started = ['picked_up', 'shipped'].includes(m.previousStatus);
    assert(!started || body.accounted === true, 'Confirm the location and disposition of all remaining units before releasing inventory.');
    assert(!available || CONDITIONS.includes(body.condition), 'Record the confirmed condition of received equipment.');
    const returned = started ? Number(body.returned) : m.terms.quantity - available;
    assert(Number.isInteger(returned) && returned >= 0 && returned <= m.terms.quantity - available, 'Enter how many unreceived units are confirmed safe to return to available inventory.');
    const resolution = { by: state.me.id, at: state.at, reason: note, quantity: available, returned, retired: m.terms.quantity - available - returned, accounted: body.accounted === true };
    if (available) complete(state, { ...m, resolution }, { quantity: available, condition: body.condition, note, by: state.me.id, at: state.at }, available);
    else reviseMatch(state, m, { status: 'cancelled', resolution }, 'Equipment case resolved and the reservation released', { resolution });
  }
  if (action === 'followup') {
    assert(side === 'recipient' && has('completed'), 'Only the recipient can report service after receipt.', 403);
    const inService = body.quantity === 0 ? 0 : count(body.quantity);
    assert((inService || body.quantity === 0) && inService <= m.received, 'Enter how many of the received units entered service.');
    const outcome = {
      inService, use: words(body.use, 1000), barriers: allowed(body.barriers, COSTS.concat(['Compatibility', 'Condition', 'Other'])),
      note, consent: body.consent === true, at: state.at, by: state.me.id, story: null,
    };
    assert(!inService || outcome.use, 'Describe what the equipment now supports.');
    reviseMatch(state, m, { outcome }, null, { previous: m.outcome || null, outcome });
  }
  return { id: m.id };
}

function complete(state, m, receipt, received) {
  reviseMatch(state, m, { status: 'completed', receipt, received, completedAt: state.at }, 'Equipment receipt confirmed. The transfer acknowledgment is ready', { receipt, resolution: m.resolution });
  const request = must(state, m.request, 'request');
  for (const user of new Set([request.owner, recipient(state, request.scope)?.owner])) {
    if (user) state.delivery.push({ id: 'zenith:' + m.id + ':followup:' + user, user, title: 'Optional follow-up: has your equipment entered service?', email: null });
  }
}

function publishStory(state, body) {
  const m = must(state, body.id, 'match');
  assert(m.status === 'completed' && m.outcome?.consent && m.rev === body.rev, 'A current, consented follow-up is required.');
  const story = publicText(body.story, 2000);
  assert(story && body.checked === true, 'Confirm the story is approved for publication.');
  reviseMatch(state, m, { outcome: { ...m.outcome, story } }, null, { published: true });
  return { id: m.id };
}

const matchOrder = (a, b) => (b.priority || 0) - (a.priority || 0) || b.result.score - a.result.score ||
  a.result.eligibleAt.localeCompare(b.result.eligibleAt) || a.id.localeCompare(b.id);

function impact(state, aggregate) {
  const closed = kinds(state, 'match').filter(m => m.status === 'completed');
  const inService = closed.reduce((n, m) => n + (m.outcome?.inService || 0), 0);
  if (!aggregate) return { inService };
  const recipients = new Map();
  for (const m of closed) {
    const request = get(state, m.request, 'request');
    const type = recipient(state, request.scope)?.data.type;
    const region = request.data.region;
    const key = [type, region].join('|');
    const group = recipients.get(key) || { type, region, transfers: 0, inService: 0 };
    group.transfers++;
    group.inService += m.outcome?.inService || 0;
    recipients.set(key, group);
  }
  const requests = kinds(state, 'request').map(request => request.data.lines.map(line => quantities(state, request, line)));
  const wait = closed.map(m => Math.max(0, (Date.parse(m.completedAt) - Date.parse(m.result.eligibleAt)) / day));
  const barriers = {};
  for (const m of closed) for (const barrier of m.outcome?.barriers || []) barriers[barrier] = (barriers[barrier] || 0) + 1;
  for (const m of kinds(state, 'match').filter(m => m.status === 'needs_review')) {
    for (const question of m.result.questions) {
      const key = question.key.split(':')[0];
      barriers[key] = (barriers[key] || 0) + 1;
    }
  }
  return { inService, received: closed.reduce((n, m) => n + m.received, 0), transfers: closed.length,
    days: wait.length ? Math.round(wait.reduce((a, b) => a + b, 0) / wait.length) : null,
    fulfilled: requests.filter(items => items.length && items.every(q => q.received === q.total)).length,
    partial: requests.filter(items => items.some(q => q.received) && items.some(q => q.received < q.total)).length,
    breakdown: [...recipients.values()].filter(g => g.transfers >= 3), barriers };
}

function publicRows(state, params) {
  const { category, condition, handoff } = params;
  const area = region(params.region);
  const today = state.at.slice(0, 10);
  const offers = kinds(state, 'offer').filter(o => activeSource(o, today) && o.published).flatMap(o => {
    const d = o.data;
    const quantity = quantities(state, o).outstanding;
    if (!quantity || category && category !== d.category || condition && condition !== d.condition ||
      handoff && !d.handoff.includes(handoff) || area && area !== d.region) return [];
    return [{ id: o.id, title: o.published.title, summary: o.published.summary, photos: o.published.photos,
      category: d.category, condition: d.condition, region: d.region, handoff: d.handoff, quantity }];
  });
  const needs = kinds(state, 'request').filter(r => activeSource(r, today) && r.published && r.data.visibility !== 'private').flatMap(r => {
    const org = recipient(state, r.scope);
    if (org?.status !== 'verified') return [];
    const lines = r.data.lines.filter(l => !r.closed.includes(l.id)).flatMap(l => {
      const { outstanding } = quantities(state, r, l);
      return outstanding ? [{ id: l.id, category: l.category, quantity: outstanding, essential: l.essential }] : [];
    });
    return lines.length ? [{ id: r.id, title: r.published.title, summary: r.published.summary, type: org.data.type, region: r.data.region,
      organization: r.data.visibility === 'public' ? publicText(org.data.name, 120) : undefined, lines }] : [];
  });
  const policy = policyOf(state);
  const config = { ...policy, conditions: CONDITIONS, types: TYPES, methods: METHODS, specs: SPECS, costs: COSTS, uses: USES, checks: CHECKS, factors: FACTORS };
  const size = 30, page = Math.max(0, Math.min(10000, Number.parseInt(params.page, 10) || 0));
  const offset = page * size;
  return {
    config, offers: params.id ? offers.filter(o => o.id === params.id) : offers.slice(offset, offset + size),
    needs: params.id ? needs.filter(r => r.id === params.id) : needs.slice(offset, offset + size),
    moreOffers: offers.length > offset + size, moreNeeds: needs.length > offset + size,
    impact: policy.publishImpact ? impact(state, false) : null,
    stories: kinds(state, 'match').filter(m => m.outcome?.consent && m.outcome.story).map(m => m.outcome.story).slice(0, 20),
  };
}

function displayRecord(state, row) {
  if (row.kind === 'offer') return { ...row, quantities: quantities(state, row) };
  if (row.kind === 'request') return { ...row, lines: row.data.lines.map(l => ({ ...l, ...quantities(state, row, l), closed: row.closed.includes(l.id) })) };
  return row;
}

function displayMatch(state, m, staff) {
  const { offer, request, side } = matchRecords(state, m.id);
  const shared = LIFE.includes(m.status) || m.reservedAt;
  const participants = { equipment: offer.published?.title || 'Equipment offer', need: request.published?.title || 'Equipment request', side };
  const terms = m.terms && !shared ? { ...m.terms, meeting: undefined } : m.terms;
  if (staff) return { ...m, ...participants, offerRecord: displayRecord(state, offer), requestRecord: displayRecord(state, request) };
  const result = m.result && { ...select(m.result, ['score', 'factors', 'reasons', 'questions', 'conflicts']), version: m.result.version };
  return { ...select(m, ['id', 'rev', 'status', 'termsVersion', 'deadline', 'checklist', 'tracking', 'received', 'receipt', 'resolvedAt', 'completedAt', 'outcome', 'note', 'resolution']),
    ...participants, terms, result, contacts: shared ? m.contacts : undefined, accepted: Object.keys(m.accepted || {}),
  };
}

function privateView(state, view, params, files) {
  const staff = view === 'admin';
  assert(staff ? state.me.admin : state.me.id, 'Sign in with an authorized Surveyor Scout account.', staff ? 403 : 401);
  const company = params.firm ? scopeFor('firm', params.firm) : '';
  if (company && !staff) assert(manages(state, company), 'Company workspace unavailable.', 404);
  const visible = row => staff || manages(state, row.scope) && (!company || company === row.scope);
  const scoped = [...state.records.values()].filter(r => ['offer', 'request', 'org'].includes(r.kind) && visible(r));
  const records = scoped.map(r => ({ ...displayRecord(state, r), files: files.filter(f => f.parent === r.id) }));
  const ready = kinds(state, 'match').filter(m => staff || !['eligible', 'needs_review'].includes(m.status) &&
    (m.terms || m.reservedAt || m.status === 'declined') &&
    [get(state, m.offer), get(state, m.request)].some(visible));
  return { records, matches: ready.sort(matchOrder).map(m => displayMatch(state, m, staff)),
    ...(staff ? { impact: impact(state, true), groups: kinds(state, 'group') } : { firms: state.me.firms }) };
}

function applyCommand(state, body, target) {
  const action = body.action;
  assert(state.me.id, 'Sign in to use Equipment Exchange.', 401);
  if (action === 'saveOrg') return saveOrg(state, body);
  if (action === 'save') return saveSubmission(state, body);
  if (action === 'delegate') return delegate(state, body, target);
  if (['pause', 'resume', 'withdraw', 'closeLine'].includes(action)) return changeSubmission(state, body);
  if (['accept', 'decline', 'ready', 'handoff', 'receive', 'cancel', 'followup'].includes(action)) return transfer(state, body);
  assert(state.me.admin, 'Equipment Exchange staff only.', 403);
  if (['approve', 'reject', 'reopen'].includes(action)) return review(state, body);
  if (['assess', 'propose'].includes(action)) return reviewMatch(state, body);
  if (action === 'coordinate') return coordinate(state, body);
  if (action === 'suggest') return suggest(state, body);
  if (action === 'policy') return savePolicy(state, body);
  if (action === 'resolve') return transfer(state, body);
  if (action === 'story') return publishStory(state, body);
  assert(false, 'Unknown action.', 404);
}

function sanitizeActor(me) {
  return { id: words(me?.id, 100) || null, admin: !!me?.id && me.admin === true, firms: values(me?.firms, 1000).filter(f => token(f.id)) };
}

const prepared = (db, sql, ...args) => db.prepare(sql).bind(...args);
async function snapshot(db, me, time = Date.now()) {
  const [version, rows, files] = await db.batch([
    prepared(db, 'SELECT rev FROM zx_revision WHERE id=1'),
    prepared(db, 'SELECT data FROM zx_records ORDER BY id'),
    prepared(db, 'SELECT id,parent,label,mime,photo FROM zx_files ORDER BY id'),
  ]);
  return { me, time, at: stamp(time), base: version.results[0].rev,
    records: new Map(rows.results.map(r => { const record = JSON.parse(r.data); return [record.id, record]; })),
    changes: new Map(), audit: [], delivery: [], files: files.results };
}

function batches(items) {
  const groups = [];
  let group = [], size = 0;
  for (const item of items) {
    const n = JSON.stringify(item).length;
    if (group.length && (size + n > 95000 || group.length >= 100)) { groups.push(JSON.stringify(group)); group = []; size = 0; }
    group.push(item);
    size += n;
  }
  if (group.length) groups.push(JSON.stringify(group));
  return groups;
}

async function commit(db, state, command, result, extra = []) {
  const q = (sql, ...args) => prepared(db, sql, ...args);
  if (!command && !state.changes.size && !state.audit.length && !extra.length) return;
  // The CHECK violation rolls the entire D1 batch back when a competing write has won.
  // All states and quantity changes are therefore computed from the exact snapshot being committed.
  const statements = [q('UPDATE zx_revision SET rev=CASE WHEN rev=? THEN rev+1 ELSE -1 END WHERE id=1', state.base)];
  for (const data of batches([...state.changes.values()])) statements.push(q(
    "INSERT OR REPLACE INTO zx_records(id,kind,data) SELECT value->>'id',value->>'kind',value FROM json_each(?)", data));
  for (const data of batches(state.audit)) statements.push(q(
    "INSERT INTO zx_audit SELECT value->>'id',value->>'record_id',value->>'actor',value->>'at',value->>'action',value->'detail' FROM json_each(?)", data));
  for (const data of batches(state.delivery)) statements.push(q(
    "INSERT OR IGNORE INTO zx_delivery(id,user,title,email) SELECT value->>'id',value->>'user',value->>'title',value->>'email' FROM json_each(?)", data));
  if (command) statements.push(q('INSERT INTO zx_command VALUES (?,?)', command, JSON.stringify(result)));
  statements.push(...extra);
  await db.batch(statements);
}

function isCleanJpeg(raw) {
  if (!raw.startsWith('\xff\xd8\xff')) return false;
  for (let at = 2; at + 3 < raw.length && raw.charCodeAt(at) === 255;) {
    const marker = raw.charCodeAt(at + 1);
    if (marker === 218) return raw.endsWith('\xff\xd9');
    if (marker === 254 || marker >= 225 && marker <= 239) return false;
    const size = raw.charCodeAt(at + 2) * 256 + raw.charCodeAt(at + 3);
    if (size < 2 || at + 2 + size > raw.length) return false;
    if (marker === 224 && (size !== 16 || raw.slice(at + 4, at + 9) !== 'JFIF\0')) return false;
    at += size + 2;
  }
  return false;
}

function fileUpload(db, state, body) {
  const parent = must(state, body.id);
  assert(manages(state, parent.scope) && ['offer', 'request', 'org'].includes(parent.kind) && parent.status === 'draft', 'Save a draft before attaching a file.', 403);
  const photo = body.photo === true;
  const mime = body.mime, file = words(body.file, 100);
  assert(token(file) && !state.files.some(f => f.id === file), 'This attachment already exists.', 409);
  assert(state.files.filter(f => f.parent === parent.id).length < 12, 'This submission already has 12 attachments.');
  assert(photo ? parent.kind === 'offer' && mime === 'image/jpeg' : ['image/jpeg', 'image/png', 'application/pdf'].includes(mime), 'Use JPG equipment photos or PDF, PNG or JPG evidence.');
  const data = body.data;
  assert(typeof data === 'string' && data.length > 0 && data.length <= 2600000 && /^[A-Za-z0-9+/]+={0,2}$/.test(data), 'Upload a valid file under 1.9 MB.', 413);
  let raw = '';
  try { raw = atob(data); } catch { assert(false, 'Invalid file data.'); }
  assert(photo ? isCleanJpeg(raw) : mime === 'application/pdf' ? raw.startsWith('%PDF-') : mime === 'image/png' ? raw.startsWith('\x89PNG\r\n\x1a\n') : raw.startsWith('\xff\xd8\xff'), 'File content does not match its format.');
  const label = words(body.label, 100).replace(/[^a-zA-Z0-9._ -]/g, '') || 'attachment';
  const extra = [prepared(db, 'INSERT INTO zx_files VALUES (?,?,?,?,?)', file, parent.id, label, mime, Number(photo))];
  for (let i = 0; i < data.length; i += 80000) extra.push(prepared(db, 'INSERT INTO zx_chunks VALUES (?,?,?)', file, i / 80000, data.slice(i, i + 80000)));
  event(state, parent.id, 'add attachment', { id: file, photo });
  return { extra, result: { id: file } };
}

async function fileDownload(db, state, file) {
  const row = state.files.find(f => f.id === file);
  const parent = row && get(state, row.parent);
  const publicPhoto = row?.photo && parent?.status === 'approved' && activeSource(parent, state.at.slice(0, 10)) && parent.published?.photos.includes(file);
  assert(parent && (publicPhoto || state.me.admin || manages(state, parent.scope)), 'File unavailable.', 404);
  const parts = await prepared(db, 'SELECT data FROM zx_chunks WHERE file_id=? ORDER BY part', file).all();
  const data = Uint8Array.from(atob(parts.results.map(r => r.data).join('')), char => char.charCodeAt(0));
  return new Response(data, { headers: {
    'content-type': row.photo ? 'image/jpeg' : 'application/octet-stream',
    'content-disposition': row.photo ? 'inline' : 'attachment; filename="' + row.label + '"',
    'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "sandbox; default-src 'none'",
  } });
}

async function handle(db, input) {
  const me = sanitizeActor(input.me);
  const maintenance = input.maintenance === true;
  const body = object(input.body);
  const method = input.method;
  const params = object(input.params);
  const view = input.view;
  const write = method === 'POST' && !maintenance;
  const q = (sql, ...args) => prepared(db, sql, ...args);
  if (Array.isArray(input.ack)) {
    const ids = values(input.ack, 30).map(id => words(id, 600)).filter(Boolean);
    await q('UPDATE zx_delivery SET sent=1 WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids)).run();
    return response({ ok: true });
  }
  if (write) assert(me.id && token(body.command), 'Sign in and send a unique command ID.', 401);
  const command = write ? me.id + ':' + body.command : '';
  const delivery = async () => (await q('SELECT id,user,title,email FROM zx_delivery WHERE sent=0 ORDER BY id LIMIT 12').all()).results;
  for (let attempt = 0; attempt < 4; attempt++) {
    const remembered = command && await q('SELECT result FROM zx_command WHERE id=?', command).first();
    if (remembered) return response({ ...JSON.parse(remembered.result), delivery: await delivery() });
    const state = await snapshot(db, me);
    if (!maintenance && !write && view === 'file') return fileDownload(db, state, params.file);
    if (!maintenance && !write && view === 'audit') {
      assert(me.admin, 'Equipment Exchange staff only.', 403);
      return response({ audit: (await q('SELECT * FROM zx_audit WHERE record_id=? ORDER BY at DESC,id LIMIT 200', params.id || '').all()).results });
    }
    // Refresh expired placements before evaluating both reads and writes.
    if (maintenance || kinds(state, 'match').some(m => expired(m, state.at))) {
      reconcile(state);
      try { await commit(db, state, '', {}); }
      catch (error) { if (!String(error.message).includes('CHECK constraint failed')) throw error; continue; }
      if (maintenance) return response({ ok: true, delivery: await delivery() });
      continue;
    }
    if (!write) {
      if (view === 'public') return response(publicRows(state, params));
      assert(['mine', 'admin'].includes(view), 'Equipment Exchange page unavailable.', 404);
      return response(privateView(state, view, params, state.files));
    }
    const upload = body.action === 'upload' ? fileUpload(db, state, body) : null;
    if (body.action === 'approve') {
      assert(list(body.photos, 8).every(id => state.files.some(f => f.id === id && f.parent === body.id && f.photo)), 'Photo selections must belong to this offer.');
    }
    const result = upload ? upload.result : applyCommand(state, body, input.target);
    if (!upload) reconcile(state);
    try { await commit(db, state, command, result, upload?.extra); }
    catch (error) { if (!String(error.message).includes('CHECK constraint failed')) throw error; continue; }
    return response({ ...result, delivery: await delivery() });
  }
  return response({ error: 'The exchange changed while saving. Refresh and try again.' }, 409);
}

export default {
  async fetch(request, env) {
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/api/zenith-service') return response({ error: 'Not found.' }, 404);
    try {
      const key = await env.SECRETS?.get('EXCHANGE_LINK_SECRET');
      if (!key || key.length < 40 || key !== request.headers.get('x-exchange-key')) return response({ error: 'Not allowed.' }, 403);
      const input = await request.json().catch(() => null);
      if (!input || typeof input !== 'object') return response({ error: 'Invalid request.' }, 400);
      await ensureSchema(env.DB);
      return await handle(env.DB, input);
    } catch (error) {
      if (!error.status) console.error('Equipment Exchange:', error.message);
      return response({ error: error.status ? error.message : 'Equipment Exchange service error.' }, error.status || 500);
    }
  },
};
