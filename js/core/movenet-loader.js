/**
 * Carregamento sob demanda do TensorFlow.js + MoveNet SinglePose Lightning.
 * Só baixa scripts externos quando o usuário ativa explicitamente um modo Online,
 * preservando o funcionamento 100% offline nas demais abas.
 */
(function (root) {
  "use strict";
  root.DIHMO = root.DIHMO || {};

  const TFJS_URL = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
  const POSE_URL =
    "https://cdn.jsdelivr.net/npm/@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.min.js";

  let scriptsLoadedPromise = null;
  let videoDetectorPromise = null;
  let photoDetectorPromise = null;

  function loadExternalScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Falha ao carregar " + src + " (sem internet?)"));
      document.head.appendChild(s);
    });
  }

  async function ensureMoveNetReady(onProgress) {
    if (scriptsLoadedPromise) return scriptsLoadedPromise;
    scriptsLoadedPromise = (async () => {
      try {
        if (onProgress) onProgress("Carregando TensorFlow.js...");
        await loadExternalScript(TFJS_URL);
        if (onProgress) onProgress("Carregando MoveNet Lightning...");
        await loadExternalScript(POSE_URL);
        await root.tf.ready();
      } catch (err) {
        scriptsLoadedPromise = null;
        throw err;
      }
    })();
    return scriptsLoadedPromise;
  }

  /** Detector para vídeo contínuo (webcam em tempo real). */
  async function getMoveNetDetector(onProgress) {
    if (videoDetectorPromise) return videoDetectorPromise;
    videoDetectorPromise = (async () => {
      try {
        await ensureMoveNetReady(onProgress);
        return await root.poseDetection.createDetector(
          root.poseDetection.SupportedModels.MoveNet,
          { modelType: root.poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING }
        );
      } catch (err) {
        videoDetectorPromise = null;
        throw err;
      }
    })();
    return videoDetectorPromise;
  }

  /**
   * Detector para fotos estáticas (Simulador por Foto):
   * `enableSmoothing: false` evita misturar coordenadas entre FOTO 1 e FOTO 2.
   */
  async function getPhotoMoveNetDetector(onProgress) {
    if (photoDetectorPromise) return photoDetectorPromise;
    photoDetectorPromise = (async () => {
      try {
        await ensureMoveNetReady(onProgress);
        return await root.poseDetection.createDetector(
          root.poseDetection.SupportedModels.MoveNet,
          {
            modelType: root.poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
            enableSmoothing: false
          }
        );
      } catch (err) {
        photoDetectorPromise = null;
        throw err;
      }
    })();
    return photoDetectorPromise;
  }

  root.DIHMO.MoveNetLoader = Object.freeze({
    getMoveNetDetector,
    getPhotoMoveNetDetector
  });
})(typeof window !== "undefined" ? window : globalThis);
