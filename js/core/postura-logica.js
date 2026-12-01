/**
 * Port fiel de sensor-postura/postura_logica.py.
 * Lógica PURA: não conhece câmera, MoveNet, DOM nem relógio.
 *
 * Validado contra tests/test_postura_logica.js (port completo de test_postura_logica.py,
 * incluindo ReferenciaAntiga com sequências aleatórias).
 */
(function (root, factory) {
  let cfg;
  if (typeof module === "object" && module.exports) {
    cfg = require("./postura-config.js").POSTURA_CFG;
  } else {
    cfg = (root.DIHMO && root.DIHMO.POSTURA_CFG) || {
      LIMIAR_CONFIANCA: 0.4,
      LIMIAR_DESVIO_ANGULO: 12.0,
      LIMIAR_QUEDA_RAZAO: 0.12,
      HISTORICO_TAMANHO: 5,
      FRAMES_PARA_ALERTA: 60,
      PERDAS_TOLERADAS: 5,
      MINIMO_RUINS_MEDIDOS: 31,
      QUADROS_PARA_SAIR_ALERTA: 12,
      MINIMO_AMOSTRAS_CALIBRACAO: 5
    };
  }
  const exported = factory(cfg);
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  root.DIHMO = root.DIHMO || {};
  root.DIHMO.PosturaLogica = exported.PosturaLogica;
  root.DIHMO.AvaliadorPostura = exported.AvaliadorPostura;
})(typeof window !== "undefined" ? window : globalThis, function (CFG) {
  "use strict";

  const CORRETA = "CORRETA";
  const ATENCAO = "ATENCAO";
  const ALERTA = "ALERTA";
  const SEM_USUARIO = "SEM_USUARIO";

  const MINIMO_AMOSTRAS_CALIBRACAO = CFG.MINIMO_AMOSTRAS_CALIBRACAO ?? 5;

  const PONTOS = Object.freeze(["orelha", "ombro_orelha", "outro_ombro"]);
  const NOME_PONTO = Object.freeze({
    orelha: "orelha",
    ombro_orelha: "ombro do lado da orelha",
    outro_ombro: "outro ombro"
  });

  function calcularAnguloVertical(x_orelha, y_orelha, x_ombro, y_ombro) {
    const dx = x_orelha - x_ombro;
    const dy = y_orelha - y_ombro;
    if (dy === 0) return 0.0;
    return Math.abs(Math.atan2(dx, -dy) * (180 / Math.PI));
  }

  function calcularRazaoPescoco(x_orelha, y_orelha, x_ombro_esq, y_ombro_esq, x_ombro_dir, y_ombro_dir) {
    const dist_orelha_ombro = Math.hypot(x_orelha - x_ombro_esq, y_orelha - y_ombro_esq);
    const dist_ombros = Math.hypot(x_ombro_dir - x_ombro_esq, y_ombro_dir - y_ombro_esq);
    if (dist_ombros < 1e-6) return null;
    return dist_orelha_ombro / dist_ombros;
  }

  function calcularRazaoCb(x_oe, y_oe, x_od, y_od, x_se, y_se, x_sd, y_sd) {
    const dist_ombros = Math.hypot(x_sd - x_se, y_sd - y_se);
    if (dist_ombros < 1e-6) return null;
    return Math.hypot(x_od - x_oe, y_od - y_oe) / dist_ombros;
  }

  function calcularNarizRelB(y_nariz, x_se, y_se, x_sd, y_sd) {
    const dist_ombros = Math.hypot(x_sd - x_se, y_sd - y_se);
    if (dist_ombros < 1e-6) return null;
    const y_ombro_medio = (y_se + y_sd) / 2;
    return (y_nariz - y_ombro_medio) / dist_ombros;
  }

  function metricas(pontos) {
    if (!pontos) return [null, null];
    const [xo, yo, xe, ye, xd, yd] = pontos;
    const razao = calcularRazaoPescoco(xo, yo, xe, ye, xd, yd);
    if (razao === null) return [null, null];
    return [calcularAnguloVertical(xo, yo, xe, ye), razao];
  }

  function posturaRuim(
    desvio_angulo,
    queda_razao,
    limiar_angulo = CFG.LIMIAR_DESVIO_ANGULO,
    limiar_queda = CFG.LIMIAR_QUEDA_RAZAO
  ) {
    return desvio_angulo > limiar_angulo || queda_razao > limiar_queda;
  }

  function calcularBaseline(amostras_angulo, amostras_razao, minimo = MINIMO_AMOSTRAS_CALIBRACAO) {
    if (!amostras_angulo || amostras_angulo.length < minimo) return null;
    const avgA = amostras_angulo.reduce((s, v) => s + v, 0) / amostras_angulo.length;
    const avgR = amostras_razao.reduce((s, v) => s + v, 0) / amostras_razao.length;
    return [avgA, avgR];
  }

  function pontosVisiveis(confiancas, limiar = CFG.LIMIAR_CONFIANCA) {
    const out = {};
    for (let i = 0; i < PONTOS.length; i++) {
      out[PONTOS[i]] = (confiancas[i] ?? 0) > limiar;
    }
    return out;
  }

  function descreverFalta(faltas, total) {
    if (!total || total <= 0 || !faltas) return null;
    const vals = Object.values(faltas);
    if (!vals.length) return null;
    const pior = Math.max(...vals);
    if (pior === 0) return null;
    const nomes = PONTOS.filter((n) => (faltas[n] || 0) === pior).map((n) => NOME_PONTO[n]);
    return `${nomes.join(" e ")} fora da imagem (${pior} de ${total} quadros)`;
  }

  /**
   * Port exato de AvaliadorPostura (postura_logica.py).
   *
   * Quando usado apenas com os argumentos padrão (2 métricas: ângulo + razão a/b),
   * reproduz bit-a-bit o comportamento do Raspberry Pi.
   *
   * Suporte opcional a métricas extras do estudo empírico (d_cb e d_nose):
   * passar `extrasCfg` no objeto de opções: { limiar_cb, limiar_dn, baseline_cb, baseline_nose }.
   * Quando `extrasCfg` não é fornecido (ou seus limiares são null), nenhuma métrica extra é avaliada.
   */
  class AvaliadorPostura {
    constructor(
      baseline_angulo,
      baseline_razao,
      options = {}
    ) {
      // Aceita tanto objeto de opções quanto assinatura posicional legada
      const opts = typeof options === "object" && options !== null ? options : {};
      this.baseline_angulo = baseline_angulo;
      this.baseline_razao = baseline_razao;
      this.limiar_angulo = opts.limiar_angulo ?? CFG.LIMIAR_DESVIO_ANGULO;
      this.limiar_queda = opts.limiar_queda ?? CFG.LIMIAR_QUEDA_RAZAO;
      this.historico = opts.historico ?? CFG.HISTORICO_TAMANHO;
      this.frames_para_alerta = opts.frames_para_alerta ?? CFG.FRAMES_PARA_ALERTA;
      this.perdas_toleradas = opts.perdas_toleradas ?? CFG.PERDAS_TOLERADAS;
      this.minimo_medidos =
        opts.minimo_medidos ?? Math.ceil((this.frames_para_alerta + 1) / 2);
      this.quadros_para_sair = opts.quadros_para_sair ?? CFG.QUADROS_PARA_SAIR_ALERTA;

      // Métricas empíricas opcionais (Dia 1 / Dia 2 / Juntas — 4m)
      this.baseline_cb = opts.baseline_cb ?? null;
      this.baseline_nose = opts.baseline_nose ?? null;
      this.limiar_cb = opts.limiar_cb ?? null; // em % (ex: 10.24)
      this.limiar_dn = opts.limiar_dn ?? null; // em % de b (ex: 13.80)

      this._angulos = [];
      this._razoes = [];
      this._cbs = [];
      this._noses = [];

      this.contador = 0;
      this.perdidos = 0;
      this.medidos = 0;
      this.em_alerta = false;
      this.bons_seguidos = 0;
    }

    zerar() {
      this._angulos = [];
      this._razoes = [];
      this._cbs = [];
      this._noses = [];
      this._zerarContador();
    }

    _zerarContador() {
      this.contador = 0;
      this.perdidos = 0;
      this.medidos = 0;
      this.bons_seguidos = 0;
      this.em_alerta = false;
    }

    _decisaoRuim() {
      if (
        this.em_alerta ||
        (this.contador > this.frames_para_alerta && this.medidos >= this.minimo_medidos)
      ) {
        this.em_alerta = this.quadros_para_sair > 0;
        return ALERTA;
      }
      return ATENCAO;
    }

    /**
     * @param {number[]|null} pontos [xo, yo, xe, ye, xd, yd] ou null
     * @param {{ cb?: number|null, noseRelB?: number|null }|null} extras métricas extras opcionais do quadro
     */
    avaliar(pontos, extras = null) {
      const [angulo_bruto, razao_bruta] = metricas(pontos);
      if (angulo_bruto === null) {
        this._angulos = [];
        this._razoes = [];
        this._cbs = [];
        this._noses = [];
        let exibido = SEM_USUARIO;
        if (this.contador > 0 || this.em_alerta) {
          this.perdidos += 1;
          this.bons_seguidos = 0;
          if (this.perdidos <= this.perdas_toleradas) {
            this.contador += 1;
            exibido = this._decisaoRuim();
          } else {
            this._zerarContador();
          }
        }
        return {
          status: SEM_USUARIO,
          angulo: null,
          razao: null,
          desvio_angulo: null,
          queda_razao: null,
          d_cb_pct: null,
          d_nose_pct: null,
          motivos: [],
          status_exibido: exibido
        };
      }

      this._angulos.push(angulo_bruto);
      if (this._angulos.length > this.historico) this._angulos.shift();
      this._razoes.push(razao_bruta);
      if (this._razoes.length > this.historico) this._razoes.shift();

      const angulo = this._angulos.reduce((s, v) => s + v, 0) / this._angulos.length;
      const razao = this._razoes.reduce((s, v) => s + v, 0) / this._razoes.length;

      const desvio_angulo = Math.abs(angulo - this.baseline_angulo);
      const queda_razao = (this.baseline_razao - razao) / this.baseline_razao;

      // Métricas extras opcionais (média móvel de mesmo tamanho)
      let d_cb_pct = null;
      if (extras && extras.cb !== null && extras.cb !== undefined && this.baseline_cb) {
        this._cbs.push(extras.cb);
        if (this._cbs.length > this.historico) this._cbs.shift();
        const cb_smooth = this._cbs.reduce((s, v) => s + v, 0) / this._cbs.length;
        d_cb_pct = ((cb_smooth - this.baseline_cb) / this.baseline_cb) * 100.0;
      }

      let d_nose_pct = null;
      if (
        extras &&
        extras.noseRelB !== null &&
        extras.noseRelB !== undefined &&
        this.baseline_nose !== null
      ) {
        this._noses.push(extras.noseRelB);
        if (this._noses.length > this.historico) this._noses.shift();
        const nose_smooth = this._noses.reduce((s, v) => s + v, 0) / this._noses.length;
        d_nose_pct = (nose_smooth - this.baseline_nose) * 100.0;
      }

      const motivos = [];
      if (desvio_angulo > this.limiar_angulo) motivos.push("Ângulo");
      if (queda_razao > this.limiar_queda) motivos.push("a/b");
      if (this.limiar_cb !== null && d_cb_pct !== null && d_cb_pct > this.limiar_cb) {
        motivos.push("c/b");
      }
      if (this.limiar_dn !== null && d_nose_pct !== null && d_nose_pct > this.limiar_dn) {
        motivos.push("Nariz");
      }

      const ehRuim =
        posturaRuim(desvio_angulo, queda_razao, this.limiar_angulo, this.limiar_queda) ||
        (this.limiar_cb !== null && d_cb_pct !== null && d_cb_pct > this.limiar_cb) ||
        (this.limiar_dn !== null && d_nose_pct !== null && d_nose_pct > this.limiar_dn);

      this.perdidos = 0;
      let status;
      let exibido = null;
      if (ehRuim) {
        this.bons_seguidos = 0;
        this.contador += 1;
        this.medidos += 1;
        status = this._decisaoRuim();
      } else {
        this.contador = Math.max(0, this.contador - 1);
        if (this.contador === 0) this.medidos = 0;
        status = CORRETA;
        if (this.em_alerta) {
          this.bons_seguidos += 1;
          if (this.bons_seguidos >= this.quadros_para_sair) {
            this._zerarContador();
          } else {
            exibido = ALERTA;
          }
        }
      }

      return {
        status,
        angulo,
        razao,
        desvio_angulo,
        queda_razao,
        d_cb_pct,
        d_nose_pct,
        motivos,
        status_exibido: exibido || status
      };
    }
  }

  const PosturaLogica = Object.freeze({
    CORRETA,
    ATENCAO,
    ALERTA,
    SEM_USUARIO,
    MINIMO_AMOSTRAS_CALIBRACAO,
    PONTOS,
    NOME_PONTO,
    calcularAnguloVertical,
    calcularRazaoPescoco,
    calcularRazaoCb,
    calcularNarizRelB,
    metricas,
    posturaRuim,
    calcularBaseline,
    pontosVisiveis,
    descreverFalta
  });

  return { PosturaLogica, AvaliadorPostura };
});
