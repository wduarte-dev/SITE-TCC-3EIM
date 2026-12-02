/**
 * Aba 5 — Tempo Real (Webcam · Online com MoveNet Lightning).
 * HUD Mistura B + C:
 * - Aba superior segmentada com os 4 conjuntos de limiares (Inicial + Dia 1 + Dia 2 + Juntas)
 * - Hero Status gigante + 4 KPIs limpos (Ângulo, a/b, c/b, Nariz)
 * - 4 Medidores segmentados estilo bancada para K=60, M=31, N=5 e S=12
 * - Faixa inferior de comparação paralela ao vivo
 */
(function (root) {
  "use strict";
  root.DIHMO = root.DIHMO || {};

  const SEG_COUNT = 16;

  function buildSegCells(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = Array.from({ length: SEG_COUNT }, () => '<span class="seg-cell"></span>').join("");
  }

  function updateSegGauge(containerId, valId, current, max, tone) {
    const el = document.getElementById(containerId);
    const valEl = document.getElementById(valId);
    if (valEl) valEl.textContent = `${current} / ${max}`;
    if (!el) return;
    const filled = max > 0 ? Math.min(SEG_COUNT, Math.round((current / max) * SEG_COUNT)) : 0;
    const cls = tone === "danger" ? "on-danger" : tone === "warn" ? "on-warn" : "on-accent";
    const cells = el.children;
    for (let i = 0; i < cells.length; i++) {
      cells[i].className = i < filled ? `seg-cell ${cls}` : "seg-cell";
    }
  }

  function initRealtimeWebcam() {
    const {
      THRESHOLD_SETS,
      POSTURA_CFG,
      PosturaLogica,
      AvaliadorPostura,
      MoveNetLoader,
      Format
    } = root.DIHMO;
    const { fmt, fmt1, fmt3 } = Format;

    const video = document.getElementById("rt-video");
    const canvas = document.getElementById("rt-canvas");
    if (!video || !canvas) return;
    const ctx = canvas.getContext("2d");

    const btnStart = document.getElementById("rt-btn-start");
    const btnRecal = document.getElementById("rt-btn-recal");
    const btnStop = document.getElementById("rt-btn-stop");
    const chkFastCal = document.getElementById("rt-fast-cal");
    const msgEl = document.getElementById("rt-msg");
    const badgeEl = document.getElementById("rt-model-badge");
    const tabsWrap = document.getElementById("rt-threshold-tabs");
    const compareGrid = document.getElementById("rt-compare-grid");
    const heroBox = document.getElementById("rt-status-hero");

    // Inicializar células dos 4 medidores segmentados (K, M, N, S)
    buildSegCells("rt-seg-k");
    buildSegCells("rt-seg-m");
    buildSegCells("rt-seg-n");
    buildSegCells("rt-seg-s");

    let activeThresholdId = "juntas";
    let stream = null;
    let detector = null;
    let running = false;
    let phase = "AGUARDANDO_CALIBRACAO";
    let phaseEndTs = 0;

    let calAngs = [];
    let calRazs = [];
    let calCbs = [];
    let calNoses = [];

    let avaliadores = {};
    let lastResults = {};
    let lastFrameTs = performance.now();
    let fpsSmooth = 0;

    function getActiveSet() {
      return THRESHOLD_SETS.find((t) => t.id === activeThresholdId) || THRESHOLD_SETS[0];
    }

    function renderThresholdTabs() {
      tabsWrap.innerHTML = THRESHOLD_SETS.map((ts) => {
        const isActive = ts.id === activeThresholdId;
        const res = lastResults[ts.id];
        const st = phase === "ATIVO" && res ? res.status_exibido : "—";
        const stCls = phase === "ATIVO" && res ? `st-${res.status_exibido}` : "";
        const cuts =
          ts.cb !== null
            ? `${fmt(ts.ang, "°")} · ${fmt(ts.qr, "%")} · c/b ${fmt(ts.cb, "%")} · nar ${fmt(ts.dn, "%")}`
            : `${fmt(ts.ang, "°")} · ${fmt(ts.qr, "%")} (2m · Pi)`;

        return `
          <button type="button" class="rt-th-tab ${isActive ? "active" : ""}" data-th-id="${ts.id}" role="tab" aria-selected="${isActive}">
            <div class="rt-th-tab-top">
              <span class="rt-th-tab-title">${ts.nome}</span>
              <span class="rt-live-dot ${stCls}" id="rt-tab-st-${ts.id}">${st}</span>
            </div>
            <span class="rt-th-tab-sub">${ts.sub}</span>
            <span class="rt-th-tab-cuts">${cuts}</span>
          </button>`;
      }).join("");

      tabsWrap.querySelectorAll(".rt-th-tab").forEach((btn) => {
        btn.addEventListener("click", () => selectThresholdSet(btn.dataset.thId));
      });
    }

    function renderCompareStrip() {
      compareGrid.innerHTML = THRESHOLD_SETS.map((ts) => {
        const isActive = ts.id === activeThresholdId;
        const avInst = avaliadores[ts.id];
        const res = lastResults[ts.id];
        const st = phase === "ATIVO" && res ? res.status_exibido : "AGUARDANDO";
        const stCls = phase === "ATIVO" && res ? `st-${res.status_exibido}` : "";
        const c = avInst ? avInst.contador : 0;
        const m = avInst ? avInst.medidos : 0;
        const pct = Math.min(100, (c / POSTURA_CFG.FRAMES_PARA_ALERTA) * 100);
        const barColor =
          st === "ALERTA"
            ? "var(--danger)"
            : st === "ATENCAO"
              ? "var(--warn)"
              : "var(--accent)";
        const motivos =
          phase === "ATIVO" && res && res.motivos && res.motivos.length
            ? "Disparo: " + res.motivos.join(", ")
            : phase === "ATIVO"
              ? "Dentro do limiar"
              : "Sem baseline";

        return `
          <div class="rt-compare-card ${isActive ? "active" : ""}" data-th-id="${ts.id}" title="Clique para focar ${ts.nome}">
            <div class="flex-between" style="margin-bottom:6px;">
              <strong class="small">${ts.nome}</strong>
              <span class="rt-live-dot ${stCls}">${st}</span>
            </div>
            <div class="bar-track" style="height:6px; margin-bottom:6px;">
              <div class="bar-fill" style="width:${pct}%; background:${barColor};"></div>
            </div>
            <div class="flex-between small muted mono" style="font-size:11px;">
              <span>c=${c}/${POSTURA_CFG.FRAMES_PARA_ALERTA}</span>
              <span>m=${m}/${POSTURA_CFG.MINIMO_RUINS_MEDIDOS}</span>
            </div>
            <div class="small muted" style="font-size:11px; margin-top:4px;">${motivos}</div>
          </div>`;
      }).join("");

      compareGrid.querySelectorAll(".rt-compare-card").forEach((card) => {
        card.addEventListener("click", () => selectThresholdSet(card.dataset.thId));
      });
    }

    function selectThresholdSet(id) {
      activeThresholdId = id;
      renderThresholdTabs();
      renderCompareStrip();
      if (phase === "ATIVO" && lastResults[id]) {
        updateStatusUI(lastResults[id].status_exibido, lastResults[id].status, lastResults[id]);
      } else {
        const ts = getActiveSet();
        document.getElementById("rt-active-label").textContent = `${ts.nome} · ${ts.sub}`;
      }
    }

    function setVisDot(elId, ok) {
      const el = document.getElementById(elId);
      if (!el) return;
      el.style.background = ok ? "var(--ok-soft)" : "var(--danger-soft)";
      el.style.color = ok ? "var(--ok)" : "var(--danger)";
      el.style.borderColor = ok ? "var(--ok)" : "var(--danger)";
    }

    function updateStatusUI(exibido, quadro, res) {
      const exEl = document.getElementById("rt-status-exibido");
      exEl.textContent = exibido;

      heroBox.className = "rt-status-hero";
      if (exibido === "CORRETA") {
        heroBox.classList.add("hero-CORRETA");
        exEl.style.color = "var(--ok)";
      } else if (exibido === "ATENCAO") {
        heroBox.classList.add("hero-ATENCAO");
        exEl.style.color = "var(--warn)";
      } else if (exibido === "ALERTA") {
        heroBox.classList.add("hero-ALERTA");
        exEl.style.color = "var(--danger)";
      } else {
        exEl.style.color = "var(--muted)";
      }

      const ts = getActiveSet();
      document.getElementById("rt-active-label").textContent = `${ts.nome} · ${ts.sub}`;
      document.getElementById("rt-status-quadro").textContent = "quadro: " + (quadro || "—");

      const avInst = avaliadores[activeThresholdId];
      const c = avInst ? avInst.contador : 0;
      const m = avInst ? avInst.medidos : 0;
      const p = avInst ? avInst.perdidos : 0;
      const b = avInst ? avInst.bons_seguidos : 0;

      updateSegGauge(
        "rt-seg-k",
        "rt-cont",
        c,
        POSTURA_CFG.FRAMES_PARA_ALERTA,
        exibido === "ALERTA" ? "danger" : c > 0 ? "warn" : "accent"
      );
      updateSegGauge(
        "rt-seg-m",
        "rt-med",
        m,
        POSTURA_CFG.MINIMO_RUINS_MEDIDOS,
        m >= POSTURA_CFG.MINIMO_RUINS_MEDIDOS ? "warn" : "accent"
      );
      updateSegGauge("rt-seg-n", "rt-perd", p, POSTURA_CFG.PERDAS_TOLERADAS, p > 0 ? "warn" : "accent");
      updateSegGauge("rt-seg-s", "rt-bons", b, POSTURA_CFG.QUADROS_PARA_SAIR_ALERTA, "accent");

      if (res && res.angulo !== null) {
        document.getElementById("rt-ang").textContent = fmt(res.desvio_angulo, "°");
        document.getElementById("rt-ang-sub").textContent = `θ=${fmt1(res.angulo, "°")} · corte >${fmt(ts.ang, "°")}`;

        document.getElementById("rt-raz").textContent = fmt(res.queda_razao * 100, "%");
        document.getElementById("rt-raz-sub").textContent = `a/b=${fmt3(res.razao)} · corte >${fmt(ts.qr, "%")}`;

        document.getElementById("rt-cb").textContent =
          ts.cb !== null ? (res.d_cb_pct !== null ? fmt(res.d_cb_pct, "%") : "—") : "n/u";
        document.getElementById("rt-cb-sub").textContent =
          ts.cb !== null ? `corte >${fmt(ts.cb, "%")}` : "somente 2 métricas (Pi)";

        document.getElementById("rt-dn").textContent =
          ts.dn !== null ? (res.d_nose_pct !== null ? fmt(res.d_nose_pct, "%") : "—") : "n/u";
        document.getElementById("rt-dn-sub").textContent =
          ts.dn !== null ? `corte >${fmt(ts.dn, "%")}` : "somente 2 métricas (Pi)";
      } else if (phase === "ATIVO") {
        document.getElementById("rt-ang").textContent = "—";
        document.getElementById("rt-raz").textContent = "—";
        document.getElementById("rt-cb").textContent = "—";
        document.getElementById("rt-dn").textContent = "—";
      }
    }

    function updateTabBadgesLive() {
      THRESHOLD_SETS.forEach((ts) => {
        const badge = document.getElementById(`rt-tab-st-${ts.id}`);
        if (!badge) return;
        const res = lastResults[ts.id];
        if (phase === "ATIVO" && res) {
          badge.textContent = res.status_exibido;
          badge.className = `rt-live-dot st-${res.status_exibido}`;
        } else {
          badge.textContent = "—";
          badge.className = "rt-live-dot";
        }
      });
    }

    function drawMirroredFrameAndPoints(pontos, extraPts, overlayText) {
      ctx.save();
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.restore();

      if (pontos) {
        const [xo, yo, xe, ye, xd, yd] = pontos;
        if (extraPts && extraPts.od) {
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(xo, yo);
          ctx.lineTo(extraPts.od.x, extraPts.od.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (extraPts && extraPts.nz) {
          ctx.strokeStyle = "#2dd4bf";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(extraPts.nz.x, extraPts.nz.y);
          ctx.lineTo((xe + xd) / 2, (ye + yd) / 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(xo, yo);
        ctx.lineTo(xe, ye);
        ctx.stroke();

        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(xe, ye);
        ctx.lineTo(xd, yd);
        ctx.stroke();

        ctx.fillStyle = "#2dd4bf";
        ctx.beginPath();
        ctx.arc(xo, yo, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.arc(xe, ye, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(xd, yd, 6, 0, Math.PI * 2);
        ctx.fill();

        if (extraPts && extraPts.od) {
          ctx.fillStyle = "#f59e0b";
          ctx.beginPath();
          ctx.arc(extraPts.od.x, extraPts.od.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        if (extraPts && extraPts.nz) {
          ctx.fillStyle = "#2dd4bf";
          ctx.beginPath();
          ctx.arc(extraPts.nz.x, extraPts.nz.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (overlayText) {
        ctx.fillStyle = "rgba(12, 16, 21, 0.8)";
        ctx.fillRect(12, canvas.height - 46, canvas.width - 24, 34);
        ctx.fillStyle = "#eef2f6";
        ctx.font = "bold 13.5px ui-monospace, monospace";
        ctx.fillText(overlayText, 22, canvas.height - 24);
      }
    }

    async function loop() {
      if (!running) return;
      const now = performance.now();
      const dt = (now - lastFrameTs) / 1000;
      lastFrameTs = now;
      if (dt > 0) fpsSmooth = fpsSmooth ? 0.85 * fpsSmooth + 0.15 * (1 / dt) : 1 / dt;
      document.getElementById("rt-fps").textContent = fmt1(fpsSmooth, " fps");

      ctx.save();
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.restore();

      let pontos = null;
      let extras = null;
      let extraPts = null;

      try {
        const poses = await detector.estimatePoses(canvas, { flipHorizontal: false });
        if (poses && poses.length && poses[0].keypoints) {
          const kps = poses[0].keypoints;
          const { ORELHA_ESQ, ORELHA_DIR, OMBRO_ESQ, OMBRO_DIR, NARIZ } = POSTURA_CFG.COCO;
          const oE = kps[ORELHA_ESQ];
          const oD = kps[ORELHA_DIR];
          const sE = kps[OMBRO_ESQ];
          const sD = kps[OMBRO_DIR];
          const nz = kps[NARIZ];
          const lim = POSTURA_CFG.LIMIAR_CONFIANCA;

          const okOE = oE && (oE.score ?? 0) > lim;
          const okSE = sE && (sE.score ?? 0) > lim;
          const okSD = sD && (sD.score ?? 0) > lim;
          const okOD = oD && (oD.score ?? 0) > lim;
          const okNZ = nz && (nz.score ?? 0) > lim;

          setVisDot("rt-dot-orelha", okOE);
          setVisDot("rt-dot-ombro1", okSE);
          setVisDot("rt-dot-ombro2", okSD);
          setVisDot("rt-dot-orelha2", okOD);
          setVisDot("rt-dot-nariz", okNZ);

          if (okOE && okSE && okSD) {
            pontos = [oE.x, oE.y, sE.x, sE.y, sD.x, sD.y];
            const cb = okOD
              ? PosturaLogica.calcularRazaoCb(oE.x, oE.y, oD.x, oD.y, sE.x, sE.y, sD.x, sD.y)
              : null;
            const noseRelB = okNZ
              ? PosturaLogica.calcularNarizRelB(nz.y, sE.x, sE.y, sD.x, sD.y)
              : null;
            extras = { cb, noseRelB };
            extraPts = {
              od: okOD ? { x: oD.x, y: oD.y } : null,
              nz: okNZ ? { x: nz.x, y: nz.y } : null
            };
          }
        }
      } catch (_) {}

      const durCal = chkFastCal && chkFastCal.checked ? 3 : POSTURA_CFG.DURACAO_CALIBRACAO;
      let overlay = "";

      if (phase === "AGUARDANDO_CALIBRACAO") {
        overlay = "AGUARDANDO CALIBRAÇÃO — CLIQUE EM RECALIBRAR";
        updateStatusUI("AGUARDANDO", "—", null);
      } else if (phase === "CONTAGEM") {
        const rest = Math.max(0, (phaseEndTs - performance.now()) / 1000);
        overlay = `POSTURA CORRETA · CALIBRANDO EM ${Math.ceil(rest)}s`;
        updateStatusUI(`EM ${Math.ceil(rest)}s`, "contagem", null);
        if (rest <= 0) {
          phase = "CALIBRANDO";
          phaseEndTs = performance.now() + durCal * 1000;
          calAngs = [];
          calRazs = [];
          calCbs = [];
          calNoses = [];
        }
      } else if (phase === "CALIBRANDO") {
        const rest = Math.max(0, (phaseEndTs - performance.now()) / 1000);
        if (pontos) {
          const [a, r] = PosturaLogica.metricas(pontos);
          if (a !== null) {
            calAngs.push(a);
            calRazs.push(r);
            if (extras && extras.cb !== null) calCbs.push(extras.cb);
            if (extras && extras.noseRelB !== null) calNoses.push(extras.noseRelB);
          }
        }
        overlay = `CALIBRANDO · ${rest.toFixed(1)}s (${calAngs.length} amostras)`;
        updateStatusUI("CALIBRANDO", `${calAngs.length} amostras`, null);

        if (rest <= 0) {
          const base = PosturaLogica.calcularBaseline(calAngs, calRazs);
          if (!base) {
            phase = "AGUARDANDO_CALIBRACAO";
            avaliadores = {};
            lastResults = {};
            msgEl.textContent = "Calibração falhou (< 5 amostras válidas). Tente novamente.";
            document.getElementById("rt-baseline").textContent = "Falhou — recalibre";
          } else {
            const baseCb = calCbs.length
              ? calCbs.reduce((s, v) => s + v, 0) / calCbs.length
              : null;
            const baseNose = calNoses.length
              ? calNoses.reduce((s, v) => s + v, 0) / calNoses.length
              : null;

            avaliadores = {};
            lastResults = {};
            THRESHOLD_SETS.forEach((ts) => {
              avaliadores[ts.id] = new AvaliadorPostura(base[0], base[1], {
                limiar_angulo: ts.ang,
                limiar_queda: ts.qr / 100.0,
                limiar_cb: ts.cb,
                limiar_dn: ts.dn,
                baseline_cb: baseCb,
                baseline_nose: baseNose
              });
            });

            phase = "ATIVO";
            msgEl.textContent = `Baseline calibrada (${calAngs.length} amostras). 4 conjuntos ativos em paralelo.`;
            document.getElementById("rt-baseline").textContent =
              `Baseline: θ=${fmt1(base[0], "°")} · a/b=${fmt3(base[1])}` +
              (baseCb !== null ? ` · c/b=${fmt3(baseCb)}` : "");
          }
        }
      } else if (phase === "ATIVO") {
        THRESHOLD_SETS.forEach((ts) => {
          const inst = avaliadores[ts.id];
          if (inst) lastResults[ts.id] = inst.avaliar(pontos, extras);
        });
        const ts = getActiveSet();
        const activeAv = avaliadores[activeThresholdId];
        const activeRes = lastResults[activeThresholdId];
        if (activeAv && activeRes) {
          overlay = `[${ts.curto}] ${activeRes.status_exibido}  |  K:${activeAv.contador}/${POSTURA_CFG.FRAMES_PARA_ALERTA}  M:${activeAv.medidos}/${POSTURA_CFG.MINIMO_RUINS_MEDIDOS}`;
          updateStatusUI(activeRes.status_exibido, activeRes.status, activeRes);
        }
        updateTabBadgesLive();
        renderCompareStrip();
      }

      drawMirroredFrameAndPoints(pontos, extraPts, overlay);
      if (running) requestAnimationFrame(loop);
    }

    btnStart.addEventListener("click", async () => {
      try {
        btnStart.disabled = true;
        msgEl.textContent = "Carregando MoveNet Lightning (requer internet)...";
        badgeEl.textContent = "Carregando...";
        detector = await MoveNetLoader.getMoveNetDetector((m) => {
          msgEl.textContent = m;
        });
        badgeEl.textContent = "MoveNet ativo";
        badgeEl.className = "pill pill-ok";

        msgEl.textContent = "Solicitando permissão da webcam...";
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: POSTURA_CFG.LARGURA, height: POSTURA_CFG.ALTURA },
          audio: false
        });
        video.srcObject = stream;
        await video.play();

        running = true;
        phase = "AGUARDANDO_CALIBRACAO";
        avaliadores = {};
        lastResults = {};
        btnRecal.disabled = false;
        btnStop.disabled = false;
        msgEl.textContent = "Câmera ativa. Clique em 'Recalibrar' para definir sua baseline.";
        requestAnimationFrame(loop);
      } catch (err) {
        btnStart.disabled = false;
        badgeEl.textContent = "Erro ao iniciar";
        badgeEl.className = "pill pill-danger";
        msgEl.textContent = "Erro: " + err.message;
      }
    });

    btnRecal.addEventListener("click", () => {
      if (!running) return;
      const contagem = chkFastCal && chkFastCal.checked ? 3 : POSTURA_CFG.CONTAGEM_CALIBRACAO;
      phase = "CONTAGEM";
      phaseEndTs = performance.now() + contagem * 1000;
      avaliadores = {};
      lastResults = {};
      renderCompareStrip();
      updateTabBadgesLive();
      msgEl.textContent = `Contagem de ${contagem} s iniciada: fique na postura correta.`;
    });

    btnStop.addEventListener("click", () => {
      running = false;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      btnStart.disabled = false;
      btnRecal.disabled = true;
      btnStop.disabled = true;
      phase = "AGUARDANDO_CALIBRACAO";
      avaliadores = {};
      lastResults = {};
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      updateStatusUI("AGUARDANDO", "—", null);
      renderCompareStrip();
      updateTabBadgesLive();
      msgEl.textContent = "Câmera parada.";
    });

    renderThresholdTabs();
    renderCompareStrip();
    updateStatusUI("AGUARDANDO", "—", null);
  }

  root.DIHMO.initRealtimeWebcam = initRealtimeWebcam;
})(typeof window !== "undefined" ? window : globalThis);
