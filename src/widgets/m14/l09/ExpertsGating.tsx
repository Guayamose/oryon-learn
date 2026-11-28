import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, usePlot, Segmented, Toggle, Button, Readout, Callout, Legend, Player, useStepper, useWidth, r2, num, VIZ, ROLE, RichText } from '@/widgets/kit';
import { PIECES, pieceData, pieceF, moeRun, gate, type XY } from './lib';

/*
  Interactivo 2 de m14-l09: expertos y compuerta.
  Pregunta: ¿cómo reparte EM el eje x entre expertos lineales, y qué pasa con uno solo o con una inicialización simétrica?
  Modelo explícito: 150 puntos x en [-1, 1] (estratificados, semilla 7) con y = f(x) + 0.12 N(0,1), con f lineal a trozos con
  saltos en x = -0.3 y x = 0.35 (las constantes están en lib.ts, PIECES). EM de la mezcla de expertos lineales con compuerta
  softmax lineal en x: paso E con responsabilidades por punto; paso M con mínimos cuadrados ponderados por experto y regresión
  logística multinomial con objetivos blandos para la compuerta (hasta 3 pasos de Newton con retroceso: EM generalizado).
  Todo se calcula aquí, en moeRun (lib.ts): no hay números elegidos a mano.
*/

const COLORS = [VIZ(1), VIZ(2), VIZ(3), VIZ(7)];
const ITERS = 60;
const DATA: XY = pieceData(150, 7);
const GRID = Array.from({ length: 121 }, (_, i) => -1 + (2 * i) / 120);

function Cloud({ resp, K }: { resp: number[][]; K: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {DATA.x.map((x, i) => {
        const r = resp[i];
        let kk = 0;
        for (let k = 1; k < K; k++) if (r[k] > r[kk]) kk = k;
        const c = K === 1 ? 'var(--ink-3)' : COLORS[kk];
        return <circle key={i} cx={sx(x)} cy={sy(DATA.y[i])} r={3.4} fill={c} opacity={r2(0.35 + 0.6 * r[kk])} stroke="var(--viz-surface)" strokeWidth={0.7} />;
      })}
    </g>
  );
}

