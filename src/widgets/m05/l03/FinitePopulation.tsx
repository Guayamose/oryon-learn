import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  num,
  pct,
  sig,
  rng,
  panelTitle,
  twoCols,
  scaleOf,
  linearTicks,
  normalsOf,
  identityPerm,
  pickWithoutReplacement,
  densityOf,
  densityPaths,
  meanOf,
  varOf,
  normPdf,
  type Rng,
} from './lib';

/*
  Interactivo 1 de m05-l03: la corrección por población finita.
  Pregunta: ¿cuánto más precisa es una muestra sin reemplazamiento que una con reemplazamiento del mismo tamaño?
  Población de N = 200 unidades (por ejemplo, repositorios) con un valor y_i asimétrico. El usuario elige n; se ven la
  población con una muestra resaltada y las distribuciones de la media muestral en 3000 repeticiones con y sin reemplazamiento.
  La teoría dice que la varianza se reduce exactamente en un factor (1 - n/N) N/(N - 1).
*/

const N = 200;
const COLS = 20;
const ROWS = 10;
const REPS = 3000;

const POP: number[] = (() => {
  const g = rng(2024);
  return normalsOf(g, N).map((z) => Math.round(100 * (6 + 14 * Math.exp(0.55 * z))) / 100);
})();
const MU = meanOf(POP);
const S2 = varOf(POP, 1);
const SIGMA2 = varOf(POP, 0);

/** Índice 0..6 de color secuencial según el cuantil de y_i (para pintar la población). */
const RANK: number[] = (() => {
  const idx = POP.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const out = new Array<number>(N).fill(0);
  idx.forEach((o, r) => {
    out[o.i] = Math.min(6, Math.floor((7 * r) / N));
  });
  return out;
})();

interface Sim {
  sinR: Float64Array;
  conR: Float64Array;
  seSin: number;
  seCon: number;
}

function simulate(n: number, seed: number): Sim {
  const g: Rng = rng(seed * 104729 + n * 17);
  const buf = identityPerm(N);
  const sinR = new Float64Array(REPS);
  const conR = new Float64Array(REPS);
  for (let r = 0; r < REPS; r++) {
    pickWithoutReplacement(g, buf, n);
    let s = 0;
    for (let i = 0; i < n; i++) s += POP[buf[i]];
    sinR[r] = s / n;
    let c = 0;
    for (let i = 0; i < n; i++) c += POP[Math.floor(g.uniform() * N)];
    conR[r] = c / n;
  }
  return { sinR, conR, seSin: Math.sqrt(varOf(sinR, 1)), seCon: Math.sqrt(varOf(conR, 1)) };
}

