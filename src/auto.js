// Runs on the LMS and on Google Forms results. Captures wrong questions when a quiz result page appears, and on demand from the popup.
(() => {
  if (window.__lafziAuto) return;
  window.__lafziAuto = true;

  let timer = null, lastSig = "", busy = false, tries = 0;

  function toast(title, detail, kind) {
    document.getElementById("lafzi-toast")?.remove();
    const colors = { ok: "#059669", info: "#4f46e5", warn: "#d97706" };
    const d = document.createElement("div");
    d.id = "lafzi-toast";
    d.setAttribute("role", "status");
    d.style.cssText = `position:fixed;bottom:24px;left:24px;z-index:2147483647;max-width:360px;padding:14px 18px;border-radius:16px;font:15px/1.7 system-ui,"Noto Sans Arabic",Tahoma,sans-serif;direction:rtl;text-align:right;color:#fff;box-shadow:0 10px 40px rgba(0,0,0,.28);background:${colors[kind] || colors.ok};transition:opacity .4s,transform .4s;opacity:0;transform:translateY(12px)`;
    const t = document.createElement("div");
    t.style.cssText = "font-weight:700;font-size:16px";
    t.textContent = title;
    d.appendChild(t);
    if (detail) { const s = document.createElement("div"); s.style.cssText = "opacity:.92;font-size:14px"; s.textContent = detail; d.appendChild(s); }
    document.body.appendChild(d);
    requestAnimationFrame(() => { d.style.opacity = "1"; d.style.transform = "none"; });
    setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 500); }, 7000);
  }

  const ar = n => Number(n).toLocaleString("ar-EG");
  const breakdown = m => Object.entries(m).map(([k, v]) => `${k}: ${ar(v)}`).join(" · ");

  async function capture({ auto }) {
    const r = await lafziExtract();
    if (!r.blocks) return { status: "none" };
    if (!r.items.length) return { status: "perfect", expected: r.expected };
    const res = await addItems(r.items, { auto });
    return { status: "ok", found: r.items.length, expected: r.expected, ...res };
  }

  async function run() {
    if (busy || !lafziReady()) return;
    busy = true;
    try {
      const probe = await lafziExtract();
      // cards may still be rendering: wait a bit for the wrong count the page reports
      if (probe.expected != null && probe.items.length < probe.expected && tries < 4) { tries++; schedule(1200); return; }
      const sig = probe.items.map(mkKey).join("#") + "|" + probe.blocks;
      if (sig === lastSig) return;
      lastSig = sig; tries = 0;
      if (!probe.items.length) { if (probe.expected === 0) toast("🎉 لا توجد أخطاء في هذا الاختبار", "أحسنت، لا شيء يحتاج مراجعة.", "info"); return; }
      const res = await addItems(probe.items, { auto: true });
      const missing = probe.expected != null && probe.items.length < probe.expected;
      if (missing) toast(`التُقط ${ar(probe.items.length)} من ${ar(probe.expected)} خطأ`, "افتح كل الأقسام ثم اضغط أيقونة الإضافة ← «التقط من هذه الصفحة».", "warn");
      else if (res.n > 0) toast(`✓ أُضيف ${ar(res.n)} ${res.n === 1 ? "سؤال خاطئ" : "أسئلة خاطئة"} إلى المراجعة`, breakdown(res.bySection) + (probe.unverifiable ? ` · لم يُضف ${ar(probe.unverifiable)} بلا إجابة محددة (الرجوع للنص الأصلي)` : ""), "ok");
      else toast("هذه الأسئلة محفوظة لديك مسبقاً", `${ar(res.dup + res.skipped)} سؤال، لم يُضف شيء جديد.`, "info");
    } catch (e) { /* never break the page */ }
    finally { busy = false; }
  }

  function schedule(ms) { clearTimeout(timer); timer = setTimeout(run, ms); }
  new MutationObserver(() => schedule(900)).observe(document.body, { childList: true, subtree: true });
  schedule(1500);

  // manual capture from the popup
  ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === "capture") {
      capture({ auto: false }).then(sendResponse, () => sendResponse({ status: "error" }));
      return true;
    }
  });
})();
