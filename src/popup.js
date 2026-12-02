const $ = s => document.querySelector(s);
const ar = n => Number(n).toLocaleString("ar-EG");
const msg = t => { $("#msg").textContent = t; };

async function stats() {
  const items = await store.get();
  $("#due").textContent = ar(items.filter(i => i.due <= Date.now()).length);
  $("#total").textContent = ar(items.length);
}
stats();

$("#open").onclick = () => { ext.tabs.create({ url: ext.runtime.getURL("review.html") }); window.close(); };

$("#grab").onclick = async () => {
  msg("جارٍ القراءة...");
  try {
    const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
    const r = await ext.tabs.sendMessage(tab.id, { type: "capture" });
    if (!r || r.status === "none") msg("لا توجد أسئلة في هذه الصفحة. افتح صفحة نتيجة اختبار.");
    else if (r.status === "perfect") msg("🎉 لا توجد أخطاء في هذه الصفحة.");
    else if (r.status === "ok") {
      let t = r.n ? `أُضيف ${ar(r.n)} سؤال.` : "كلها محفوظة لديك مسبقاً.";
      if (r.expected != null && r.found < r.expected) t += ` الصفحة تذكر ${ar(r.expected)} خطأ، افتح كل الأقسام وأعد المحاولة.`;
      msg(t); stats();
    } else msg("تعذّرت القراءة.");
  } catch {
    msg("افتح صفحة نتيجة اختبار في المنصة أولاً (وحدّث الصفحة إن كنت قد ثبّتّ الإضافة للتو).");
  }
};
