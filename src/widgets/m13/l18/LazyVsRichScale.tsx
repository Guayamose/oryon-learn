import { useEffect, useRef, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, LineChart, Plot, Legend, usePlot, num, r2, rng, useNarrow } from '@/widgets/kit';
import { buildLR, LRTrainer, LR, ALPHAS, type LRData } from './lib';

/*
  Interactivo 4 de m13-l18: escala de salida, perezoso frente a rico.
  Modelo explícito (el mismo que la primera parte de la celda local «Perezoso frente a rico con torch»):
  x uniforme en la esfera de radio √20 de R²⁰, objetivo de índice único y = g(x₁) con g(z) = (|z| − √(2/π))/√(1 − 2/π),
  n = 200 ejemplos de entrenamiento y 1000 de test. Red h(x) = (1/m) Σ_j a_j relu(w_jᵀx) con m = 64, w_j ~ N(0, I/20),
  a_j ~ N(0, 1). Se entrena el modelo centrado f = α(h_θ − h_θ₀) con la pérdida (1/(2nα²)) Σ (f − y)² y GD de paso η = m
  durante 1500 pasos (Chizat, Oyallon y Bach 2019): la dinámica en el espacio de funciones en t = 0 no depende de α,
  pero los parámetros se mueven como 1/α. Referencia: regresión kernel sin ridge con el NTK inicial de la misma red.
  Todo se calcula en tu navegador; cada α tarda unos segundos.
*/

const C_NET = 'var(--viz-1)';
const C_TRAIN = 'var(--viz-3)';
const C_KER = 'var(--ink-2)';
const C_DRIFT = 'var(--viz-7)';
const C_NEU = 'var(--viz-2)';
const fmtA = (a: number) => (a < 10 ? num(a, a === 1 ? 0 : 2) : num(a, a < 100 ? 1 : 0));

function Neurons({ W0, W }: { W0: Float64Array; W: Float64Array }) {
  const { sx, sy } = usePlot();
  const { m, d } = LR;
  const pt = (V: Float64Array, j: number): [number, number] => {
    let o = 0;
    for (let q = 1; q < d; q++) o += V[j * d + q] ** 2;
    return [V[j * d], Math.sqrt(o)];
  };
  return (
    <g>
      {Array.from({ length: m }, (_, j) => {
        const p0 = pt(W0, j);
        const p1 = pt(W, j);
        return (
          <g key={j}>
            <line x1={r2(sx(p0[0]))} y1={r2(sy(p0[1]))} x2={r2(sx(p1[0]))} y2={r2(sy(p1[1]))} stroke="var(--ink-3)" strokeWidth={0.8} opacity={0.6} />
            <circle cx={r2(sx(p0[0]))} cy={r2(sy(p0[1]))} r={2.4} fill="none" stroke="var(--ink-3)" strokeWidth={1} />
            <circle cx={r2(sx(p1[0]))} cy={r2(sy(p1[1]))} r={3} fill={C_NEU} opacity={0.85} />
          </g>
        );
      })}
    </g>
  );
}

