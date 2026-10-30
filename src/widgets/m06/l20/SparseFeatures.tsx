import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, LineChart, Player, useStepper, useNarrow, num, r2 } from '@/widgets/kit';
import { makeSparse, runSparse, bestEta, oracleLoss, movingAvg, COL, clamp, type SparseRun } from './lib';

/*
  Interactivo 4 de m06-l20: rasgos dispersos.
  Pregunta: si unos rasgos aparecen en casi todos los ejemplos y otros en uno de cada cien, ¿qué aprende cada método de los raros?
  Regresión logística con 24 rasgos binarios de frecuencia p_i = 0.9 i^(−s) y pesos verdaderos que crecen hacia los raros
  (los raros son los más informativos). SGD y AdaGrad recorren el mismo flujo de 4000 ejemplos, cada uno con su mejor paso
  (que el lector puede cambiar). Mapas de calor: fracción del peso verdadero aprendida por cada rasgo (filas, de frecuente a raro)
  a lo largo del tiempo (columnas).
*/

const D = 24;
const T = 4000;
const BINS = 50; // divide a T: la última columna es el estado tras los 4000 ejemplos
const DATA_SEED = 3;

const frac = (w: number, ws: number) => (w * Math.sign(ws)) / Math.abs(ws);

function Heat({ run, wStar, k, title, color }: { run: SparseRun; wStar: number[]; k: number; title: string; color: string }) {
  const W = BINS * 4;
  const H = D * 5;
  const cw = W / BINS;
  const ch = H / D;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: '0.8rem', color, fontWeight: 600, marginBottom: 2 }}>{title}</div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={150} role="img" aria-label={`Mapa de calor de los pesos aprendidos por ${title}`} style={{ display: 'block', background: 'var(--surface-2)', borderRadius: 4 }}>
        {run.W.map((row, b) =>
          row.map((w, i) => {
            const f = frac(w, wStar[i]);
            const op = clamp(Math.abs(f), 0, 1) * 0.95;
            if (op < 0.02) return null;
            return <rect key={`${b}-${i}`} x={r2(b * cw)} y={r2(i * ch)} width={r2(cw + 0.3)} height={r2(ch + 0.3)} fill={f >= 0 ? 'var(--viz-1)' : 'var(--viz-8)'} fillOpacity={r2(op)} />;
          }),
        )}
        <line x1={r2((k + 1) * cw)} x2={r2((k + 1) * cw)} y1={0} y2={H} stroke="var(--ink)" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

