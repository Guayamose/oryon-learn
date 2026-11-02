import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Legend, RichText, useWidth, useNarrow, useAnimationFrame, num } from '@/widgets/kit';
import { PD_PRESETS, pdState, primalDual, px } from './lib';

/*
  Interactivo 2 de m08-l32: crecimiento dual del método primal-dual para cobertura de conjuntos.
  Pregunta: ¿por qué el coste de lo que elige el algoritmo nunca pasa de f veces el dual?
  Arriba, la variable dual y_e de cada elemento: todas las de los elementos sin cubrir crecen a la vez. En medio, la
  matriz de incidencia (filas = conjuntos, columnas = elementos). A la derecha, la holgura de cada conjunto: lo pagado
  sum_{e in S} y_e frente a su coste c_S. Cuando se llena, el conjunto se ajusta, entra y congela sus elementos. Abajo,
  la cadena de desigualdades dual <= OPT <= coste <= f · dual, con los valores del instante actual.
*/

type Key = keyof typeof PD_PRESETS;
const ORANGE = 'var(--viz-2)';
const BLUE = 'var(--viz-1)';
/** Instante inicial: tres cuartos del primer ajuste, para que el crecimiento ya se vea en marcha. */
const tau0 = (k: Key) => 0.75 * primalDual(PD_PRESETS[k].inst).events[0].t;

