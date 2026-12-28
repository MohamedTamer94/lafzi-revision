const ext = globalThis.browser ?? globalThis.chrome;
const hasExt = !!(ext && ext.storage && ext.storage.local);
const KEY = "lafzi-wrong-v1", SEEN_KEY = "lafzi-seen-v1", LOG_KEY = "lafzi-log-v1";
const SET_KEY = "lafzi-settings-v1";
// Optional "support the developer" link. Leave empty to hide every support prompt.
// Example: "https://github.com/sponsors/MohamedTamer94"
const SUPPORT_URL = "";
const DAY = 864e5;
// Leitner boxes: days until next review after a correct answer. Box 0 = just missed.
// 3 correct answers in a row, each on a different day, = mastered.
const BOXES = [0, 1, 2, 4];
const MASTERED_BOX = BOXES.length - 1;

const kv = {
  async get(k, d) {
    if (hasExt) { const r = await ext.storage.local.get(k); return r[k] ?? d; }
    try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
  },
  async set(k, v) {
    if (hasExt) await ext.storage.local.set({ [k]: v });
    else localStorage.setItem(k, JSON.stringify(v));
  }
};
const store = { get: () => kv.get(KEY, []), set: v => kv.set(KEY, v) };

const norm = s => String(s).replace(/[ً-ْـ]/g, "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/\s+/g, " ").trim();
const mkKey = it => norm([it.passage || "", it.question || it.q || "", ...(it.options || []).map(o => o.t)].join("|"));

// auto=true skips questions captured before, so deleting one doesn't bring it back when you revisit the page.
async function addItems(list, { auto = false } = {}) {
  const items = await store.get();
  const seenSet = new Set(await kv.get(SEEN_KEY, []));
  const known = new Set(items.map(i => i.key || mkKey(i)));
  let n = 0, dup = 0, skipped = 0;
  const bySection = {};
  for (const x of list) {
    const key = mkKey(x);
    if (known.has(key)) { dup++; continue; }
    if (auto && seenSet.has(key)) { skipped++; continue; }
    known.add(key); seenSet.add(key);
    items.push({ id: crypto.randomUUID(), ...x, key, note: "", box: 0, due: Date.now(), added: Date.now(), wrong: 1, right: 0 });
    n++;
    const s = x.section || "غير مصنّف";
    bySection[s] = (bySection[s] || 0) + 1;
  }
  if (n) { await store.set(items); await kv.set(SEEN_KEY, [...seenSet]); }
  return { n, dup, skipped, bySection };
}

// Whole calendar days from today until the exam date (YYYY-MM-DD); null if unset or already past.
function daysUntil(exam) {
  if (!exam) return null;
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const n = Math.round((new Date(exam + "T00:00:00") - t) / DAY);
  return n >= 0 ? n : null;
}
// Days until the next review after reaching `box`. If an exam date is set, intervals are
// capped so every question comes back at least once more before the exam.
function intervalDays(box, exam) {
  let d = BOXES[Math.min(box, BOXES.length - 1)];
  const left = daysUntil(exam);
  if (left) d = Math.min(d, Math.max(1, Math.floor(left / 2)));
  return d;
}

// When a question is mastered it leaves the daily pile and comes back once in the final sweep:
// two days before the exam (or in 14 days if no exam date is set). Never sooner than tomorrow.
function masteredDue(exam) {
  const tomorrow = Date.now() + DAY;
  if (!exam || daysUntil(exam) === null) return Date.now() + 14 * DAY;
  const sweep = new Date(exam + "T00:00:00").getTime() - 2 * DAY;
  return Math.max(sweep, tomorrow);
}