export default function SparseFeatures() {
  const [s, setS] = useState(1.5);
  const [custom, setCustom] = useState<{ sgd: number | null; ada: number | null }>({ sgd: null, ada: null });
  const narrow = useNarrow();

  const data = useMemo(() => makeSparse(D, T, s, DATA_SEED), [s]);
  const tuned = useMemo(() => ({ sgd: bestEta(data, 'sgd'), ada: bestEta(data, 'adagrad') }), [data]);
  const etaS = custom.sgd ?? tuned.sgd;
  const etaA = custom.ada ?? tuned.ada;
  const runS = useMemo(() => runSparse(data, 'sgd', etaS, BINS), [data, etaS]);
  const runA = useMemo(() => runSparse(data, 'adagrad', etaA, BINS), [data, etaA]);
  const orc = useMemo(() => oracleLoss(data), [data]);

  const stepper = useStepper(BINS, { interval: 110, startAtEnd: true });
  const k = stepper.step;
  const tNow = (k + 1) * runS.every;

  const win = 200;
  const lossSeries = (l: number[]) => movingAvg(l, win).map((v, i) => [i + 1, v] as [number, number]).filter((_, i) => i % 20 === 19 || i === 0);
  const mean = (l: number[], a: number, b: number) => l.slice(a, b).reduce((x, y) => x + y, 0) / (b - a);
  const rare = Array.from({ length: D / 2 }, (_, j) => D / 2 + j);
  const learned = (run: SparseRun) => rare.reduce((acc, i) => acc + clamp(frac(run.W[k][i], data.wStar[i]), 0, 1.5), 0) / rare.length;
  const profile = (run: SparseRun) => run.W[k].map((w, i) => [i + 1, clamp(frac(w, data.wStar[i]), -0.5, 1.5)] as [number, number]);

  const lS = mean(runS.loss, T - 1000, T);
  const lA = mean(runA.loss, T - 1000, T);
  const lO = mean(orc, T - 1000, T);
  const fS = learned(runS);
  const fA = learned(runA);

  const tune = () => setCustom({ sgd: null, ada: null });
  const reset = () => {
    setS(1.5);
    setCustom({ sgd: null, ada: null });
    stepper.setPlaying(false);
    stepper.setStep(BINS - 1);
  };

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (fA - fS > 0.15) {
    status = { tone: 'good', text: `En $t = ${tNow}$, AdaGrad ha aprendido el ${num(100 * fA, 0)} % del peso de los 12 rasgos raros y SGD, el ${num(100 * fS, 0)} %. Un rasgo que aparece una vez de cada cien ejemplos acumula poco gradiente y AdaGrad le da, por eso, un paso mayor.` };
  } else if (s < 0.9) {
    status = { tone: 'info', text: 'Con $s$ pequeño casi todos los rasgos son frecuentes y la ventaja de AdaGrad se reduce: no hay rasgos hambrientos de paso.' };
  } else {
    status = { tone: 'info', text: 'Arrastra el tiempo hacia el final, o sube $s$: cuanto más desigual es la frecuencia de los rasgos, más pierde SGD en los raros.' };
  }

  return (
    <Widget
      onReset={reset}
      hint="Reproduce el tiempo y compara las filas de abajo (rasgos raros). Sube s para que haya rasgos más raros, o desajusta el paso de SGD."
      controls={
        <>
          <Slider label="Desigualdad de frecuencias $s$ ($p_i = 0.9\,i^{-s}$)" value={s} min={0.5} max={2.5} step={0.05} onChange={(v) => { setS(v); setCustom({ sgd: null, ada: null }); }} format={(v) => num(v, 2)} />
          <Slider label="Paso $\eta$ de SGD" value={Math.log10(etaS)} min={-2} max={1} step={0.01} onChange={(v) => setCustom((c) => ({ ...c, sgd: Math.pow(10, v) }))} format={(v) => num(Math.pow(10, v), 3)} color={COL.sgd} />
          <Slider label="Paso $\eta$ de AdaGrad" value={Math.log10(etaA)} min={-2} max={1} step={0.01} onChange={(v) => setCustom((c) => ({ ...c, ada: Math.pow(10, v) }))} format={(v) => num(Math.pow(10, v), 3)} color={COL.adagrad} />
          <Button onClick={tune} variant="primary" title="Mejor paso de una rejilla para cada método">Afinar los dos pasos</Button>
          <Player stepper={stepper} label={() => `t = ${tNow}`} />
        </>
      }
      readouts={
        <>
          <Readout label="Pérdida en los últimos 1000 ejemplos, SGD" value={num(lS, 3)} color={COL.sgd} />
          <Readout label="Ídem, AdaGrad" value={num(lA, 3)} color={COL.adagrad} />
          <Readout label="Ídem, con los pesos verdaderos" value={num(lO, 3)} />
          <Readout label="Raros aprendidos, SGD" value={`${num(100 * fS, 0)} %`} color={COL.sgd} emphasis />
          <Readout label="Raros aprendidos, AdaGrad" value={`${num(100 * fA, 0)} %`} color={COL.adagrad} emphasis />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.6rem 0.8rem', minWidth: 0 }}>
        <Heat run={runS} wStar={data.wStar} k={k} title="SGD" color={COL.sgd} />
        <Heat run={runA} wStar={data.wStar} k={k} title="AdaGrad" color={COL.adagrad} />
      </div>
      <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)', margin: '0.25rem 0 0.6rem' }}>
        Filas: los 24 rasgos, del más frecuente (arriba) al más raro (abajo). Columnas: tiempo, de 0 a {T} ejemplos. Tono azul: fracción del peso verdadero ya aprendida; rojo, peso con el signo equivocado.
      </div>
      <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
        <RichText text={`Fracción aprendida por rasgo en $t = ${tNow}$ (el rasgo 1 es el más frecuente)`} />
      </div>
      <LineChart
        height={narrow ? 150 : 165}
        series={[
          { name: 'SGD', color: COL.sgd, points: profile(runS) },
          { name: 'AdaGrad', color: COL.adagrad, points: profile(runA) },
          { name: 'frecuencia pᵢ', color: 'var(--ink-3)', dashed: true, points: data.p.map((p, i) => [i + 1, p] as [number, number]) },
        ]}
        x={{ label: 'rasgo i (de frecuente a raro)', domain: [1, D] }}
        y={{ domain: [-0.2, 1.3] }}
        endDots={false}
      />
      <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0.6rem 0 2px' }}>
        <RichText text={`Pérdida logística media de los últimos ${win} ejemplos`} />
      </div>
      <LineChart
        height={narrow ? 150 : 165}
        marker={tNow}
        series={[
          { name: 'SGD', color: COL.sgd, points: lossSeries(runS.loss) },
          { name: 'AdaGrad', color: COL.adagrad, points: lossSeries(runA.loss) },
          { name: 'pesos verdaderos', color: 'var(--ink-2)', dashed: true, points: lossSeries(orc) },
        ]}
        x={{ label: 'ejemplo t', domain: [0, T] }}
        y={{ domain: [0.3, 0.8] }}
        endDots={false}
      />
    </Widget>
  );
}
