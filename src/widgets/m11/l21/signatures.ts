/*
  Datos de la galería de firmas (m11-l21): copia literal de la salida de la celda
  «Firmas: diagramas de fiabilidad y descomposición del Brier» ejecutada en Pyodide (scikit-learn 1.8).
  conf, freq y n son los bins uniformes no vacíos (10 bins); ext es el porcentaje de predicciones fuera de [0.1, 0.9].
*/
export interface Signature {
  name: string;
  conf: number[];
  freq: number[];
  n: number[];
  auc: number;
  ece: number;
  rel: number;
  res: number;
  brier: number;
  ext: number;
}

export const SIGNATURES: Signature[] = [
  {
    name: 'Regresión logística',
    conf: [0.035, 0.146, 0.243, 0.349, 0.45, 0.551, 0.651, 0.753, 0.852, 0.97],
    freq: [0.063, 0.069, 0.124, 0.242, 0.439, 0.485, 0.694, 0.885, 0.921, 0.962],
    n: [1045, 392, 267, 190, 157, 134, 160, 209, 343, 1103],
    auc: 0.938,
    ece: 0.047,
    rel: 0.0039,
    res: 0.1641,
    brier: 0.0897,
    ext: 54,
  },
  {
    name: 'Naive Bayes',
    conf: [0.013, 0.143, 0.247, 0.347, 0.452, 0.544, 0.649, 0.755, 0.856, 0.991],
    freq: [0.084, 0.337, 0.425, 0.622, 0.58, 0.694, 0.639, 0.74, 0.76, 0.965],
    n: [1783, 178, 113, 74, 69, 72, 72, 73, 125, 1441],
    auc: 0.944,
    ece: 0.068,
    rel: 0.0074,
    res: 0.1607,
    brier: 0.0954,
    ext: 81,
  },
  {
    name: 'SVM (reescalado)',
    conf: [0.067, 0.165, 0.263, 0.354, 0.443, 0.548, 0.66, 0.751, 0.837, 0.922],
    freq: [0.059, 0.021, 0.025, 0.048, 0.104, 0.541, 0.907, 0.976, 0.974, 0.958],
    n: [17, 97, 399, 917, 529, 222, 377, 900, 494, 48],
    auc: 0.964,
    ece: 0.234,
    rel: 0.0622,
    res: 0.1933,
    brier: 0.1184,
    ext: 2,
  },
  {
    name: 'Random Forest',
    conf: [0.039, 0.148, 0.247, 0.352, 0.453, 0.561, 0.66, 0.759, 0.868, 0.966],
    freq: [0.028, 0.08, 0.097, 0.316, 0.45, 0.579, 0.794, 0.88, 0.971, 0.971],
    n: [1416, 326, 176, 76, 60, 57, 63, 108, 273, 1445],
    auc: 0.968,
    ece: 0.031,
    rel: 0.0029,
    res: 0.2018,
    brier: 0.0514,
    ext: 70,
  },
  {
    name: 'AdaBoost (stumps)',
    conf: [0.386, 0.442, 0.56, 0.615],
    freq: [0.029, 0.102, 0.919, 0.978],
    n: [278, 1804, 1502, 416],
    auc: 0.96,
    ece: 0.351,
    rel: 0.1231,
    res: 0.1765,
    brier: 0.1934,
    ext: 0,
  },
  {
    name: 'Gradient boosting',
    conf: [0.042, 0.142, 0.245, 0.349, 0.444, 0.548, 0.647, 0.765, 0.856, 0.963],
    freq: [0.034, 0.127, 0.253, 0.299, 0.35, 0.543, 0.651, 0.886, 0.906, 0.968],
    n: [1597, 268, 91, 67, 40, 35, 43, 70, 128, 1661],
    auc: 0.965,
    ece: 0.012,
    rel: 0.0005,
    res: 0.1973,
    brier: 0.0531,
    ext: 81,
  },
];
