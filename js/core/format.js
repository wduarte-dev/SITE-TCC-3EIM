/**
 * Utilitários de formatação PT-BR e controle de tema claro/escuro.
 */
(function (root) {
  "use strict";
  root.DIHMO = root.DIHMO || {};

  function fmt(v, suffix = "") {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Number(v).toFixed(2).replace(".", ",") + suffix;
  }

  function fmt1(v, suffix = "") {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Number(v).toFixed(1).replace(".", ",") + suffix;
  }

  function fmt3(v, suffix = "") {
    if (v === null || v === undefined || Number.isNaN(v)) return "—";
    return Number(v).toFixed(3).replace(".", ",") + suffix;
  }

  function initTheme(btnId = "btn-theme") {
    const docEl = document.documentElement;
    const btn = document.getElementById(btnId);
    if (!btn) return;

    let saved = null;
    try {
      saved = localStorage.getItem("dihmo-theme");
    } catch (_) {}
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const initial =
      saved === "dark" || saved === "light" ? saved : prefersDark ? "dark" : "light";

    function applyTheme(theme) {
      docEl.setAttribute("data-theme", theme);
      btn.textContent = theme === "dark" ? "☀️ Claro" : "🌙 Escuro";
      btn.setAttribute(
        "aria-label",
        theme === "dark" ? "Mudar para modo claro" : "Mudar para modo escuro"
      );
      try {
        localStorage.setItem("dihmo-theme", theme);
      } catch (_) {}
    }

    applyTheme(initial);
    btn.addEventListener("click", () => {
      const next = docEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });
  }

  root.DIHMO.Format = Object.freeze({ fmt, fmt1, fmt3, initTheme });
})(typeof window !== "undefined" ? window : globalThis);
