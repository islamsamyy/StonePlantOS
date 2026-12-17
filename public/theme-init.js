(function () {
  try {
    var saved = localStorage.getItem("wirecut:theme");
    var mode =
      saved === "light" || saved === "dark"
        ? saved
        : window.matchMedia &&
          window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark";
    var root = document.documentElement;
    root.classList.remove("dark", "light");
    root.classList.add(mode);
    root.setAttribute("data-theme", mode);
    var scale = localStorage.getItem("wirecut:text-scale");
    if (scale === "compact" || scale === "default" || scale === "large") {
      root.setAttribute("data-text-scale", scale);
    } else {
      root.setAttribute("data-text-scale", "default");
    }
  } catch {
    // ignore storage errors
  }
})();
