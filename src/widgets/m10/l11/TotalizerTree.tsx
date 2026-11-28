import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Callout, Legend, Player, useStepper, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { buildTotalizer, unitPropagate, seqCounterSize, binom } from './lib';

/*
  Interactivo 2 de m10-l11: el totalizador por dentro.
  Pregunta: ¿cómo consigue la propagación unitaria, con cláusulas locales, imponer «a lo sumo k» en cuanto hay k
  entradas verdaderas?
  Árbol binario de contadores unarios (Bailleux y Boufkhad, 2003). El lector enciende o apaga entradas; la propagación
  unitaria (lib.ts, unitPropagate sobre buildTotalizer) enciende bits de abajo arriba y, al llegar a k, baja hasta las
  hojas y fuerza a 0 las entradas libres. El reproductor muestra el orden en que se deducen los literales.
*/

type In = 0 | 1 | -1; // libre, verdadera, falsa

const COL = { on: VIZ(1), off: VIZ(8), forced: VIZ(2), bound: VIZ(5) };
const fmtBig = (x: number) => (x >= 1e6 ? x.toExponential(2).replace('e+', ' · 10^') : String(x));

export default function TotalizerTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [n, setN] = useState(8);
  const [k, setK] = useState(3);
  const [trunc, setTrunc] = useState(false);
  const [inputs, setInputs] = useState<In[]>(() => [1, 0, 0, 1, 0, 1, 0, 0]);
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();

  const T = useMemo(() => buildTotalizer(n, k, trunc), [n, k, trunc]);
  const units = inputs.slice(0, n).flatMap((s, i) => (s === 1 ? [[i + 1]] : s === -1 ? [[-(i + 1)]] : []));
  const up = useMemo(() => unitPropagate(T.nVars, [...T.clauses, ...units]), [T, units.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  // la traza sin las cláusulas unitarias de la entrada (son tuyas) ni la de la cota
  const trace = useMemo(() => up.trace.filter((t) => t.reason < T.clauses.length && t.reason !== T.bound), [up, T]);
  const st = useStepper(trace.length + 1, { interval: 260, startAtEnd: true });
  useEffect(() => {
    st.setPlaying(false);
    st.setStep(trace.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trace]);
  const step = Math.min(st.step, trace.length);

  // valor de cada variable tras los primeros `step` pasos de la traza
  const shown = useMemo(() => {
    const val = new Int8Array(T.nVars + 1);
    inputs.slice(0, n).forEach((s, i) => (val[i + 1] = s));
    if (T.bound >= 0) val[Math.abs(T.clauses[T.bound][0])] = -1;
    for (let i = 0; i < step; i++) {
      const l = trace[i].lit;
      val[Math.abs(l)] = l > 0 ? 1 : -1;
    }
    return val;
  }, [T, inputs, n, trace, step]);
  const lastLit = step > 0 ? trace[step - 1].lit : 0;

  const nTrue = inputs.slice(0, n).filter((s) => s === 1).length;
  const nFree = inputs.slice(0, n).filter((s) => s === 0).length;
  const forced = up.conflict < 0 ? inputs.slice(0, n).filter((s, i) => s === 0 && up.val[i + 1] === -1).length : 0;
  const gacOk = nTrue > k ? up.conflict >= 0 : nTrue === k ? forced === nFree : forced === 0 && up.conflict < 0;

  const toggle = (i: number) => {
    const next = inputs.slice();
    next[i] = next[i] === 0 ? 1 : next[i] === 1 ? -1 : 0;
    setInputs(next);
  };
  const resize = (nn: number) => {
    const next: In[] = Array.from({ length: nn }, (_, i) => inputs[i] ?? 0);
    setInputs(next);
    setN(nn);
    if (k > nn - 1) setK(nn - 1);
  };

  // geometría: hojas abajo, raíz arriba
  const W = Math.max(280, width);
  const depth = T.nodes[T.root].depth;
  const levelGap = narrow ? 48 : 56;
  const top = 26;
  const H = top + depth * levelGap + 46;
  const xs: number[] = new Array(T.nodes.length);
  T.nodes.forEach((nd, i) => {
    xs[i] = nd.left < 0 ? ((nd.lo + 0.5) * W) / n : (xs[nd.left] + xs[nd.right]) / 2;
  });
  const Y = (d: number) => r2(top + (depth - d) * levelGap);
  const bw = Math.max(7, Math.min(narrow ? 10 : 13, (W / n) * 0.42));
  const bh = narrow ? 13 : 15;
  const leafR = Math.max(8, Math.min(narrow ? 10 : 13, (W / n) * 0.36));

  const els: ReactElement[] = [];
  T.nodes.forEach((nd, idx) => {
    if (nd.left < 0) return;
    for (const ch of [nd.left, nd.right]) {
      const c = T.nodes[ch];
      els.push(<line key={`e${idx}-${ch}`} x1={r2(xs[idx])} y1={r2(Y(nd.depth) + bh / 2)} x2={r2(xs[ch])} y2={r2(c.left < 0 ? Y(0) - leafR : Y(c.depth) - bh / 2)} stroke="var(--ink-3)" strokeWidth={1.1} />);
    }
  });
  T.nodes.forEach((nd, idx) => {
    if (nd.left < 0) {
      const i = nd.lo;
      const s = inputs[i];
      const v = shown[i + 1];
      const isForced = s === 0 && v === -1;
      const fill = v === 1 ? COL.on : isForced ? `color-mix(in srgb, ${COL.forced} 30%, var(--viz-surface))` : s === -1 ? 'color-mix(in srgb, var(--ink-3) 30%, var(--viz-surface))' : 'var(--viz-surface)';
      els.push(
        <g key={`l${i}`} style={{ cursor: 'pointer' }} onClick={() => toggle(i)} role="button" aria-label={(locale === 'en' ? `input x${i + 1}` : `entrada x${i + 1}`)}>
          <circle cx={r2(xs[idx])} cy={Y(0)} r={leafR} fill={fill} stroke={isForced ? COL.forced : lastLit === -(i + 1) ? 'var(--accent)' : 'var(--ink-2)'} strokeWidth={isForced ? 2.2 : 1.3} strokeDasharray={isForced ? '3 2' : undefined} />
          <text x={r2(xs[idx])} y={r2(Y(0) + 4)} textAnchor="middle" style={{ font: `600 ${narrow ? 10 : 11}px var(--font-sans)`, fill: v === 1 ? 'var(--viz-surface)' : 'var(--ink)' }}>
            {v === 1 ? '1' : v === -1 ? '0' : '·'}
          </text>
          <text x={r2(xs[idx])} y={r2(Y(0) + leafR + 13)} textAnchor="middle" style={{ font: `italic ${narrow ? 10 : 11}px var(--font-serif, serif)`, fill: 'var(--ink-2)' }}>
            {`x${i + 1}`}
          </text>
        </g>,
      );
      return;
    }
    const m = nd.out.length;
    const x0 = xs[idx] - (m * bw) / 2;
    const y0 = Y(nd.depth) - bh / 2;
    nd.out.forEach((varId, t) => {
      const v = shown[varId];
      const isBound = idx === T.root && t === k;
      const isLast = Math.abs(lastLit) === varId;
      const fill = v === 1 ? COL.on : v === -1 ? `color-mix(in srgb, ${COL.off} 22%, var(--viz-surface))` : 'var(--viz-surface)';
      els.push(
        <g key={`b${idx}-${t}`}>
          <rect x={r2(x0 + t * bw)} y={r2(y0)} width={r2(bw)} height={bh} fill={fill} stroke={isLast ? 'var(--accent)' : isBound ? COL.bound : 'var(--ink-3)'} strokeWidth={isLast || isBound ? 2 : 0.9} />
          {v === -1 && <line x1={r2(x0 + t * bw + 2)} y1={r2(y0 + bh - 2)} x2={r2(x0 + (t + 1) * bw - 2)} y2={r2(y0 + 2)} stroke={COL.off} strokeWidth={1.2} />}
        </g>,
      );
    });
    els.push(
      <text key={`c${idx}`} x={r2(x0 - 4)} y={r2(Y(nd.depth) + 4)} textAnchor="end" style={{ font: `${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--ink-3)' }}>
        {nd.hi - nd.lo}
      </text>,
    );
  });
  if (T.bound >= 0) {
    const rt = T.nodes[T.root];
    const m = rt.out.length;
    const bx = xs[T.root] - (m * bw) / 2 + (k + 0.5) * bw;
    els.push(
      <text key="bound" x={r2(bx)} y={r2(Y(rt.depth) - bh / 2 - 6)} textAnchor="middle" style={{ font: `600 ${narrow ? 10 : 11}px var(--font-sans)`, fill: COL.bound }}>
        {`¬r${k + 1}`}
      </text>,
    );
  }

  const full = useMemo(() => buildTotalizer(n, k, false), [n, k]);
  const truncated = useMemo(() => buildTotalizer(n, k, true), [n, k]);
  const seq = seqCounterSize(n, k);

  const traceText = (() => {
    if (step === 0) return tr("Estado de partida: solo tus entradas y la cota ¬r", "Initial state: only your inputs and bound ¬r") + (k + 1) + tr(" en la raíz.", " at the root.");
    const l = trace[step - 1].lit;
    const v = Math.abs(l);
    if (v <= n) return (locale === 'en' ? `Step ${step}: propagation forces x${v} = ${l > 0 ? 1 : 0}.` : `Paso ${step}: la propagación fuerza x${v} = ${l > 0 ? 1 : 0}.`);
    const nd = T.nodes.find((q) => q.out.includes(v))!;
    const t = nd.out.indexOf(v) + 1;
    return (locale === 'en' ? `Step ${step}: at the node for inputs x${nd.lo + 1}..x${nd.hi}, “at least ${t}” becomes ${l > 0 ? 'true' : 'false'}.` : `Paso ${step}: en el nodo de las entradas x${nd.lo + 1}..x${nd.hi}, «al menos ${t}» pasa a ${l > 0 ? 'verdadero' : 'falso'}.`);
  })();

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setN(8);
        setK(3);
        setTrunc(false);
        setInputs([1, 0, 0, 1, 0, 1, 0, 0]);
      }}
      hint={tr("Pulsa una hoja para ponerla a 1, a 0 o dejarla libre. Reproduce la propagación paso a paso con el reproductor.", "Select a leaf to set it to 1, 0 or free. Play propagation step by step with the player.")}
      controls={
        <>
          <Slider label={tr("Entradas n", "Inputs n")} value={n} min={2} max={16} step={1} onChange={(v) => resize(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={tr("Cota k (a lo sumo k)", "Bound k (at most k)")} value={k} min={1} max={n - 1} step={1} onChange={(v) => setK(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Toggle label={tr("Truncar cada nodo a k + 1 salidas", "Truncate each node to k + 1 outputs")} checked={trunc} onChange={setTrunc} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setInputs(new Array(n).fill(0))}>{tr("Vaciar", "Clear")}</Button>
            <Button onClick={() => setInputs(Array.from({ length: n }, (_, i) => (i < k + 1 ? 1 : 0)))}>{tr("k + 1 a 1", "Set k + 1 to 1")}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Entradas a 1 · libres · forzadas a 0", "Inputs at 1 · free · forced to 0")} value={`${nTrue} · ${nFree} · ${forced}`} emphasis />
          <Readout label={tr("Totalizador completo (GAC): aux. · cláusulas", "Full totalizer (GAC): aux. · clauses")} value={`${full.nVars - n} · ${full.clauses.length}`} />
          <Readout label={tr("Totalizador truncado (GAC): aux. · cláusulas", "Truncated totalizer (GAC): aux. · clauses")} value={`${truncated.nVars - n} · ${truncated.clauses.length}`} />
          <Readout label={tr("Contador secuencial de Sinz (GAC): aux. · cláusulas", "Sinz sequential counter (GAC): aux. · clauses")} value={`${seq.aux} · ${seq.clauses}`} />
          <Readout label={(locale === 'en' ? `No auxiliaries (GAC): C(${n}, ${k + 1}) clauses` : `Sin auxiliares (GAC): C(${n}, ${k + 1}) cláusulas`)} value={fmtBig(binom(n, k + 1))} />
          <Callout tone={gacOk ? 'good' : 'warn'}>
            {up.conflict >= 0
              ? (locale === 'en' ? `There are ${nTrue} inputs set to 1, more than k = ${k}: propagation reaches the empty clause.` : `Hay ${nTrue} entradas a 1, más de k = ${k}: la propagación llega a la cláusula vacía.`)
              : nTrue === k
                ? (locale === 'en' ? `Exactly k = ${k} inputs are 1 and propagation forces the ${nFree} free ones to 0: generalized arc consistency.` : `Hay exactamente k = ${k} entradas a 1 y la propagación fuerza a 0 las ${nFree} libres: consistencia de arco generalizada.`)
                : (locale === 'en' ? `With ${nTrue} < k inputs at 1 there is nothing to deduce, and propagation deduces nothing about the inputs.` : `Con ${nTrue} < k entradas a 1 no hay nada que deducir, y la propagación no deduce nada sobre las entradas.`)}
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} role="img" aria-label={tr("Árbol del totalizador con sus contadores unarios", "Totalizer tree with unary counters")}>
          {els}
        </svg>
        <Player locale={locale} stepper={st} label={(s) => (locale === 'en' ? `step ${Math.min(s, trace.length)} / ${trace.length}` : `paso ${Math.min(s, trace.length)} / ${trace.length}`)} />
        <p style={{ font: '13px var(--font-sans)', color: 'var(--ink-2)', margin: '0.35rem 0 0.4rem', minHeight: '2.6em' }}>{traceText}</p>
        <Legend
          items={[
            { label: tr("bit «al menos t» verdadero", "true “at least t” bit"), color: COL.on, kind: 'area' },
            { label: tr("bit falso", "false bit"), color: COL.off, kind: 'area' },
            { label: tr("entrada forzada a 0 por la propagación", "input forced to 0 by propagation"), color: COL.forced, kind: 'dash' },
            { label: tr('cota: el bit k + 1 de la raíz es falso', 'bound: the root’s k + 1 bit is false'), color: COL.bound, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
