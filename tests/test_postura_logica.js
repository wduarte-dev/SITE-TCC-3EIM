/**
 * Port completo de sensor-postura/test_postura_logica.py em Node.js (zero dependências).
 * Execução: node tests/test_postura_logica.js
 *
 * Valida que js/core/postura-logica.js + js/core/postura-config.js reproduzem
 * exatamente a lógica do Raspberry Pi (incluindo ReferenciaAntiga).
 */
"use strict";

const assert = require("node:assert/strict");
const { POSTURA_CFG: CFG } = require("../js/core/postura-config.js");
const { PosturaLogica: pl, AvaliadorPostura } = require("../js/core/postura-logica.js");

const RETO = [300, 100, 300, 200, 100, 200]; // ângulo 0°, razão 0.5
const BASE = [0.0, 0.5];

function tombado(graus, raio = 100) {
  const r = (graus * Math.PI) / 180;
  return [300 + raio * Math.sin(r), 200 - raio * Math.cos(r), 300, 200, 100, 200];
}

function caido(fator) {
  return [300, 200 - 100 * fator, 300, 200, 100, 200];
}

function almostEqual(a, b, tol = 1e-6, msg = "") {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: esperado ${b}, obtido ${a}`);
}

function rodar(texto, opts = {}) {
  const av = new AvaliadorPostura(BASE[0], BASE[1], { historico: 1, ...opts });
  const saida = [];
  const mapa = { R: tombado(40), S: null, C: RETO };
  for (const parte of texto.trim().split(/\s+/)) {
    const [letra, vezesStr] = parte.split("*");
    const vezes = vezesStr ? parseInt(vezesStr, 10) : 1;
    const quadro = mapa[letra];
    for (let i = 0; i < vezes; i++) {
      saida.push(av.avaliar(quadro));
    }
  }
  return { av, saida };
}

// Cópia literal de ReferenciaAntiga de test_postura_logica.py
class ReferenciaAntiga {
  constructor(baseline_angulo, baseline_razao) {
    this.baseline_angulo = baseline_angulo;
    this.baseline_razao = baseline_razao;
    this.contador_ma_postura = 0;
    this.historico_angulos = [];
    this.historico_razoes = [];
  }

  passo(pontos) {
    let angulo_bruto = null;
    let razao_pescoco = null;
    if (pontos !== null) {
      const [xo, yo, xe, ye, xd, yd] = pontos;
      angulo_bruto = pl.calcularAnguloVertical(xo, yo, xe, ye);
      razao_pescoco = pl.calcularRazaoPescoco(xo, yo, xe, ye, xd, yd);
      if (razao_pescoco === null) angulo_bruto = null;
    }
    let status = "SEM_USUARIO";
    let angulo = null,
      razao = null,
      desvio_angulo = null,
      queda_razao = null;
    if (angulo_bruto !== null && razao_pescoco !== null) {
      this.historico_angulos.push(angulo_bruto);
      if (this.historico_angulos.length > CFG.HISTORICO_TAMANHO) this.historico_angulos.shift();
      this.historico_razoes.push(razao_pescoco);
      if (this.historico_razoes.length > CFG.HISTORICO_TAMANHO) this.historico_razoes.shift();
      angulo = this.historico_angulos.reduce((s, v) => s + v, 0) / this.historico_angulos.length;
      razao = this.historico_razoes.reduce((s, v) => s + v, 0) / this.historico_razoes.length;
      desvio_angulo = Math.abs(angulo - this.baseline_angulo);
      queda_razao = (this.baseline_razao - razao) / this.baseline_razao;
      const ruim =
        desvio_angulo > CFG.LIMIAR_DESVIO_ANGULO || queda_razao > CFG.LIMIAR_QUEDA_RAZAO;
      if (ruim) {
        this.contador_ma_postura += 1;
        status = this.contador_ma_postura > CFG.FRAMES_PARA_ALERTA ? "ALERTA" : "ATENCAO";
      } else {
        this.contador_ma_postura = Math.max(0, this.contador_ma_postura - 1);
        status = "CORRETA";
      }
    } else {
      this.historico_angulos = [];
      this.historico_razoes = [];
    }
    return [status, angulo, razao, desvio_angulo, queda_razao];
  }
}

// PRNG determinístico (Mulberry32) para reprodutibilidade
function createRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log("Executando validação do port js/core/postura-logica.js...\n");

// --- TesteCalculos ---
test("angulo reto e tombado (+30° / -30°)", () => {
  almostEqual(pl.calcularAnguloVertical(300, 100, 300, 200), 0.0);
  const tPos = tombado(30);
  almostEqual(pl.calcularAnguloVertical(tPos[0], tPos[1], 300, 200), 30.0);
  const tNeg = tombado(-30);
  almostEqual(pl.calcularAnguloVertical(tNeg[0], tNeg[1], 300, 200), 30.0);
});

test("angulo com dy=0 retorna 0", () => {
  assert.equal(pl.calcularAnguloVertical(400, 200, 300, 200), 0.0);
});

test("razao pescoco e invariancia a distancia", () => {
  almostEqual(pl.calcularRazaoPescoco(...RETO), 0.5);
  almostEqual(pl.calcularRazaoPescoco(...caido(0.8)), 0.4);
  const dobro = RETO.map((v) => v * 2);
  almostEqual(pl.calcularRazaoPescoco(...dobro), pl.calcularRazaoPescoco(...RETO));
});

test("ombros coincidentes sem metrica", () => {
  assert.equal(pl.calcularRazaoPescoco(300, 100, 300, 200, 300, 200), null);
  assert.deepEqual(pl.metricas([300, 100, 300, 200, 300, 200]), [null, null]);
  assert.deepEqual(pl.metricas(null), [null, null]);
});

test("baseline exige minimo de 5 amostras", () => {
  assert.equal(pl.calcularBaseline([1, 2, 3, 4], [0.5, 0.5, 0.5, 0.5]), null);
  assert.deepEqual(pl.calcularBaseline([1, 2, 3, 4, 5], [0.4, 0.5, 0.6, 0.5, 0.5]), [3.0, 0.5]);
});

// --- TesteDecisao ---
test("limiares sao estritos (>)", () => {
  assert.equal(pl.posturaRuim(CFG.LIMIAR_DESVIO_ANGULO, 0.0), false);
  assert.equal(pl.posturaRuim(CFG.LIMIAR_DESVIO_ANGULO + 0.01, 0.0), true);
  assert.equal(pl.posturaRuim(0.0, CFG.LIMIAR_QUEDA_RAZAO), false);
  assert.equal(pl.posturaRuim(0.0, CFG.LIMIAR_QUEDA_RAZAO + 0.001), true);
  assert.equal(pl.posturaRuim(0.0, -0.5), false);
});

test("postura reta e correta; sem pontos e SEM_USUARIO", () => {
  const av = new AvaliadorPostura(...BASE);
  const r = av.avaliar(RETO);
  assert.equal(r.status, pl.CORRETA);
  almostEqual(r.desvio_angulo, 0.0);
  almostEqual(r.queda_razao, 0.0);
  assert.equal(new AvaliadorPostura(...BASE).avaliar(null).status, pl.SEM_USUARIO);
});

test("alerta so depois de K quadros ruins (quadro K+1)", () => {
  const av = new AvaliadorPostura(...BASE);
  const estados = [];
  for (let i = 0; i < CFG.FRAMES_PARA_ALERTA + 1; i++) {
    estados.push(av.avaliar(tombado(40)).status);
  }
  assert.deepEqual(
    estados.slice(0, CFG.FRAMES_PARA_ALERTA),
    Array(CFG.FRAMES_PARA_ALERTA).fill(pl.ATENCAO)
  );
  assert.equal(estados[estados.length - 1], pl.ALERTA);
});

test("queda da cabeca tambem alerta", () => {
  const av = new AvaliadorPostura(...BASE);
  let r;
  for (let i = 0; i < CFG.FRAMES_PARA_ALERTA + 1; i++) r = av.avaliar(caido(0.7));
  assert.equal(r.status, pl.ALERTA);
  almostEqual(r.queda_razao, 0.3);
});

test("correta desconta 1; sem usuario limpa media; media movel de 5", () => {
  const av1 = new AvaliadorPostura(...BASE, { historico: 1 });
  for (let i = 0; i < 10; i++) av1.avaliar(tombado(40));
  av1.avaliar(RETO);
  assert.equal(av1.contador, 9);

  const av2 = new AvaliadorPostura(...BASE);
  for (let i = 0; i < 10; i++) av2.avaliar(tombado(40));
  av2.avaliar(null);
  almostEqual(av2.avaliar(RETO).angulo, 0.0);

  const av3 = new AvaliadorPostura(...BASE);
  let r;
  for (const g of [10, 20, 30, 40, 50, 60]) r = av3.avaliar(tombado(g));
  almostEqual(r.angulo, 40.0);
});

// --- TesteEnquadramento ---
test("pontosVisiveis e descreverFalta", () => {
  assert.deepEqual(pl.pontosVisiveis([0.9, 0.4, 0.1], 0.4), {
    orelha: true,
    ombro_orelha: false,
    outro_ombro: false
  });
  assert.equal(
    pl.descreverFalta({ orelha: 2, ombro_orelha: 0, outro_ombro: 40 }, 50),
    "outro ombro fora da imagem (40 de 50 quadros)"
  );
  assert.ok(
    pl
      .descreverFalta({ orelha: 30, ombro_orelha: 30, outro_ombro: 0 }, 50)
      .startsWith("orelha e ombro do lado da orelha")
  );
  assert.equal(pl.descreverFalta({ orelha: 0, ombro_orelha: 0, outro_ombro: 0 }, 50), null);
});

// --- TesteContadorDeAlerta (T3) ---
test("T3: perda curta conta e tela segue na decisao; perda longa zera", () => {
  const K = CFG.FRAMES_PARA_ALERTA;
  const N = CFG.PERDAS_TOLERADAS;
  const { av, saida } = rodar(`R*5 S R*${K - 5}`);
  assert.equal(saida[5].status, pl.SEM_USUARIO);
  assert.equal(saida[5].status_exibido, pl.ATENCAO);
  assert.equal(av.contador, K + 1);
  assert.equal(saida[saida.length - 1].status_exibido, pl.ALERTA);

  const resLonga = rodar(`R*10 S*${N + 1}`);
  assert.equal(resLonga.saida[resLonga.saida.length - 2].status_exibido, pl.ATENCAO);
  assert.equal(resLonga.saida[resLonga.saida.length - 1].status_exibido, pl.SEM_USUARIO);
  assert.deepEqual([resLonga.av.contador, resLonga.av.perdidos, resLonga.av.medidos], [0, 0, 0]);
});

test("T3: trava M impede ALERTA vindo majoritariamente de perdas", () => {
  const K = CFG.FRAMES_PARA_ALERTA;
  const N = CFG.PERDAS_TOLERADAS;
  const M = CFG.MINIMO_RUINS_MEDIDOS;
  const partes = Array(M - 1).fill(`R S*${N}`);
  let contador = (M - 1) * (N + 1);
  while (contador <= K) {
    partes.push(`C S*${N}`);
    contador += N - 1;
  }
  const { av, saida } = rodar(partes.join(" "), { minimo_medidos: M });
  assert.ok(av.contador > K);
  assert.ok(av.medidos < M);
  assert.equal(saida[saida.length - 1].status_exibido, pl.ATENCAO);
});

// --- TesteSaidaDoAlerta (S = 12) ---
test("Saida do ALERTA exige S quadros bons seguidos e zera ao sair", () => {
  const K = CFG.FRAMES_PARA_ALERTA;
  const S = CFG.QUADROS_PARA_SAIR_ALERTA;
  const { av, saida } = rodar(`R*${K + 1} C*${S - 1}`);
  assert.equal(saida[saida.length - 1].status, pl.CORRETA);
  assert.equal(saida[saida.length - 1].status_exibido, pl.ALERTA);
  const r = av.avaliar(RETO);
  assert.equal(r.status_exibido, pl.CORRETA);
  assert.deepEqual([av.contador, av.medidos, av.em_alerta], [0, 0, false]);
  assert.equal(av.avaliar(tombado(40)).status_exibido, pl.ATENCAO);

  const rRuim = rodar(`R*${K + 1} C*${S - 1} R C*${S - 1}`);
  assert.equal(rRuim.saida[rRuim.saida.length - 1].status_exibido, pl.ALERTA);

  const rDesl = rodar(`R*${K + 1} C`, { quadros_para_sair: 0 });
  assert.equal(rDesl.saida[rDesl.saida.length - 1].status_exibido, pl.CORRETA);
  assert.equal(rDesl.av.contador, K);
});

// --- TesteIgualAoCodigoAntigo ---
test("Prova T1: 300 sequencias aleatorias identicas a ReferenciaAntiga", () => {
  const rng = createRng(20261119);
  for (let s = 0; s < 200; s++) {
    const baseline = [rng() * 20, 0.3 + rng() * 0.5];
    const antiga = new ReferenciaAntiga(baseline[0], baseline[1]);
    const nova = new AvaliadorPostura(baseline[0], baseline[1], { quadros_para_sair: 0 });
    for (let i = 0; i < 300; i++) {
      let pts = Array.from({ length: 6 }, () => Math.floor(rng() * 640));
      if (pts[2] === pts[4] && pts[3] === pts[5]) pts[4] = (pts[4] + 1) % 640; // T1: sem perdas
      const esp = antiga.passo(pts);
      const obt = nova.avaliar(pts);
      assert.equal(obt.status, esp[0], `seq ${s} quadro ${i} status`);
      assert.equal(nova.contador, antiga.contador_ma_postura, `seq ${s} quadro ${i} contador`);
      if (esp[1] !== null) {
        almostEqual(obt.angulo, esp[1], 1e-9);
        almostEqual(obt.razao, esp[2], 1e-9);
        almostEqual(obt.desvio_angulo, esp[3], 1e-9);
        almostEqual(obt.queda_razao, esp[4], 1e-9);
      }
    }
  }
  const rng2 = createRng(7);
  for (let s = 0; s < 100; s++) {
    const antiga = new ReferenciaAntiga(BASE[0], BASE[1]);
    const nova = new AvaliadorPostura(BASE[0], BASE[1], { quadros_para_sair: 0 });
    for (let i = 0; i < 300; i++) {
      const pts = rng2() < 0.5 ? tombado(rng2() * 25) : caido(0.75 + rng2() * 0.25);
      const esp = antiga.passo(pts);
      const obt = nova.avaliar(pts);
      assert.equal(obt.status, esp[0]);
      assert.equal(nova.contador, antiga.contador_ma_postura);
    }
  }
});

console.log(`\n✅ Todos os ${passed} grupos de testes passaram com 100% de fidelidade a postura_logica.py!`);