export default function LazyVsRichScale() {
  const narrow = useNarrow();
  const [ai, setAi] = useState(0);
  const [D, setD] = useState<LRData | null>(null);
  const [, setTick] = useState(0);
  const trainers = useRef<(LRTrainer | null)[]>(ALPHAS.map(() => null));
  const sel = useRef(0);
  sel.current = ai;

  useEffect(() => {
    let alive = true;
    let timer = 0;
    const t0 = window.setTimeout(() => {
      const data = buildLR(0, rng(7));
      if (!alive) return;
      setD(data);
      trainers.current = ALPHAS.map(() => null);
      const loop = () => {
        if (!alive) return;
        // primero el α elegido; después los demás, en orden
        const order = [sel.current, ...ALPHAS.map((_, i) => i).filter((i) => i !== sel.current)];
        const idx = order.find((i) => !trainers.current[i]?.done);
        if (idx === undefined) return;
        if (!trainers.current[idx]) trainers.current[idx] = new LRTrainer(data, ALPHAS[idx]);
        trainers.current[idx]!.run(25);
        setTick((x) => x + 1);
        timer = window.setTimeout(loop, 0);
      };
      loop();
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t0);
      clearTimeout(timer);
    };
  }, []);

  const T = trainers.current[ai];
  const snaps = T?.snaps ?? [];
  const last = snaps.length ? snaps[snaps.length - 1] : null;
  const finished = ALPHAS.map((a, i) => ({ a, T: trainers.current[i] })).filter((o) => o.T?.done);
  const yClamp = (v: number) => Math.max(1e-3, v);

  // dominio del diagrama de neuronas: fijo para que se vea el movimiento
  const W0 = D?.W0;
  let ext = 1.6;
  let yext = 1.8;
  if (D && T) {
    const { m, d } = LR;
    for (let j = 0; j < m; j++) {
      ext = Math.max(ext, Math.abs(T.W[j * d]) * 1.08);
      let o = 0;
      for (let q = 1; q < d; q++) o += T.W[j * d + q] ** 2;
      yext = Math.max(yext, Math.sqrt(o) * 1.08);
    }
  }
  ext = Math.min(10, Math.ceil(ext * 2) / 2);
  yext = Math.min(6, Math.ceil(yext * 2) / 2);

  let status: { tone: 'info' | 'warn' | 'good'; text: string } | null = null;
  if (D && last && T?.done) {
    const ratio = D.kernelTest / Math.max(last.test, 1e-9);
    if (ratio > 2) status = { tone: 'good', text: `Régimen rico: la energía de $\\mat{W}$ en la dirección relevante pasa de ${num(snaps[0].energy, 3)} a ${num(last.energy, 2)}, el NTK cambia un ${num(100 * last.drift, 0)} % y la red tiene un error ${num(ratio, 1)} veces menor que la regresión kernel con su NTK inicial.` };
    else if (ratio < 1.15) status = { tone: 'warn', text: `Régimen perezoso: el NTK cambia solo un ${num(100 * last.drift, 1)} %, las neuronas no se mueven y la red coincide con la regresión kernel con su NTK inicial (${num(last.test, 3)} frente a ${num(D.kernelTest, 3)}).` };
    else status = { tone: 'info', text: `Zona intermedia: la red aprende algo de la dirección relevante y mejora al kernel, pero menos que con $\\alpha$ pequeño.` };
  }

  return (
    <Widget
      layout="bottom"
      onReset={() => setAi(0)}
      hint="Recorre $\alpha$ de 1 a 1000. Mira las neuronas (naranja) y compara la curva de la red con la línea del kernel."
      controls={
        <>
          <Slider label="Escala de salida $\alpha$ (escala log)" value={ai} min={0} max={ALPHAS.length - 1} step={1} onChange={(v) => setAi(Math.round(v))} format={(v) => `α = ${fmtA(ALPHAS[Math.round(v)])}`} color={C_NET} />
        </>
      }
      readouts={
        D && last ? (
          <>
            <Readout label="Paso de GD" value={`${last.step} / ${LR.steps}`} />
            <Readout label="Error de test de la red" value={num(last.test, 3)} color={C_NET} emphasis />
            <Readout label="Regresión kernel con el NTK inicial" value={num(D.kernelTest, 3)} color={C_KER} />
            <Readout label="Deriva $\|\mat{K}_t - \mat{K}_0\|_F / \|\mat{K}_0\|_F$" value={num(last.drift, 3)} color={C_DRIFT} />
            <Readout label="Energía en la dirección relevante $\|\mat{W}\vb{e}_1\|^2 / \|\mat{W}\|_F^2$" value={`${num(last.energy, 3)}  (inicio ${num(snaps[0].energy, 3)})`} color={C_NEU} />
            {status && (
              <Callout tone={status.tone}>
                <RichText text={status.text} />
              </Callout>
            )}
          </>
        ) : (
          <Readout label="Estado" value="preparando datos y NTK inicial…" />
        )
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart key={narrow ? 'n1' : 'w1'}
            height={narrow ? 220 : 250}
            endDots={false}
            series={[
              { name: 'test (red)', points: snaps.map((s) => [s.step, yClamp(s.test)] as [number, number]), color: C_NET },
              { name: 'entrenamiento', points: snaps.map((s) => [s.step, yClamp(s.train)] as [number, number]), color: C_TRAIN, dashed: true },
              ...(D ? [{ name: 'kernel NTK inicial', points: [[0, D.kernelTest], [LR.steps, D.kernelTest]] as [number, number][], color: C_KER, dashed: true }] : []),
            ]}
            x={{ label: 'paso de GD', domain: [0, LR.steps] }}
            y={{ label: 'error cuadrático medio (log)', log: true, domain: [1e-3, 3] }}
          />
          <LineChart key={narrow ? 'n2' : 'w2'}
            height={narrow ? 200 : 220}
            marker={ALPHAS[ai]}
            series={[
              { name: 'test (red, final)', points: finished.map((o) => [o.a, o.T!.snaps[o.T!.snaps.length - 1].test] as [number, number]), color: C_NET },
              ...(D ? [{ name: 'kernel NTK inicial', points: [[1, D.kernelTest], [1000, D.kernelTest]] as [number, number][], color: C_KER, dashed: true }] : []),
              { name: 'deriva del NTK', points: finished.map((o) => [o.a, o.T!.snaps[o.T!.snaps.length - 1].drift] as [number, number]), color: C_DRIFT },
            ]}
            x={{ label: 'α (escala log)', log: true, domain: [1, 1000] }}
            y={{ label: 'al final del entrenamiento (log)', log: true, domain: [0.01, 10] }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', marginBottom: 4 }}>
            <RichText text="Cada neurona $\vb{w}_j$: componente en la dirección relevante $\vb{e}_1$ (horizontal) y norma de la parte ortogonal (vertical). Hueco: inicio; naranja: ahora." />
          </div>
          <Plot x={[-ext, ext]} y={[0, yext]} equal={false} height={narrow ? 240 : 300} ticks xLabel="⟨w_j, e₁⟩" yLabel="‖w_j − ⟨w_j, e₁⟩e₁‖" ariaLabel="Movimiento de las neuronas de la primera capa">
            {W0 && T && <Neurons W0={W0} W={T.W} />}
          </Plot>
          <Legend
            items={[
              { label: 'inicio', color: 'var(--ink-3)', kind: 'dot' },
              { label: 'ahora', color: C_NEU, kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