export default function PrimalDualGrowth() {
  const [key, setKey] = useState<Key>('conjuntos');
  const [tau, setTau] = useState(() => tau0('conjuntos'));
  const [playing, setPlaying] = useState(false);
  const [prune, setPrune] = useState(false);
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();

  const inst = PD_PRESETS[key].inst;
  const run = useMemo(() => primalDual(inst), [inst]);
  const tEnd = run.events[run.events.length - 1].t;
  const st = pdState(inst, run, tau);
  const done = tau >= tEnd - 1e-9;
  const finalSets = done && prune ? run.pruned : st.entered;
  const primal = finalSets.reduce((a, j) => a + inst.sets[j].cost, 0);

  useAnimationFrame(
    (_t, dt) => {
      const nt = Math.min(tEnd, tau + Math.min(dt, 0.05) * (tEnd / 7));
      setTau(nt);
      if (nt >= tEnd) setPlaying(false);
    },
    playing,
  );

  const load = (k: Key) => {
    setKey(k);
    setTau(tau0(k));
    setPlaying(false);
  };
  const reset = () => {
    load('conjuntos');
    setPrune(false);
  };
  const nextEvent = () => {
    setPlaying(false);
    const ev = run.events.find((e) => e.t > tau + 1e-9);
    if (ev) setTau(ev.t);
  };

  // ---------- geometría ----------
  const nE = inst.elems.length;
  const m = inst.sets.length;
  const labW = narrow ? 40 : 56;
  const slackW = narrow ? 84 : 170;
  const gap = narrow ? 8 : 16;
  const matW = Math.max(120, W - labW - slackW - gap);
  const colW = matW / nE;
  const barTop = 18;
  const barH = narrow ? 70 : 88;
  const elemLab = barTop + barH + 14;
  const rowTop = elemLab + 10;
  const rowH = narrow ? 22 : 25;
  const H = rowTop + rowH * m + 8;
  const yMax = Math.max(...run.freeze) * 1.08;
  const cMax = Math.max(...inst.sets.map((S) => S.cost));
  const cx = (e: number) => px(labW + colW * (e + 0.5));
  const lastEv = [...run.events].reverse().find((e) => e.t <= tau + 1e-9);

  const duals = inst.elems.map((nm, e) => {
    const h = (st.y[e] / yMax) * barH;
    const active = run.freeze[e] > tau + 1e-9;
    const bw = Math.min(26, colW * 0.6);
    return (
      <g key={`d${e}`}>
        <rect x={px(cx(e) - bw / 2)} y={px(barTop + barH - h)} width={px(bw)} height={px(h)} fill={active ? BLUE : 'var(--ink-3)'} fillOpacity={active ? 0.85 : 0.45} />
        <text x={cx(e)} y={elemLab} textAnchor="middle" style={{ font: `600 ${narrow ? 9.5 : 11}px var(--font-sans)`, fill: active ? BLUE : 'var(--ink-3)' }}>
          {nm}
        </text>
      </g>
    );
  });

  const rows = inst.sets.map((S, j) => {
    const y0 = rowTop + rowH * j;
    const entered = st.entered.includes(j);
    const prunedOut = done && prune && entered && !run.pruned.includes(j);
    const paid = st.paid[j];
    const sw = ((slackW - (narrow ? 8 : 52)) * S.cost) / cMax;
    const fillW = Math.min(sw, (sw * paid) / S.cost);
    const sx = labW + matW + gap;
    return (
      <g key={`r${j}`}>
        {entered && <rect x={0} y={y0 + 1} width={labW + matW} height={rowH - 2} rx={4} fill={ORANGE} fillOpacity={prunedOut ? 0.05 : 0.14} />}
        <line x1={labW} x2={labW + matW} y1={px(y0 + rowH / 2)} y2={px(y0 + rowH / 2)} stroke="var(--viz-grid)" strokeWidth={1} />
        <text x={4} y={px(y0 + rowH / 2)} dominantBaseline="central" style={{ font: `${entered ? 700 : 500} ${narrow ? 10 : 11.5}px var(--font-sans)`, fill: entered ? ORANGE : 'var(--ink-2)', textDecoration: prunedOut ? 'line-through' : undefined }}>
          {narrow ? S.label : `${S.label} · ${num(S.cost, S.cost % 1 ? 1 : 0)}`}
        </text>
        {S.elems.map((e) => {
          const active = run.freeze[e] > tau + 1e-9;
          return <circle key={e} cx={cx(e)} cy={px(y0 + rowH / 2)} r={narrow ? 4.5 : 5.5} fill={active ? BLUE : entered ? ORANGE : 'var(--ink-3)'} fillOpacity={active ? 1 : 0.8} />;
        })}
        <rect x={px(sx)} y={px(y0 + 5)} width={px(sw)} height={rowH - 10} rx={3} fill="none" stroke={entered ? ORANGE : 'var(--ink-3)'} strokeWidth={1.2} />
        <rect x={px(sx)} y={px(y0 + 5)} width={px(fillW)} height={rowH - 10} rx={3} fill={entered ? ORANGE : BLUE} fillOpacity={entered ? 0.85 : 0.55} />
        {!narrow && (
          <text x={px(sx + sw + 4)} y={px(y0 + rowH / 2)} dominantBaseline="central" style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {`${num(Math.min(paid, S.cost), 2)}/${num(S.cost, S.cost % 1 ? 1 : 0)}`}
          </text>
        )}
      </g>
    );
  });

  // ---------- cadena de desigualdades ----------
  const chainW = W;
  const chainH = 78;
  const fd = run.f * st.dual;
  const top = Math.max(fd, run.opt, primal, 1) * 1.05;
  const xs = (v: number) => px(10 + ((chainW - 20) * v) / top);
  const marks: { v: number; label: string; color: string; dashed?: boolean }[] = [
    { v: st.dual, label: 'dual', color: BLUE },
    { v: run.opt, label: 'OPT', color: 'var(--ink)' },
    { v: primal, label: 'coste', color: ORANGE },
    { v: fd, label: `${run.f}·dual`, color: 'var(--ink-2)', dashed: true },
  ];
  const sortedMarks = [...marks].sort((a, b) => a.v - b.v);
  const placed: { x: number; row: number }[] = [];
  const markEls = sortedMarks.map((mk, i) => {
    const x = xs(mk.v);
    let row = 0;
    while (placed.some((p) => p.row === row && Math.abs(p.x - x) < 48)) row++;
    placed.push({ x, row });
    return (
      <g key={`m${i}`}>
        <line x1={x} x2={x} y1={31} y2={47} stroke={mk.color} strokeWidth={2.2} strokeDasharray={mk.dashed ? '4 3' : undefined} />
        <text x={Math.min(chainW - 22, Math.max(22, x))} y={[12, 62, 25, 75][row % 4]} textAnchor="middle" style={{ font: '600 10.5px var(--font-sans)', fill: mk.color }}>
          {mk.label}
        </text>
      </g>
    );
  });

  const explain = (() => {
    if (tau < 1e-9) return 'Al empezar, todas las $y_e$ valen 0 y ningún conjunto está ajustado. Pulsa «Reproducir»: las variables duales de los elementos sin cubrir suben a la vez.';
    if (!done) {
      const names = lastEv ? lastEv.sets.map((j) => inst.sets[j].label).join(', ') : '';
      return `Instante $\\tau = ${num(tau, 2)}$. ${lastEv ? `Se ajustó ${names}: entra en la solución y sus elementos dejan de crecer. ` : ''}Cada conjunto paga con la suma de las $y_e$ de sus elementos; el primero cuya barra se llene será el siguiente en entrar. En ningún momento una barra pasa de su coste: eso es la factibilidad dual.`;
    }
    const ratio = primal / st.dual;
    return `Todo cubierto. Cada conjunto elegido está ajustado, así que su coste es la suma de las $y_e$ de sus elementos, y cada $y_e$ se cuenta como mucho $f = ${run.f}$ veces: coste $= ${num(primal, 2)} \\le ${run.f} \\cdot ${num(st.dual, 2)}$ (cociente coste/dual ${num(ratio, 2)}). El dual factible es una cota inferior de OPT $= ${num(run.opt, 1)}$.${key === 'k33' && !prune ? ' En $K_{3,3}$ los seis vértices se ajustan a la vez y el coste es exactamente el doble del óptimo: el factor 2 es ajustado. Activa la poda inversa.' : ''}`;
  })();

  return (
    <Widget
      onReset={reset}
      hint="Reproduce el crecimiento o avanza de ajuste en ajuste. Compara las barras de holgura con las variables duales de arriba."
      controls={
        <>
          <Segmented<Key>
            label="Instancia"
            value={key}
            onChange={load}
            options={(Object.keys(PD_PRESETS) as Key[]).map((k) => ({ value: k, label: PD_PRESETS[k].label }))}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              onClick={() => {
                if (done) setTau(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? 'Pausa' : done ? 'Repetir' : 'Reproducir'}
            </Button>
            <Button onClick={nextEvent} disabled={done}>
              Siguiente ajuste
            </Button>
          </div>
          <Slider
            label="Tiempo dual $\tau$"
            value={tau}
            min={0}
            max={tEnd}
            step={tEnd / 400}
            onChange={(v) => {
              setPlaying(false);
              setTau(v);
            }}
            format={(v) => num(v, 2)}
          />
          <Toggle label="Poda inversa al final" checked={prune} onChange={setPrune} color={ORANGE} />
        </>
      }
      readouts={
        <>
          <Readout label="Dual $\sum_e y_e$" value={num(st.dual, 3)} color={BLUE} emphasis />
          <Readout label="Coste primal" value={num(primal, 2)} color={ORANGE} />
          <Readout label={`$f \\cdot$ dual, con $f = ${run.f}$`} value={num(fd, 3)} />
          <Readout label="Óptimo entero" value={num(run.opt, 1)} />
          <Readout label="Conjuntos elegidos" value={finalSets.length ? finalSets.map((j) => inst.sets[j].label).join(' ') : 'ninguno'} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label="Variables duales de los elementos, matriz de incidencia y holgura de cada conjunto" style={{ display: 'block', maxWidth: '100%' }}>
          <text x={labW} y={11} style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {key === 'conjuntos' ? 'yₑ de cada elemento' : 'yₑ de cada arista'}
          </text>
          <text x={labW + matW + gap} y={11} style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {narrow ? 'pagado / coste' : 'holgura: pagado / coste'}
          </text>
          <line x1={labW} x2={labW + matW} y1={barTop + barH} y2={barTop + barH} stroke="var(--ink-3)" strokeWidth={1} />
          {duals}
          {rows}
        </svg>
        <svg width={chainW} height={chainH} role="img" aria-label="Cadena dual, óptimo, coste primal y f veces el dual" style={{ display: 'block', maxWidth: '100%', marginTop: 4 }}>
          <line x1={10} x2={chainW - 10} y1={39} y2={39} stroke="var(--ink-3)" strokeWidth={1} />
          {markEls}
        </svg>
        <Legend
          items={[
            { label: 'elemento sin cubrir (su $y_e$ crece)', color: BLUE, kind: 'dot' },
            { label: 'conjunto ajustado: entra', color: ORANGE, kind: 'area' },
            { label: 'elemento cubierto (congelado)', color: 'var(--ink-3)', kind: 'dot' },
          ]}
        />
        <div style={{ marginTop: '0.45rem', minHeight: '5.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
