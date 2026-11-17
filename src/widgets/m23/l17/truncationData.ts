// Salida de truncation.py: SciFact, 30 consultas y 532 documentos seleccionados.
export const truncationData = {
  "queries": 30,
  "documents": 532,
  "models": {
    "sentence-transformers/static-retrieval-mrl-en-v1": [
      {
        "dim": 32,
        "recall10": 0.7888888888888889
      },
      {
        "dim": 64,
        "recall10": 0.9
      },
      {
        "dim": 128,
        "recall10": 0.8666666666666667
      },
      {
        "dim": 256,
        "recall10": 0.8833333333333333
      },
      {
        "dim": 1024,
        "recall10": 0.9222222222222222
      }
    ],
    "intfloat/multilingual-e5-small": [
      {
        "dim": 32,
        "recall10": 0.48333333333333334
      },
      {
        "dim": 64,
        "recall10": 0.6166666666666667
      },
      {
        "dim": 128,
        "recall10": 0.8333333333333334
      },
      {
        "dim": 256,
        "recall10": 0.9
      },
      {
        "dim": 384,
        "recall10": 0.9333333333333333
      }
    ]
  }
};
