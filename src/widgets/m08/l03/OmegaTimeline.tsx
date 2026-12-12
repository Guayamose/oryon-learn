import { useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, ControlGroup, num } from '@/widgets/kit';

/*
  Interactivo 4 de m08-l03: la historia del exponente ω.
  Pregunta: ¿cómo ha bajado la mejor cota conocida de ω y por qué ninguno de los algoritmos recientes se usa?
  Línea temporal de las cotas superiores de ω (de Strassen al preprint más reciente). Cada hito tiene su idea técnica y
  una nota sobre las constantes. Dos vistas: la completa (de 3 a 2.3) y el zoom de las últimas décadas, donde las
  mejoras ocurren en la cuarta cifra decimal. Un deslizador de n muestra qué factor n^(3-ω) representa la cota
  frente al método clásico, y el aviso de que las constantes lo hacen irrelevante en la práctica.
*/

interface Hito {
  year: number;
  who: string;
  omega: number;
  shown: string;
  idea: string;
  constants: string;
  practical: 'sí' | 'no';
}

const HITOS: Hito[] = [
  { year: 1969, who: 'Strassen', omega: Math.log2(7), shown: '2.8074', idea: 'Siete productos en lugar de ocho para bloques $2 \\times 2$ y recursión: $\\omega \\le \\log_2 7$.', constants: 'Constante pequeña. Con un umbral de corte compensa a partir de cientos de filas y es el único de la lista que se ha usado en bibliotecas reales.', practical: 'sí' },
  { year: 1978, who: 'Pan', omega: 2.795, shown: '2.795', idea: 'Agregación trilineal: un algoritmo para matrices de $70 \\times 70$ con 143 640 productos, de donde $\\log_{70} 143640 \\approx 2.795$.', constants: 'El tamaño base de 70 hace que el punto de cruce con Strassen sea enorme.', practical: 'no' },
  { year: 1979, who: 'Bini, Capovani, Lotti, Romani', omega: 2.7799, shown: '2.7799', idea: 'Algoritmos aproximados: el producto sale con un término de error $\\varepsilon$ que se elimina al final. Introduce el rango de borde.', constants: 'Exige precisión numérica creciente con la profundidad.', practical: 'no' },
  { year: 1981, who: 'Schönhage', omega: 2.522, shown: '2.522', idea: 'Desigualdad de suma asintótica: sumas directas de productos rectangulares pequeños acotan $\\omega$. Cambia el objeto de estudio a tensores.', constants: 'Galáctico: la ganancia aparece para tamaños fuera de cualquier uso.', practical: 'no' },
  { year: 1981.5, who: 'Coppersmith y Winograd', omega: 2.496, shown: '2.496', idea: 'Demuestran que de cualquier algoritmo se puede obtener otro mejor: $\\omega$ es un límite que ningún algoritmo concreto alcanza. Con esa construcción bajan la cota de Schönhage.', constants: 'Galáctico.', practical: 'no' },
  { year: 1986, who: 'Strassen', omega: 2.479, shown: '2.479', idea: 'Método láser: de una potencia del tensor se anulan («proyección») los términos no deseados y queda una suma directa de productos pequeños a los que se aplica la desigualdad de suma asintótica.', constants: 'Galáctico.', practical: 'no' },
  { year: 1990, who: 'Coppersmith y Winograd', omega: 2.375477, shown: '2.3755', idea: 'Método láser aplicado a un tensor nuevo, con conjuntos sin progresiones aritméticas de tres términos (Salem y Spencer, Behrend) para separar los bloques. Se mantuvo como récord unos veinte años.', constants: 'Constante oculta astronómica: no se conoce ninguna implementación práctica.', practical: 'no' },
  { year: 2010, who: 'Stothers', omega: 2.3737, shown: '2.3737', idea: 'Analiza la cuarta potencia del tensor de Coppersmith y Winograd.', constants: 'Galáctico.', practical: 'no' },
  { year: 2012, who: 'Vassilevska Williams', omega: 2.3729, shown: '2.3729', idea: 'Sistematiza el análisis con un programa de optimización y llega hasta la octava potencia.', constants: 'Galáctico.', practical: 'no' },
  { year: 2014, who: 'Le Gall', omega: 2.3728639, shown: '2.3728639', idea: 'Potencias hasta la 32 del tensor, con una mejor técnica de resolución del problema de optimización asociado.', constants: 'Galáctico.', practical: 'no' },
  { year: 2021, who: 'Alman y Vassilevska Williams', omega: 2.3728596, shown: '2.3728596', idea: 'Refina el método láser eliminando una pérdida en el análisis («hash» menos derrochador).', constants: 'Galáctico.', practical: 'no' },
  { year: 2022.8, who: 'Duan, Wu y Zhou', omega: 2.371866, shown: '2.371866', idea: 'Hashing asimétrico: los bloques del tensor se tratan con tamaños distintos y se aprovecha la asimetría. Mejora de unas $10^{-3}$, mucho mayor que las de la década anterior (FOCS 2023).', constants: 'Galáctico.', practical: 'no' },
  { year: 2023.5, who: 'Vassilevska Williams, Xu, Xu y Zhou', omega: 2.371552, shown: '2.371552', idea: 'Reanálisis con más libertad en la asimetría y sus dependencias, «de alfa a omega» (SODA 2024).', constants: 'Galáctico.', practical: 'no' },
  { year: 2024.3, who: 'Alman, Duan, Vassilevska Williams, Xu, Xu y Zhou', omega: 2.371339, shown: '2.371339', idea: 'Más asimetría todavía en el método láser (SODA 2025).', constants: 'Galáctico.', practical: 'no' },
  { year: 2026.6, who: 'Dupont y otros (preprint, sin revisión por pares)', omega: 2.371177, shown: '2.371177', idea: 'Reformula el problema de optimización del análisis de la «pérdida de combinación» para resolverlo en un marco más amplio, con un algoritmo de optimización nuevo refinado con AlphaEvolve.', constants: 'Galáctico. Resultado reciente: pendiente de verificación independiente.', practical: 'no' },
  { year: 2026.76, who: 'Zadeh (preprint, sin revisión por pares)', omega: 2.37115924, shown: '2.37115924', idea: 'Propone una cota más ajustada mediante optimización estructurada dentro del marco de pérdida de combinación.', constants: 'Resultado reciente, pendiente de revisión por pares y verificación independiente.', practical: 'no' },
];