function LlChart({ ll, step, width }: { ll: number[]; step: number; width: number }) {
  const en = useWidgetLocale() === 'en';
  const H = 78;
  const L = 40;
  const R = 8;
  const lo = Math.min(...ll);
  const hi = Math.max(...ll);
  const pad = Math.max(1e-3, (hi - lo) * 0.1);
  const sx = (i: number) => r2(L + ((width - L - R) * i) / (ll.length - 1));
  const sy = (v: number) => r2(8 + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - 26));
  const d = ll.map((v, i) => `${i ? 'L' : 'M'}${sx(i)},${sy(v)}`).join('');
  return (
    <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en?'Mean log likelihood per iteration':'Log-verosimilitud media por iteración'}>
      <text x={L - 5} y={14} textAnchor="end" fontSize={10} style={{ fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{num(hi, 2)}</text>
      <text x={L - 5} y={H - 20} textAnchor="end" fontSize={10} style={{ fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{num(lo, 2)}</text>
      <line x1={L} x2={width - R} y1={H - 14} y2={H - 14} stroke="var(--line-strong)" />
      <path d={d} fill="none" stroke="var(--ink-3)" strokeWidth={1.8} />
      <path d={ll.slice(0, step + 1).map((v, i) => `${i ? 'L' : 'M'}${sx(i)},${sy(v)}`).join('')} fill="none" stroke={ROLE.w} strokeWidth={2.4} />
      <circle cx={sx(step)} cy={sy(ll[step])} r={4} fill={ROLE.w} />
      <text x={L} y={H - 2} fontSize={10} style={{ fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{en?'iteration 0':'iteración 0'}</text>
      <text x={width - R} y={H - 2} textAnchor="end" fontSize={10} style={{ fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{ITERS}</text>
      {width > 420 && <text x={r2(width / 2)} y={H - 2} textAnchor="middle" fontSize={10} style={{ fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{en?'mean log likelihood per data point':'log-verosimilitud media por dato'}</text>}
    </svg>
  );
}

export default function ExpertsGating({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [K, setK] = useState(3);
  const [seed, setSeed] = useState(3);
  const [sym, setSym] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const run = useMemo(() => moeRun(K, DATA, seed, sym, ITERS), [K, seed, sym]);
  const stepper = useStepper(ITERS + 1, { interval: 140, startAtEnd: true });
  const it = stepper.step;
  const m = run.models[it];
  const resp = run.resp[it];

  const used = Array.from({ length: K }, (_, k) => resp.reduce((s, r) => s + r[k], 0) / resp.length);
  const rmse = Math.sqrt(
    GRID.reduce((s, x) => {
      const g = gate(m, x);
      const mean = g.reduce((a, gk, k) => a + gk * (m.w[k][0] + m.w[k][1] * x), 0);
      return s + (mean - pieceF(x)) ** 2;
    }, 0) / GRID.length,
  );
  const collapsed = K > 1 && used.some((u) => u < 0.04);
  const identical = K > 1 && m.w.every((w) => Math.abs(w[0] - m.w[0][0]) < 1e-3 && Math.abs(w[1] - m.w[0][1]) < 1e-3);

  const meanCurve: [number, number][] = GRID.map((x) => {
    const g = gate(m, x);
    return [x, g.reduce((a, gk, k) => a + gk * (m.w[k][0] + m.w[k][1] * x), 0)];
  });
  const expertLine = (k: number): [number, number][] =>
    GRID.map((x) => [x, gate(m, x)[k] >= 0.3 ? m.w[k][0] + m.w[k][1] * x : NaN]);
  const expertFaint = (k: number): [number, number][] => GRID.map((x) => [x, m.w[k][0] + m.w[k][1] * x]);

  return (
    <Widget locale={localeOverride} layout="bottom"
      onReset={() => {
        setK(3);
        setSeed(3);
        setSym(false);
        stepper.setStep(ITERS);
        stepper.setPlaying(false);
      }}
      hint={en ? "Press Play to see all 60 iterations from the start. Try $K = 1$, symmetric initialization and “New initialization” several times: not all seeds reach the same optimum." : "Pulsa Reproducir para ver las 60 iteraciones desde cero. Prueba $K = 1$, la inicialización simétrica y «Nueva inicialización» varias veces: no todas las semillas llegan al mismo óptimo."}
      controls={
        <>
          <Segmented label={en ? "Experts $K$" : "Expertos $K$"} value={String(K)} onChange={(v) => { setK(Number(v)); stepper.setStep(ITERS); }} options={['1', '2', '3', '4'].map((v) => ({ value: v, label: v }))} />
          <Toggle label={en ? "Symmetric initialization (all equal)" : "Inicialización simétrica (todos iguales)"} checked={sym} onChange={setSym} color={ROLE.v} />
          <Button
            onClick={() => {
              setSeed(seed % 6 + 1);
              stepper.setStep(0);
              stepper.setPlaying(true);
            }}
          >
            {en?'New initialization (seed ':'Nueva inicialización (semilla '}{seed % 6 + 1})
          </Button>
          <Player locale={localeOverride} stepper={stepper} label={(s) => `${en?'iteration':'iteración'} ${s}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean log likelihood" : "Log-verosimilitud media"} value={num(run.ll[it], 3)} emphasis />
          <Readout label={en ? "Predicted-mean error versus $f$ (RMSE)" : "Error de la media predicha frente a $f$ (RMSE)"} value={num(rmse, 3)} color={ROLE.w} />
          <Readout label={en ? "True noise $\\sigma$" : "Ruido real $\\sigma$"} value="0.12" />
          {used.map((u,k)=><Readout key={k} label={`${en?'Mean responsibility, expert':'Responsabilidad media, experto'} ${k+1}`} value={num(u,2)} />)}
          {identical && (
            <Callout tone="warn">
              <RichText text={en ? "The $K$ experts are identical and responsibilities are $1/K$: symmetry is preserved at each step and EM never separates them." : "Los $K$ expertos son idénticos y las responsabilidades valen $1/K$: la simetría se conserva en cada paso y EM nunca los separa."} />
            </Callout>
          )}
          {!identical && collapsed && (
            <Callout tone="warn">
              <RichText text={en ? "One expert receives almost no responsibility: the gate has collapsed toward the others." : "Un experto casi no recibe responsabilidad: la compuerta ha colapsado hacia los demás."} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <Plot x={[-1, 1]} y={[-1.5, 2]} equal={false} height={230} grid="major" margin={{ left: 34, bottom: 24, top: 8, right: 8 }} xLabel="x" yLabel="y" ariaLabel={en ? "Data, experts and truth" : "Datos, expertos y verdad"}>
          {PIECES.map((p, i) => (
            <Curve
              key={i}
              points={[
                [p.lo, p.a + p.b * p.lo],
                [p.hi, p.a + p.b * p.hi],
              ]}
              color="var(--ink-2)"
              width={1.6}
              dashed
            />
          ))}
          <Cloud resp={resp} K={K} />
          {Array.from({ length: K }, (_, k) => (
            <g key={k}>
              <Curve points={expertFaint(k)} color={COLORS[k]} width={1.2} opacity={0.35} dashed />
              <Curve points={expertLine(k)} color={COLORS[k]} width={3} />
            </g>
          ))}
          <Curve points={meanCurve} color={ROLE.w} width={1.8} opacity={0.9} />
        </Plot>
        <div style={{ marginTop: 6 }}>
          <Plot x={[-1, 1]} y={[0, 1]} equal={false} height={110} grid="major" margin={{ left: 34, bottom: 22, top: 6, right: 8 }} xLabel="x" yLabel="g_k(x)" ariaLabel={en ? "Softmax gate" : "Compuerta softmax"}>
            {Array.from({ length: K }, (_, k) => (
              <Curve key={k} points={GRID.map((x) => [x, gate(m, x)[k]] as [number, number])} color={COLORS[k]} width={2.4} />
            ))}
          </Plot>
        </div>
        <div style={{ marginTop: 4 }}>
          <LlChart ll={run.ll} step={it} width={Math.max(width, 240)} />
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "truth $f$" : "verdad $f$"), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? "each expert where its gate exceeds 0.3" : "cada experto, donde su compuerta pasa de 0.3"), color: VIZ(1), kind: 'line' },
          { label: (en ? "predicted mean $\\sum_k g_k\\,\\hat{y}_k$" : "media predicha $\\sum_k g_k\\,\\hat{y}_k$"), color: ROLE.w, kind: 'line' },
        ]}
      />
    </Widget>
  );
}
