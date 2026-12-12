import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Toggle, Segmented, Button, Readout, Callout, RichText, Legend, ControlGroup } from '@/widgets/kit';
import { reference, resume, dist, SIM, STEPS_PER_EPOCH, num, sci, r2, useWidth, type Part, type Saved } from './lib';

/*
  Interactivo 1 de m00-l21: ¿reanudación exacta o aproximada?
  Pregunta: ¿qué hay que guardar para que un entrenamiento interrumpido continúe exactamente igual?
  Un entrenamiento de juguete (regresión lineal con dropout, Adam, warmup y coseno, lotes barajados) cuyo estado es
  explícito. El lector elige el paso del corte y qué partes del estado guarda el checkpoint; lo que no se guarda se
  reconstruye como en un arranque desde cero. La reanudación se calcula de verdad: si el estado está completo, la
  distancia a la referencia es exactamente 0 en todos los pasos, no «casi 0».
*/

const PARTS: { key: Part; label: string; short: string }[] = [
  { key: 'weights', label: 'Pesos del modelo', short: 'pesos' },
  { key: 'optim', label: 'Optimizador (m, v y paso de Adam)', short: 'optimizador' },
  { key: 'sched', label: 'Scheduler del learning rate', short: 'scheduler' },
  { key: 'rng', label: 'Estado del RNG (dropout)', short: 'RNG' },
  { key: 'data', label: 'Posición del DataLoader y su sampler', short: 'posición de los datos' },
];

const ALL: Saved = { weights: true, optim: true, sched: true, rng: true, data: true };
const ONLY_W: Saved = { weights: true, optim: false, sched: false, rng: false, data: false };
const K0 = 150;

type Series = { pts: [number, number][]; color: string; width: number; opacity?: number; dashed?: boolean };

/** panel de líneas con eje x compartido (pasos) y eje y lineal o logarítmico */
function Panel({
  W,
  H,
  x,
  y,
  log,
  series,
  marker,
  title,
  yTicks,
  fmtY,
  floorLabel,
  children,
}: {
  W: number;
  H: number;
  x: [number, number];
  y: [number, number];
  log?: boolean;
  series: Series[];
  marker?: number;
  title: string;
  yTicks: number[];
  fmtY: (v: number) => string;
  floorLabel?: string;
  children?: ReactNode;
}) {
  const L = 46;
  const R = 10;
  const T = 20;
  const B = 20;
  const X = (v: number) => r2(L + ((v - x[0]) / (x[1] - x[0])) * (W - L - R));
  const ty = (v: number) => (log ? Math.log10(Math.max(v, y[0])) : v);
  const y0 = log ? Math.log10(y[0]) : y[0];
  const y1 = log ? Math.log10(y[1]) : y[1];
  const Y = (v: number) => r2(T + (1 - (Math.min(Math.max(ty(v), y0), y1) - y0) / (y1 - y0)) * (H - T - B));
  const path = (pts: [number, number][]) =>
    pts
      .filter(([px]) => px >= x[0] && px <= x[1])
      .map(([px, py], i) => `${i ? 'L' : 'M'}${X(px)},${Y(py)}`)
      .join('');
  const xt = useMemo(() => {
    const span = x[1] - x[0];
    const st = span > 200 ? 50 : span > 80 ? 20 : 10;
    const out: number[] = [];
    for (let v = Math.ceil(x[0] / st) * st; v <= x[1]; v += st) out.push(v);
    return out;
  }, [x[0], x[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={title}>
      <text x={L} y={12} fontSize={11.5} fontWeight={600} fill="var(--ink-2)">
        {title}
      </text>
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--viz-grid)" strokeWidth={1} />
          <text x={L - 6} y={Y(v) + 3.5} fontSize={10} textAnchor="end" fill="var(--viz-text)">
            {fmtY(v)}
          </text>
        </g>
      ))}
      {xt.map((v) => (
        <text key={v} x={X(v)} y={H - 5} fontSize={10} textAnchor="middle" fill="var(--viz-text)">
          {v}
        </text>
      ))}
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="var(--viz-axis)" strokeWidth={1} />
      {floorLabel && (
        <g>
          <rect x={L} y={r2(H - B - 9)} width={r2(W - L - R)} height={9} fill="var(--viz-3)" fillOpacity={0.13} />
          <text x={W - R - 4} y={r2(H - B - 12)} fontSize={10} textAnchor="end" fill="var(--ink-2)">
            {floorLabel}
          </text>
        </g>
      )}
      {marker !== undefined && marker >= x[0] && marker <= x[1] && <line x1={X(marker)} x2={X(marker)} y1={T - 4} y2={H - B} stroke="var(--viz-8)" strokeWidth={1.5} strokeDasharray="4 3" />}
      {series.map((s, i) => (
        <path key={i} d={path(s.pts)} fill="none" stroke={s.color} strokeWidth={s.width} strokeOpacity={s.opacity ?? 1} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 4' : undefined} />
      ))}
      {children}
    </svg>
  );
}

