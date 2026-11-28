import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Select, Button, Toggle, Readout, Callout, RichText, Legend, Player, useStepper } from '@/widgets/kit';
import { GRAPH, PARAMS, SCENARIOS, STAGES, HUNT_LAYERS, snapshot, makeRng, px, useNarrow, useWidth, type ScenarioKey, type St } from './lib';

/*
  Interactivo 1 de m00-l19: ¿dónde nació el NaN?
  Pregunta: ¿cómo se propaga un valor no finito por un paso de entrenamiento y cómo se localiza su origen?
  Modo «fase a fase»: el grafo de una red pequeña (lineal, LayerNorm, activación, lineal, softmax, log, NLL) con un fallo
  escondido. La animación recorre el forward del paso t, el backward, el paso del optimizador y el forward del paso
  t + 1: el lector ve cómo un NaN nacido en un nodo contamina el gradiente de todos los parámetros que están aguas arriba
  y, tras un solo paso, el forward entero, con lo que el origen queda oculto. Cuatro fallos reales: varianza nula sin ε,
  log de una probabilidad nula, desbordamiento en float16 y una raíz dentro de where (forward limpio, NaN en el backward).
  Modo «caza con sondas»: una red de 6 bloques con un origen escondido. Cada sonda isfinite cuesta una ejecución hasta el
  fallo; el lector descubre que la bisección lo encuentra en ⌈log₂ 25⌉ = 5 sondas, que los hooks lo hacen en una sola
  ejecución y que sondear un paso tarde señala siempre la primera capa.
*/

type Mode = 'phase' | 'hunt';

const ST_COLOR: Record<St, string> = {
  pend: 'var(--viz-grid)',
  ok: 'var(--viz-1)',
  inf: 'var(--status-serious)',
  nan: 'var(--status-critical)',
};
const ST_LABEL: Record<St, string> = { pend: '·', ok: 'finito', inf: '±∞', nan: 'NaN' };
const GRAPH_EN = ['the input', 'linear layer 1', 'LayerNorm', 'the activation', 'linear layer 2', 'softmax', 'the logarithm', 'the loss'];
const SCENARIOS_EN: Record<ScenarioKey, { label: string; why: { fwd: string; bwd: string; step: string; next: string } }> = {
  var0: { label: 'Zero variance, no ε', why: { fwd: String.raw`A padding row is constant: its variance is 0 and LayerNorm without $\varepsilon$ computes $0/0$. Only that row is NaN, but the batch mean is already NaN.`, bwd: String.raw`The loss gradient is finite until the log; dividing by $p$ (NaN) contaminates it. Each $\nabla \mat{W}$ sums over the batch, so one bad row suffices.`, step: 'All three parameters receive NaN gradients and the optimizer turns them into NaN.', next: 'On the next step the first layer already produces NaN from clean data: the origin is hidden.' } },
  log0: { label: 'log of probability 0', why: { fwd: String.raw`A logit 110 below the maximum gives $e^{-110} = 0$ in float32. Softmax is finite, but $\log 0 = -\infty$: the loss is $+\infty$, not NaN.`, bwd: String.raw`The log backward gives $-1/p = -\infty$, not yet NaN, and softmax backward multiplies $0 \cdot \infty$: the first NaN appears in the logits gradient, below the log where forward had Inf.`, step: 'All parameter gradients are NaN and the step propagates them into the weights.', next: 'With NaN weights, the next forward is NaN from the first layer.' } },
  fp16: { label: 'float16 overflow', why: { fwd: String.raw`An unnormalized input takes a preactivation above 65504, the float16 maximum: Inf. LayerNorm subtracts the mean, $\infty - \infty$, turning it into NaN one node later.`, bwd: 'Every gradient passing through NaN values is NaN.', step: 'All three parameters become NaN.', next: 'The next step is NaN from beginning to end.' } },
  where: { label: 'Square root inside where', why: { fwd: String.raw`The activation is $\texttt{where}(h > 0, \sqrt{h}, 0)$. Forward is clean: the $\sqrt{h}$ branch for negatives is computed (NaN), but where discards it.`, bwd: String.raw`The where backward sends zero gradient to the discarded branch; square-root backward multiplies by $1/(2\sqrt{h}) = $ NaN: $0 \cdot \text{NaN} = \text{NaN}$. It begins in backward.`, step: String.raw`$\mat{W}_2$ is downstream of the fault and stays finite; $\gamma$ and $\mat{W}_1$ become NaN.`, next: 'Although the loss at step $t$ was finite, step $t + 1$ is NaN from the first layer.' } },
};

