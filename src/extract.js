// Defines lafziExtract(); does not run by itself.
// Handles two layouts seen on the LMS result page:
//  - PARAGRAPH: one card with a passage and 1+ sub-questions
//  - MCQ (analogy, sentence completion, context error...): one card, title = the question
async function lafziExtract() {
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
