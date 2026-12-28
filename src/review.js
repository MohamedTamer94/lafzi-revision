const $ = s => document.querySelector(s);
const ar = n => Number(n).toLocaleString("ar-EG");
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const UNK = "غير مصنّف";

const S = {
  tab: "dash",
  items: [],
  log: {},
  filter: { types: [], quiz: "", mode: "due" },
  lib: { q: "", type: "", quiz: "", status: "", sort: "new" },
  session: null,
  flash: null,
  settings: { theme: "auto", examDate: "", roundSize: 20, onboarded: false, lastBackup: 0, nudgeSnooze: 0 },
};
try { Object.assign(S.filter, JSON.parse(localStorage.getItem("lafzi-ui-filter")) || {}); } catch {}
const savePrefs = () => { try { localStorage.setItem("lafzi-ui-filter", JSON.stringify(S.filter)); } catch {} };

/* ---------- helpers ---------- */
const typeOf = i => i.section || UNK;
const isMastered = i => i.box >= MASTERED_BOX;
const isDue = i => i.due <= Date.now();
const today = () => new Date().toISOString().slice(0, 10);
const uniq = a => [...new Set(a)];

const fmtDays = d => d === 1 ? "يوم واحد" : d === 2 ? "يومين" : d <= 10 ? `${ar(d)} أيام` : `${ar(d)} يوماً`;
const daysToExam = () => daysUntil(S.settings.examDate);
function dueText(i) {
  if (isMastered(i) && !isDue(i)) return "متقنة";
  const d = i.due - Date.now();
  if (d <= 0) return "جاهز الآن";
  if (d < DAY) return "اليوم لاحقاً";
  const days = Math.ceil(d / DAY);
  return days === 1 ? "غداً" : days === 2 ? "بعد يومين" : `بعد ${ar(days)} أيام`;
}
function streak() {
  let n = 0;
  const d = new Date();
  if (!S.log[d.toISOString().slice(0, 10)]) d.setDate(d.getDate() - 1);
  while (S.log[d.toISOString().slice(0, 10)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function group(keyFn) {
  const m = new Map();
  for (const i of S.items) { const k = keyFn(i); (m.get(k) || m.set(k, []).get(k)).push(i); }
  return [...m].map(([name, list]) => ({
    name, list, total: list.length,
    mastered: list.filter(isMastered).length,
    due: list.filter(isDue).length,
  })).sort((a, b) => b.due - a.due || b.total - a.total);
}
const matches = (i, f) => (!f.types.length || f.types.includes(typeOf(i))) && (!f.quiz || i.tag === f.quiz);

/* ---------- data ---------- */
async function load() {
  S.items = await store.get();
  S.log = await kv.get(LOG_KEY, {});
  S.settings = { ...S.settings, ...(await kv.get(SET_KEY, {})) };
  applyTheme(S.settings.theme);
}
async function setSetting(patch) {
  S.settings = { ...S.settings, ...patch };
  await kv.set(SET_KEY, S.settings);
}
async function mutate(fn) {
  const fresh = await store.get();
  fn(fresh);
  await store.set(fresh);
  S.items = fresh;
}

/* ---------- session ---------- */
function startSession() {
  let pool = S.items.filter(i => matches(i, S.filter));
  if (S.filter.mode === "due") pool = pool.filter(isDue).sort((a, b) => a.due - b.due);
  else pool = pool.sort(() => Math.random() - 0.5);
  const all = pool.length, cap = Number(S.settings.roundSize) || 0;
  if (cap && pool.length > cap) pool = pool.slice(0, cap);
  S.supportNow = false;
  S.session = { queue: pool.map(i => i.id), pos: 0, total: pool.length, more: all - pool.length, right: 0, wrong: 0, revealed: false, picked: "", requeued: {} };
}
const current = () => {
  const s = S.session;
  if (!s || s.pos >= s.queue.length) return null;
  return S.items.find(i => i.id === s.queue[s.pos]) || null;
};

async function grade(ok) {
  const s = S.session, it = current();
  if (!it) return;
  const note = $("#note") ? $("#note").value : undefined;
  let flash = null;
  await mutate(items => {
    const x = items.find(v => v.id === it.id);
    if (!x) return;
    if (note !== undefined) x.note = note;
    if (ok) {
      x.right++;
      if (x.due <= Date.now()) {
        x.box = Math.min(x.box + 1, MASTERED_BOX);
        if (x.box >= MASTERED_BOX) {
          x.due = masteredDue(S.settings.examDate);
          flash = { k: "ok", t: "✓ أتقنت هذا السؤال! سيعود مرة أخيرة في المراجعة النهائية قبل الاختبار" };
        } else {
          const d = intervalDays(x.box, S.settings.examDate);
          x.due = Date.now() + d * DAY;
          flash = { k: "ok", t: "✓ أحسنت، سيعود بعد " + fmtDays(d) };
        }
      } else flash = { k: "ok", t: "✓ أحسنت" };
    } else {
      x.wrong++; x.box = 0; x.due = Date.now() + 10 * 60e3;
      flash = { k: "bad", t: "✗ لا بأس، سيُعاد عليك بعد قليل في هذه الجولة" };
    }
  });
  S.flash = flash;
  S.log[today()] = (S.log[today()] || 0) + 1;
  await kv.set(LOG_KEY, S.log);
  if (ok) s.right++; else { s.wrong++; if (!s.requeued[it.id]) { s.requeued[it.id] = 1; s.queue.push(it.id); } }
  s.pos++; s.revealed = false; s.picked = "";
  render();
}

/* ---------- views ---------- */
function nav() {
  const due = S.items.filter(isDue).length;
  const tabs = [["dash", "📊", "الرئيسية"], ["review", "🧠", "المراجعة"], ["lib", "🗂️", "المكتبة"], ["set", "⚙️", "الإعدادات"]];
  $("#nav").innerHTML = tabs.map(([k, ico, label]) =>
    `<button class="tab ${S.tab === k ? "on" : ""}" role="tab" aria-selected="${S.tab === k}" data-act="tab" data-v="${k}"><span class="ico">${ico}</span>${label}${k === "review" && due ? `<span class="pill">${ar(due)}</span>` : ""}</button>`).join("");
}

function emptyState() {
  return welcomeCard(true) + `<div class="card empty"><div class="big-i">📥</div>
    <h2 style="margin:8px 0">لا توجد أسئلة بعد</h2>
    <p class="mute">ستظهر أسئلتك هنا بمجرد أن تُنهي أول اختبار على المنصة.</p></div>`;
}
function welcomeCard(force) {
  if (S.settings.onboarded && !force) return "";
  if (S.settings.onboarded && force && S.items.length) return "";
  return `<section class="card welcome"><h2 style="margin:0 0 4px">👋 أهلاً بك</h2>
    <p class="mute" style="margin:0">هذه الإضافة تجمع أسئلتك الخاطئة وتعيدها عليك في الوقت المناسب حتى تثبت في ذاكرتك.</p>
    <ol><li><b>حلّ اختباراً</b> على المنصة كالمعتاد.</li>
      <li>بعد التسليم افتح صفحة النتيجة، وستظهر رسالة <b>«أُضيف … إلى المراجعة»</b> تلقائياً.</li>
      <li>عد إلى هنا يومياً وراجع <b>أسئلة اليوم</b> (٥ دقائق تكفي).</li></ol>
    <div class="row"><label class="small mute" for="exam0">تاريخ اختبارك (اختياري، لضبط الجدول):</label>
      <input type="date" id="exam0" data-bind="exam" value="${esc(S.settings.examDate)}">
      <span class="grow"></span><button class="btn primary" data-act="onboard">فهمت، ابدأ</button></div></section>`;
}
// Shown once, on the end-of-round screen, after the student has really used the extension.
function coffeeCard() {
  if (!SUPPORT_URL) return "";
  const reviews = S.items.reduce((a, i) => a + i.right + (i.wrong - 1), 0);
  if (S.supportNow === false && !S.settings.supportShown && reviews >= 5) {
    S.supportNow = true;
    setSetting({ supportShown: true });
  }
  if (!S.supportNow) return "";
  return `<div class="card coffee"><div style="font-size:34px">☕</div><b>هل أفادتك الإضافة؟</b>
    <p class="mute small" style="margin:4px 0 12px">الإضافة مجانية ومفتوحة المصدر وستبقى كذلك. إن أحببت دعم تطويرها فقهوة تكفي، وهذا اختياري تماماً.</p>
    <div class="row" style="justify-content:center"><a class="btn primary" href="${esc(SUPPORT_URL)}" target="_blank" rel="noopener">قهويني ☕</a><button class="btn ghost" data-act="dismissCoffee">لا، شكراً</button></div></div>`;
}
function backupNudge() {
  const n = S.items.length, last = S.settings.lastBackup || 0, snooze = S.settings.nudgeSnooze || 0;
  if (n < 10 || Date.now() - last < 14 * DAY || Date.now() < snooze) return "";
  return `<div class="banner" role="note"><span style="font-size:22px">💾</span><div class="grow"><b>خذ نسخة احتياطية</b><div class="small mute">أسئلتك محفوظة في المتصفح فقط. ملف صغير يحميها لو حُذفت بيانات المتصفح.</div></div>
    <button class="btn sm primary" data-act="export">تنزيل نسخة</button><button class="btn sm ghost" data-act="snooze">لاحقاً</button></div>`;
}

function dashView() {
  if (!S.items.length) return emptyState();
  const due = S.items.filter(isDue).length;
  const dte = daysToExam();
  const mastered = S.items.filter(isMastered).length;
  const reviews = S.items.reduce((a, i) => a + i.right + (i.wrong - 1), 0);
  const rights = S.items.reduce((a, i) => a + i.right, 0);
  const acc = reviews ? Math.round(rights / reviews * 100) + "٪" : "—";
  const doneToday = S.log[today()] || 0;
  const types = group(typeOf), quizzes = group(i => i.tag || "—");
  const row = (g, act) => `<div class="item">
      <div class="meta"><div class="t">${esc(g.name)}</div>
        <div class="small mute">${ar(g.total)} سؤال · ${ar(g.mastered)} متقنة</div>
        <div class="bar" aria-hidden="true"><i style="width:${Math.round(g.mastered / g.total * 100)}%"></i></div></div>
      ${g.due ? `<span class="chip brand">${ar(g.due)} جاهز</span>` : `<span class="chip ok">لا شيء الآن</span>`}
      <button class="btn sm" data-act="${act}" data-v="${esc(g.name)}">تدرّب</button></div>`;
  return welcomeCard() + `
    <section class="hero">
      <div><div class="n">${ar(due)}</div><div class="l">${due ? (due === 1 ? "سؤال جاهز للمراجعة الآن" : "أسئلة جاهزة للمراجعة الآن") : "لا شيء للمراجعة الآن 🎉"}</div>
        <div class="small" style="opacity:.88;margin-top:4px">${due ? "هذه الأسئلة حان موعد مراجعتها حسب جدولك." : "سنخبرك حين يحين موعد أسئلة جديدة."} راجعت اليوم ${ar(doneToday)}.</div>
        ${dte !== null ? `<div style="margin-top:8px"><span class="chip">📅 ${dte === 0 ? "اختبارك اليوم" : "باقي " + fmtDays(dte) + " على اختبارك"}</span></div>` : ""}</div>
      <div class="row">${due ? `<button class="btn big" data-act="practiceDue">ابدأ المراجعة</button>` : ""}
        <button class="btn big dim" data-act="practiceAll">تدرّب على الكل</button></div>
    </section>${backupNudge()}
    <section class="stats">
      <div class="card stat"><b>${ar(S.items.length)}</b><span>سؤال في المكتبة</span></div>
      <div class="card stat"><b>${ar(mastered)}</b><span>أسئلة متقنة</span></div>
      <div class="card stat"><b>${acc}</b><span>نسبة النجاح في المراجعة</span></div>
      <div class="card stat"><b>${ar(streak())}</b><span>${streak() === 1 ? "يوم متتالٍ" : "أيام متتالية"} 🔥</span></div>
    </section>
    <h2>حسب النوع</h2><div class="list">${types.map(g => row(g, "practiceType")).join("")}</div>
    <h2>حسب الاختبار</h2><div class="list">${quizzes.map(g => row(g, "practiceQuiz")).join("")}</div>`;
}

function filtersView() {
  const types = uniq(S.items.map(typeOf)).sort((a, b) => a.localeCompare(b, "ar"));
  const quizzes = uniq(S.items.map(i => i.tag || "")).filter(Boolean);
  const poolDue = S.items.filter(i => matches(i, S.filter) && isDue(i)).length;
  const poolAll = S.items.filter(i => matches(i, S.filter)).length;
  return `<div class="filters card">
    <div class="chips" role="group" aria-label="النوع">
      <button class="fchip ${S.filter.types.length ? "" : "on"}" data-act="typeAll">كل الأنواع</button>
      ${types.map(t => `<button class="fchip ${S.filter.types.includes(t) ? "on" : ""}" data-act="toggleType" data-v="${esc(t)}" aria-pressed="${S.filter.types.includes(t)}">${esc(t)}</button>`).join("")}
    </div>
    <div class="row">
      <div class="seg" role="group" aria-label="الوضع">
        <button class="${S.filter.mode === "due" ? "on" : ""}" data-act="mode" data-v="due">أسئلة اليوم (${ar(poolDue)})</button>
        <button class="${S.filter.mode === "all" ? "on" : ""}" data-act="mode" data-v="all">تدرّب على الكل (${ar(poolAll)})</button>
      </div>
      <select data-bind="quiz" aria-label="الاختبار"><option value="">كل الاختبارات</option>
        ${quizzes.map(q => `<option ${S.filter.quiz === q ? "selected" : ""} value="${esc(q)}">${esc(q)}</option>`).join("")}</select>
    </div></div>`;
}

function qBody(it, reveal, picked) {
  let h = "";
  if (it.passage) h += `<div class="passage">${esc(it.passage)}</div>`;
  h += `<div class="q">${esc(it.question || it.q)}</div>`;
  if (it.options && it.options.length) {
    const wrongPick = picked || it.mine;
    h += `<div class="opts">` + it.options.map((o, idx) => {
      let c = "opt", tag = "";
      if (reveal) {
        if (o.l === it.correct) { c += " good"; tag = `<span class="tagline">✓ الإجابة الصحيحة</span>`; }
        else if (o.l === wrongPick) { c += " bad"; tag = `<span class="tagline">${picked ? "اخترت" : "إجابتك السابقة"}</span>`; }
      }
      return `<button class="${c}" data-act="pick" data-v="${esc(o.l)}" ${reveal ? "disabled" : ""}><span class="k">${esc(o.l)}</span><span class="tx">${esc(o.t)}</span>${tag}</button>`;
    }).join("") + `</div>`;
  }
  return h;
}

function reviewView() {
  if (!S.items.length) return emptyState();
  if (!S.session) startSession();
  const s = S.session, it = current();
  let body;
  if (!s.total) {
    body = `<div class="card done"><div class="big-i">🎉</div><h2 style="margin:8px 0">لا توجد أسئلة جاهزة هنا الآن</h2>
      <p class="mute">كل أسئلة هذا الاختيار راجعتها في موعدها. يمكنك التدرّب عليها قبل موعدها دون أن يتغير جدولك.</p>
      <button class="btn primary" data-act="mode" data-v="all">تدرّب على الكل</button></div>`;
  } else if (!it) {
    const pct = s.right + s.wrong ? Math.round(s.right / (s.right + s.wrong) * 100) : 0;
    body = `<div class="card done"><div class="big-i">${pct >= 70 ? "🏆" : "💪"}</div><h2 style="margin:8px 0">انتهت الجولة</h2>
      <div class="row" style="justify-content:center;margin:10px 0 18px"><span class="chip ok">صحيح ${ar(s.right)}</span><span class="chip bad">خطأ ${ar(s.wrong)}</span><span class="chip brand">${ar(pct)}٪</span></div>
      <div class="row" style="justify-content:center"><button class="btn primary" data-act="again">جولة جديدة</button><button class="btn" data-act="tab" data-v="dash">الرئيسية</button></div></div>` + coffeeCard();
  } else {
    const done = Math.min(s.pos, s.queue.length), pct = Math.round(done / s.queue.length * 100);
    const fl = S.flash && !s.revealed ? `<div class="flash ${S.flash.k}" role="status">${esc(S.flash.t)}</div>` : "";
    body = fl + `<div class="row small mute" style="justify-content:space-between"><span>السؤال ${ar(done + 1)} من ${ar(s.queue.length)}</span><span>✓ ${ar(s.right)} · ✗ ${ar(s.wrong)}</span></div>
      <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      <div class="card qcard">
        <div class="qmeta"><span class="chip brand">${esc(typeOf(it))}</span>${it.tag ? `<span class="chip">${esc(it.tag)}</span>` : ""}<span class="chip ${it.right === 0 ? "warn" : ""}">${it.right === 0 ? "🆕 جديد" : "🔁 راجعته " + ar(it.right) + (it.right === 1 ? " مرة" : " مرات")}</span></div>
        ${qBody(it, s.revealed, s.picked)}
        ${s.revealed ? `<div style="margin-top:18px"><label class="small mute" for="note">ملاحظتي على هذا السؤال</label><textarea id="note" placeholder="لماذا أخطأت؟ ما القاعدة؟">${esc(it.note || "")}</textarea></div>` : ""}
      </div>
      ${s.revealed
        ? `<div class="actions"><button class="btn bad" data-act="wrong">أخطأت <span class="kbd">X</span></button><button class="btn ok" data-act="right">عرفتها <span class="kbd">Enter</span></button></div>`
        : `<div class="actions"><button class="btn primary" data-act="reveal">أظهر الإجابة <span class="kbd" style="color:#fff">Space</span></button></div>`}
      <div class="hint"><span>اختر إجابة بالنقر أو بالأرقام 1–${ar((it.options || []).length || 4)}</span><span>الخطأ يعيد السؤال بعد قليل</span>${s.more ? `<span>بقي ${ar(s.more)} سؤال لجولة قادمة</span>` : ""}</div>`;
  }
  return filtersView() + body;
}

function libView() {
  if (!S.items.length) return emptyState();
  const L = S.lib;
  const types = uniq(S.items.map(typeOf)), quizzes = uniq(S.items.map(i => i.tag || "")).filter(Boolean);
  const q = norm(L.q);
  let list = S.items.filter(i =>
    (!q || norm([i.passage, i.question, i.q, i.note, ...(i.options || []).map(o => o.t)].join(" ")).includes(q)) &&
    (!L.type || typeOf(i) === L.type) && (!L.quiz || i.tag === L.quiz) &&
    (!L.status || (L.status === "due" ? isDue(i) : L.status === "mastered" ? isMastered(i) : !isMastered(i))));
  const sorts = { new: (a, b) => b.added - a.added, hard: (a, b) => b.wrong - a.wrong, due: (a, b) => a.due - b.due };
  list.sort(sorts[L.sort]);
  const opt = (v, cur, label) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${esc(label)}</option>`;
  return `<div class="tools">
      <input type="search" placeholder="🔍 ابحث في الأسئلة والملاحظات" data-bind="lq" value="${esc(L.q)}" aria-label="بحث">
      <select data-bind="ltype" aria-label="النوع">${opt("", L.type, "كل الأنواع")}${types.map(t => opt(t, L.type, t)).join("")}</select>
      <select data-bind="lquiz" aria-label="الاختبار">${opt("", L.quiz, "كل الاختبارات")}${quizzes.map(t => opt(t, L.quiz, t)).join("")}</select>
      <select data-bind="lstatus" aria-label="الحالة">${opt("", L.status, "كل الحالات")}${opt("due", L.status, "جاهزة للمراجعة")}${opt("learning", L.status, "قيد التعلم")}${opt("mastered", L.status, "متقنة")}</select>
      <select data-bind="lsort" aria-label="الترتيب">${opt("new", L.sort, "الأحدث")}${opt("hard", L.sort, "الأكثر خطأً")}${opt("due", L.sort, "الأقرب موعداً")}</select>
    </div>
    <p class="small mute">${ar(list.length)} من ${ar(S.items.length)} سؤال</p>
    ${list.map(i => `<details class="lq"><summary>
        <div class="q2">${esc(i.question || i.q)}</div>
        <div class="row" style="flex:none;justify-content:flex-end"><span class="chip brand">${esc(typeOf(i))}</span>
          <span class="chip ${isDue(i) ? "warn" : isMastered(i) ? "ok" : ""}">${esc(dueText(i))}</span></div></summary>
      <div class="body">
        ${i.passage ? `<div class="passage">${esc(i.passage)}</div>` : ""}
        ${(i.options || []).map(o => `<div class="optline ${o.l === i.correct ? "good" : o.l === i.mine ? "bad" : ""}"><b>${esc(o.l)}</b><span class="grow">${esc(o.t)}</span>${o.l === i.correct ? `<span class="chip ok">صحيحة</span>` : o.l === i.mine ? `<span class="chip bad">إجابتي</span>` : ""}</div>`).join("")}
        <div style="margin-top:14px"><label class="small mute" for="n-${i.id}">ملاحظتي</label><textarea id="n-${i.id}" data-bind="note" data-id="${i.id}">${esc(i.note || "")}</textarea></div>
        <div class="row" style="margin-top:12px"><span class="chip">${esc(i.tag || "")}</span><span class="chip">المرحلة ${ar(i.box)}</span><span class="chip">صح ${ar(i.right)} · خطأ ${ar(i.wrong)}</span><span class="grow"></span>
          <button class="btn sm danger" data-act="del" data-v="${i.id}">حذف</button></div>
      </div></details>`).join("")}
`;
}

function settingsView() {
  const st = S.settings;
  const seg = (k, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button class="${st[k] === v ? "on" : ""}" data-act="set" data-k="${k}" data-v="${v}">${l}</button>`).join("")}</div>`;
  const dte = daysToExam();
  return `<div class="card">
    <div class="setting"><div class="d"><b>المظهر</b><span class="small mute">تلقائي يتبع إعداد جهازك.</span></div>${seg("theme", [["auto", "تلقائي"], ["light", "فاتح"], ["dark", "داكن"]])}</div>
    <div class="setting"><div class="d"><b>تاريخ اختبارك</b><span class="small mute">عند تحديده تُقصَّر الفترات تلقائياً ليعود كل سؤال قبل الاختبار.${dte !== null ? ` (باقي ${fmtDays(dte)})` : ""}</span></div>
      <div class="row"><input type="date" data-bind="exam" value="${esc(st.examDate)}" aria-label="تاريخ الاختبار">${st.examDate ? `<button class="btn sm ghost" data-act="clearExam">إزالة</button>` : ""}</div></div>
    <div class="setting"><div class="d"><b>عدد الأسئلة في الجولة</b><span class="small mute">جولات أقصر أسهل في الالتزام. ما يتبقى يظهر في الجولة التالية.</span></div>
      <select data-bind="round" aria-label="عدد الأسئلة في الجولة">${[[10, "١٠"], [20, "٢٠"], [30, "٣٠"], [50, "٥٠"], [0, "بلا حد"]].map(([v, l]) => `<option value="${v}" ${Number(st.roundSize) === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
  </div>
  <h2>بياناتك</h2>
  <div class="card">
    <div class="setting"><div class="d"><b>نسخة احتياطية</b><span class="small mute">${st.lastBackup ? "آخر نسخة: " + new Date(st.lastBackup).toLocaleDateString("ar-EG") : "لم تأخذ نسخة بعد."} بياناتك محفوظة في هذا المتصفح فقط.</span></div>
      <div class="row"><button class="btn" data-act="export">⬇ تصدير</button><button class="btn" data-act="import">⬆ استيراد</button></div></div>
    ${SUPPORT_URL ? `<div class="setting"><div class="d"><b>قهويني ☕</b><span class="small mute">الإضافة مجانية دائماً. إن أفادتك يمكنك دعم تطويرها، وهذا اختياري تماماً.</span></div><a class="btn" href="${esc(SUPPORT_URL)}" target="_blank" rel="noopener">ادعم المشروع</a></div>` : ""}
    <div class="setting"><div class="d"><b>الخصوصية</b><span class="small mute">لا نجمع أي بيانات ولا نرسل شيئاً خارج جهازك.</span></div><a class="btn" href="privacy.html" target="_blank" rel="noopener">قراءة السياسة</a></div>
    <div class="setting"><div class="d"><b>مسح كل البيانات</b><span class="small mute">يحذف الأسئلة وسجل المراجعة نهائياً.</span></div><button class="btn danger" data-act="wipe">مسح</button></div>
  </div>
  <p class="small mute" style="text-align:center;margin-top:20px">مراجعة أخطاء اللفظي · الإصدار ${esc(ext && ext.runtime && ext.runtime.getManifest ? ext.runtime.getManifest().version : "dev")}</p>`;
}

function render() {
  nav();
  const keepFocus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.bind : null;
  const v = S.tab === "dash" ? dashView() : S.tab === "review" ? reviewView() : S.tab === "lib" ? libView() : settingsView();
  $("#root").innerHTML = v;
  if (keepFocus === "lq") { const el = document.querySelector('[data-bind="lq"]'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
}

/* ---------- events ---------- */
const go = tab => { S.tab = tab; if (tab === "review") S.session = null; render(); window.scrollTo(0, 0); };

const actions = {
  tab: t => go(t.dataset.v),
  practiceDue: () => { S.filter = { types: [], quiz: "", mode: "due" }; savePrefs(); go("review"); },
  practiceAll: () => { S.filter = { types: [], quiz: "", mode: "all" }; savePrefs(); go("review"); },
  practiceType: t => { S.filter = { types: [t.dataset.v], quiz: "", mode: S.items.some(i => typeOf(i) === t.dataset.v && isDue(i)) ? "due" : "all" }; savePrefs(); go("review"); },
  practiceQuiz: t => { S.filter = { types: [], quiz: t.dataset.v, mode: S.items.some(i => i.tag === t.dataset.v && isDue(i)) ? "due" : "all" }; savePrefs(); go("review"); },
  typeAll: () => { S.filter.types = []; refilter(); },
  toggleType: t => { const v = t.dataset.v, a = S.filter.types; S.filter.types = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; refilter(); },
  mode: t => { S.filter.mode = t.dataset.v; refilter(); },
  again: () => { S.session = null; render(); },
  reveal: () => { S.session.revealed = true; S.flash = null; render(); },
  pick: t => { if (S.session.revealed) return; S.session.picked = t.dataset.v; S.session.revealed = true; S.flash = null; render(); },
  right: () => grade(true),
  wrong: () => grade(false),
  del: async t => {
    if (!confirm("حذف هذا السؤال نهائياً؟")) return;
    await mutate(items => { const i = items.findIndex(x => x.id === t.dataset.v); if (i >= 0) items.splice(i, 1); });
    render();
  },
  set: async t => { await setSetting({ [t.dataset.k]: t.dataset.v }); if (t.dataset.k === "theme") applyTheme(t.dataset.v); render(); },
  dismissCoffee: () => { S.supportNow = null; render(); },
  clearExam: async () => { await setSetting({ examDate: "" }); render(); },
  onboard: async () => { await setSetting({ onboarded: true }); render(); },
  snooze: async () => { await setSetting({ nudgeSnooze: Date.now() + 7 * DAY }); render(); },
  export: () => {
    setSetting({ lastBackup: Date.now() }).then(() => { if (S.tab !== "lib") render(); });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S.items, null, 2)], { type: "application/json" }));
    a.download = `lafzi-backup-${today()}.json`; a.click();
  },
  import: () => $("#file").click(),
  wipe: async () => {
    if (!confirm("سيتم حذف كل الأسئلة وسجل المراجعة نهائياً. هل أنت متأكد؟")) return;
    await store.set([]); await kv.set(LOG_KEY, {}); await kv.set(SEEN_KEY, []);
    S.items = []; S.log = {}; S.session = null; render();
  },
};
function refilter() { savePrefs(); S.session = null; render(); }

$("#root").addEventListener("click", e => {
  const t = e.target.closest("[data-act]");
  if (t && actions[t.dataset.act]) actions[t.dataset.act](t);
});
$("#nav").addEventListener("click", e => {
  const t = e.target.closest("[data-act]");
  if (t) actions[t.dataset.act](t);
});
$("#root").addEventListener("change", async e => {
  const b = e.target.dataset.bind;
  if (!b) return;
  if (b === "quiz") { S.filter.quiz = e.target.value; return refilter(); }
  if (b === "exam") { await setSetting({ examDate: e.target.value }); return render(); }
  if (b === "round") { await setSetting({ roundSize: Number(e.target.value) }); S.session = null; return; }
  if (b === "note") { await mutate(items => { const x = items.find(v => v.id === e.target.dataset.id); if (x) x.note = e.target.value; }); return; }
  const map = { ltype: "type", lquiz: "quiz", lstatus: "status", lsort: "sort" };
  if (map[b]) { S.lib[map[b]] = e.target.value; render(); }
});
$("#root").addEventListener("input", e => {
  if (e.target.dataset.bind === "lq") { S.lib.q = e.target.value; render(); }
});
$("#file").addEventListener("change", async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(data)) throw 0;
    let n = 0;
    await mutate(items => {
      const keys = new Set(items.map(i => i.key || mkKey(i)));
      for (const i of data) {
        if (!i || !(i.q || i.question)) continue;
        const k = i.key || mkKey(i);
        if (keys.has(k)) continue;
        keys.add(k); items.push({ ...i, key: k, id: i.id || crypto.randomUUID() }); n++;
      }
    });
    alert(`تم استيراد ${n} سؤال.`);
    render();
  } catch { alert("ملف غير صالح."); }
  e.target.value = "";
});
document.addEventListener("keydown", e => {
  if (S.tab !== "review" || !S.session || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName)) return;
  const it = current();
  if (!it) return;
  if (!S.session.revealed) {
    if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); actions.reveal(); }
    else if (/^Digit[1-9]$/.test(e.code)) {
      const o = (it.options || [])[Number(e.code.slice(5)) - 1];
      if (o) actions.pick({ dataset: { v: o.l } });
    }
  } else if (e.code === "Enter") { e.preventDefault(); grade(true); }
  else if (e.code === "KeyX") grade(false);
});

// keep in sync when questions are captured in another tab
if (hasExt && ext.storage.onChanged) {
  ext.storage.onChanged.addListener(async ch => {
    if (!ch[KEY]) return;
    S.items = await store.get();
    if (S.tab === "dash" || S.tab === "lib") render(); else nav();
  });
}

load().then(() => {
  if (SUPPORT_URL) { const a = $("#support"); a.href = SUPPORT_URL; a.hidden = false; }
  render();
});
