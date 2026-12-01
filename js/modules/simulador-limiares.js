/**
 * Aba 3 — Simulador de Limiares sobre os dados reais (n = 35, 242 registros).
 * Permite comparar os 4 presets oficiais (Inicial, Dia 1, Dia 2, Juntas) e ajustes manuais.
 */
(function (root) {
  "use strict";
  root.DIHMO = root.DIHMO || {};

  const PRESETS = {
    inicial: { ang: 12.0, qr: 12.0, cb: 10.24, dn: 13.8, uAng: true, uQr: true, uCb: false, uDn: false },
    dia1: { ang: 3.9, qr: 14.7, cb: 9.8, dn: 14.0, uAng: true, uQr: true, uCb: true, uDn: true },
    dia2: { ang: 4.9, qr: 17.1, cb: 12.5, dn: 14.4, uAng: true, uQr: true, uCb: true, uDn: true },
    juntas: { ang: 4.23, qr: 15.0, cb: 10.24, dn: 13.8, uAng: true, uQr: true, uCb: true, uDn: true }
  };

  function initSimuladorLimiares() {
    const { DATA, ETAPA_NOMES, Format } = root.DIHMO;
    const { fmt, fmt1 } = Format;

    const slAng = document.getElementById("sl-ang");
    const slQr = document.getElementById("sl-qr");
    const slCb = document.getElementById("sl-cb");
    const slDn = document.getElementById("sl-dn");
    const chkAng = document.getElementById("chk-ang");
    const chkQr = document.getElementById("chk-qr");
    const chkCb = document.getElementById("chk-cb");
    const chkDn = document.getElementById("chk-dn");

    if (!slAng || !DATA) return;

    const presetButtons = document.querySelectorAll("#view-simulador .preset-btn");

    presetButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = PRESETS[btn.dataset.preset];
        if (!p) return;
        slAng.value = p.ang;
        slQr.value = p.qr;
        slCb.value = p.cb;
        slDn.value = p.dn;
        chkAng.checked = p.uAng;
        chkQr.checked = p.uQr;
        chkCb.checked = p.uCb;
        chkDn.checked = p.uDn;
        presetButtons.forEach((b) => b.classList.toggle("active", b === btn));
        runSim();
      });
    });

    function runSim() {
      const tAng = parseFloat(slAng.value);
      const tQr = parseFloat(slQr.value);
      const tCb = parseFloat(slCb.value);
      const tDn = parseFloat(slDn.value);

      document.getElementById("val-ang").textContent = fmt(tAng, "°");
      document.getElementById("val-qr").textContent = fmt(tQr, "%");
      document.getElementById("val-cb").textContent = fmt(tCb, "%");
      document.getElementById("val-dn").textContent = fmt(tDn, "%");

      const tb = document.querySelector("#sim-stage-table tbody");
      tb.innerHTML = "";

      let badHits = 0;
      let badTotal = 0;

      for (let e = 1; e <= 7; e++) {
        const sub = DATA.rows.filter((r) => r.e === e);
        let hits = 0;
        let cAng = 0;
        let cQr = 0;
        let cCb = 0;
        let cDn = 0;
        const hitIds = [];

        sub.forEach((r) => {
          const hAng = chkAng.checked && r.ang !== null && r.ang > tAng;
          const hQr = chkQr.checked && r.qr !== null && r.qr > tQr;
          const hCb = chkCb.checked && r.dcb !== null && r.dcb > tCb;
          const hDn = chkDn.checked && r.dn !== null && r.dn > tDn;
          if (hAng) cAng++;
          if (hQr) cQr++;
          if (hCb) cCb++;
          if (hDn) cDn++;
          if (hAng || hQr || hCb || hDn) {
            hits++;
            hitIds.push(r.p);
          }
        });

        const pct = sub.length ? (hits / sub.length) * 100 : 0;
        const isGood = e === 1 || e === 4;
        if (!isGood) {
          badHits += hits;
          badTotal += sub.length;
        }

        if (e === 4) {
          document.getElementById("sim-fa-count").textContent = `${hits} / ${sub.length} (${fmt1(pct, "%")})`;
          document.getElementById("sim-fa-ids").textContent = hits
            ? "IDs: " + hitIds.join(", ")
            : "Nenhum falso alarme na Etapa 4.";
        }
        if (e === 1) {
          document.getElementById("sim-e1-fa").textContent = `${hits} / ${sub.length} (${fmt1(pct, "%")})`;
        }

        const color = isGood
          ? hits > 0
            ? "var(--danger)"
            : "var(--ok)"
          : pct >= 70
            ? "var(--ok)"
            : pct >= 40
              ? "var(--warn)"
              : "var(--danger)";

        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td><strong>${ETAPA_NOMES[e]}</strong></td>
          <td>${isGood ? '<span class="pill pill-warn">Não deveria alertar</span>' : '<span class="pill pill-blue">Má postura</span>'}</td>
          <td class="num"><strong>${hits} / ${sub.length}</strong></td>
          <td>
            <div class="flex-between small" style="margin-bottom:4px;"><span class="mono">${fmt1(pct, "%")}</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%; background:${color};"></div></div>
          </td>
          <td class="small muted">Âng: ${cAng} · a/b: ${cQr} · c/b: ${cCb} · Nariz: ${cDn}</td>
        `;
        tb.appendChild(tr);
      }

      const avgBad = badTotal ? (badHits / badTotal) * 100 : 0;
      document.getElementById("sim-det-total").textContent = fmt1(avgBad, "%");
      document.getElementById("sim-det-sub").textContent = `${badHits} de ${badTotal} registros de má postura detectados.`;
    }

    [slAng, slQr, slCb, slDn, chkAng, chkQr, chkCb, chkDn].forEach((el) => {
      el.addEventListener("input", () => {
        presetButtons.forEach((b) => b.classList.remove("active"));
        runSim();
      });
    });

    runSim();
  }

  root.DIHMO.initSimuladorLimiares = initSimuladorLimiares;
})(typeof window !== "undefined" ? window : globalThis);
