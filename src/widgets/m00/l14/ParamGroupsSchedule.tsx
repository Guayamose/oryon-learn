import { useMemo, useState } from 'react';
import { Widget, ControlGroup, Segmented, Slider, Readout, Callout, LineChart, RichText, type Series } from '@/widgets/kit';
import { highlightPy, int, lambdaFactor, num, useWidth, type ScheduleKind } from './lib';

/**
 * Interactivo 2 de m00-l14: grupos de parámetros y schedules de learning rate.
 * Tres grupos con lr base y weight decay propios comparten un LambdaLR diseñado en pasos de optimizador
 * (warmup lineal + coseno, escalonado o constante). El lector elige dónde se llama a scheduler.step():
 * por paso (correcto) o por época (el error clásico), y ve la curva de lr real de cada grupo, la prevista,
 * y la contracción acumulada que produce el weight decay desacoplado de AdamW, p ← p·(1 − η_t·λ).
 */

const EPOCHS = 10;
const FLOOR = 0.1;

interface Group {
  name: string;
  lr: number; // en unidades de 1e-3
  wd: number;
  color: string;
  dashed?: boolean;
}
const DEFAULT_GROUPS: Group[] = [
  { name: 'pesos', lr: 1, wd: 0.1, color: 'var(--viz-1)' },
  // lr doble en los sesgos, la convención clásica de Caffe (lr_mult 2, decay_mult 0): así las curvas no se tapan
  { name: 'sesgos y normas', lr: 2, wd: 0, color: 'var(--viz-3)', dashed: true },
  { name: 'embeddings', lr: 0.5, wd: 0, color: 'var(--viz-7)' },
];

type Call = 'step' | 'epoch';

