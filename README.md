# SITE-TCC-3EIM — DIHMO

Site interativo da apresentação de TCC (**DIHMO — Sistema de Monitoramento de Home Office**, Técnico em Eletrônica · 3º EIM · ETEC Takashi Morita), refatorado em arquitetura modular de pastas e baseado fielmente no código de `TCC-3EIM-ETECTM` (`coleta/VERSAO`: `a09a588`).

## Estrutura de pastas

```text
SITE-TCC-3EIM/
├── index.html                           # Página principal (6 abas + tema claro/escuro)
├── css/
│   ├── tokens.css                       # Paleta HSL (claro/escuro), tipografia e espaçamentos
│   ├── base.css                         # Layout global, topbar, grids e rodapé
│   ├── components.css                   # Cards, tabelas, botões, badges, callouts e barras
│   └── views.css                        # Estilos específicos por aba (slides, foto, tempo real, K/N/M/S)
├── data/
│   ├── pessoa_etapa_23e27.csv           # Dados originais da coleta (242 registros)
│   ├── participantes_normalizado_23e27.csv # Metadados e baselines (n = 35)
│   └── dados-coleta.js                  # Dataset estruturado + 4 conjuntos oficiais de limiares
├── imgs/                                # Pasta para slides pré-carregados (PNG/JPG/WebP/SVG)
├── js/
│   ├── core/
│   │   ├── postura-config.js            # Port fiel de sensor-postura/postura_config.py
│   │   ├── postura-logica.js            # Port fiel de sensor-postura/postura_logica.py
│   │   ├── format.js                    # Formatação PT-BR e persistência de tema
│   │   └── movenet-loader.js            # Carregamento sob demanda do TF.js + MoveNet Lightning
│   ├── modules/
│   │   ├── slides.js                    # Aba 1: Slides por seção (Apresentação, Monografia, Hardware, Software)
│   │   ├── analise.js                   # Aba 2: Inspeção por participante (n=35) e tabela filtrável
│   │   ├── simulador-limiares.js        # Aba 3: Simulador de limiares sobre os dados reais
│   │   ├── simulador-foto.js            # Aba 4: Simulador por Foto (Offline manual + Online MoveNet)
│   │   ├── realtime.js                  # Aba 5: Tempo Real (Online) com aba superior dos limiares e comparação ao vivo
│   │   └── simulador-contador.js        # Aba 6: Simulador 2 (Máquina de estados K, N, M e S)
│   └── app.js                           # Inicialização e navegação entre abas
└── tests/
    └── test_postura_logica.js           # Port de sensor-postura/test_postura_logica.py (Node.js)
```

## Funcionalidades principais

- **Modo Tempo Real (Online) com aba superior de limiares:** permite alternar no topo entre **Inicial (Pi · 12°/12%)**, **Dia 1 (23/11 · n=20)**, **Dia 2 (27/11 · n=15)** e **Juntas (23+27/11 · n=35)**, avaliando todos os 4 conjuntos em paralelo sobre a mesma câmera e baseline para comparar o nível de detecção ao vivo.
- **Port fiel validado:** `js/core/postura-logica.js` implementa exatamente `postura_logica.py` (`K = 60`, `N = 5`, `M = 31`, `S = 12`, média móvel de 5) e é testado contra `tests/test_postura_logica.js` (incluindo `ReferenciaAntiga`).
- **Offline-first:** funciona sem internet (inclusive abrindo `index.html` diretamente no navegador) nas abas de Apresentação, Modo Análise, Simulador de Limiares, Simulador por Foto (manual) e Simulador 2. TensorFlow.js/MoveNet só é baixado sob demanda nos modos Online.

## Como rodar localmente e validar testes

```bash
# Validar o port de postura_logica.py
node tests/test_postura_logica.js

# Servir localmente (recomendado para usar a webcam no modo Tempo Real)
python3 -m http.server 8000
```