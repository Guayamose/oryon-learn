export type BlockId = 'b0' | 'b1' | 'b2' | 'b3' | 'b4' | 'b5' | 'b6' | 'b7' | 'bp';

export interface Block {
  id: BlockId;
  numeral: string;
  title: string;
  titleEn: string;
  tagline: string;
  /** token CSS con el color de identidad del bloque */
  color: string;
}

export const BLOCKS: Block[] = [
  {
    id: 'b0',
    numeral: '0',
    title: 'Herramientas',
    titleEn: 'Tools',
    tagline: 'El entorno de trabajo del especialista: Python científico, NumPy, PyTorch y tu GPU.',
    color: 'var(--block-b0)',
  },
  {
    id: 'b1',
    numeral: 'I',
    title: 'Fundamentos matemáticos y computacionales',
    titleEn: 'Mathematical and computational foundations',
    tagline: 'La base para comprender los algoritmos desde sus principios, no solamente utilizar bibliotecas.',
    color: 'var(--block-b1)',
  },
  {
    id: 'b2',
    numeral: 'II',
    title: 'Inteligencia artificial y Machine Learning clásico',
    titleEn: 'Classical AI and machine learning',
    tagline: 'Sistemas inteligentes, algoritmos de aprendizaje y sus fundamentos teóricos.',
    color: 'var(--block-b2)',
  },
  {
    id: 'b3',
    numeral: 'III',
    title: 'Redes neuronales y Deep Learning',
    titleEn: 'Neural networks and deep learning',
    tagline: 'La construcción matemática de las redes neuronales modernas.',
    color: 'var(--block-b3)',
  },
  {
    id: 'b4',
    numeral: 'IV',
    title: 'Modelos de IA modernos y sistemas avanzados',
    titleEn: 'Modern AI models and advanced systems',
    tagline: 'De redes individuales a grandes modelos y sistemas que funcionan a escala.',
    color: 'var(--block-b4)',
  },
  {
    id: 'b5',
    numeral: 'V',
    title: 'Matemáticas avanzadas, investigación cuantitativa y causalidad',
    titleEn: 'Advanced mathematics, quantitative research and causality',
    tagline: 'Procesos estocásticos, econometría, finanzas cuantitativas y simulación.',
    color: 'var(--block-b5)',
  },
  {
    id: 'b6',
    numeral: 'VI',
    title: 'Fiabilidad, interpretación y seguridad',
    titleEn: 'Reliability, interpretability and safety',
    tagline: 'Saber cuándo un modelo es fiable, por qué falla y cuáles son sus límites.',
    color: 'var(--block-b6)',
  },
  {
    id: 'b7',
    numeral: 'VII',
    title: 'Investigación científica',
    titleEn: 'Scientific research',
    tagline: 'Las capacidades que convierten el conocimiento técnico en investigación.',
    color: 'var(--block-b7)',
  },
  {
    id: 'bp',
    numeral: 'P',
    title: 'Proyectos integradores',
    titleEn: 'Capstone projects',
    tagline: 'Construir de verdad: tu propio GPT, AlphaZero, robots que imitan, motores quant.',
    color: 'var(--block-bp)',
  },
];

export const BLOCK_BY_ID: Record<BlockId, Block> = Object.fromEntries(BLOCKS.map((b) => [b.id, b])) as Record<
  BlockId,
  Block
>;

export const LEVEL_LABEL: Record<string, string> = {
  repaso: 'Repaso',
  core: 'Núcleo',
  avanzado: 'Avanzado',
  investigacion: 'Investigación',
};
