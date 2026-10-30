import { useMemo, useState } from 'react';
import {
  Widget,
  Slider,
  Segmented,
  Readout,
  Callout,
  RichText,
  LineChart,
  useNarrow,
  num,
} from '@/widgets/kit';
import { NQM, NQM_HMAX0, lrAt, schedule, runNqm, nqmNoise, noiseFloor, sci, thin, type SchedKind, type SchedParams } from './lib';

/*
  Interactivo 3 de m06-l19: diseñador de programas de tasa.
  Pregunta: ¿por qué casi todos los entrenamientos usan warmup y terminan bajando la tasa?
  El lector compone un programa (warmup lineal, forma del cuerpo, decaimiento final) y ve su efecto en SGD sobre una
  cuadrática ruidosa de 100 dimensiones con espectro h_i = i^(−1.5) y un término cuártico que hace la curvatura
  inicial unas diez veces mayor que la final. Se promedian 6 ejecuciones con el mismo ruido para todos los programas
  (comparación justa). La pérdida baja en escalones al reducir el paso porque el suelo de ruido es proporcional a η;
  sin warmup, un η grande diverge en los primeros pasos.
*/

const SEED = 11;
const KINDS: { value: SchedKind; label: string }[] = [
  { value: 'const', label: 'Constante' },
  { value: 'step', label: 'Escalones' },
  { value: 'inv', label: '1/t' },
  { value: 'cos', label: 'Coseno' },
  { value: 'wsd', label: 'WSD' },
];
const Y_MIN = 3e-3;
const DEFAULT: SchedParams = { kind: 'wsd', etaMax: 1, warm: 0.05, cool: 0.2, horizon: 1, minFrac: 0 };

