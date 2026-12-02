/**
 * Aba 1 — Apresentação por seções independentes (Apresentação, Monografia, Hardware, Software).
 * Permite arrastar/adicionar imagens PNG, JPG, WebP ou SVG, pré-carregar de imgs/,
 * e abrir cada seção em Tela Cheia (Fullscreen API + atalho F).
 */
(function (root) {
  "use strict";
  root.DIHMO = root.DIHMO || {};

  const SECOES_NOMES = ["Apresentação", "Monografia", "Hardware", "Software"];

  // Para pré-carregar slides fixos da pasta imgs/, basta listar os nomes dos arquivos abaixo:
  const SECOES_SLIDES = {
    "Apresentação": [],
    "Monografia": [],
    "Hardware": [],
    "Software": []
  };

  const SECAO_INDEX = {
    "Apresentação": 0,
    "Monografia": 0,
    "Hardware": 0,
    "Software": 0
  };

  function initSlides() {
    let activeSection = "Apresentação";

    const slideShell = document.getElementById("slide-shell");
    const slidesContainer = document.getElementById("slides-container");
    const dotsWrap = document.getElementById("slide-dots");
    const secNav = document.getElementById("sec-nav");
    const slideFileInput = document.getElementById("slide-file-input");
    const btnAddSlides = document.getElementById("btn-add-slides");
    const btnRemoveSlide = document.getElementById("btn-remove-slide");
    const btnClearSec = document.getElementById("btn-clear-sec");
    const btnFullscreen = document.getElementById("btn-fullscreen-sec");
    const btnPrev = document.getElementById("btn-prev");
    const btnNext = document.getElementById("btn-next");

    if (!slidesContainer || !slideShell) return;

    function isFullscreen() {
      return !!(document.fullscreenElement || document.webkitFullscreenElement);
    }

    function updateFullscreenBtn() {
      if (!btnFullscreen) return;
      const hasSlides = SECOES_SLIDES[activeSection].length > 0;
      if (isFullscreen()) {
        btnFullscreen.textContent = "✕ Sair da tela cheia (ESC)";
        btnFullscreen.disabled = false;
      } else {
        btnFullscreen.textContent = `⛶ Tela cheia (${activeSection})`;
        btnFullscreen.disabled = !hasSlides;
      }
    }

    async function toggleFullscreen() {
      if (!SECOES_SLIDES[activeSection].length && !isFullscreen()) return;
      try {
        if (isFullscreen()) {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        } else {
          if (slideShell.requestFullscreen) await slideShell.requestFullscreen();
          else if (slideShell.webkitRequestFullscreen) slideShell.webkitRequestFullscreen();
        }
      } catch (_) {}
      updateFullscreenBtn();
    }

    function normalizeSlideEntry(item) {
      if (typeof item === "string") {
        return { nome: item, src: "imgs/" + item, local: false };
      }
      return item;
    }

    function renderSectionNav() {
      secNav.innerHTML = "";
      let totalAll = 0;
      SECOES_NOMES.forEach((sec) => {
        const count = SECOES_SLIDES[sec].length;
        totalAll += count;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "sec-pill" + (sec === activeSection ? " active" : "");
        b.textContent = `${sec} (${count})`;
        b.addEventListener("click", () => {
          activeSection = sec;
          renderPresentation();
        });
        secNav.appendChild(b);
      });
      const tabBtn = document.getElementById("tab-apresentacao-btn");
      if (tabBtn) tabBtn.textContent = `Slides (${totalAll})`;
    }

    function bindDropzone(el) {
      if (!el) return;
      el.addEventListener("dragover", (e) => {
        e.preventDefault();
        el.classList.add("dragover");
      });
      el.addEventListener("dragleave", () => el.classList.remove("dragover"));
      el.addEventListener("drop", (e) => {
        e.preventDefault();
        el.classList.remove("dragover");
        if (e.dataTransfer && e.dataTransfer.files) {
          addImageFilesToActiveSection(e.dataTransfer.files);
        }
      });
    }

    function addImageFilesToActiveSection(files) {
      const valid = Array.from(files || []).filter(
        (f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|svg|gif)$/i.test(f.name)
      );
      if (!valid.length) return;
      valid.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

      const targetSec = activeSection;
      const wasEmpty = SECOES_SLIDES[targetSec].length === 0;
      let pending = valid.length;
      const loaded = new Array(valid.length);

      valid.forEach((file, i) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
          loaded[i] = { nome: file.name, src: ev.target.result, local: true };
          pending--;
          if (pending === 0) {
            SECOES_SLIDES[targetSec].push(...loaded);
            SECAO_INDEX[targetSec] = wasEmpty
              ? 0
              : SECOES_SLIDES[targetSec].length - loaded.length;
            renderPresentation();
          }
        };
        reader.readAsDataURL(file);
      });
    }

    function renderPresentation() {
      renderSectionNav();
      const list = SECOES_SLIDES[activeSection];
      const total = list.length;
      SECAO_INDEX[activeSection] =
        total === 0 ? 0 : Math.max(0, Math.min(total - 1, SECAO_INDEX[activeSection]));
      const idx = SECAO_INDEX[activeSection];

      document.getElementById("slide-sec-badge").textContent = activeSection;
      document.getElementById("slide-badge").textContent =
        total === 0 ? "0 slides" : `Slide ${idx + 1} de ${total}`;

      btnRemoveSlide.disabled = total === 0;
      btnClearSec.disabled = total === 0;
      btnPrev.disabled = total === 0 || idx === 0;
      btnNext.disabled = total === 0 || idx >= total - 1;
      updateFullscreenBtn();

      dotsWrap.innerHTML = "";
      for (let i = 0; i < total; i++) {
        const d = document.createElement("button");
        d.type = "button";
        d.className = "dot" + (i === idx ? " active" : "");
        d.textContent = String(i + 1);
        d.title = `${activeSection} — Slide ${i + 1}`;
        d.addEventListener("click", () => {
          SECAO_INDEX[activeSection] = i;
          renderPresentation();
        });
        dotsWrap.appendChild(d);
      }

      if (total === 0) {
        document.getElementById("slide-kicker").textContent = "Seção vazia";
        slidesContainer.innerHTML = `
          <div class="slide-empty" id="slide-dropzone">
            <div style="font-size:34px; opacity:0.85;">🖼️</div>
            <h3 style="margin:0;">Seção "${activeSection}" vazia</h3>
            <p class="small muted" style="max-width:480px; margin:0;">
              Clique em <strong>+ Adicionar slides (PNG/JPG)</strong> acima ou arraste imagens PNG, JPG, WebP ou SVG para esta área.
              Depois use <strong>⛶ Tela cheia (${activeSection})</strong> ou a tecla <span class="kbd">F</span> para apresentar.
            </p>
          </div>`;
        bindDropzone(document.getElementById("slide-dropzone"));
      } else {
        const entry = normalizeSlideEntry(list[idx]);
        document.getElementById("slide-kicker").textContent = entry.nome || `Slide ${idx + 1}`;
        slidesContainer.innerHTML = `
          <div class="slide-canvas-wrap" id="slide-dropzone">
            <img class="slide-canvas-img" src="${entry.src}" alt="${entry.nome || "Slide"}"
                 onerror="this.style.display='none'; this.nextElementSibling.style.display='block';">
            <div class="slide-img-fallback">Imagem não encontrada: <code>${entry.src}</code></div>
          </div>`;
        bindDropzone(document.getElementById("slide-dropzone"));
      }
    }

    btnAddSlides.addEventListener("click", () => {
      slideFileInput.value = "";
      slideFileInput.click();
    });
    slideFileInput.addEventListener("change", () =>
      addImageFilesToActiveSection(slideFileInput.files)
    );

    btnRemoveSlide.addEventListener("click", () => {
      const list = SECOES_SLIDES[activeSection];
      if (!list.length) return;
      list.splice(SECAO_INDEX[activeSection], 1);
      if (SECAO_INDEX[activeSection] >= list.length) {
        SECAO_INDEX[activeSection] = Math.max(0, list.length - 1);
      }
      renderPresentation();
    });

    btnClearSec.addEventListener("click", () => {
      if (!SECOES_SLIDES[activeSection].length) return;
      SECOES_SLIDES[activeSection] = [];
      SECAO_INDEX[activeSection] = 0;
      renderPresentation();
    });

    if (btnFullscreen) {
      btnFullscreen.addEventListener("click", toggleFullscreen);
    }
    document.addEventListener("fullscreenchange", updateFullscreenBtn);
    document.addEventListener("webkitfullscreenchange", updateFullscreenBtn);

    btnPrev.addEventListener("click", () => {
      if (SECAO_INDEX[activeSection] > 0) {
        SECAO_INDEX[activeSection]--;
        renderPresentation();
      }
    });

    btnNext.addEventListener("click", () => {
      if (SECAO_INDEX[activeSection] < SECOES_SLIDES[activeSection].length - 1) {
        SECAO_INDEX[activeSection]++;
        renderPresentation();
      }
    });

    document.addEventListener("keydown", (e) => {
      const view = document.getElementById("view-apresentacao");
      if (!view || !view.classList.contains("active")) return;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)) return;

      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
        return;
      }

      const total = SECOES_SLIDES[activeSection].length;
      if (!total) return;

      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        if (SECAO_INDEX[activeSection] < total - 1) {
          SECAO_INDEX[activeSection]++;
          renderPresentation();
        }
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        if (SECAO_INDEX[activeSection] > 0) {
          SECAO_INDEX[activeSection]--;
          renderPresentation();
        }
      } else if (e.key === "Home") {
        e.preventDefault();
        SECAO_INDEX[activeSection] = 0;
        renderPresentation();
      } else if (e.key === "End") {
        e.preventDefault();
        SECAO_INDEX[activeSection] = total - 1;
        renderPresentation();
      } else if (e.key >= "1" && e.key <= "9" && Number(e.key) <= total) {
        SECAO_INDEX[activeSection] = Number(e.key) - 1;
        renderPresentation();
      }
    });

    renderPresentation();
  }

  root.DIHMO.initSlides = initSlides;
})(typeof window !== "undefined" ? window : globalThis);