type View = 'full' | 'zoom';

const r2 = (v: number) => Math.round(v * 100) / 100;

const EN_IDEAS = [
  'Seven products instead of eight for $2 \\times 2$ blocks, recursively: $\\omega \\le \\log_2 7$.',
  'Trilinear aggregation: an algorithm for $70 \\times 70$ matrices using 143,640 products, giving $\\log_{70} 143640 \\approx 2.795$.',
  'Approximate algorithms: the product has an error term $\\varepsilon$ that is eliminated at the end. Introduces border rank.',
  'Asymptotic sum inequality: direct sums of small rectangular products bound $\\omega$. The focus shifts to tensors.',
  'They show that any algorithm can yield a better one: $\\omega$ is a limit no particular algorithm attains. Their construction improves Schönhage’s bound.',
  'Laser method: unwanted terms of a tensor power are zeroed out (“projection”), leaving a direct sum of small products to which the asymptotic sum inequality applies.',
  'Laser method applied to a new tensor, with sets free of three-term arithmetic progressions (Salem and Spencer, Behrend) to separate blocks. It remained the record for about twenty years.',
  'Analyzes the fourth power of the Coppersmith–Winograd tensor.',
  'Systematizes the analysis using an optimization program and reaches the eighth power.',
  'Powers up to the 32nd of the tensor, with a better technique for solving the associated optimization problem.',
  'Refines the laser method by removing a loss in the analysis (less wasteful hashing).',
  'Asymmetric hashing: tensor blocks are treated with different sizes to exploit asymmetry. An improvement of about $10^{-3}$, much larger than those of the preceding decade (FOCS 2023).',
  'Reanalysis with more freedom in asymmetry and its dependencies, “from alpha to omega” (SODA 2024).',
  'Still more asymmetry in the laser method (SODA 2025).',
  'Reformulates the optimization problem for analyzing “combination loss” in a broader framework, with a new optimization algorithm refined using AlphaEvolve.',
  'Proposes a tighter bound using structured optimization within the combination-loss framework.',
];
const EN_CONSTANTS = [
  'Small constant. With a cutoff it pays off from hundreds of rows and is the only one listed that has been used in real libraries.',
  'The base size of 70 makes the crossover with Strassen enormous.',
  'Requires increasing numerical precision with depth.',
  'Galactic: gains appear only at sizes beyond any practical use.',
  'Galactic.', 'Galactic.',
  'Astronomical hidden constant: no practical implementation is known.',
  'Galactic.', 'Galactic.', 'Galactic.', 'Galactic.', 'Galactic.', 'Galactic.', 'Galactic.',
  'Galactic. Recent result: awaiting independent verification.',
  'Recent result, awaiting peer review and independent verification.',
];

