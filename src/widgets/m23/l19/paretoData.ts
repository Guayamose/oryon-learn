// Mediciones FAISS 1.16.0: 500000 Cohere, 16 consultas, CPU compartida.
export const paretoData = [
  {
    "name": "Exacta",
    "bytes": 3072,
    "recall": 1,
    "qps": 0.40240410700071183
  },
  {
    "name": "IVF64,PQ8x4, nprobe=4",
    "bytes": 12.49152,
    "recall": 0.09375,
    "qps": 239.8944464440493
  },
  {
    "name": "IVF64,PQ8x4, nprobe=4, rerank 100",
    "bytes": 3084.49152,
    "recall": 0.30625,
    "qps": 235.09117864217617
  },
  {
    "name": "IVF64,PQ8x4, nprobe=16",
    "bytes": 12.49152,
    "recall": 0.09375,
    "qps": 152.75235883044516
  },
  {
    "name": "IVF64,PQ8x4, nprobe=16, rerank 100",
    "bytes": 3084.49152,
    "recall": 0.30625,
    "qps": 398.9656814602947
  },
  {
    "name": "IVF64,PQ16x4, nprobe=4",
    "bytes": 16.49152,
    "recall": 0.17500000000000002,
    "qps": 896.8609865253139
  },
  {
    "name": "IVF64,PQ16x4, nprobe=4, rerank 100",
    "bytes": 3088.49152,
    "recall": 0.4625,
    "qps": 832.4661810556714
  },
  {
    "name": "IVF64,PQ16x4, nprobe=16",
    "bytes": 16.49152,
    "recall": 0.17500000000000002,
    "qps": 407.84801544783414
  },
  {
    "name": "IVF64,PQ16x4, nprobe=16, rerank 100",
    "bytes": 3088.49152,
    "recall": 0.4625,
    "qps": 496.9329916823249
  },
  {
    "name": "IVF64,PQ32x4, nprobe=4",
    "bytes": 24.49152,
    "recall": 0.30000000000000004,
    "qps": 626.7382192687254
  },
  {
    "name": "IVF64,PQ32x4, nprobe=4, rerank 100",
    "bytes": 3096.49152,
    "recall": 0.59375,
    "qps": 212.58192708103124
  },
  {
    "name": "IVF64,PQ32x4, nprobe=16",
    "bytes": 24.49152,
    "recall": 0.30000000000000004,
    "qps": 214.5974554107996
  },
  {
    "name": "IVF64,PQ32x4, nprobe=16, rerank 100",
    "bytes": 3096.49152,
    "recall": 0.59375,
    "qps": 220.29585733838837
  },
  {
    "name": "PQ8x4",
    "bytes": 4.098304,
    "recall": 0.00625,
    "qps": 15.826387692298454
  },
  {
    "name": "PQ16x4",
    "bytes": 8.098304,
    "recall": 0.11875,
    "qps": 15.686486738728957
  },
  {
    "name": "PQ32x4",
    "bytes": 16.098304,
    "recall": 0.30625,
    "qps": 6.47451440939435
  }
];
