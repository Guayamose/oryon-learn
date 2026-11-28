import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Slider, Segmented, Readout, Callout, RichText, Legend, useNarrow, num, pct, rng, r2, usePlot, ROLE } from '@/widgets/kit';
import { fTrue, legRowX, lstsqFast, dot, QX, QUAD_N, quantile } from './lib';
import { PlotText, PanelTitle } from './ui';

/*
  Interactivo 4 de m11-l03: ¿qué pasa si eliges el grado mirando el test?
  Modelo explícito: 300 réplicas independientes. En cada una, 30 puntos de entrenamiento x ~ U(0, 1),
  y = sin(2πx) + 0.3 ε, y conjuntos de validación y de test de tamaño m del mismo generador. Se ajustan los grados
  0, ..., K − 1 (base de Legendre) y se elige el de menor error en el conjunto de selección. Cada punto es una réplica:
  en horizontal, el riesgo verdadero del modelo elegido (σ² + ∫(ĝ − f)², por cuadratura); en vertical, el error que
  se comunicaría. Con el protocolo correcto la nube queda centrada en la diagonal; reutilizando el test, por debajo.
*/

const REPS = 300;
const N_TR = 30;
const SIGMA = 0.3;
const LO = Math.log10(0.04);
const HI = Math.log10(2);
// márgenes dentro del dominio para las etiquetas de los ejes (Plot recorta lo que queda fuera)
const PADX = 0.3;
const PADY = 0.24;
const cl = (v: number) => Math.min(HI, Math.max(LO, Math.log10(v)));

type Proto = 'reuse' | 'honest';

function Dots({ pts, color }: { pts: [number, number][]; color: string }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map(([a, b], i) => (
        <circle key={i} cx={r2(sx(a))} cy={r2(sy(b))} r={2.6} fill={color} fillOpacity={0.5} stroke="none" />
      ))}
    </g>
  );
}

