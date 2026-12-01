/**
 * Aba 6 — Simulador 2: Máquina de Estados do Contador (K, N, M e S).
 * Usa diretamente a classe AvaliadorPostura (js/core/postura-logica.js),
 * validada contra tests/test_postura_logica.js (port de test_postura_logica.py).
 */
(function (root) {
  "use strict";
  root.DIHMO = root.DIHMO || {};

  // Pontos sintéticos idênticos a test_postura_logica.py
  const RETO = [300, 100, 300, 200, 100, 200];
  const RUIM = [300 + 100 * Math.sin((40 * Math.PI) / 180), 200 - 100 * Math.cos((40 * Math.PI) / 180), 300, 200, 100, 200];

  function buildSequence(type, K, N) {
    const seq = [];
    const total = 120;
    for (let i = 0; i < total; i++) {
      if (type === "sustentada") {
        // 10 bons, 75 ruins (dispara em K+1), resto bons (mostra saída S)
        seq.push(i >= 10 && i < 85 ? "bad" : "good");
      } else if (type === "perdas_toleradas") {
        // 3 perdas no meio (<= N): perdas somam como indício e tela mantém estado
        if (i >= 10 && i < 90) {
          seq.push(i >= 40 && i < 43 ? "lost" : "bad");
        } else {
          seq.push("good");
        }
      } else if (type === "perdas_excedidas") {
        // N+3 perdas seguidas (> N): zera contador e exibe SEM_USUARIO
        const burst = Math.max(N + 3, 8);
        if (i >= 10 && i < 100) {
          seq.push(i >= 40 && i < 40 + burst ? "lost" : "bad");
        } else {
          seq.push("good");
        }
      } else if (type === "trava_m") {
        // Alterna 1 ruim seguido de N perdas: contador passa de K mas medidos < M → fica em ATENCAO
        const bloco = Math.max(1, N) + 1;
        if (i < 5) seq.push("good");
        else seq.push((i - 5) % bloco === 0 ? "bad" : "lost");
      } else {
        // Rajada curta (< K) seguida de bons (desconto de 1 por quadro bom)
        const len = Math.max(10, Math.floor(K * 0.6));
        seq.push(i >= 15 && i < 15 + len ? "bad" : "good");
      }
    }
    return seq;
  }

  function initSimuladorContador() {
    const { AvaliadorPostura, PosturaLogica } = root.DIHMO;
    const s2K = document.getElementById("s2-k");
    const s2N = document.getElementById("s2-n");
    const s2S = document.getElementById("s2-s");
    const s2Scen = document.getElementById("s2-scenario");
    if (!s2K || !s2N || !s2S || !s2Scen) return;

    function runSim2() {
      const K = parseInt(s2K.value, 10);
      const N = parseInt(s2N.value, 10);
      const S = parseInt(s2S.value, 10);
      const M = Math.ceil((K + 1) / 2);

      document.getElementById("s2-k-val").textContent = K;
      document.getElementById("s2-n-val").textContent = N;
      document.getElementById("s2-s-val").textContent = S;
      document.getElementById("s2-m-val").textContent = M;

      const seq = buildSequence(s2Scen.value, K, N);
      const av = new AvaliadorPostura(0.0, 0.5, {
        historico: 1,
        frames_para_alerta: K,
        perdas_toleradas: N,
        minimo_medidos: M,
        quadros_para_sair: S
      });

      let triggeredAt = null;
      let exitedAt = null;
      let maxCount = 0;
      let maxMedidos = 0;
      let blockedByM = false;
      const hist = [];

      seq.forEach((st, idx) => {
        const pontos = st === "bad" ? RUIM : st === "good" ? RETO : null;
        const res = av.avaliar(pontos);
        if (av.contador > maxCount) maxCount = av.contador;
        if (av.medidos > maxMedidos) maxMedidos = av.medidos;
        if (av.contador > K && av.medidos < M) blockedByM = true;
        if (triggeredAt === null && res.status_exibido === PosturaLogica.ALERTA) {
          triggeredAt = idx + 1;
        } else if (
          triggeredAt !== null &&
          exitedAt === null &&
          res.status_exibido === PosturaLogica.CORRETA
        ) {
          exitedAt = idx + 1;
        }
        hist.push({
          idx: idx + 1,
          st,
          contador: av.contador,
          medidos: av.medidos,
          exibido: res.status_exibido
        });
      });

      const statusEl = document.getElementById("s2-status");
      if (triggeredAt !== null) {
        statusEl.innerHTML = `<span style="color:var(--danger);">ALERTA DISPARADO</span>`;
      } else if (blockedByM) {
        statusEl.innerHTML = `<span style="color:var(--warn);">BLOQUEADO PELA TRAVA M</span>`;
      } else {
        statusEl.innerHTML = `<span style="color:var(--ok);">SEM ALERTA</span>`;
      }

      document.getElementById("s2-trigger-frame").textContent =
        triggeredAt !== null
          ? `Quadro #${triggeredAt}` + (exitedAt ? ` → saiu #${exitedAt}` : "")
          : "—";
      document.getElementById("s2-max-count").textContent = `c=${maxCount}/${K} · m=${maxMedidos}/${M}`;

      // Renderizar gráfico SVG com cores responsivas ao tema
      const svg = document.getElementById("s2-chart");
      const total = hist.length;
      const W = 920;
      const H = 240;
      const padL = 48;
      const padR = 22;
      const padT = 22;
      const padB = 30;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;
      const maxY = Math.max(K + 12, maxCount + 6, 20);
      const xOf = (i) => padL + (i / total) * plotW;
      const yOf = (v) => padT + plotH - (v / maxY) * plotH;

      let out = "";
      // Faixas de estado (perdas e ALERTA exibido)
      hist.forEach((h) => {
        if (h.st === "lost") {
          out += `<rect x="${xOf(h.idx - 1)}" y="${padT}" width="${plotW / total + 1}" height="${plotH}" fill="currentColor" opacity="0.12"/>`;
        }
        if (h.exibido === PosturaLogica.ALERTA) {
          out += `<rect x="${xOf(h.idx - 1)}" y="${padT}" width="${plotW / total + 1}" height="${plotH}" fill="var(--danger)" opacity="0.10"/>`;
        }
      });

      // Eixos
      out += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--border-strong)"/>`;
      out += `<line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="var(--border-strong)"/>`;

      // Linha M (trava de medidos)
      const yM = yOf(M);
      out += `<line x1="${padL}" y1="${yM}" x2="${W - padR}" y2="${yM}" stroke="var(--ok)" stroke-width="1.4" stroke-dasharray="4,4" opacity="0.8"/>`;
      out += `<text x="${padL + 6}" y="${yM - 5}" font-size="11" font-weight="700" fill="var(--ok)" font-family="var(--mono)">M = ${M}</text>`;

      // Linha K (limiar de alerta)
      const yK = yOf(K);
      out += `<line x1="${padL}" y1="${yK}" x2="${W - padR}" y2="${yK}" stroke="var(--danger)" stroke-width="2" stroke-dasharray="6,4"/>`;
      out += `<text x="${W - padR - 4}" y="${yK - 6}" text-anchor="end" font-size="12" font-weight="700" fill="var(--danger)" font-family="var(--mono)">K = ${K} (dispara em ${K + 1})</text>`;

      // Curva medidos (verde pontilhada)
      const ptsMed = hist.map((h) => `${xOf(h.idx).toFixed(1)},${yOf(h.medidos).toFixed(1)}`).join(" ");
      out += `<polyline points="${ptsMed}" fill="none" stroke="var(--ok)" stroke-width="2" stroke-dasharray="3,3"/>`;

      // Curva contador c (azul)
      const ptsC = hist.map((h) => `${xOf(h.idx).toFixed(1)},${yOf(h.contador).toFixed(1)}`).join(" ");
      out += `<polyline points="${ptsC}" fill="none" stroke="var(--accent)" stroke-width="2.6"/>`;

      if (triggeredAt !== null) {
        const trigItem = hist[triggeredAt - 1];
        out += `<circle cx="${xOf(triggeredAt)}" cy="${yOf(trigItem.contador)}" r="5.5" fill="var(--danger)"/>`;
      }
      if (exitedAt !== null) {
        out += `<circle cx="${xOf(exitedAt)}" cy="${yOf(0)}" r="5.5" fill="var(--ok)"/>`;
      }

      out += `<text x="${padL}" y="${H - 8}" font-size="11" fill="var(--muted)" font-family="var(--mono)">Quadro 1</text>`;
      out += `<text x="${W - padR}" y="${H - 8}" text-anchor="end" font-size="11" fill="var(--muted)" font-family="var(--mono)">Quadro ${total}</text>`;
      out += `<text x="8" y="${padT + 10}" font-size="11" fill="var(--muted)" font-family="var(--mono)">${maxY}</text>`;
      out += `<text x="20" y="${padT + plotH}" font-size="11" fill="var(--muted)" font-family="var(--mono)">0</text>`;
      svg.innerHTML = out;
    }

    [s2K, s2N, s2S, s2Scen].forEach((el) => el.addEventListener("input", runSim2));
    runSim2();
  }

  root.DIHMO.initSimuladorContador = initSimuladorContador;
})(typeof window !== "undefined" ? window : globalThis);
