/**
 * Itinerario recomendado: el temario en etapas, en un orden de estudio válido.
 * Los proyectos no se listan aquí: se intercalan solos justo después del último módulo que necesitan
 * (src/lib/itinerary.ts). Los que solo son posibles al final forman la última etapa.
 */
export interface Stage {
  id: string;
  title: string;
  tagline: string;
  modules: string[];
}

export const STAGES: Stage[] = [
  {
    id: 'fundamentos',
    title: 'Fundamentos',
    tagline: 'El entorno de trabajo y las matemáticas que lo sostienen todo: lógica, álgebra lineal, cálculo y probabilidad.',
    modules: ['m00', 'm01', 'm02', 'm03', 'm04'],
  },
  {
    id: 'matematicas',
    title: 'Matemáticas para aprender',
    tagline: 'Estadística, optimización, información, algoritmos y métodos numéricos: el lenguaje con el que se razona sobre el aprendizaje.',
    modules: ['m05', 'm06', 'm07', 'm08', 'm09', 'm10'],
  },
  {
    id: 'ml',
    title: 'Machine Learning',
    tagline: 'Aprender de datos con garantías: modelos supervisados y no supervisados, teoría del aprendizaje y modelos probabilísticos.',
    modules: ['m11', 'm12', 'm13', 'm14'],
  },
  {
    id: 'dl',
    title: 'Deep Learning',
    tagline: 'Redes neuronales, visión, secuencias y Transformers, cómo se entrenan a escala y cómo se investiga con ellas.',
    modules: ['m15', 'm16', 'm17', 'm18', 'm21', 'm31'],
  },
  {
    id: 'cuant',
    title: 'Procesos estocásticos, cuant y causalidad',
    tagline: 'Series temporales, econometría e inferencia causal, finanzas cuantitativas y simulación científica.',
    modules: ['m26', 'm27', 'm28', 'm29'],
  },
  {
    id: 'sistemas',
    title: 'Grandes modelos, agentes y refuerzo',
    tagline: 'Modelos generativos, LLMs, aprendizaje por refuerzo, agentes y sistemas multimodales, y cómo hacerlos fiables.',
    modules: ['m19', 'm20', 'm25', 'm22', 'm23', 'm24', 'm30'],
  },
];

/** Etapa final: proyectos que solo son posibles con todo el temario o con otros proyectos. */
export const FINAL_STAGE = {
  id: 'proyectos',
  title: 'Construir de principio a fin',
  tagline: 'Proyectos que integran todo lo anterior: tu propio GPT, AlphaZero, un robot que aprende y la réplica de un paper.',
};
