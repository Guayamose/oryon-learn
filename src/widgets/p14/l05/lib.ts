/*
  Datos del interactivo de p14-l05.
  LAB: las 35 configuraciones del laboratorio local de la lección (MLP sobre una fuente de Zipf, 3 semillas por
  configuración, pérdida de evaluación en nats), copiadas de su base de datos (versión isoflop-zipf-v2).
  CHINCHILLA: perfiles sin ruido generados con la superficie L(N, D) = E + A/N^α + B/D^β reajustada por
  Besiroglu et al. (2024, tabla 1) a los datos reconstruidos de Hoffmann et al. (2022), con D = C/(6N) y siete
  tamaños N_opt·e^z, z de -1.2 a 1.2, alrededor del óptimo exacto de esa superficie.
*/

export interface ProfilePoint { n: number; loss: number; seeds: number[] }
export interface Profile { budget: number; points: ProfilePoint[] }
export interface Dataset {
  profiles: Profile[];
  budgetLabels: string[];
  profileCaption: string;
  lossLabel: string;
  lawStep: number;
  note: string;
}

// [presupuesto, [[N, pérdida semilla 1, semilla 2, semilla 3], ...]]
const LAB_RAW: [number, number[][]][] = [
  [5e10, [
    [2705, 2.48461, 2.48272, 2.48767],
    [4080, 2.46882, 2.46924, 2.46797],
    [6180, 2.4588, 2.46023, 2.45975],
    [9060, 2.45426, 2.45971, 2.45708],
    [13617, 2.46141, 2.46065, 2.46011],
    [20192, 2.46465, 2.46661, 2.46929],
    [30432, 2.48127, 2.47803, 2.483],
  ]],
  [1e11, [
    [3945, 2.45666, 2.45846, 2.45389],
    [5856, 2.44681, 2.44713, 2.4463],
    [8672, 2.43713, 2.43701, 2.44033],
    [12912, 2.43736, 2.43751, 2.43432],
    [19337, 2.43736, 2.43892, 2.43917],
    [28697, 2.44672, 2.44741, 2.44755],
    [42720, 2.45564, 2.46085, 2.45327],
  ]],
  [2e11, [
    [5540, 2.4332, 2.43439, 2.4357],
    [8292, 2.42337, 2.42355, 2.42516],
    [12225, 2.41632, 2.41779, 2.41788],
    [18225, 2.41817, 2.41341, 2.41942],
    [27345, 2.42012, 2.41873, 2.41855],
    [40665, 2.42861, 2.42459, 2.42611],
    [60465, 2.43923, 2.43798, 2.43687],
  ]],
  [4e11, [
    [7737, 2.41228, 2.41202, 2.41432],
    [11556, 2.40357, 2.40477, 2.40385],
    [17412, 2.39853, 2.39803, 2.39973],
    [25700, 2.39851, 2.40063, 2.39715],
    [38660, 2.40218, 2.40378, 2.40183],
    [57537, 2.41062, 2.40985, 2.41073],
    [85892, 2.419, 2.42076, 2.41891],
  ]],
  [8e11, [
    [10905, 2.39348, 2.39326, 2.39224],
    [16356, 2.38698, 2.38612, 2.38573],
    [24420, 2.38396, 2.38227, 2.38282],
    [36705, 2.38625, 2.38337, 2.38486],
    [54681, 2.38809, 2.38639, 2.38822],
    [81252, 2.394, 2.3961, 2.39755],
    [121257, 2.40343, 2.40457, 2.40258],
  ]],
];

const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

export const LAB: Dataset = {
  profiles: LAB_RAW.map(([budget, rows]) => ({
    budget,
    points: rows.map(([n, ...seeds]) => ({ n, loss: mean(seeds), seeds })),
  })),
  budgetLabels: ['5e10', '1e11', '2e11', '4e11', '8e11'],
  profileCaption: 'Perfil medido con C =',
  lossLabel: 'Pérdida (nats)',
  lawStep: 0.25,
  note: 'Laboratorio: cada punto azul es la media de tres entrenamientos independientes; los grises son las semillas. La pérdida mínima alcanzable de la fuente es 2.2497 nats.',
};

// Superficie de Besiroglu et al. (2024): E, A, B, α, β
const E = 1.8172, A = 482.01, B = 2085.43, AL = 0.3478, BE = 0.3658;
const G = ((AL * A) / (BE * B)) ** (1 / (AL + BE));
const Z = [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2];
const CH_BUDGETS = [6e18, 3e19, 1e20, 6e20, 3e21];

export const CHINCHILLA: Dataset = {
  profiles: CH_BUDGETS.map((budget) => {
    const nOpt = G * (budget / 6) ** (BE / (AL + BE));
    return {
      budget,
      points: Z.map((z) => {
        const n = nOpt * Math.exp(z);
        const d = budget / (6 * n);
        return { n, loss: E + A / n ** AL + B / d ** BE, seeds: [] };
      }),
    };
  }),
  budgetLabels: ['6e18', '3e19', '1e20', '6e20', '3e21'],
  profileCaption: 'Perfil del modelo con C =',
  lossLabel: 'Pérdida (modelo)',
  lawStep: 0.5,
  note: 'Escala Chinchilla: perfiles sin ruido de la superficie ajustada por Besiroglu et al. (2024) en el rango de presupuestos del enfoque 2 de Hoffmann et al.; su exponente exacto es β/(α+β) = 0.513. No son las pérdidas medidas del artículo.',
};
