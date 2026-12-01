/**
 * Aba 2 — Modo Análise: inspeção individual por participante (n = 35),
 * comparação com baseline e tabela filtrável completa (242 registros).
 */
(function (root) {
  "use strict";
  root.DIHMO = root.DIHMO || {};

  function initAnalise() {
    const { DATA, ETAPA_NOMES, POSTURA_CFG, Format } = root.DIHMO;
    const { fmt, fmt1 } = Format;

    const selPessoa = document.getElementById("sel-pessoa");
    const selEtapaFocus = document.getElementById("sel-etapa-focus");
    const fltBusca = document.getElementById("flt-busca");
    const fltRodada = document.getElementById("flt-rodada");
    const fltEtapa = document.getElementById("flt-etapa");

    if (!selPessoa || !DATA) return;

    selPessoa.innerHTML = "";
    DATA.participants.forEach((p) => {
      const m = DATA.meta[p];
      const opt = document.createElement("option");
      opt.value = p;
      opt.textContent = `${p} (${m.rodada ? m.rodada.slice(5) : "?"}${m.sem_meta ? " · sem ficha" : ""})`;
      selPessoa.appendChild(opt);
    });

    function renderPessoa() {
      const p = selPessoa.value;
      const focus = selEtapaFocus.value;
      const m = DATA.meta[p];
      const metaBox = document.getElementById("pessoa-meta-box");
      const baseBox = document.getElementById("pessoa-baseline-box");

      metaBox.innerHTML = `
        <div class="card-muted">
          <div class="kpi-label">Rodada / Notebook</div>
          <div style="font-weight:700; margin-top:4px;">${m.rodada || "—"} · ${m.notebook || "N/I"}</div>
        </div>
        <div class="card-muted">
          <div class="kpi-label">Perfil</div>
          <div style="font-weight:700; margin-top:4px;">${m.sexo || "Sem ficha"} · ${m.altura ? m.altura + " cm" : "—"}</div>
        </div>
        <div class="card-muted">
          <div class="kpi-label">Óculos / Cabelo na orelha</div>
          <div style="font-weight:700; margin-top:4px;">Óculos: ${m.oculos || "—"} · Cabelo: ${m.cabelo || "—"}</div>
        </div>
        <div class="card-muted">
          <div class="kpi-label">Setup</div>
          <div style="font-weight:700; margin-top:4px;">Cadeira: ${m.cadeira || "—"} · Câm: ${m.camera || "—"} (${m.dist ? m.dist + " cm" : "—"})</div>
        </div>
      `;

      if (m.sem_meta) {
        baseBox.innerHTML = `<strong>Baseline de ${p}:</strong> <span class="muted">Este participante está em <code>pessoa_etapa_23e27.csv</code>, mas não possui ficha de baseline absoluta em <code>participantes_normalizado_23e27.csv</code>. As variações abaixo já vêm calculadas em relação à sua Etapa 1.</span>`;
      } else {
        baseBox.innerHTML = `<strong>Baseline individual de ${p} (Etapa 1 — Correta):</strong>
          <code>θ = ${fmt(m.b_ang, "°")}</code> ·
          <code>a/b = ${fmt(m.b_raz)}</code> ·
          <code>b = ${fmt1(m.b_px, " px")}</code> ·
          <code>c/b = ${fmt(m.b_cb)}</code>`;
      }

      const rows = DATA.rows.filter((r) => r.p === p).sort((a, b) => a.e - b.e);
      const tb = document.querySelector("#pessoa-etapas-table tbody");
      tb.innerHTML = "";

      const angPi = POSTURA_CFG.LIMIAR_DESVIO_ANGULO;
      const qrPi = POSTURA_CFG.LIMIAR_QUEDA_RAZAO * 100;

      rows.forEach((r) => {
        const trigAtual = (r.ang !== null && r.ang > angPi) || (r.qr !== null && r.qr > qrPi);
        const trigJuntas =
          (r.ang !== null && r.ang > 4.23) ||
          (r.qr !== null && r.qr > 15.0) ||
          (r.dcb !== null && r.dcb > 10.24) ||
          (r.dn !== null && r.dn > 13.8);

        const tr = document.createElement("tr");
        if (focus !== "all" && String(r.e) === focus) {
          tr.className = "row-focus-hl";
        }
        tr.innerHTML = `
          <td><strong>${ETAPA_NOMES[r.e]}</strong></td>
          <td class="num">${fmt(r.ang, "°")}</td>
          <td class="num">${fmt(r.qr, "%")}</td>
          <td class="num">${fmt(r.dcb, "%")}</td>
          <td class="num">${fmt(r.dn, "%")}</td>
          <td class="num">${fmt(r.db, "%")}</td>
          <td class="num">${fmt(r.sem, "%")}</td>
          <td>${
            r.e === 1
              ? '<span class="pill pill-gray">Baseline</span>'
              : trigAtual
                ? '<span class="pill pill-danger">Alerta</span>'
                : '<span class="pill pill-ok">Normal</span>'
          }</td>
          <td>${
            r.e === 1
              ? '<span class="pill pill-gray">Baseline</span>'
              : trigJuntas
                ? '<span class="pill pill-danger">Alerta</span>'
                : '<span class="pill pill-ok">Normal</span>'
          }</td>
        `;
        tb.appendChild(tr);
      });
    }

    function renderFullTable() {
      const q = fltBusca.value.trim().toUpperCase();
      const rod = fltRodada.value;
      const et = fltEtapa.value;

      const filtered = DATA.rows.filter((r) => {
        if (q && !r.p.toUpperCase().includes(q)) return false;
        if (rod !== "all" && r.rodada !== rod) return false;
        if (et !== "all" && String(r.e) !== et) return false;
        return true;
      });

      document.getElementById("flt-count").textContent = `${filtered.length} linhas`;
      const tb = document.querySelector("#full-data-table tbody");
      tb.innerHTML = filtered
        .map(
          (r) => `
          <tr>
            <td class="mono small">${r.rodada}</td>
            <td class="mono"><strong>${r.p}</strong></td>
            <td>${ETAPA_NOMES[r.e]}</td>
            <td class="num">${fmt(r.ang)}</td>
            <td class="num">${fmt(r.qr)}</td>
            <td class="num">${fmt(r.dcb)}</td>
            <td class="num">${fmt(r.dn)}</td>
            <td class="num">${fmt(r.db)}</td>
            <td class="num">${fmt(r.sem)}</td>
          </tr>
        `
        )
        .join("");
    }

    selPessoa.addEventListener("change", renderPessoa);
    selEtapaFocus.addEventListener("change", renderPessoa);
    [fltBusca, fltRodada, fltEtapa].forEach((el) =>
      el.addEventListener("input", renderFullTable)
    );

    renderPessoa();
    renderFullTable();
  }

  root.DIHMO.initAnalise = initAnalise;
})(typeof window !== "undefined" ? window : globalThis);
