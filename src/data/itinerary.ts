/**
 * Itinerario recomendado: el temario en etapas, en un orden de estudio válido.
 * Los proyectos no se listan aquí: se intercalan solos justo después del último módulo que necesitan
 * (src/lib/itinerary.ts). Los que solo son posibles al final forman la última etapa.
 */
export interface Stage {
  id: string;
  title: string;
  titleEn: string;
  tagline: string;
  taglineEn: string;
  modules: string[];
}

export const STAGES: Stage[] = [
  {
    id: 'fundamentos',
    title: 'Fundamentos',
    tagline: 'El entorno de trabajo y las matemáticas que lo sostienen todo: lógica, álgebra lineal, cálculo y probabilidad.',
    titleEn: 'Foundations',
    taglineEn: 'The working environment and the mathematics behind everything: logic, linear algebra, calculus, and probability.',
    modules: ['m00', 'm01', 'm02', 'm03', 'm04'],
  },
  {
    id: 'matematicas',
    title: 'Matemáticas para aprender',
    tagline: 'Estadística, optimización, información, algoritmos y métodos numéricos: el lenguaje con el que se razona sobre el aprendizaje.',
    titleEn: 'Mathematics for learning',
    taglineEn: 'Statistics, optimization, information, algorithms, and numerical methods: the language for reasoning about learning.',
    modules: ['m05', 'm06', 'm07', 'm08', 'm09', 'm10'],
  },
  {
    id: 'ml',
    title: 'Machine Learning',
    tagline: 'Aprender de datos con garantías: modelos supervisados y no supervisados, teoría del aprendizaje y modelos probabilísticos.',
    titleEn: 'Machine learning',
    taglineEn: 'Learning from data with sound foundations: supervised and unsupervised models, learning theory, and probabilistic models.',
    modules: ['m11', 'm12', 'm13', 'm14'],
  },
  {
    id: 'dl',
    title: 'Deep Learning',
    tagline: 'Redes neuronales, visión, secuencias y Transformers, cómo se entrenan a escala y cómo se investiga con ellas.',
    titleEn: 'Deep learning',
    taglineEn: 'Neural networks, vision, sequences, and transformers: how to train them at scale and conduct research with them.',
    modules: ['m15', 'm16', 'm17', 'm18', 'm21', 'm31'],
  },
  {
    id: 'cuant',
    title: 'Procesos estocásticos, cuant y causalidad',
    tagline: 'Series temporales, econometría e inferencia causal, finanzas cuantitativas y simulación científica.',
    titleEn: 'Stochastic processes, quantitative finance, and causality',
    taglineEn: 'Time series, econometrics and causal inference, quantitative finance, and scientific simulation.',
    modules: ['m26', 'm27', 'm28', 'm29'],
  },
  {
    id: 'sistemas',
    title: 'Grandes modelos, agentes y refuerzo',
    tagline: 'Modelos generativos, LLMs, aprendizaje por refuerzo, agentes y sistemas multimodales, y cómo hacerlos fiables.',
    titleEn: 'Large models, agents, and reinforcement learning',
    taglineEn: 'Generative models, LLMs, reinforcement learning, agents, and multimodal systems, and how to make them reliable.',
    modules: ['m19', 'm20', 'm25', 'm22', 'm23', 'm24', 'm30'],
  },
];

/** Etapa final: proyectos que solo son posibles con todo el temario o con otros proyectos. */
export const FINAL_STAGE = {
  id: 'proyectos',
  title: 'Construir de principio a fin',
  tagline: 'Proyectos que integran todo lo anterior: tu propio GPT, AlphaZero, un robot que aprende y la réplica de un paper.',
  titleEn: 'Build from start to finish',
  taglineEn: 'Projects that bring everything together: your own GPT, AlphaZero, a learning robot, and a paper replication.',
};

/** Nombres cortos para el mapa, donde cada módulo ocupa una línea. El título completo sigue en su ficha. */
export const SHORT_TITLES: Record<string, string> = {
  m00: 'Herramientas',
  m01: 'Lógica y discretas',
  m02: 'Álgebra lineal',
  m03: 'Cálculo y análisis',
  m04: 'Probabilidad',
  m05: 'Estadística',
  m06: 'Optimización',
  m07: 'Teoría de la información',
  m08: 'Algoritmos',
  m09: 'Métodos numéricos',
  m10: 'IA clásica',
  m11: 'ML supervisado',
  m12: 'ML no supervisado',
  m13: 'Teoría del aprendizaje',
  m14: 'Modelos bayesianos',
  m15: 'Redes neuronales',
  m16: 'Visión por computador',
  m17: 'Secuencias y RNN',
  m18: 'Transformers',
  m19: 'Modelos generativos',
  m20: 'Modelos de lenguaje',
  m21: 'Entrenamiento a escala',
  m22: 'Aprendizaje por refuerzo',
  m23: 'Agentes y razonamiento',
  m24: 'Multimodal y robótica',
  m25: 'Graph ML',
  m26: 'Series temporales',
  m27: 'Inferencia causal',
  m28: 'Finanzas cuantitativas',
  m29: 'Simulación científica',
  m30: 'Interpretabilidad',
  m31: 'Investigación',
  p01: 'Backtesting',
  p02: 'Estudio causal',
  p03: 'Volatilidad',
  p04: 'Graph ML aplicado',
  p05: 'Agente con RAG',
  p06: 'Tu propio GPT',
  p07: 'Difusión desde cero',
  p08: 'Post-entrenamiento',
  p09: 'Control con PPO y SAC',
  p10: 'Motor de inferencia',
  p11: 'Interpretar tu GPT',
  p12: 'AlphaZero',
  p13: 'Robot por imitación',
  p14: 'Replicar un paper',
};
