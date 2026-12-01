/**
 * Aba 4 — Simulador por Foto (OFFLINE manual + ONLINE MoveNet).
 * Compara FOTO 1 (baseline) vs FOTO 2 (teste) nos 4 conjuntos oficiais de limiares,
 * usando o port fiel de postura_logica.py.
 */
(function (root) {
  "use strict";
  root.DIHMO = root.DIHMO || {};

  const POINT_DEFS = [
    { key: "oe", label: "1. Orelha esq.", color: "#dc2626" },
    { key: "od", label: "2. Orelha dir.", color: "#ea580c" },
    { key: "se", label: "3. Ombro esq.", color: "#2563eb" },
    { key: "sd", label: "4. Ombro dir.", color: "#0284c7" },
    { key: "nz", label: "5. Nariz", color: "#059669" }
  ];

  function initSimuladorFoto() {
    const { THRESHOLD_SETS, POSTURA_CFG, PosturaLogica, MoveNetLoader, Format } = root.DIHMO;
    const { fmt, fmt1 } = Format;

    const btnOffline = document.getElementById("foto-mode-offline");
    const btnOnline = document.getElementById("foto-mode-online");
    const statusPill = document.getElementById("foto-movenet-status");
    if (!btnOffline || !btnOnline) return;

    let fotoMode = "offline";
    const state = {
      f1: { imgLoaded: false, w: 0, h: 0, pts: [] },
      f2: { imgLoaded: false, w: 0, h: 0, pts: [] }
    };

    function extrairMetricasFoto(pts) {
      if (!pts || pts.length < 5) return null;
      const [oe, od, se, sd, nz] = pts;
      const a = Math.hypot(oe.x - se.x, oe.y - se.y);
      const b = Math.hypot(sd.x - se.x, sd.y - se.y);
      const c = Math.hypot(od.x - oe.x, od.y - oe.y);
      if (b < 1e-6) return null;
      const theta = PosturaLogica.calcularAnguloVertical(oe.x, oe.y, se.x, se.y);
      const ab = PosturaLogica.calcularRazaoPescoco(oe.x, oe.y, se.x, se.y, sd.x, sd.y);
      const cb = PosturaLogica.calcularRazaoCb(oe.x, oe.y, od.x, od.y, se.x, se.y, sd.x, sd.y);
      const noseRelB = PosturaLogica.calcularNarizRelB(nz.y, se.x, se.y, sd.x, sd.y);
      return { a, b, c, theta, ab, cb, noseRelB };
    }

    async function detectPhotoWithMoveNet(id) {
      if (fotoMode !== "online" || !state[id].imgLoaded) return;
      const img = document.getElementById(id + "-img");
      const metEl = document.getElementById(id + "-metrics");
      try {
        statusPill.textContent = "Detectando com MoveNet...";
        const detector = await MoveNetLoader.getPhotoMoveNetDetector((msg) => {
          statusPill.textContent = msg;
        });

        // Renderiza em canvas offscreen nas dimensões NATURAIS da foto.
        // Evita o bug do TF.js pose-detection que lê img.width/img.height (tamanho CSS)
        // em vez de naturalWidth/naturalHeight, deslocando os pontos pro canto superior esquerdo.
        const natW = img.naturalWidth || state[id].w || 640;
        const natH = img.naturalHeight || state[id].h || 480;
        state[id].w = natW;
        state[id].h = natH;

        const off = document.createElement("canvas");
        off.width = natW;
        off.height = natH;
        const offCtx = off.getContext("2d");
        offCtx.drawImage(img, 0, 0, natW, natH);

        // Zera estado interno de crop/tracking entre fotos estáticas independentes
        if (typeof detector.reset === "function") detector.reset();
        const poses = await detector.estimatePoses(off, { flipHorizontal: false });
        statusPill.textContent = "Online (MoveNet ativo)";
        if (!poses || !poses.length || !poses[0].keypoints) {
          metEl.textContent =
            "MoveNet não detectou pessoa nesta foto. Você pode clicar manualmente ou trocar a foto.";
          return;
        }
        const kps = poses[0].keypoints;
        const { ORELHA_ESQ, ORELHA_DIR, OMBRO_ESQ, OMBRO_DIR, NARIZ } = POSTURA_CFG.COCO;
        const needed = [kps[ORELHA_ESQ], kps[ORELHA_DIR], kps[OMBRO_ESQ], kps[OMBRO_DIR], kps[NARIZ]];
        const lowConf = needed.filter((k) => !k || (k.score ?? 0) <= POSTURA_CFG.LIMIAR_CONFIANCA);
        state[id].pts = needed.map((k) => ({ x: k.x, y: k.y, score: k.score ?? 0 }));
        renderSlot(id);
        renderComparison();
        if (lowConf.length) {
          metEl.innerHTML += ` <span style="color:var(--warn);">(aviso: ${lowConf.length} ponto(s) com confiança ≤ 0,4)</span>`;
        }
      } catch (err) {
        statusPill.textContent = "Erro Online — use Offline";
        metEl.textContent =
          "Não foi possível carregar o MoveNet online (" +
          err.message +
          "). Use o modo OFFLINE (marcação manual).";
      }
    }

    btnOffline.addEventListener("click", () => {
      fotoMode = "offline";
      btnOffline.classList.add("active");
      btnOnline.classList.remove("active");
      statusPill.textContent = "Offline (manual)";
    });

    btnOnline.addEventListener("click", async () => {
      fotoMode = "online";
      btnOnline.classList.add("active");
      btnOffline.classList.remove("active");
      try {
        await MoveNetLoader.getPhotoMoveNetDetector((msg) => {
          statusPill.textContent = msg;
        });
        statusPill.textContent = "Online (MoveNet ativo)";
        if (state.f1.imgLoaded) await detectPhotoWithMoveNet("f1");
        if (state.f2.imgLoaded) await detectPhotoWithMoveNet("f2");
      } catch (_) {
        statusPill.textContent = "Sem internet (use Offline)";
      }
    });

    function setupSlot(id) {
      const input = document.getElementById(id + "-input");
      const stage = document.getElementById(id + "-stage");
      const img = document.getElementById(id + "-img");
      const ph = document.getElementById(id + "-placeholder");
      const undoBtn = document.getElementById(id + "-undo");
      const clearBtn = document.getElementById(id + "-clear");

      input.addEventListener("change", () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          img.onload = () => {
            state[id].imgLoaded = true;
            state[id].w = img.naturalWidth || 640;
            state[id].h = img.naturalHeight || 480;
            state[id].pts = [];
            img.style.display = "block";
            ph.style.display = "none";
            stage.classList.add("has-img");
            renderSlot(id);
            renderComparison();
            if (fotoMode === "online") detectPhotoWithMoveNet(id);
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      });

      stage.addEventListener("click", (e) => {
        if (!state[id].imgLoaded || state[id].pts.length >= 5) return;
        const rect = img.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = ((e.clientX - rect.left) / rect.width) * state[id].w;
        const y = ((e.clientY - rect.top) / rect.height) * state[id].h;
        state[id].pts.push({ x, y });
        renderSlot(id);
        renderComparison();
      });

      undoBtn.addEventListener("click", () => {
        state[id].pts.pop();
        renderSlot(id);
        renderComparison();
      });
      clearBtn.addEventListener("click", () => {
        state[id].pts = [];
        renderSlot(id);
        renderComparison();
      });
      renderSlot(id);
    }

    function renderSlot(id) {
      const st = state[id];
      const stepsEl = document.getElementById(id + "-steps");
      const svg = document.getElementById(id + "-svg");
      const metEl = document.getElementById(id + "-metrics");

      stepsEl.innerHTML = POINT_DEFS.map((pd, i) => {
        const cls = i < st.pts.length ? "done" : i === st.pts.length && st.imgLoaded ? "curr" : "";
        return `<span class="step-chip ${cls}">${pd.label}</span>`;
      }).join("");

      if (!st.imgLoaded) {
        svg.innerHTML = "";
        return;
      }

      svg.setAttribute("viewBox", `0 0 ${st.w} ${st.h}`);
      const scale = Math.max(st.w, st.h) / 600;
      const sw = Math.max(2, 2.8 * scale);
      const r = Math.max(5, 6.5 * scale);
      const fs = Math.max(12, 15 * scale);

      let out = "";
      const pts = st.pts;
      if (pts.length >= 2) {
        out += `<line x1="${pts[0].x}" y1="${pts[0].y}" x2="${pts[1].x}" y2="${pts[1].y}" stroke="#ea580c" stroke-width="${sw}" stroke-dasharray="${5 * scale},${4 * scale}"/>`;
        out += `<text x="${(pts[0].x + pts[1].x) / 2}" y="${(pts[0].y + pts[1].y) / 2 - 8 * scale}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="#ea580c" stroke="#ffffff" stroke-width="${0.8 * scale}" paint-order="stroke">c</text>`;
      }
      if (pts.length >= 3) {
        const oe = pts[0];
        const se = pts[2];
        out += `<line x1="${se.x}" y1="${se.y}" x2="${se.x}" y2="${oe.y}" stroke="#dc2626" stroke-width="${sw * 0.8}" stroke-dasharray="${4 * scale},${4 * scale}"/>`;
        out += `<line x1="${oe.x}" y1="${oe.y}" x2="${se.x}" y2="${se.y}" stroke="#dc2626" stroke-width="${sw}"/>`;
        out += `<text x="${(oe.x + se.x) / 2 - 12 * scale}" y="${(oe.y + se.y) / 2}" font-size="${fs}" font-weight="800" fill="#dc2626" stroke="#ffffff" stroke-width="${0.8 * scale}" paint-order="stroke">a · θ</text>`;
      }
      if (pts.length >= 4) {
        const se = pts[2];
        const sd = pts[3];
        out += `<line x1="${se.x}" y1="${se.y}" x2="${sd.x}" y2="${sd.y}" stroke="#2563eb" stroke-width="${sw}"/>`;
        out += `<text x="${(se.x + sd.x) / 2}" y="${(se.y + sd.y) / 2 + 18 * scale}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="#2563eb" stroke="#ffffff" stroke-width="${0.8 * scale}" paint-order="stroke">b</text>`;
      }
      if (pts.length >= 5) {
        const se = pts[2];
        const sd = pts[3];
        const nz = pts[4];
        const mx = (se.x + sd.x) / 2;
        const my = (se.y + sd.y) / 2;
        out += `<line x1="${nz.x}" y1="${nz.y}" x2="${mx}" y2="${my}" stroke="#059669" stroke-width="${sw * 0.85}" stroke-dasharray="${4 * scale},${3 * scale}"/>`;
      }
      pts.forEach((p, i) => {
        const pd = POINT_DEFS[i];
        out += `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${pd.color}" stroke="#ffffff" stroke-width="${2 * scale}"/>`;
      });
      svg.innerHTML = out;

      const m = extrairMetricasFoto(pts);
      if (m) {
        metEl.innerHTML = `a=${fmt1(m.a, "px")} · b=${fmt1(m.b, "px")} · c=${fmt1(m.c, "px")} | θ=${fmt(m.theta, "°")} · a/b=${fmt(m.ab)} · c/b=${fmt(m.cb)}`;
      } else {
        metEl.textContent = `Marcados ${pts.length} de 5 pontos.`;
      }
    }

    function renderComparison() {
      const diffBox = document.getElementById("foto-diff-box");
      const grid = document.getElementById("foto-results-grid");
      const m1 = extrairMetricasFoto(state.f1.pts);
      const m2 = extrairMetricasFoto(state.f2.pts);

      if (!m1 || !m2) {
        diffBox.innerHTML = `<strong>Comparação FOTO 2 vs. Baseline (FOTO 1):</strong> <span class="small muted">Envie as duas fotos e obtenha os 5 pontos em cada uma para rodar os 4 conjuntos de limiares.</span>`;
        grid.innerHTML = THRESHOLD_SETS.map(
          (ts) => `
          <div class="card-muted">
            <div class="flex-between"><strong>${ts.nome}</strong><span class="small muted">${ts.sub}</span></div>
            <div class="small muted" style="margin-top:8px;">Aguardando pontos nas duas fotos.</div>
          </div>`
        ).join("");
        return;
      }

      const desvioAng = Math.abs(m2.theta - m1.theta);
      const quedaAbPct = ((m1.ab - m2.ab) / m1.ab) * 100.0;
      const dCbPct = ((m2.cb - m1.cb) / m1.cb) * 100.0;
      const dNosePct = (m2.noseRelB - m1.noseRelB) * 100.0;

      diffBox.innerHTML = `<strong>Desvios da FOTO 2 em relação à baseline (FOTO 1):</strong>
        <code>desvio_angulo = ${fmt(desvioAng, "°")}</code> ·
        <code>queda_razao_pct (a/b) = ${fmt(quedaAbPct, "%")}</code> ·
        <code>d_cb (c/b) = ${fmt(dCbPct, "%")}</code> ·
        <code>d_nose (nariz) = ${fmt(dNosePct, "% de b")}</code>`;

      grid.innerHTML = THRESHOLD_SETS.map((ts) => {
        const exceeded = [];
        if (desvioAng > ts.ang) exceeded.push(`Ângulo (${fmt(desvioAng, "°")} &gt; ${fmt(ts.ang, "°")})`);
        if (quedaAbPct > ts.qr) exceeded.push(`a/b queda (${fmt(quedaAbPct, "%")} &gt; ${fmt(ts.qr, "%")})`);
        if (ts.cb !== null && dCbPct > ts.cb) exceeded.push(`c/b alta (${fmt(dCbPct, "%")} &gt; ${fmt(ts.cb, "%")})`);
        if (ts.dn !== null && dNosePct > ts.dn) exceeded.push(`Nariz (${fmt(dNosePct, "%")} &gt; ${fmt(ts.dn, "%")})`);

        let label = "OK";
        let cls = "status-OK";
        if (exceeded.length === 1) {
          label = "ALERTA";
          cls = "status-ALERTA";
        } else if (exceeded.length >= 2) {
          label = "MÁ";
          cls = "status-MA";
        }

        return `
          <div class="card">
            <div class="flex-between" style="margin-bottom:8px;">
              <div><strong>${ts.nome}</strong><div class="small muted">${ts.sub}</div></div>
              <span class="status-badge ${cls}">${label}</span>
            </div>
            <div class="small muted" style="margin-bottom:6px;">
              Cortes: ${fmt(ts.ang, "°")} · ${fmt(ts.qr, "%")} · ${ts.cb !== null ? fmt(ts.cb, "%") : "c/b n/u"} · ${ts.dn !== null ? fmt(ts.dn, "%") : "nariz n/u"}
            </div>
            <div class="small">
              ${
                exceeded.length
                  ? "<strong>Passaram:</strong><ul style='margin:4px 0 0 0; padding-left:16px;'>" +
                    exceeded.map((x) => `<li>${x}</li>`).join("") +
                    "</ul>"
                  : "<span style='color:var(--ok);'>Nenhuma medida passou do limiar.</span>"
              }
            </div>
          </div>`;
      }).join("");
    }

    setupSlot("f1");
    setupSlot("f2");
    renderComparison();
  }

  root.DIHMO.initSimuladorFoto = initSimuladorFoto;
})(typeof window !== "undefined" ? window : globalThis);