export default function OmegaTimeline({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [i, setI] = useState(6);
  const [view, setView] = useState<View>('full');
  const [logn, setLogn] = useState(4);

  const h = HITOS[i];
  const W = 380;
  const Ht = 256;
  const m = { l: 44, r: 14, t: 14, b: 42 };
  const x0 = view === 'full' ? 1965 : 2009;
  const x1 = view === 'full' ? 2030 : 2027.5;
  const y0 = view === 'full' ? 2.3 : 2.3708;
  const y1 = view === 'full' ? 2.85 : 2.3746;
  const sx = (x: number) => r2(m.l + ((x - x0) / (x1 - x0)) * (W - m.l - m.r));
  const sy = (y: number) => r2(Ht - m.b - ((y - y0) / (y1 - y0)) * (Ht - m.t - m.b));
  const visible = HITOS.map((p, k) => ({ p, k })).filter(({ p }) => p.year >= x0 - 0.1);

  // curva escalonada del récord, con un punto previo a la ventana
  const first = view === 'full' ? 0 : HITOS.findIndex((p) => p.year >= 2009) - 1;
  const stepPts: string[] = [];
  for (let k = Math.max(0, first); k < HITOS.length; k++) {
    const p = HITOS[k];
    const xx = Math.max(x0, p.year);
    if (k === Math.max(0, first)) stepPts.push(`M ${sx(xx)} ${sy(Math.min(y1, Math.max(y0, p.omega)))}`);
    else stepPts.push(`H ${sx(xx)} V ${sy(Math.max(y0, p.omega))}`);
  }
  stepPts.push(`H ${sx(x1)}`);

  const yTicks = view === 'full' ? [2.3, 2.4, 2.5, 2.6, 2.7, 2.8] : [2.371, 2.372, 2.373, 2.374];
  const xTicks = view === 'full' ? [1970, 1980, 1990, 2000, 2010, 2020, 2030] : [2010, 2015, 2020, 2025];

  const n = Math.pow(10, logn);
  const gain = Math.pow(n, 3 - h.omega);
  const exps = logn * (3 - h.omega);

  return (
    <Widget
      layout="side"
      onReset={() => {
        setI(6);
        setView('full');
        setLogn(4);
      }}
      hint={en ? "Select a milestone or use the slider. Switch to the zoomed view to see recent improvements between the third and sixth decimal places." : "Pulsa un hito o usa el deslizador. Cambia a la vista ampliada para ver que las mejoras recientes viven entre la tercera y la sexta cifra decimal."}
      controls={
        <>
          <ControlGroup title={en ? "Milestone" : "Hito"}>
            <Slider label={en ? "Milestone" : "Hito"} value={i} min={0} max={HITOS.length - 1} step={1} onChange={setI} format={(v) => `${Math.floor(HITOS[v].year)}`} />
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <Button onClick={() => setI(Math.max(0, i - 1))}>{en ? 'Previous' : 'Anterior'}</Button>
              <Button onClick={() => setI(Math.min(HITOS.length - 1, i + 1))}>{en ? 'Next' : 'Siguiente'}</Button>
            </div>
            <Segmented options={[{ value: 'full', label: en ? 'Full history' : 'Historia completa' }, { value: 'zoom', label: en ? 'Since 2010' : 'Desde 2010' }]} value={view} onChange={setView} />
          </ControlGroup>
          <ControlGroup title={en ? "What the bound buys" : "Qué compra la cota"}>
            <Slider label={en ? "Size $n = 10^k$" : "Tamaño $n = 10^k$"} value={logn} min={2} max={8} step={1} onChange={setLogn} format={(v) => String(Math.pow(10, v)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Upper bound on $\\omega$" : "Cota superior de $\\omega$"} value={h.shown} emphasis />
          <Readout label={en ? "Year" : "Año"} value={String(Math.floor(h.year))} />
          <Readout label={en ? "Power ratio $n^{3-a}$ using displayed bound $a$" : "Cociente de potencias $n^{3-a}$ con la cota mostrada $a$"} value={gain < 1e4 ? num(gain, 1) : `10^{${num(exps, 1)}}`} tex={gain >= 1e4} />
          <Callout tone={h.practical === 'sí' ? 'good' : 'warn'}>
            <RichText text={h.practical === 'sí' ? (en ? 'This ratio ignores constants and hardware; it is not a prediction of runtime.' : 'Este cociente ignora constantes y hardware; no predice el tiempo de ejecución.') : (en ? 'This ratio ignores constants and hardware; it is not a prediction of runtime.' : 'Este cociente ignora constantes y hardware; no predice el tiempo de ejecución.')} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <svg viewBox={`0 0 ${W} ${Ht}`} width="100%" role="img" aria-label={en ? "Best known upper bound on omega over time" : "Mejor cota superior conocida de omega a lo largo del tiempo"} style={{ display: 'block' }}>
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={W - m.r} y1={sy(t)} y2={sy(t)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={m.l - 5} y={sy(t) + 3.5} textAnchor="end" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-mono)">
                {t.toFixed(view === 'full' ? 1 : 3)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={sx(t)} y={Ht - m.b + 15} textAnchor="middle" fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-mono)">
              {t}
            </text>
          ))}
          <path d={stepPts.join(' ')} fill="none" stroke="var(--ink-3)" strokeWidth={1.6} />
          {visible.map(({ p, k }) => {
            const yy = Math.min(y1, Math.max(y0, p.omega));
            const sel = k === i;
            return (
              <g key={k} onClick={() => setI(k)} style={{ cursor: 'pointer' }} role="button" aria-label={`${p.year}: ${en ? p.who.replaceAll(' y ', ' and ').replace('(preprint, sin revisión por pares)', '(preprint, not peer reviewed)') : p.who}`}>
                <circle cx={sx(p.year)} cy={sy(yy)} r={13} fill="transparent" />
                <circle cx={sx(p.year)} cy={sy(yy)} r={sel ? 7 : view === 'full' ? 3.6 : 4.5} fill={p.practical === 'sí' ? 'var(--viz-3)' : 'var(--viz-1)'} stroke={sel ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={sel ? 2.2 : 1.5} />
              </g>
            );
          })}
          <text x={m.l} y={10} fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {en ? 'best known upper bound on ω (lower bound is 2)' : 'mejor cota de ω conocida (el límite inferior es 2)'}
          </text>
          <circle cx={m.l + 4} cy={Ht - 7} r={3.6} fill="var(--viz-1)" />
          <text x={m.l + 11} y={Ht - 3.5} fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {en ? 'not used in practice' : 'no se usa en la práctica'}
          </text>
          <circle cx={W - 118} cy={Ht - 7} r={3.6} fill="var(--viz-3)" />
          <text x={W - 111} y={Ht - 3.5} fontSize={11} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {en ? 'used in practice' : 'se usa en la práctica'}
          </text>
        </svg>
        <div style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)', padding: '0.6rem 0.8rem', background: 'var(--surface-2)', marginTop: '0.4rem' }}>
          <div style={{ fontWeight: 650, fontSize: '0.88rem', color: 'var(--ink)' }}>
            {Math.floor(h.year)} · {en ? h.who.replaceAll(' y ', ' and ').replace('(preprint, sin revisión por pares)', '(preprint, not peer reviewed)') : h.who}
          </div>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.84rem', color: 'var(--ink-2)' }}>
            <RichText text={en ? EN_IDEAS[i] : h.idea} />
          </p>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.84rem', color: 'var(--ink-2)' }}>
            <b>{en ? 'Constants. ' : 'Constantes. '}</b>
            <RichText text={en ? EN_CONSTANTS[i] : h.constants} />
          </p>
        </div>
      </div>
    </Widget>
  );
}