export default function FinitePopulation() {
  const narrow = useNarrow();
  const [n, setN] = useState(60);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(380, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(380, 240);

  const sim = useMemo(() => simulate(n, seed), [n, seed]);
  const sample = useMemo(() => {
    const g = rng(seed * 9973 + 7);
    const buf = identityPerm(N);
    pickWithoutReplacement(g, buf, n);
    const inS = new Uint8Array(N);
    let s = 0;
    for (let i = 0; i < n; i++) {
      inS[buf[i]] = 1;
      s += POP[buf[i]];
    }
    return { inS, mean: s / n };
  }, [n, seed]);

  const f = n / N;
  const fpc = 1 - f;
  const seSinT = Math.sqrt((fpc * S2) / n);
  const seConT = Math.sqrt(SIGMA2 / n);

  /* ---------- panel A: la población ---------- */
  const gap = wA / COLS;
  const hA = Math.round(gap * ROWS + 6);

  /* ---------- panel B: distribuciones ---------- */
  const hB = narrow ? 250 : 270;
  const mB = { l: 12, r: 12, t: 12, b: 36 };
  const half = 3.4 * seConT;
  const lo = MU - half;
  const hi = MU + half;
  const dSin = densityOf(sim.sinR, lo, hi, 56);
  const dCon = densityOf(sim.conR, lo, hi, 56);
  const peakCon = 1 / (Math.sqrt(2 * Math.PI) * seConT);
  const ymax = Math.max(1.15 * Math.max(...dCon.ys), Math.min(1.15 * Math.max(...dSin.ys), 3.2 * peakCon));
  const sxB = scaleOf(lo, hi, mB.l, wB - mB.r);
  const syB = scaleOf(0, ymax, hB - mB.b, mB.t);
  const pSin = densityPaths(dSin.xs, dSin.ys, sxB, syB);
  const pCon = densityPaths(dCon.xs, dCon.ys, sxB, syB);

  const reset = () => {
    setN(60);
    setSeed(1);
  };

  const exact = n === N;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Con $n = 60$ ($f = 0.3$) el error típico baja un 16 % respecto al de la muestra con reemplazamiento. Sube $n$ hacia 200: la distribución sin reemplazamiento se estrecha hasta ser un punto, la otra no."
      controls={
        <>
          <Slider label="Tamaño de muestra $n$ (de $N = 200$)" value={n} min={2} max={N} step={1} onChange={setN} format={(v) => `${v} (f = ${num(v / N, 2)})`} />
          <Button onClick={() => setSeed((s) => s + 1)}>Otra muestra y otras 3000 repeticiones</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Corrección $1 - n/N$" value={num(fpc, 3)} />
          <Readout label="Error típico sin reemplazamiento (teoría y simulación)" value={`${sig(seSinT)} y ${sig(sim.seSin)}`} color="var(--viz-1)" emphasis />
          <Readout label="Error típico con reemplazamiento (teoría y simulación)" value={`${sig(seConT)} y ${sig(sim.seCon)}`} color="var(--viz-2)" />
          <Readout label="Cociente de varianzas sin / con" value={num((fpc * S2) / SIGMA2, 3)} />
          <Callout tone={exact ? 'good' : f >= 0.2 ? 'info' : 'warn'}>
            <RichText
              text={
                exact
                  ? 'Con $n = N$ es un censo: la media muestral es la poblacional, varianza cero. Con reemplazamiento seguirías repitiendo unidades y el error sería $\\sigma/\\sqrt{N}$.'
                  : f >= 0.2
                    ? `Has muestreado el ${pct(f, 0)} de la población: ignorar la corrección sobrestima el error típico en un ${pct(1 / Math.sqrt(fpc) - 1, 0)}.`
                    : `Con una fracción de muestreo del ${pct(f, 1)} la corrección apenas cambia nada: la raíz de $1 - f$ es ${num(Math.sqrt(fpc), 3)}. Sube $n$ para verla actuar.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={`La población ($N = ${N}$) y una muestra de $n = ${n}$: $\\bar y_s = ${num(sample.mean, 2)}$ frente a $\\bar y_U = ${num(MU, 2)}$`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${wA} ${hA}`} width={wA} height={hA} role="img" aria-label="Población de 200 unidades con la muestra resaltada" style={{ display: 'block', maxWidth: '100%' }}>
              {POP.map((_, i) => {
                const c = i % COLS;
                const r = Math.floor(i / COLS);
                const cx = Math.round((c + 0.5) * gap * 100) / 100;
                const cy = Math.round((r + 0.5) * gap * 100) / 100 + 3;
                const on = sample.inS[i] === 1;
                const rad = Math.round(gap * 0.36 * 100) / 100;
                return (
                  <circle
                    key={i}
                    cx={cx}
                    cy={cy}
                    r={on ? rad : Math.round(rad * 0.82 * 100) / 100}
                    fill={`var(--seq-${(RANK[i] + 1) * 100})`}
                    opacity={on ? 1 : 0.28}
                    stroke={on ? 'var(--ink)' : 'none'}
                    strokeWidth={on ? 1.4 : 0}
                  />
                );
              })}
            </svg>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'valor bajo', color: 'var(--seq-200)', kind: 'dot' },
                { label: 'valor alto', color: 'var(--seq-700)', kind: 'dot' },
                { label: 'con borde y opaca: en la muestra', color: 'var(--ink)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text="Distribución de $\bar y$ en 3000 muestras" />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(lo, hi, narrow ? 4 : 5)} yTicks={[]} xLabel="media muestral" ariaLabel="Distribución de la media muestral con y sin reemplazamiento">
              <path d={pSin.area} fill="var(--viz-1)" opacity={0.28} />
              <path d={pSin.line} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
              <path d={pCon.line} fill="none" stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="5 3" />
              <line x1={sxB(MU)} x2={sxB(MU)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink-2)" strokeWidth={1.4} />
              <line x1={sxB(sample.mean)} x2={sxB(sample.mean)} y1={mB.t + 14} y2={hB - mB.b} stroke="var(--viz-5)" strokeWidth={2} />
              <circle cx={sxB(sample.mean)} cy={mB.t + 14} r={4} fill="var(--viz-5)" />
              <SvgText x={sxB(MU) + 5} y={mB.t + 9} size={10.5}>
                media real
              </SvgText>
              {/* referencia de la normal teórica con reemplazamiento, muy tenue */}
              <path
                d={Array.from({ length: 81 }, (_, i) => {
                  const x = lo + ((hi - lo) * i) / 80;
                  return `${i ? 'L' : 'M'}${sxB(x)},${syB(normPdf((x - MU) / seConT) / seConT)}`;
                }).join('')}
                fill="none"
                stroke="var(--ink-3)"
                strokeWidth={1}
                opacity={0.55}
              />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: 'sin reemplazamiento', color: 'var(--viz-1)', kind: 'line' },
                { label: 'con reemplazamiento', color: 'var(--viz-2)', kind: 'dash' },
                { label: 'la muestra de la izquierda', color: 'var(--viz-5)', kind: 'dot' },
                { label: 'normal teórica (con reemp.)', color: 'var(--ink-3)', kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
