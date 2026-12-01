/**
 * Ponto de entrada da aplicação DIHMO — Apresentação de TCC.
 * Inicializa tema, navegação por abas e todos os módulos independentes.
 */
(function (root) {
  "use strict";

  function initTabs() {
    const tabBtns = document.querySelectorAll(".tab-btn");
    const views = document.querySelectorAll(".view");

    tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        tabBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        views.forEach((v) => v.classList.toggle("active", v.id === "view-" + target));
      });
    });
  }

  function bootstrap() {
    const D = root.DIHMO;
    if (!D) return;
    D.Format.initTheme("btn-theme");
    initTabs();
    D.initSlides();
    D.initAnalise();
    D.initSimuladorLimiares();
    D.initSimuladorFoto();
    D.initRealtimeWebcam();
    D.initSimuladorContador();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})(typeof window !== "undefined" ? window : globalThis);
