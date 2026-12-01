/**
 * Port fiel de sensor-postura/postura_config.py e metadados do projeto TCC-3EIM-ETECTM.
 * Fonte da verdade para constantes, limiares e tempos do Raspberry Pi 3B.
 */
(function (root, factory) {
  const exported = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  root.DIHMO = root.DIHMO || {};
  root.DIHMO.POSTURA_CFG = exported.POSTURA_CFG;
  root.DIHMO.PROJETO_META = exported.PROJETO_META;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const FRAMES_PARA_ALERTA = 60; // 61º quadro (~15 s a ~4,1 fps no Pi 3B; antes era 15)

  const POSTURA_CFG = Object.freeze({
    // Câmera
    LARGURA: 640,
    ALTURA: 480,

    // Lógica de postura (sensor-postura/postura_config.py)
    LIMIAR_CONFIANCA: 0.4,          // Confiança mínima dos keypoints (> 0.4)
    LIMIAR_DESVIO_ANGULO: 12.0,     // Graus de desvio lateral tolerados em relação à baseline
    LIMIAR_QUEDA_RAZAO: 0.12,       // Queda tolerada na razão a/b (0.12 = 12%)
    DURACAO_CALIBRACAO: 5,          // Segundos coletando amostras da postura correta
    CONTAGEM_CALIBRACAO: 10,        // Segundos para se ajeitar antes de calibrar
    HISTORICO_TAMANHO: 5,           // Tamanho da média móvel
    FRAMES_PARA_ALERTA: FRAMES_PARA_ALERTA, // K = 60 (alerta quando contador > K)

    // Contador com informative missingness (T3)
    PERDAS_TOLERADAS: 5,            // N: perdas seguidas toleradas dentro de sequência ruim
    MINIMO_RUINS_MEDIDOS: Math.ceil((FRAMES_PARA_ALERTA + 1) / 2), // M = 31 (trava)

    // Saída do ALERTA (20/11)
    QUADROS_PARA_SAIR_ALERTA: 12,   // S: quadros corretos seguidos para sair do ALERTA

    // Calibração
    MINIMO_AMOSTRAS_CALIBRACAO: 5,

    // Índices COCO do MoveNet (mesmos de postura_servico.py e coleta_logica.py)
    COCO: Object.freeze({
      NARIZ: 0,
      ORELHA_ESQ: 3,
      ORELHA_DIR: 4,
      OMBRO_ESQ: 5,
      OMBRO_DIR: 6
    })
  });

  const PROJETO_META = Object.freeze({
    nome: "DIHMO",
    titulo: "Sistema de Monitoramento de Home Office",
    escola: "ETEC Takashi Morita",
    curso: "Técnico em Eletrônica · 3º EIM",
    banca: "02/12/2026",
    versaoColeta: "a09a588", // coleta/VERSAO
    hardware: Object.freeze({
      plataforma: "Raspberry Pi 3B (headless)",
      displayPadrao: "LCD 16x2 HD44780 (4 bits GPIO) · suporte OLED 128x64 I2C",
      botoes: "B1 (GPIO17 · menu), B2 (GPIO27 · pomodoro), B3 (GPIO22 · desligar 3s) em 3,3 V",
      pomodoroPadrao: "25/5 (pausa longa 15 min a cada 4 focos)",
      logs: "~/tcc-logs (saúde 5s + eventos + rotação 7 dias)"
    })
  });

  return { POSTURA_CFG, PROJETO_META };
});