export default function ResumeTrajectoryCompare({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const partNames: Record<Part, [string, string]> = { weights: ['Model weights', 'weights'], optim: ['Optimizer (Adam m, v and step)', 'optimizer'], sched: ['Learning-rate scheduler', 'scheduler'], rng: ['RNG state (dropout)', 'RNG'], data: ['DataLoader and sampler position', 'data position'] };
  const [k, setK] = useState(K0);
  const [saved, setSaved] = useState<Saved>(ONLY_W);
  const [view, setView] = useState<'full' | 'zoom'>('full');
  const [ref, W] = useWidth<HTMLDivElement>(640);

  const base = useMemo(() => reference(), []);
  const res = useMemo(() => resume(k, saved), [k, saved]);
  const T = SIM.total;

  const d = useMemo(() => res.w.map((w, i) => (i < k ? 0 : dist(w, base.trace.w[i]))), [res, base, k]);
  const maxD = Math.max(...d.slice(k));
  const exact = maxD === 0;
  let spike = 1;
  for (let i = k + 1; i <= Math.min(T, k + 40); i++) spike = Math.max(spike, res.loss[i] / base.trace.loss[i]);
  const jump = !saved.weights || spike > 1.15 || !saved.sched;
  const missing = PARTS.filter((p) => !saved[p.key]);
  const epoch = Math.floor(k / STEPS_PER_EPOCH);
  const inEpoch = k - epoch * STEPS_PER_EPOCH;

  const diag = (() => {
    if (english) {
      if (exact) return { tone: 'good' as const, text: `**Bitwise.** With complete state, $\\norm{\\theta_t - \\theta_t^{\\text{ref}}}$ is exactly $0$ for all ${T - k} remaining steps: resumption applies the same function to the same state.` };
      const why: string[] = [];
      if (!saved.weights) why.push('without weights the model restarts: loss returns to step 0');
      if (!saved.optim) why.push('Adam starts with $m = v = 0$ and $t = 0$: its first steps are approximately $\\eta$ in each coordinate');
      if (!saved.sched) why.push('learning rate restarts warmup and the cosine, so it remains high when the step budget ends');
      if (!saved.rng) why.push('dropout draws different masks (the RNG returns to the root seed and repeats step-0 masks)');
      if (!saved.data) why.push(epoch === 0 ? `epoch 0 restarts from batch 0 with the same permutation${inEpoch ? `: ${inEpoch} batches are seen twice` : ''}` : `epoch ${epoch} repeats from batch 0 using epoch 0's permutation (the sampler returns to its seed)${inEpoch ? `: ${inEpoch} batches were already seen, and the new order repeats some examples and skips others` : ''}`);
      return jump ? { tone: 'warn' as const, text: `**Jump.** ${why.join('; ')}.` } : { tone: 'info' as const, text: `**Slight deviation.** The loss curve can look similar, but the weights no longer follow the same trajectory: ${why.join('; ')}.` };
    }
    if (exact) return { tone: 'good' as const, text: `**Bit a bit.** Con el estado completo, $\\norm{\\theta_t - \\theta_t^{\\text{ref}}}$ es exactamente $0$ en los ${T - k} pasos que faltan: la reanudación es la misma función aplicada al mismo estado.` };
    const why: string[] = [];
    if (!saved.weights) why.push('sin pesos se reinicia el modelo: la pérdida vuelve a la del paso 0');
    if (!saved.optim) why.push('Adam arranca con $m = v = 0$ y $t = 0$: sus primeros pasos miden $\\approx \\eta$ en cada coordenada');
    if (!saved.sched) why.push('el learning rate vuelve al warmup y recorre el coseno desde el principio, así que al acabar el presupuesto de pasos todavía está alto');
    if (!saved.rng) why.push('el dropout sortea otras máscaras (el RNG vuelve a la semilla raíz y repite las del paso 0)');
    if (!saved.data)
      why.push(
        epoch === 0
          ? `la época 0 vuelve a empezar desde el lote 0 (con la misma permutación, porque el sampler se resiembra igual)${inEpoch ? `: ${inEpoch} lotes se ven dos veces` : ''}`
          : `la época ${epoch} se repite desde el lote 0 con la permutación de la época 0 (el sampler vuelve a su semilla)${inEpoch ? `: ${inEpoch} lotes de esta época ya se habían visto, y con el nuevo orden unos ejemplos se repiten y otros se saltan` : ''}`,
      );
    return jump
      ? { tone: 'warn' as const, text: `**Salto.** ${why.join('; ')}.` }
      : { tone: 'info' as const, text: `**Se desvía ligeramente.** La pérdida puede parecer similar, pero los pesos ya no siguen la misma trayectoria: ${why.join('; ')}.` };
  })();

  const xr: [number, number] = view === 'full' ? [0, T] : [Math.max(0, k - 15), Math.min(T, k + 75)];
  const lossPts = (arr: number[], from = 0) => arr.map((v, i) => [i, v] as [number, number]).filter(([i]) => i >= from);
  const lrPts = (arr: number[], from = 1) => arr.map((v, i) => [i, v] as [number, number]).filter(([i]) => i >= from && Number.isFinite(arr[i]));
  const inView = (arr: number[]) => arr.filter((_, i) => i >= xr[0] && i <= xr[1] && Number.isFinite(arr[i]));
  const lossRange: [number, number] = view === 'full' ? [0.15, 60] : (() => {
    const vals = [...inView(base.trace.loss), ...inView(res.loss).filter((_, i) => i + xr[0] >= k)];
    return [Math.max(0.15, Math.min(...vals) * 0.85), Math.max(...vals) * 1.25];
  })();
  const logTicks = (lo: number, hi: number) => {
    const out: number[] = [];
    for (let e = Math.ceil(Math.log10(lo)); e <= Math.floor(Math.log10(hi)); e++) out.push(10 ** e);
    if (out.length < 2) {
      const m = Math.sqrt(lo * hi);
      return [Number(lo.toPrecision(2)), Number(m.toPrecision(2)), Number(hi.toPrecision(2))].filter((v) => v >= lo && v <= hi);
    }
    return out;
  };
  const lossTicks = view === 'full' ? [0.2, 1, 10] : logTicks(lossRange[0], lossRange[1]);
  const FLOOR = 1e-5;
  const dPts = d.map((v, i) => [i, v === 0 ? FLOOR : v] as [number, number]).filter(([i]) => i >= k);

  const narrowW = W < 480;
  const firstUpd = res.upd[k + 1] ?? 0;
  const firstUpdRef = base.trace.upd[k + 1] ?? 0;

  return (
    <Widget
      onReset={() => {
        setK(K0);
        setSaved(ONLY_W);
        setView('full');
      }}
      hint={english ? 'Toggle what the checkpoint saves and move the interruption step. What minimum state makes the distance to reference exactly 0? In two-value readings, the first is resumed and the second is reference.' : 'Marca y desmarca lo que guarda el checkpoint y mueve el paso del corte. ¿Qué mínimo hace falta para que la distancia a la referencia sea exactamente 0? En las lecturas con dos valores, el primero es el de la reanudada y el segundo el de la referencia.'}
      controls={
        <>
          <Slider label={english ? 'Interruption step' : 'Paso del corte'} value={k} min={10} max={T - 10} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => `${Math.round(v)} (${english ? 'epoch' : 'época'} ${Math.floor(v / STEPS_PER_EPOCH)}, ${english ? 'batch' : 'lote'} ${Math.round(v) % STEPS_PER_EPOCH})`} />
          <ControlGroup title={english ? 'Checkpoint saves' : 'El checkpoint guarda'}>
            {PARTS.map((p) => (
              <Toggle key={p.key} label={english ? partNames[p.key][0] : p.label} checked={saved[p.key]} onChange={(v) => setSaved((s) => ({ ...s, [p.key]: v }))} />
            ))}
          </ControlGroup>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setSaved(ONLY_W)}>{english ? 'state_dict only' : 'Solo state_dict'}</Button>
            <Button onClick={() => setSaved({ ...ALL, rng: false })}>{english ? 'Everything except RNG' : 'Todo menos RNG'}</Button>
            <Button variant="primary" onClick={() => setSaved(ALL)}>
              {english ? 'Complete' : 'Completo'}
            </Button>
          </div>
          <Segmented
            label={english ? 'View' : 'Vista'}
            value={view}
            options={[
              { value: 'full', label: english ? 'Full training' : 'Todo el entrenamiento' },
              { value: 'zoom', label: english ? 'Zoom at interruption' : 'Zoom en el corte' },
            ]}
            onChange={setView}
          />
        </>
      }
      readouts={
        <>
          <Readout label={english ? String.raw`Max $\norm{\theta_t - \theta_t^{\text{ref}}}$` : String.raw`Máx. $\norm{\theta_t - \theta_t^{\text{ref}}}$`} value={exact ? (english ? 'exactly 0' : '0 exacto') : sci(maxD, 1)} emphasis={exact} />
          <Readout label={english ? 'Final loss' : 'Pérdida final'} value={`${num(res.loss[T], 3)} / ${num(base.trace.loss[T], 3)}`} />
          <Readout label={english ? 'Peak after interruption' : 'Pico tras el corte'} value={`×${num(spike, 2)}`} emphasis={spike > 1.15} />
          <Readout label={english ? String.raw`First-step $\eta$` : String.raw`$\eta$ del 1.er paso`} value={`${num(res.lr[k + 1], 4)} / ${num(base.trace.lr[k + 1], 4)}`} />
          <Readout label={english ? String.raw`First-step $\norm{\Delta\theta}$` : String.raw`$\norm{\Delta\theta}$ del 1.er paso`} value={`${sci(firstUpd, 1)} / ${sci(firstUpdRef, 1)}`} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <Legend
          items={[
            { label: english ? 'uninterrupted reference' : 'referencia sin interrupción', color: 'var(--ink-2)', kind: 'line' },
            { label: english ? 'resumed from checkpoint' : 'reanudada desde el checkpoint', color: 'var(--viz-1)', kind: 'line' },
            { label: english ? 'interruption' : 'corte', color: 'var(--viz-8)', kind: 'dash' },
          ]}
        />
        <Panel
          W={W}
          H={narrowW ? 190 : 230}
          x={xr}
          y={lossRange}
          log
          title={english ? 'Training loss (logarithmic scale)' : 'Pérdida de entrenamiento (escala logarítmica)'}
          yTicks={lossTicks}
          fmtY={(v) => (v >= 1 ? String(v) : String(Number(v.toPrecision(2))))}
          marker={k}
          series={[
            { pts: lossPts(base.trace.loss), color: 'var(--ink-2)', width: 4.5, opacity: 0.35 },
            { pts: lossPts(res.loss, k), color: 'var(--viz-1)', width: 2 },
          ]}
        />
        <Panel
          W={W}
          H={narrowW ? 104 : 112}
          x={xr}
          y={[0, 0.056]}
          title="Learning rate η"
          yTicks={[0, 0.025, 0.05]}
          fmtY={(v) => (v === 0 ? '0' : String(v))}
          marker={k}
          series={[
            { pts: lrPts(base.trace.lr), color: 'var(--ink-2)', width: 4.5, opacity: 0.35 },
            { pts: lrPts(res.lr, k + 1), color: 'var(--viz-1)', width: 2 },
          ]}
        />
        <Panel
          W={W}
          H={narrowW ? 112 : 122}
          x={xr}
          y={[FLOOR, 30]}
          log
          title={english ? 'Distance to reference ‖θ − θ_ref‖' : 'Distancia a la referencia ‖θ − θ_ref‖'}
          yTicks={[1e-4, 1e-2, 1]}
          fmtY={(v) => (v === 1 ? '1' : `10${v === 1e-2 ? '⁻²' : '⁻⁴'}`)}
          marker={k}
          floorLabel={english ? (exact ? 'exactly 0: bitwise at every step' : 'exactly 0') : (exact ? '0 exacto: bit a bit en todos los pasos' : '0 exacto')}
          series={[{ pts: dPts, color: exact ? 'var(--viz-3)' : 'var(--viz-5)', width: 2 }]}
        />
        <div style={{ marginTop: '0.5rem', minWidth: 0 }}>
          <Callout tone={diag.tone}>
            <RichText text={`${diag.text}${missing.length ? ` ${english ? 'Missing from checkpoint' : 'Falta en el checkpoint'}: ${missing.map((p) => english ? partNames[p.key][1] : p.short).join(', ')}.` : ''}`} />
          </Callout>
        </div>
      </div>
    </Widget>
  );
}