export default function ParamGroupsSchedule({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const groupNames: Record<string, string> = { pesos: 'weights', 'sesgos y normas': 'biases and norms', embeddings: 'embeddings' };
  const groupName = (name: string) => en ? (groupNames[name] ?? name) : name;
  const [kind, setKind] = useState<ScheduleKind>('cosine');
  const [call, setCall] = useState<Call>('step');
  const [W, setW] = useState(100);
  const [spe, setSpe] = useState(100);
  const [groups, setGroups] = useState<Group[]>(DEFAULT_GROUPS);
  const [tq, setTq] = useState(0.25); // paso inspeccionado, como fracción de T
  const [wrapRef, width] = useWidth<HTMLDivElement>(620);
  const narrow = width < 470;

  const T = EPOCHS * spe;
  const t = Math.min(T - 1, Math.round(tq * T));
  const counter = (k: number) => (call === 'step' ? k : Math.floor(k / spe));
  const lam = (s: number) => lambdaFactor(kind, s, W, T, FLOOR);

  const sim = useMemo(() => {
    // lr de cada grupo en cada paso del optimizador, suma de lr y contracción por weight decay
    const lrs = groups.map(() => new Float64Array(T));
    const shrink = groups.map(() => new Float64Array(T + 1)); // contracción acumulada tras k pasos
    const shrinkAtT = groups.map(() => 1);
    const sumLr = groups.map(() => 0);
    groups.forEach((_, i) => (shrink[i][0] = 1));
    for (let k = 0; k < T; k++) {
      const f = lam(counter(k));
      groups.forEach((g, i) => {
        const lr = g.lr * 1e-3 * f;
        lrs[i][k] = lr;
        sumLr[i] += lr;
        shrinkAtT[i] *= 1 - lr * g.wd;
        shrink[i][k + 1] = shrinkAtT[i];
      });
    }
    return { lrs, shrink, shrinkAtT, sumLr };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, T, kind, W, call, spe]);

  const series: Series[] = useMemo(() => {
    const stride = Math.max(1, Math.floor(T / 480));
    const out: Series[] = groups.map((g, i) => {
      const pts: [number, number][] = [];
      if (call === 'epoch') {
        for (let e = 0; e < EPOCHS; e++) {
          const v = sim.lrs[i][e * spe] * 1e3;
          pts.push([e * spe, v], [(e + 1) * spe, v]);
        }
      } else {
        for (let k = 0; k < T; k += stride) pts.push([k, sim.lrs[i][k] * 1e3]);
        pts.push([T, sim.lrs[i][T - 1] * 1e3]);
      }
      return { name: groupName(g.name), points: pts, color: g.color, dashed: g.dashed };
    });
    if (call === 'epoch' && kind !== 'const') {
      const pts: [number, number][] = [];
      for (let k = 0; k < T; k += stride) pts.push([k, groups[0].lr * lam(k)]);
      pts.push([T, groups[0].lr * lam(T - 1)]);
      out.unshift({ name: en ? 'planned (weights)' : 'previsto (pesos)', points: pts, color: 'var(--ink-3)', dashed: true });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, call, kind, groups, en]);

  const yMax = Math.max(0.5, ...groups.map((g) => g.lr)) * 1.08;

  const shrinkSeries: Series[] = useMemo(() => {
    const stride = Math.max(1, Math.floor(T / 300));
    return groups.map((g, i) => {
      const pts: [number, number][] = [];
      for (let k = 0; k <= T; k += stride) pts.push([k, sim.shrink[i][k]]);
      if (T % stride) pts.push([T, sim.shrink[i][T]]);
      return { name: groupName(g.name), points: pts, color: g.color, dashed: g.dashed };
    });
  }, [sim, groups, T, en]);
  const minShrink = Math.min(...sim.shrinkAtT);
  const shrinkLo = Math.max(0, Math.min(0.9, 1 - (1 - minShrink) * 1.25));

  // diagnóstico del warmup y de los hitos
  let diag: { tone: 'good' | 'warn' | 'info'; text: string } | null = null;
  const peakReached = Math.max(...Array.from(sim.lrs[0])) / (groups[0].lr * 1e-3 || 1);
  if (kind === 'cosine') {
    if (call === 'step') diag = { tone: 'good', text: en ? `${int(W)} warmup steps: each group's lr peaks at step ${int(W)} and follows a cosine down to ${Math.round(FLOOR * 100)}% of the peak at step ${int(T)}.` : `Warmup de ${int(W)} pasos: el lr de cada grupo llega a su pico en el paso ${int(W)} y baja por un coseno hasta el ${Math.round(FLOOR * 100)} % del pico en el paso ${int(T)}.` };
    else if (W === 0)
      diag = {
        tone: 'warn',
        text: en ? `Without warmup, the cosine is written in steps but the scheduler counts epochs: it advances one step per epoch and over ${int(T)} training steps the lr only falls to ${num(lam(EPOCHS - 1) * 100, 1)}% of its peak, rather than reaching ${Math.round(FLOOR * 100)}%.` : `Sin warmup, el coseno está escrito en pasos pero el scheduler cuenta épocas: avanza un paso por época y en los ${int(T)} pasos del entrenamiento el lr solo baja hasta el ${num(lam(EPOCHS - 1) * 100, 1)} % del pico, en lugar de llegar al ${Math.round(FLOOR * 100)} %.`,
      };
    else
      diag = {
        tone: 'warn',
        text: en ? `The scheduler counts epochs, but $f$ is written in steps: the planned ${int(W)}-step warmup would last ${int(W * spe)} steps (${int(W)} epochs). Over ${int(T)} training steps the lr never exceeds ${num(peakReached * 100, 1)}% of its peak, and the cosine never begins.` : `El scheduler cuenta épocas, pero $f$ está escrita en pasos: el warmup previsto de ${int(W)} pasos duraría ${int(W * spe)} pasos (${int(W)} épocas). En los ${int(T)} pasos del entrenamiento el lr no pasa del ${num(peakReached * 100, 1)} % del pico y el coseno no llega a empezar.`,
      };
  } else if (kind === 'multistep') {
    if (call === 'step') diag = { tone: 'good', text: en ? `Milestones at steps ${int(0.5 * T)} and ${int(0.75 * T)}: lr is divided by 10 at each.` : `Hitos en los pasos ${int(0.5 * T)} y ${int(0.75 * T)}: el lr se divide por 10 en cada uno.` };
    else diag = { tone: 'warn', text: en ? `With milestones written in steps and the scheduler counting epochs, the first milestone would occur at step ${int(0.5 * T * spe)}: lr does not decay during training.` : `Con los hitos escritos en pasos y el scheduler contando épocas, el primer hito llegaría en el paso ${int(0.5 * T * spe)}: el lr no decae en todo el entrenamiento.` };
  } else diag = { tone: 'info', text: en ? 'With constant lr, it does not matter where `scheduler.step()` is called. The error only appears when $f$ depends on the counter.' : 'Con lr constante da igual dónde se llame a `scheduler.step()`. El error solo aparece cuando $f$ depende del contador.' };

  const setG = (i: number, patch: Partial<Group>) => setGroups((gs) => gs.map((g, j) => (j === i ? { ...g, ...patch } : g)));

  const code = [
    `sched = LambdaLR(opt, lambda s: f(s, W=${W}, T=${T}))`,
    `for epoch in range(${EPOCHS}):`,
    `    for x, y in loader:            # ${spe} pasos por época`,
    '        ...',
    '        opt.step()',
    call === 'step' ? '        sched.step()               # por paso' : '',
    call === 'epoch' ? '    sched.step()                   # por época' : '',
  ].filter((l) => l !== '');

  return (
    <Widget
      hint={en ? 'Change “scheduler.step()” to “per epoch” and see how far the warmup gets. Then add weight decay to another group.' : 'Cambia «scheduler.step()» a «por época» y mira hasta dónde llega el warmup. Después pon weight decay en otro grupo.'}
      onReset={() => {
        setKind('cosine');
        setCall('step');
        setW(100);
        setSpe(100);
        setGroups(DEFAULT_GROUPS);
        setTq(0.25);
      }}
      controls={
        <>
          <ControlGroup title="Schedule">
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { value: 'const', label: en ? 'constant' : 'constante' },
                { value: 'cosine', label: en ? 'warmup + cosine' : 'warmup + coseno' },
                { value: 'multistep', label: en ? 'multistep' : 'escalonado' },
              ]}
            />
            <Segmented
              label="`scheduler.step()`"
              value={call}
              onChange={setCall}
              options={[
                { value: 'step', label: en ? 'per step' : 'por paso' },
                { value: 'epoch', label: en ? 'per epoch' : 'por época' },
              ]}
            />
            {kind === 'cosine' && <Slider label={en ? 'warmup steps $W$' : 'pasos de warmup $W$'} value={W} min={0} max={400} step={10} onChange={setW} format={(v) => int(v)} />}
            <Slider label={en ? `steps per epoch (${EPOCHS} epochs)` : `pasos por época (${EPOCHS} épocas)`} value={spe} min={20} max={300} step={10} onChange={setSpe} format={(v) => int(v)} />
            <Slider label={en ? 'inspected step $t$' : 'paso inspeccionado $t$'} value={tq} min={0} max={1} step={0.005} onChange={setTq} format={() => int(t)} color="var(--ink-3)" />
          </ControlGroup>
          {groups.map((g, i) => (
            <ControlGroup key={g.name} title={groupName(g.name)}>
              <Slider label={en ? 'base lr (×10⁻³)' : 'lr base (×10⁻³)'} value={g.lr} min={0.1} max={3} step={0.1} onChange={(v) => setG(i, { lr: v })} color={g.color} />
              <Slider label="weight decay $\lambda$" value={g.wd} min={0} max={0.3} step={0.01} onChange={(v) => setG(i, { wd: v })} color={g.color} />
            </ControlGroup>
          ))}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'scheduler counter at $t$' : 'contador del scheduler en $t$'} value={int(counter(t))} />
          <Readout label={en ? 'factor $f$ at $t$' : 'factor $f$ en $t$'} value={num(lam(counter(t)), 3)} emphasis />
          <Readout label={en ? 'peak reached (weights)' : 'pico alcanzado (pesos)'} value={`${num(peakReached * 100, 1)} %`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {en && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>The code below retains the original Spanish comments.</div>}
        <pre
          aria-label={en ? 'Where the scheduler is called' : 'Dónde se llama al scheduler'}
          style={{
            margin: 0,
            padding: '0.45rem 0',
            borderRadius: '8px',
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            fontFamily: 'var(--font-mono)',
            fontSize: narrow ? '0.64rem' : '0.72rem',
            lineHeight: 1.55,
            overflowX: 'auto',
          }}
        >
          {code.map((l, i) => {
            const hot = l.includes('sched.step()');
            return (
              <div
                key={i}
                style={{
                  padding: '0 0.7rem',
                  whiteSpace: 'pre',
                  background: hot ? `color-mix(in srgb, ${call === 'step' ? 'var(--viz-3)' : 'var(--viz-8)'} 15%, transparent)` : undefined,
                  boxShadow: hot ? `inset 3px 0 0 ${call === 'step' ? 'var(--viz-3)' : 'var(--viz-8)'}` : undefined,
                }}
              >
                {highlightPy(l)}
              </div>
            );
          })}
        </pre>
        <LineChart
          series={series}
          height={narrow ? 210 : 240}
          endDots={false}
          marker={t}
          x={{ label: en ? 'optimizer step' : 'paso del optimizador', domain: [0, T], format: (v) => int(v) }}
          y={{ label: 'lr (×10⁻³)', domain: [0, yMax] }}
        />
        {diag && (
          <Callout tone={diag.tone}>
            <RichText text={diag.text} />
          </Callout>
        )}
        <div role="table" aria-label={en ? 'State of each group' : 'Estado de cada grupo'} style={{ fontSize: narrow ? '0.72rem' : '0.8rem', minWidth: 0 }}>
          <div
            role="row"
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1.3fr) repeat(3, minmax(0, 1fr))',
              gap: '0.4rem',
              color: 'var(--ink-3)',
              fontSize: '0.92em',
              borderBottom: '1px solid var(--line-strong)',
              paddingBottom: '0.2rem',
            }}
          >
            <span role="columnheader">{en ? 'group' : 'grupo'}</span>
            <span role="columnheader" style={{ textAlign: 'right' }}>
              <RichText text={en ? (narrow ? 'lr at $t$' : 'lr at step $t$') : (narrow ? 'lr en $t$' : 'lr en el paso $t$')} />
            </span>
            <span role="columnheader" style={{ textAlign: 'right' }}>
              <RichText text={narrow ? '$\\textstyle\\sum_k \\eta_k$' : en ? 'cumulative lr $\\textstyle\\sum_k \\eta_k$' : 'lr acumulado $\\textstyle\\sum_k \\eta_k$'} />
            </span>
            <span role="columnheader" style={{ textAlign: 'right' }}>
              <RichText text={en ? (narrow ? 'shrinkage' : 'final shrinkage') : (narrow ? 'contracción' : 'contracción final')} />
            </span>
          </div>
          {groups.map((g, i) => (
            <div
              key={g.name}
              role="row"
              style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) repeat(3, minmax(0, 1fr))', gap: '0.4rem', padding: '0.25rem 0', borderBottom: '1px solid var(--line)', alignItems: 'center' }}
            >
              <span role="cell" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
                <span aria-hidden="true" style={{ flex: 'none', width: 10, height: 10, borderRadius: 3, background: g.color }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{groupName(g.name)}</span>
              </span>
              <span role="cell" style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                {num(sim.lrs[i][t] * 1e3, 3)}e−3
              </span>
              <span role="cell" style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                {num(sim.sumLr[i], 3)}
              </span>
              <span role="cell" style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: g.wd > 0 ? 'var(--ink)' : 'var(--ink-3)' }}>
                ×{num(sim.shrinkAtT[i], 4)}
              </span>
            </div>
          ))}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', margin: '0.2rem 0 0.1rem' }}>
            <RichText text={en ? String.raw`Cumulative shrinkage from weight decay, $\textstyle\prod_{k < t} (1 - \eta_k\lambda)$: the factor by which decay alone would have multiplied each group's parameters.` : String.raw`Contracción acumulada por weight decay, $\textstyle\prod_{k < t} (1 - \eta_k\lambda)$: el factor por el que el decay, por sí solo, habría multiplicado los parámetros de cada grupo.`} />
          </div>
          <LineChart
            series={shrinkSeries}
            height={narrow ? 150 : 165}
            endDots={false}
            marker={t}
            x={{ label: en ? 'optimizer step' : 'paso del optimizador', domain: [0, T], format: (v) => int(v) }}
            y={{ domain: [shrinkLo, 1], format: (v) => num(v, 2) }}
          />
        </div>
      </div>
    </Widget>
  );
}
