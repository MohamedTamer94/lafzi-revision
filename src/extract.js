// Defines lafziExtract() and lafziReady(); does not run by itself.
// Works on the LMS result page and on graded Google Forms results (docs.google.com/forms).
const onForms = () => location.hostname === "docs.google.com" && location.pathname.startsWith("/forms/");
// True once the page shows graded results we can read.
function lafziReady() {
  if (!onForms()) return !!document.querySelector('[id^="report-question-"]');
  return [...document.querySelectorAll('[role="listitem"] [role="note"]')].some(n => /\d\s*\/\s*\d/.test(toLatin(n.textContent)));
}
async function lafziExtract() { return onForms() ? lafziExtractForms() : lafziExtractLMS(); }

const toLatin = s => String(s).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));

// Google Forms questions have no type label, so guess it from the shape of the question.
// Names match the LMS sections so both land in the same groups.
function formsKind(q, opts, inRC) {
  if (/الكلمة المختلفة|الكلملة المختلفة|المفردة الشاذة/.test(q)) return "الكلملة المختلفة";
  const colon = s => /[:：]/.test(s);
  if (colon(q) && q.length <= 40 && opts.filter(o => colon(o.t)).length >= Math.ceil(opts.length / 2)) return "التناظر اللفظي";
  if (inRC) return "استيعاب المقروء";
  const nq = norm(q);
  // contextual error: the options are words taken from the sentence (allow one typo'd option)
  const inQ = opts.filter(o => { const w = norm(o.t.split("(")[0]); return w && nq.includes(w); }).length;
  if (opts.length >= 2 && inQ >= Math.max(2, opts.length - 1)) return "الخطأ السياقي";
  if (/\.{3,}|…/.test(q)) return "اكمال الجمل";
  return "غير مصنّف";
}

async function lafziExtractForms() {
  const txt = el => el ? el.textContent.replace(/\s+/g, " ").trim() : "";
  const L = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"];
  const quiz = txt(document.querySelector('[role="heading"][aria-level="1"]')) || document.title.replace(/\s*-\s*Google.*$/, "").trim();
  const items = [];
  let blocks = 0, wrongTotal = 0, unverifiable = 0, passage = "", inRC = false;
  for (const it of document.querySelectorAll('[role="listitem"]')) {
    const head = txt(it.querySelector('[role="heading"]'));
    const rg = it.querySelector('[role="radiogroup"]');
    if (!rg) {
      // a text item: the reading passage comes as "اقرأ القطعة التالية" + the passage as description
      const full = txt(it), body = full.startsWith(head) ? full.slice(head.length).trim() : full;
      if (/القطعة|النص التالي/.test(head) || body.length > 120) { passage = body; inRC = true; }
      continue;
    }
    const m = toLatin(txt(it.querySelector('[role="note"]'))).match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
    if (!m) continue; // not a graded question (name, password...)
    blocks++;
    const radios = [...rg.querySelectorAll('[role="radio"]')];
    const options = radios.map((r, i) => ({ l: L[i] || String(i + 1), t: (r.getAttribute("data-value") || r.getAttribute("aria-label") || "").trim() }));
    const kind = formsKind(head, options, inRC);
    if (kind === "التناظر اللفظي" || kind === "الكلملة المختلفة") { inRC = false; passage = ""; }
    if (+m[1] >= +m[2]) continue; // answered right
    wrongTotal++;
    // the "Correct answer" box repeats the right option as a checked radio outside the answer group
    const shown = [...it.querySelectorAll('[role="radio"]')].filter(r => !rg.contains(r));
    const corr = shown.find(r => r.getAttribute("aria-checked") === "true") || shown[0];
    const ct = corr ? norm(corr.getAttribute("data-value") || corr.getAttribute("aria-label") || "") : "";
    const ci = ct ? options.findIndex(o => norm(o.t) === ct) : -1;
    // "refer to the original text" is not a real answer, so there is nothing to learn from it
    if (ci < 0 || /الرجوع (?:إلى |الى )?(?:لل)?نص|للنص الأصلي|للنص الاصلي/.test(options[ci].t)) { unverifiable++; continue; }
    const mi = radios.findIndex(r => r.getAttribute("aria-checked") === "true");
    items.push({ passage: kind === "استيعاب المقروء" ? passage : "", question: head, options, correct: options[ci].l, mine: mi >= 0 ? options[mi].l : "", section: kind, qtype: kind, tag: quiz });
  }
  return { items, blocks, quiz, expected: wrongTotal - unverifiable, unverifiable };
}

// LMS result page. Handles two layouts:
//  - PARAGRAPH: one card with a passage and 1+ sub-questions
//  - MCQ (analogy, sentence completion, context error...): one card, title = the question
async function lafziExtractLMS() {
  const txt = el => el ? el.textContent.replace(/\s+/g, " ").trim() : "";
  const SUB = "div.p-4.rounded-xl.border";
  const blocks = [...document.querySelectorAll('[id^="report-question-"]')];
  const quiz = txt(document.querySelector("h1")) || document.title;

  const sectionOf = el => {
    for (let a = el.parentElement; a; a = a.parentElement) {
      const h = a.querySelector(":scope > button h3");
      if (h) return txt(h).replace(/\(\s*\d+\s*\)\s*$/, "").trim();
    }
    return "";
  };

  const readOptions = root => {
    const options = [];
    let correct = "", mine = "";
    for (const row of root.querySelectorAll("div.rounded-xl.border-2")) {
      const l = txt(row.querySelector("span.w-8"));
      const t = txt(row.querySelector("span.font-medium"));
      if (!l || !t) continue;
      options.push({ l, t });
      const labels = [...row.querySelectorAll("span")].map(txt);
      if (labels.includes("الإجابة الصحيحة")) correct = l;
      if (labels.includes("إجابتك")) mine = l;
    }
    return { options, correct, mine };
  };
  const isWrong = (el, correct, mine) =>
    /border-red-200/.test(el.className) || !!(mine && correct && mine !== correct);

  const items = [];
  for (const b of blocks) {
    const section = sectionOf(b);
    const qtype = txt(b.querySelector("span.uppercase"));
    const subs = [...b.querySelectorAll(SUB)];
    if (subs.length) {
      let passage = "";
      for (const d of b.querySelectorAll("div.bg-gray-50")) {
        if (!subs.some(s => s.contains(d)) && txt(d)) { passage = txt(d); break; }
      }
      for (const s of subs) {
        const p = s.querySelector("p.font-bold");
        if (!p) continue;
        const pc = p.cloneNode(true);
        pc.querySelectorAll("span.text-gray-400").forEach(x => x.remove());
        const question = txt(pc);
        const { options, correct, mine } = readOptions(s);
        if (question && options.length && isWrong(s, correct, mine))
          items.push({ passage, question, options, correct, mine, section, qtype, tag: quiz });
      }
    } else {
      const question = txt(b.querySelector("button h3"));
      const { options, correct, mine } = readOptions(b);
      const top = b.firstElementChild || b;
      if (question && options.length && isWrong(top, correct, mine))
        items.push({ passage: "", question, options, correct, mine, section, qtype, tag: quiz });
    }
  }

  // number of wrong answers the page itself reports (for a sanity check)
  let expected = null;
  try {
    const label = [...document.querySelectorAll("p")].find(p => txt(p) === "الإجابات الخاطئة");
    const n = parseInt(txt(label.parentElement.parentElement.querySelector("h3")), 10);
    if (!Number.isNaN(n)) expected = n;
  } catch {}

  return { items, blocks: blocks.length, quiz, expected };
}
