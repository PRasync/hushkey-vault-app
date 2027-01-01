(function () {
  try {
    var saved = localStorage.getItem("hushkey_theme");
    var mode = saved === "light" || saved === "dark" || saved === "system" ? saved : "dark";
    var resolved =
      mode === "system"
        ? window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark"
        : mode;
    var root = document.documentElement;
    root.dataset.theme = resolved;
    root.classList.toggle("dark", resolved === "dark");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", resolved === "light" ? "#dfeaf5" : "#070f1c");
  } catch (e) {}
})();
