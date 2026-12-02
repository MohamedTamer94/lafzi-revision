function applyTheme(t) {
  const r = document.documentElement;
  if (t === "light" || t === "dark") r.dataset.theme = t; else delete r.dataset.theme;
  try { localStorage.setItem("lafzi-theme", t || "auto"); } catch {}
}
try { applyTheme(localStorage.getItem("lafzi-theme") || "auto"); } catch {}