export default function TestReuse({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [m, setM] = useState(20);
  const [K, setK] = useState(13);
  const [proto, setProto] = useState<Proto>('reuse');

  const sim = useMemo(() => {
    const Mmax = K - 1;
    const fq = QX.map(fTrue);
    const out: { reported: number; risk: number; deg: number }[] = [];
    for (let r = 0; r < REPS; r++) {
      const g = rng(500 + r);
      const draw = (n: number) => {
        const x = Array.from({ length: n }, () => g.uniform());
        const y = x.map((v) => fTrue(v) + SIGMA * g.normal());
        return { x, y, rows: x.map((v) => legRowX(v, Mmax)) };
      };
      const tr = draw(N_TR);
      const sel = draw(m); // conjunto con el que se elige el grado
      const te = draw(m); // test independiente (solo en el protocolo correcto)
      let best = Infinity;
      let bestDeg = 0;
      let bestW: number[] = [];
      for (let d = 0; d <= Mmax; d++) {
        const w = lstsqFast(tr.rows.map((row) => row.slice(0, d + 1)), tr.y);
        let e = 0;
        sel.rows.forEach((row, i) => (e += (dot(row.slice(0, d + 1), w) - sel.y[i]) ** 2));
        e /= m;
        if (e < best) {
          best = e;
          bestDeg = d;
          bestW = w;
        }
      }
      let risk = 0;
      QX.forEach((x, i) => (risk += (dot(legRowX(x, bestDeg), bestW) - fq[i]) ** 2));
      risk = SIGMA * SIGMA + risk / QUAD_N;
      let reported = best;
      if (proto === 'honest') {
        reported = 0;
        te.rows.forEach((row, i) => (reported += (dot(row.slice(0, bestDeg + 1), bestW) - te.y[i]) ** 2));
        reported /= m;
      }
      out.push({ reported, risk, deg: bestDeg });
    }
    return out;
  }, [m, K, proto]);

  const below = sim.filter((s) => s.reported < s.risk).length / REPS;
  const medRep = quantile(sim.map((s) => s.reported), 0.5);
  const medRisk = quantile(sim.map((s) => s.risk), 0.5);
  const medDiff = quantile(sim.map((s) => s.reported - s.risk), 0.5);
  const pts = sim.map((s) => [cl(s.risk), cl(s.reported)] as [number, number]);
  const ticks = [0.05, 0.1, 0.2, 0.5, 1];
  const color = proto === 'reuse' ? 'var(--viz-8)' : ROLE.data;

  return (
    <Widget
      onReset={() => {
        setM(20);
        setK(13);
        setProto('reuse');
      }}
      hint={en ? 'Each point is a complete experiment. Below the diagonal, reported error is more optimistic than true risk. Points on the right edge have risk above 2.' : 'Cada punto es un experimento completo. Por debajo de la diagonal, el error comunicado es más optimista que el real. Los puntos pegados al borde derecho tienen un riesgo mayor que 2.'}
      controls={
        <>
          <Segmented
            label={en ? 'Protocol' : 'Protocolo'}
            value={proto}
            options={[
              { value: 'reuse', label: en ? 'Choose and evaluate on test' : 'Elegir y evaluar con el test' },
              { value: 'honest', label: en ? 'Choose on validation, evaluate on test' : 'Elegir con validación, evaluar con test' },
            ]}
            onChange={setProto}
          />
          <Slider label={en ? 'Validation and test size $m$' : 'Tamaño de validación y de test $m$'} value={m} min={10} max={200} step={10} onChange={setM} format={(v) => `${v}`} />
          <Slider label={en ? 'Candidate degrees $0, \\dots, K - 1$' : 'Grados candidatos $0, \\dots, K - 1$'} value={K} min={1} max={13} step={1} onChange={setK} format={(v) => `K = ${v}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Replicates below the diagonal' : 'Réplicas por debajo de la diagonal'} value={pct(below, 0)} emphasis={below > 0.6} />
          <Readout label={en ? 'Median reported error' : 'Mediana del error comunicado'} value={num(medRep, 4)} color={color} />
          <Readout label={en ? 'Median true risk' : 'Mediana del riesgo verdadero'} value={num(medRisk, 4)} />
          <Readout label={en ? 'Median (reported − true)' : 'Mediana de (comunicado − verdadero)'} value={num(medDiff, 4)} />
          <Callout tone={proto === 'reuse' ? 'warn' : 'good'}>
            <RichText
              text={
                proto === 'reuse'
                  ? (en ? 'The minimum of $K$ noisy estimates is downward biased: the winning degree often got lucky on that test.' : 'El mínimo de $K$ estimaciones ruidosas es sesgado a la baja: el grado ganador suele ser el que tuvo suerte con ese test.')
                  : (en ? 'Test data did not influence selection: for the chosen model they give an unbiased estimate, and the cloud falls on both sides of the diagonal.' : 'El test no ha intervenido en la elección: para el modelo ya elegido es una estimación insesgada y la nube se reparte a los dos lados de la diagonal.')
              }
            />
          </Callout>
        </>
      }
    >
      <PanelTitle text={en ? 'Reported error (vertical) versus true risk (horizontal), 300 replicates, log scale' : 'Error comunicado (vertical) frente a riesgo verdadero (horizontal) en 300 réplicas, escala log'} />
      <Plot x={[LO - PADX, HI]} y={[LO - PADY, HI]} equal={false} height={narrow ? 300 : 360} grid={false} axes={false} ticks={false} margin={{ left: 4, bottom: 4, top: 8, right: 10 }} ariaLabel={en ? 'Reported error versus true risk in 300 replicates' : 'Error comunicado frente a riesgo verdadero en 300 réplicas'}>
        {ticks.map((t) => (
          <g key={t}>
            <Segment from={[Math.log10(t), LO]} to={[Math.log10(t), HI]} color="var(--viz-grid)" width={1} />
            <Segment from={[LO, Math.log10(t)]} to={[HI, Math.log10(t)]} color="var(--viz-grid)" width={1} />
            <PlotText at={[Math.log10(t), LO]} offset={[0, 11]} style={{ fontWeight: 400 }}>{String(t)}</PlotText>
            <PlotText at={[LO, Math.log10(t)]} anchor="end" offset={[-6, 0]} style={{ fontWeight: 400 }}>{String(t)}</PlotText>
          </g>
        ))}
        <Segment from={[LO, LO]} to={[HI, LO]} color="var(--viz-axis)" width={1} />
        <Segment from={[LO, LO]} to={[LO, HI]} color="var(--viz-axis)" width={1} />
        <Segment from={[LO, LO]} to={[HI, HI]} color="var(--ink-2)" width={1.5} dashed />
        <Segment from={[Math.log10(SIGMA * SIGMA), LO]} to={[Math.log10(SIGMA * SIGMA), HI]} color="var(--ink-3)" width={1} dashed />
        <PlotText at={[Math.log10(SIGMA * SIGMA), HI]} anchor="start" offset={[4, 8]} style={{ fontWeight: 400, fill: 'var(--ink-3)' }}>σ² = 0.09</PlotText>
        <Dots pts={pts} color={color} />
        <PlotText at={[(LO + HI) / 2, LO]} offset={[0, 27]} style={{ fontWeight: 500 }}>{en ? 'true risk of the chosen model' : 'riesgo verdadero del modelo elegido'}</PlotText>
      </Plot>
      <Legend
        items={[
          { label: proto === 'reuse' ? (en ? 'error on test used to choose degree' : 'error en el test que eligió el grado') : (en ? 'error on independent test' : 'error en un test independiente'), color, kind: 'dot' },
          { label: en ? 'diagonal: exact estimate' : 'diagonal: estimación exacta', color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