const RUN_MIN = 40; // minutos hasta reproducir el fallo en cada ejecución de la caza

export default function NanTracer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const layers = english ? HUNT_LAYERS.map((name) => name.replace('entrada', 'input').replace('suma', 'sum')) : HUNT_LAYERS;
  const stLabel = english ? { ...ST_LABEL, ok: 'finite' } : ST_LABEL;
  const graphName = (i: number) => english ? GRAPH_EN[i] : GRAPH[i].long;
  const [mode, setMode] = useState<Mode>('phase');
  const [scKey, setScKey] = useState<ScenarioKey>('var0');
  // empieza al final: lo primero que se ve es el paso entero ya contaminado
  const stepper = useStepper(STAGES, { interval: 750, startAtEnd: true });
  // caza
  const [seed, setSeed] = useState(4);
  const [probes, setProbes] = useState<Record<number, boolean>>({}); // índice → ¿no finito?
  const [runs, setRuns] = useState(0);
  const [late, setLate] = useState(false);
  const [suggest, setSuggest] = useState(false);
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640);

  const sc = SCENARIOS[scKey];
  const snap = snapshot(sc, stepper.step);

  const origin = useMemo(() => {
    const r = makeRng(1000 + seed * 7919);
    r.uniform();
    return r.int(layers.length);
  }, [seed]);
  /** posición que una sonda ve como la primera no finita (un paso tarde, la primera capa con pesos) */
  const apparent = late ? Math.min(origin, 1) : origin;
  const nL = layers.length;
  let lo = 0;
  let hi = nL - 1;
  for (const [k, bad] of Object.entries(probes)) {
    const i = Number(k);
    if (bad) hi = Math.min(hi, i);
    else lo = Math.max(lo, i + 1);
  }
  const found = lo === hi;
  const nProbes = Object.keys(probes).length;
  const mid = Math.floor((lo + hi) / 2);
  const optimal = Math.ceil(Math.log2(nL));

  const probe = (i: number) => {
    if (found || i in probes) return;
    setProbes((p) => ({ ...p, [i]: i >= apparent }));
    setRuns((r) => r + 1);
  };
  const hookAll = () => {
    if (found) return;
    const all: Record<number, boolean> = {};
    for (let i = 0; i < nL; i++) all[i] = i >= apparent;
    setProbes(all);
    setRuns((r) => r + 1);
  };
  const newCase = (s = seed + 1) => {
    setSeed(s);
    setProbes({});
    setRuns(0);
  };

  const reset = () => {
    setMode('phase');
    setScKey('var0');
    stepper.setPlaying(false);
    stepper.setStep(STAGES - 1);
    setLate(false);
    setSuggest(false);
    newCase(4);
  };

  /* ---------------- modo fase a fase ---------------- */
  const firstBad = (arr: St[], order: number[]) => {
    for (const i of order) if (arr[i] === 'nan' || arr[i] === 'inf') return i;
    return -1;
  };
  const L = GRAPH.length;
  const fOrder = GRAPH.map((_, i) => i);
  const bOrder = [...fOrder].reverse();
  const fb = firstBad(snap.fwd, fOrder);
  const bb = firstBad(snap.bwd, bOrder);
  const nb = firstBad(snap.next, fOrder);
  const pBad = snap.pval.filter((s) => s !== 'ok').length;
  const stageLabel = (s: number) => {
    if (s === 0) return english ? 'start' : 'inicio';
    if (s <= L) return `forward t · ${s}/${L}`;
    if (s <= 2 * L) return `backward t · ${s - L}/${L}`;
    if (s === 2 * L + 1) return english ? 'optimizer step' : 'paso del optimizador';
    return `forward t + 1 · ${s - 2 * L - 1}/${L}`;
  };
  const whyText = (() => {
    if (english) {
      const why = SCENARIOS_EN[scKey].why;
      if (snap.phase === 'inicio') return 'Play the training step phase by phase. Each row is a tensor; each column a point in the step.';
      if (snap.phase === 'forward') return fb >= 0 ? why.fwd : 'All forward tensors are finite so far.';
      if (snap.phase === 'backward') return bb >= 0 ? why.bwd : 'Gradients computed so far are finite.';
      if (snap.phase === 'paso') return why.step;
      return why.next;
    }
    if (snap.phase === 'inicio') return 'Reproduce el paso de entrenamiento fase a fase. Cada fila es un tensor; cada columna, un momento del paso.';
    if (snap.phase === 'forward') return fb >= 0 ? sc.why.fwd : 'Por ahora todos los tensores del forward son finitos.';
    if (snap.phase === 'backward') return bb >= 0 ? sc.why.bwd : 'Los gradientes calculados hasta aquí son finitos.';
    if (snap.phase === 'paso') return sc.why.step;
    return sc.why.next;
  })();

  const labelW = narrow ? 84 : 150;
  const headH = narrow ? 40 : 30;
  const rowH = narrow ? 36 : 38;
  const cw = (W - labelW) / 4;
  const H = headH + L * rowH + 6;
  const colX = (c: number) => labelW + c * cw;
  const cy = (i: number) => px(headH + i * rowH + rowH / 2);
  const dotX = (c: number) => px(colX(c) + (narrow ? 10 : 18));
  const heads = english ? (narrow ? ['forward t', 'backward t', 'parameter', 'forward t+1'] : ['forward, step t', 'gradient, step t', 'parameter', 'forward, step t + 1']) : (narrow ? ['forward t', 'backward t', 'parámetro', 'forward t+1'] : ['forward, paso t', 'gradiente, paso t', 'parámetro', 'forward, paso t + 1']);

  const cell = (c: number, i: number, st: St, active: boolean, text?: string) => (
    <g key={`${c}-${i}`}>
      {active && <circle cx={dotX(c)} cy={cy(i)} r={11} fill="none" stroke="var(--accent)" strokeWidth={2} />}
      <circle cx={dotX(c)} cy={cy(i)} r={st === 'pend' ? 4 : 6.5} fill={ST_COLOR[st]} stroke={st === 'pend' ? 'var(--viz-axis)' : 'none'} />
      <text x={px(dotX(c) + 15)} y={cy(i)} dominantBaseline="middle" fontSize={narrow ? 10.5 : 11.5} fill={st === 'pend' ? 'var(--ink-3)' : 'var(--ink-2)'} fontWeight={st === 'nan' || st === 'inf' ? 650 : 400}>
        {text ?? stLabel[st]}
      </text>
    </g>
  );

  const flowArrow = (c: number, i: number, dir: 1 | -1, st: St) => {
    // flecha entre la fila i y la i + dir
    const x = dotX(c);
    const y0 = cy(i) + dir * 9;
    const y1 = cy(i + dir) - dir * 9;
    const col = st === 'pend' ? 'var(--viz-grid)' : ST_COLOR[st];
    return (
      <g key={`a${c}-${i}`}>
        <line x1={x} x2={x} y1={px(y0)} y2={px(y1 - dir * 3)} stroke={col} strokeWidth={1.6} />
        <path d={`M ${px(x - 3.5)} ${px(y1 - dir * 4)} L ${x} ${px(y1)} L ${px(x + 3.5)} ${px(y1 - dir * 4)}`} fill="none" stroke={col} strokeWidth={1.6} />
      </g>
    );
  };

  const phaseView = (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={english ? 'State of each tensor in the training step' : 'Estado de cada tensor del paso de entrenamiento'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
        {heads.map((h, c) => (
          <text key={h} x={px(colX(c) + 2)} y={narrow ? 14 : 16} fontSize={narrow ? 10 : 11} fontWeight={650} fill="var(--ink-2)">
            {narrow ? (
              <>
                <tspan x={px(colX(c) + 2)} dy={0}>
                  {h.split(' ')[0]}
                </tspan>
                <tspan x={px(colX(c) + 2)} dy={12}>
                  {h.split(' ').slice(1).join(' ') || ' '}
                </tspan>
              </>
            ) : (
              h
            )}
          </text>
        ))}
        {/* bandas de fase activa */}
        {[0, 1, 2, 3].map((c) => {
          const on = (c === 0 && snap.phase === 'forward') || (c === 1 && snap.phase === 'backward') || (c === 2 && snap.phase === 'paso') || (c === 3 && snap.phase === 'siguiente');
          return on ? <rect key={c} x={px(colX(c))} y={headH - 4} width={px(cw - 4)} height={px(L * rowH + 6)} rx={6} fill="var(--accent-softer)" /> : null;
        })}
        {GRAPH.map((n, i) => {
          const short = n.id === 'act' && sc.actShort ? sc.actShort : n.short;
          return (
            <g key={n.id}>
              <rect x={2} y={px(cy(i) - rowH / 2 + 4)} width={labelW - 10} height={rowH - 8} rx={6} fill="var(--surface-2)" stroke="var(--line)" />
              <text x={10} y={cy(i)} dominantBaseline="middle" fontSize={narrow ? 11 : 12} fill="var(--ink)" fontWeight={600} style={{ fontVariantLigatures: 'none' }}>
                {short}
              </text>
              {!narrow && (
                <text x={labelW - 14} y={cy(i)} dominantBaseline="middle" textAnchor="end" fontSize={10.5} fill="var(--ink-3)">
                  {n.id === 'act' && sc.actShort ? 'where + √' : graphName(i).replace(english ? /^the / : /^la |^el /, '')}
                </text>
              )}
            </g>
          );
        })}
        {/* flechas: forward hacia abajo, backward hacia arriba */}
        {GRAPH.slice(0, -1).map((_, i) => flowArrow(0, i, 1, snap.fwd[i + 1] === 'pend' ? 'pend' : snap.fwd[i]))}
        {GRAPH.slice(1).map((_, k) => {
          const i = k + 1;
          return flowArrow(1, i, -1, snap.bwd[i - 1] === 'pend' ? 'pend' : snap.bwd[i]);
        })}
        {GRAPH.slice(0, -1).map((_, i) => flowArrow(3, i, 1, snap.next[i + 1] === 'pend' ? 'pend' : snap.next[i]))}
        {GRAPH.map((_, i) => cell(0, i, snap.fwd[i], snap.phase === 'forward' && snap.active === i))}
        {GRAPH.map((_, i) => cell(1, i, snap.bwd[i], snap.phase === 'backward' && snap.active === i))}
        {PARAMS.map((p, j) => {
          const after = snap.phase === 'paso' || snap.phase === 'siguiente';
          const st = after ? snap.pval[j] : snap.pgrad[j];
          return cell(2, p.node, st, snap.phase === 'paso', `${after ? '' : '∇'}${p.name}${st === 'pend' || st === 'ok' || narrow ? '' : ' NaN'}`);
        })}
        {GRAPH.map((_, i) => cell(3, i, snap.next[i], snap.phase === 'siguiente' && snap.active === i))}
      </svg>
      <div style={{ marginTop: '0.4rem' }}>
        <Player stepper={stepper} label={stageLabel} />
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: english ? 'finite' : 'finito', color: ST_COLOR.ok, kind: 'dot' },
            { label: english ? 'contains ±Inf' : 'contiene ±Inf', color: ST_COLOR.inf, kind: 'dot' },
            { label: english ? 'contains NaN' : 'contiene NaN', color: ST_COLOR.nan, kind: 'dot' },
          ]}
        />
      </div>
    </div>
  );

  /* ---------------- modo caza ---------------- */
  const cellStyle = (i: number): CSSProperties => {
    const probed = i in probes;
    const bad = probes[i];
    const excluded = !found && (i < lo || i > hi);
    const isOrigin = found && i === lo;
    const sug = suggest && !found && i === mid && !probed;
    return {
      minWidth: 0,
      padding: narrow ? '0.4rem 0.1rem' : '0.45rem 0.25rem',
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: isOrigin ? 'var(--status-critical)' : sug ? 'var(--accent)' : 'var(--line)',
      borderStyle: sug ? 'dashed' : 'solid',
      background: isOrigin ? 'color-mix(in srgb, var(--status-critical) 16%, transparent)' : excluded ? 'var(--surface-sunken)' : 'var(--surface)',
      color: excluded ? 'var(--ink-3)' : 'var(--ink)',
      opacity: excluded && !probed ? 0.6 : 1,
      cursor: found || probed ? 'default' : 'pointer',
      fontWeight: 500,
      fontSize: narrow ? '0.7rem' : '0.78rem',
      fontFamily: 'var(--font-mono)',
      fontVariantLigatures: 'none',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 3,
      lineHeight: 1.1,
      boxShadow: probed ? `inset 0 -3px 0 ${bad ? 'var(--status-critical)' : 'var(--viz-1)'}` : 'none',
    };
  };
  const badge = (i: number) => {
    if (!(i in probes)) return <span style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', fontSize: '0.68rem' }}>{english ? 'probe' : 'sondear'}</span>;
    const bad = probes[i];
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: 'var(--font-sans)', fontSize: '0.68rem', color: 'var(--ink-2)', fontWeight: 650 }}>
        <span style={{ width: 8, height: 8, borderRadius: 8, background: bad ? ST_COLOR.nan : ST_COLOR.ok }} />
        {bad ? 'NaN' : english ? 'finite' : 'finito'}
      </span>
    );
  };
  const blocks = [[0], ...[1, 2, 3, 4, 5, 6].map((b) => [1, 2, 3, 4].map((k) => (b - 1) * 4 + k))];
  const huntView = (
    <div style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.15rem' }}>
        {english ? `Step ${late ? 't + 1' : 't'} gives a NaN loss. Select a position to rerun to that step with an isfinite probe on its output.` : `El paso ${late ? 't + 1' : 't'} da una pérdida NaN. Pulsa una posición para volver a ejecutar hasta ese paso con una sonda isfinite en su salida.`}
      </div>
      {blocks.map((row, r) => (
        <div key={r} style={{ display: 'grid', gridTemplateColumns: r === 0 ? 'minmax(0, 1fr)' : `${narrow ? '1.6rem' : '3.2rem'} repeat(4, minmax(0, 1fr))`, gap: narrow ? 4 : 6, alignItems: 'center' }}>
          {r > 0 && <span style={{ font: `600 ${narrow ? '0.68rem' : '0.75rem'} var(--font-sans)`, color: 'var(--ink-3)' }}>{narrow ? `b${r}` : `${english ? 'block' : 'bloque'} ${r}`}</span>}
          {row.map((i) => (
            <button key={i} type="button" style={cellStyle(i)} onClick={() => probe(i)} aria-label={`${english ? 'Probe' : 'Sondear'} ${layers[i]}`} disabled={found}>
              <span>{r === 0 ? (english ? 'input (batch data)' : 'entrada (datos del lote)') : layers[i].replace(/^b\d\./, '').replace(/suma(\d)/, english ? 'sum $1' : 'suma $1')}</span>
              {badge(i)}
            </button>
          ))}
        </div>
      ))}
      <div style={{ marginTop: '0.2rem' }}>
        <Legend
          items={[
            { label: english ? 'probe: finite output' : 'sonda: salida finita', color: ST_COLOR.ok, kind: 'dot' },
            { label: english ? 'probe: NaN output' : 'sonda: salida con NaN', color: ST_COLOR.nan, kind: 'dot' },
            { label: english ? 'excluded by probes' : 'descartada por las sondas', color: 'var(--ink-3)', kind: 'area' },
          ]}
        />
      </div>
    </div>
  );

  const huntStatus = (() => {
    if (english) {
      if (!found) return { tone: 'info' as const, text: nProbes === 0 ? `${hi - lo + 1} candidates remain. The final block output is NaN, known because the loss is NaN.` : `${hi - lo + 1} candidates remain, from ${layers[lo]} to ${layers[hi]}. ${suggest && hi - lo + 1 > 2 ? `The most informative probe is the middle one: ${layers[mid]}.` : ''}` };
      if (late && origin > 1) return { tone: 'warn' as const, text: `Probes point to ${layers[lo]}, but that is a false origin: at step $t + 1$ weights are already NaN and the first weighted layer fails for any input. The real origin was ${layers[origin]}. Probe the step where NaN first appeared.` };
      if (nProbes === nL) return { tone: 'good' as const, text: `Origin: ${layers[lo]}. Hooks at every position require only one run: if reproducing the failure is expensive, probe everything at once.` };
      return runs <= optimal ? { tone: 'good' as const, text: `Origin: ${layers[lo]}, with ${runs} probe${runs === 1 ? '' : 's'}. Bisection guarantees ${optimal} = ⌈log₂ ${nL}⌉ in the worst case.` } : { tone: 'warn' as const, text: `Origin: ${layers[lo]}, with ${runs} probes. Halving the candidate interval each time needs at most ${optimal}, regardless of origin.` };
    }
    if (!found)
      return {
        tone: 'info' as const,
        text: nProbes === 0 ? `Quedan ${hi - lo + 1} candidatas. La salida del último bloque es NaN: lo sabes porque la pérdida lo es.` : `Quedan ${hi - lo + 1} candidatas, de ${layers[lo]} a ${layers[hi]}. ${suggest && hi - lo + 1 > 2 ? `La sonda más informativa es la del medio: ${layers[mid]}.` : ''}`,
      };
    if (late && origin > 1)
      return { tone: 'warn' as const, text: `Las sondas señalan ${layers[lo]}, pero es un falso origen: en el paso $t + 1$ los pesos ya son NaN y la primera capa con pesos falla con cualquier entrada. El origen real era ${layers[origin]}. Sondea el paso en el que apareció el NaN por primera vez.` };
    const n = runs;
    if (nProbes === nL) return { tone: 'good' as const, text: `Origen: ${layers[lo]}. Con hooks en todas las posiciones basta una ejecución: si reproducir el fallo es lo caro, sondea todo a la vez.` };
    return n <= optimal
      ? { tone: 'good' as const, text: `Origen: ${layers[lo]}, con ${n} ${n === 1 ? 'sonda' : 'sondas'}. La bisección garantiza ${optimal} = ⌈log₂ ${nL}⌉ en el peor caso.` }
      : { tone: 'warn' as const, text: `Origen: ${layers[lo]}, con ${n} sondas. Partiendo siempre el intervalo de candidatas por la mitad bastan ${optimal}, sea cual sea el origen.` };
  })();

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={english ? (mode === 'phase' ? 'Play the step phase by phase and change the fault. Notice which column first turns red.' : 'Find the first nonfinite position with as few probes as possible. Then try probing one step late.') : (mode === 'phase' ? 'Reproduce el paso fase a fase y cambia de fallo. Fíjate en qué columna aparece el primer rojo.' : 'Encuentra la primera posición no finita con el menor número de sondas. Prueba después a sondear un paso tarde.')}
      controls={
        <>
          <Segmented
            label={english ? 'Mode' : 'Modo'}
            value={mode}
            options={[
              { value: 'phase', label: english ? 'Phase by phase' : 'Fase a fase' },
              { value: 'hunt', label: english ? 'Probe hunt' : 'Caza con sondas' },
            ]}
            onChange={setMode}
          />
          {mode === 'phase' ? (
            <Select
              label={english ? 'Hidden fault' : 'Fallo escondido'}
              value={scKey}
              options={(Object.keys(SCENARIOS) as ScenarioKey[]).map((k) => ({ value: k, label: english ? SCENARIOS_EN[k].label : SCENARIOS[k].label }))}
              onChange={(k) => {
                setScKey(k);
                stepper.setPlaying(false);
                stepper.setStep(STAGES - 1);
              }}
            />
          ) : (
            <>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Button variant="primary" onClick={() => newCase()}>
                  {english ? 'New case' : 'Nuevo caso'}
                </Button>
                <Button onClick={hookAll} disabled={found}>
                  {english ? 'Hooks everywhere (1 run)' : 'Hooks en todas (1 ejecución)'}
                </Button>
              </div>
              <Toggle
                label={english ? 'Probe at step $t + 1$ (one step late)' : 'Sondear en el paso $t + 1$ (un paso tarde)'}
                checked={late}
                onChange={(v) => {
                  setLate(v);
                  setProbes({});
                  setRuns(0);
                }}
                color="var(--status-serious)"
              />
              <Toggle label={english ? 'Suggest the middle probe' : 'Sugerir la sonda del medio'} checked={suggest} onChange={setSuggest} />
            </>
          )}
        </>
      }
      readouts={
        mode === 'phase' ? (
          <>
            <Readout label={english ? 'Phase' : 'Fase'} value={stageLabel(stepper.step)} />
            <Readout label={english ? 'First nonfinite, forward $t$' : 'Primer no finito, forward $t$'} value={fb >= 0 ? `${graphName(fb)} (${stLabel[snap.fwd[fb]]})` : snap.fwd.every((s) => s !== 'pend') ? (english ? 'none' : 'ninguno') : '…'} emphasis={fb >= 0} />
            <Readout label={english ? 'First nonfinite, backward $t$' : 'Primer no finito, backward $t$'} value={bb >= 0 ? `${english ? 'gradient of' : 'gradiente de'} ${graphName(bb)} (${stLabel[snap.bwd[bb]]})` : snap.bwd.every((s) => s !== 'pend') ? (english ? 'none' : 'ninguno') : '…'} emphasis={bb >= 0} />
            <Readout label={english ? 'NaN parameters after step' : 'Parámetros en NaN tras el paso'} value={snap.phase === 'paso' || snap.phase === 'siguiente' ? `${pBad} ${english ? 'of' : 'de'} ${PARAMS.length}` : '…'} />
            <Readout label={english ? 'First nonfinite, forward $t + 1$' : 'Primer no finito, forward $t + 1$'} value={nb >= 0 ? graphName(nb) : '…'} emphasis={nb >= 0} />
            <Callout tone={snap.phase === 'siguiente' ? 'warn' : 'info'}>
              <RichText text={whyText} />
            </Callout>
          </>
        ) : (
          <>
            <Readout label={english ? 'Runs to failure' : 'Ejecuciones hasta el fallo'} value={String(runs)} emphasis />
            <Readout label={english ? 'Time spent (40 min each)' : 'Tiempo invertido (40 min cada una)'} value={`${Math.floor((runs * RUN_MIN) / 60)} h ${(runs * RUN_MIN) % 60} min`} />
            <Readout label={english ? 'Remaining candidates' : 'Candidatas restantes'} value={found ? '1' : String(hi - lo + 1)} />
            <Readout label={english ? 'Worst case with bisection' : 'Peor caso con bisección'} value={`⌈log₂ ${nL}⌉ = ${optimal} ${english ? 'probes' : 'sondas'}`} />
            <Callout tone={huntStatus.tone}>
              <RichText text={huntStatus.text} />
            </Callout>
          </>
        )
      }
    >
      {mode === 'phase' ? phaseView : huntView}
    </Widget>
  );
}