export default function ScheduleDesigner() {
  const [p, setP] = useState<SchedParams>(DEFAULT);
  const narrow = useNarrow();
  const set = (patch: Partial<SchedParams>) => setP((q) => ({ ...q, ...patch }));
  const T = NQM.T;

  const noise = useMemo(() => nqmNoise(SEED), []);
  const lr = useMemo(() => schedule(T, p), [p, T]);
  const cur = useMemo(() => runNqm(lr, noise), [lr, noise]);
  // final de cada forma con los mismos η máximo, warmup y demás ajustes
  const finals = useMemo(() => {
    const out = {} as Record<SchedKind, { final: number; div: number }>;
    for (const k of KINDS) {
      const r = k.value === p.kind ? cur : runNqm(schedule(T, { ...p, kind: k.value }), noise);
      out[k.value] = { final: r.mean[T], div: r.divergedAt };
    }
    return out;
  }, [p, cur, noise, T]);
  const base = useMemo(() => (p.kind === 'const' ? cur : runNqm(schedule(T, { ...p, kind: 'const' }), noise)), [p, cur, noise, T]);

  const pts = (a: Float64Array) => thin(Array.from(a, (v, k) => [k, Math.max(Y_MIN, v)] as [number, number]).filter(([, v]) => Number.isFinite(v)), 300);
  const floorPts = thin(
    Array.from({ length: T }, (_, k) => [k + 1, noiseFloor(lr[k])] as [number, number]).filter(([k, v]) => Number.isFinite(v) && v >= Y_MIN && (cur.divergedAt < 0 || k <= cur.divergedAt)),
    300,
  );
  const lrPts = thin(Array.from({ length: T }, (_, k) => [k, lrAt(k, T, p)] as [number, number]), 400);

  const crit0 = 2 / NQM_HMAX0;
  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (cur.divergedAt >= 0) {
    status = {
      tone: 'warn',
      text:
        p.warm === 0
          ? `Diverge en el paso ${cur.divergedAt}. Al principio la curvatura máxima es $h_{\\max} \\approx ${num(NQM_HMAX0, 0)}$, así que el paso estable es $\\eta < 2/h_{\\max} \\approx ${num(crit0, 2)}$. Añade warmup: mientras $\\eta$ crece, la curvatura baja.`
          : `Diverge en el paso ${cur.divergedAt}. Con este $\\eta$ máximo, ni el warmup basta: el ruido empuja los iterados a zonas donde la curvatura vuelve a superar $2/\\eta$.`,
    };
  } else if (p.kind === 'const') {
    status = { tone: 'info', text: `Con $\\eta$ constante la pérdida se queda en el suelo de ruido, proporcional a $\\eta$ (línea discontinua). Prueba WSD: misma meseta y un decaimiento final.` };
  } else if (p.kind === 'cos' && p.horizon > 1.01) {
    status = { tone: 'warn', text: `El coseno se calculó para ${num(p.horizon, 2)} veces más pasos de los que hay: el entrenamiento termina con $\\eta_T = ${num(lr[T - 1], 3)}$, a medio enfriar.` };
  } else if (p.kind === 'cos' && p.horizon < 0.99) {
    status = { tone: 'warn', text: 'El coseno llega a su mínimo antes de tiempo y el resto del presupuesto se gasta con un paso diminuto que ya no reduce el sesgo de las direcciones lentas.' };
  } else if (p.kind === 'wsd') {
    status = { tone: 'good', text: 'Meseta larga a $\\eta$ alto (reduce el sesgo de las direcciones de curvatura baja) y un enfriamiento corto que baja el suelo de ruido: la caída brusca del final.' };
  } else {
    status = { tone: 'info', text: 'Fíjate en que cada bajada de $\\eta$ hace bajar la pérdida casi enseguida hasta el nuevo suelo de ruido.' };
  }

  return (
    <Widget
      onReset={() => setP(DEFAULT)}
      hint="Elige la forma y ajusta η máximo, warmup y decaimiento. Quita el warmup con η grande y mira qué pasa."
      controls={
        <>
          <Segmented<SchedKind> label="Forma" value={p.kind} onChange={(k) => set({ kind: k })} options={KINDS} />
          <Slider label="$\eta$ máximo" value={p.etaMax} min={0.05} max={1.6} step={0.01} onChange={(v) => set({ etaMax: v })} format={(v) => num(v, 2)} color="var(--viz-2)" />
          <Slider label="Warmup lineal" value={p.warm} min={0} max={0.3} step={0.01} onChange={(v) => set({ warm: v })} format={(v) => `${num(100 * v, 0)} % de T`} />
          {p.kind === 'wsd' && <Slider label="Decaimiento final (WSD)" value={p.cool} min={0.05} max={0.6} step={0.01} onChange={(v) => set({ cool: v })} format={(v) => `${num(100 * v, 0)} % de T`} />}
          {p.kind === 'cos' && <Slider label="Horizonte del coseno" value={p.horizon} min={0.5} max={2} step={0.05} onChange={(v) => set({ horizon: v })} format={(v) => `${num(v, 2)} T`} />}
          {(p.kind === 'cos' || p.kind === 'wsd') && <Slider label="$\eta$ final" value={p.minFrac} min={0} max={0.3} step={0.01} onChange={(v) => set({ minFrac: v })} format={(v) => `${num(100 * v, 0)} % del máximo`} />}
        </>
      }
      readouts={
        <>
          {KINDS.map((k) => (
            <Readout
              key={k.value}
              label={`Pérdida final: ${k.label}`}
              value={finals[k.value].div >= 0 ? 'diverge' : sci(finals[k.value].final)}
              emphasis={k.value === p.kind}
            />
          ))}
          <Readout label="Suelo de ruido con $\eta$ máximo" value={sci(noiseFloor(p.etaMax))} />
          <Readout label="Paso estable al inicio, $2/h_{\max}$" value={num(crit0, 2)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <LineChart
          height={narrow ? 120 : 130}
          series={[{ name: 'η_k', color: 'var(--viz-2)', points: lrPts }]}
          x={{ label: 'paso k', domain: [0, T] }}
          y={{ label: 'tasa η_k', domain: [0, Math.max(0.1, p.etaMax * 1.08)] }}
          endDots={false}
        />
      </div>
      <div style={{ minWidth: 0, marginTop: '0.4rem' }}>
        <LineChart
          height={narrow ? 230 : 330}
          series={[
            { name: 'una sola ejecución', color: 'var(--viz-4)', points: pts(cur.one) },
            ...(p.kind !== 'const' ? [{ name: 'η constante', color: 'var(--ink-3)', dashed: true, points: pts(base.mean) }] : []),
            { name: 'suelo de ruido de η_k', color: 'var(--viz-5)', dashed: true, points: floorPts },
            { name: 'este programa (media de 6)', color: 'var(--viz-1)', points: pts(cur.mean) },
          ]}
          x={{ label: 'paso k', domain: [0, T] }}
          y={{ label: 'pérdida f(x_k)', log: true, domain: [Y_MIN, 60] }}
        />
      </div>
    </Widget>
  );
}
