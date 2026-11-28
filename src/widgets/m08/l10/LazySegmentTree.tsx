import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Toggle, Readout, Legend, Player, Callout, ControlGroup, useStepper, RichText, useWidth, useNarrow } from '@/widgets/kit';
import { SEG_N, isId, log2floor, px, segBuild, segRange, segRun, sgn, tagText, type SegFrame, type SegOp, type SegState } from './lib';
import { englishRangeMessage } from './englishRangeMessage';

/*
  Interactivo 2 de m08-l10: árbol de segmentos con etiquetas perezosas.
  Pregunta: ¿cuándo bajan las etiquetas y qué pasa si se componen mal?
  Mínimo por rangos con dos actualizaciones de rango: sumar v y asignar v. Cada operación se descompone en fotogramas
  (visitar, aplicar etiqueta, empujar, recombinar). Las hojas que quedan bajo una etiqueta pendiente están desfasadas
  respecto al array real, y solo se corrigen cuando una operación baja por ellas. Con la composición incorrecta activada,
  una asignación conserva la suma pendiente anterior, y las consultas que bajan por ese nodo dan resultados falsos.
*/

const A0 = [5, 8, 6, 3, 9, 2, 7, 4, 6, 1, 8, 5, 3, 9, 7, 2];
const PRE: SegOp = { kind: 'add', l: 2, r: 12, v: 3 };

const initial = () => {
  const s = segRun(segBuild(A0), PRE, false).final;
  const naive = A0.map((x, i) => (i >= PRE.l && i <= PRE.r ? x + 3 : x));
  return { s, naive };
};

interface LogEntry {
  l: number;
  r: number;
  got: number;
  truth: number;
}

const KIND_COLOR: Record<string, string> = {
  full: 'var(--viz-3)',
  push: 'var(--viz-2)',
  pull: 'var(--viz-2)',
  out: 'var(--ink-3)',
};

export default function LazySegmentTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [base, setBase] = useState<SegState>(() => initial().s);
  const [naive, setNaive] = useState<number[]>(() => initial().naive);
  const [frames, setFrames] = useState<SegFrame[]>([]);
  const [l, setL] = useState(4);
  const [r, setR] = useState(11);
  const [v, setV] = useState(5);
  const [buggy, setBuggy] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const stepper = useStepper(Math.max(1, frames.length), { interval: 850 });
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  const lo = Math.min(l, r);
  const hi = Math.max(l, r);
  const frame: SegFrame | null = frames.length ? frames[Math.min(stepper.step, frames.length - 1)] : null;
  const finalState = frames.length ? frames[frames.length - 1].s : base;
  const s = frame ? frame.s : base;

  const run = (op: SegOp) => {
    const out = segRun(finalState, op, buggy);
    setBase(finalState);
    setFrames(out.frames);
    stepper.setStep(0);
    stepper.setPlaying(true);
    if (op.kind === 'min') {
      const truth = Math.min(...naive.slice(op.l, op.r + 1));
      setLog((g) => [{ l: op.l, r: op.r, got: out.result!, truth }, ...g].slice(0, 5));
    } else {
      setNaive((nv) => nv.map((x, i) => (i < op.l || i > op.r ? x : op.kind === 'add' ? x + op.v : op.v)));
    }
  };
  const reset = () => {
    const ini = initial();
    setBase(ini.s);
    setNaive(ini.naive);
    setFrames([]);
    stepper.reset();
    setL(4);
    setR(11);
    setV(5);
    setBuggy(false);
    setLog([]);
  };

  // ---------- geometría ----------
  const m = { l: 6, r: 6 };
  const plotW = w - m.l - m.r;
  const cw = plotW / SEG_N;
  const dy = narrow ? 48 : 54;
  const nodeH = narrow ? 20 : 22;
  const top = 8;
  const leafY = top + 4 * dy;
  const arrY = leafY + nodeH + 30;
  const cellH = narrow ? 22 : 26;
  const H = arrY + cellH + 34;
  const fs = narrow ? 10 : 12;

  const nodeBox = (node: number) => {
    const d = log2floor(node);
    const [a, b] = segRange(node);
    const cx = m.l + ((a + b + 1) / 2) * cw;
    const span = (b - a + 1) * cw;
    const wBox = Math.min(span - 4, d === 4 ? span - 3 : 58);
    return { cx: px(cx), y: px(top + d * dy), w: px(wBox), d };
  };

  const visited = new Set(frame ? frame.visited : []);
  const touched = new Set(frame ? frame.touched : []);
  const cur = frame ? frame.cur : 0;
  const curKind = frame ? frame.kind : 'start';

  // nodo desfasado: hay alguna etiqueta pendiente en un antecesor (su valor guardado aún no la incluye)
  const stale = (node: number) => {
    for (let a = node >> 1; a >= 1; a >>= 1) if (!isId(s.tag[a])) return true;
    return false;
  };
  const pending = useMemo(() => s.tag.filter((t, i) => i >= 1 && i < SEG_N && !isId(t)).length, [s]);
  const wrong = log.filter((e) => e.got !== e.truth).length;
  const last = log[0];
  const done = frames.length > 0 && stepper.step === frames.length - 1;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Run an update and then a query that descends through the same place. With incorrect composition, try “Assign” on [4, 11] and then the minimum on [6, 6]." : "Lanza una actualización y después una consulta que baje por el mismo sitio. Con la composición incorrecta, prueba «Asignar» en [4, 11] y luego el mínimo en [6, 6]."}
      controls={
        <>
          <ControlGroup title={en ? "Range" : "Rango"}>
            <Slider label={en ? "Endpoint $l$" : "Extremo $l$"} value={l} min={0} max={15} step={1} onChange={setL} format={(x) => String(x)} color="var(--viz-1)" />
            <Slider label={en ? "Endpoint $r$" : "Extremo $r$"} value={r} min={0} max={15} step={1} onChange={setR} format={(x) => String(x)} color="var(--viz-1)" />
          </ControlGroup>
          <Slider label={en ? "Value $v$" : "Valor $v$"} value={v} min={-5} max={9} step={1} onChange={setV} format={sgn} color="var(--viz-5)" />
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => run({ kind: 'add', l: lo, r: hi, v })}>{`${en ? 'Add' : 'Sumar'} ${sgn(v)}`}</Button>
            <Button onClick={() => run({ kind: 'set', l: lo, r: hi, v })}>{`${en ? 'Assign' : 'Asignar'} ${sgn(v)}`}</Button>
            <Button variant="primary" onClick={() => run({ kind: 'min', l: lo, r: hi })}>
              {`${en ? 'Minimum in' : 'Mínimo en'} [${lo}, ${hi}]`}
            </Button>
          </div>
          <Toggle label={en ? "Incorrect composition" : "Composición incorrecta"} checked={buggy} onChange={setBuggy} color="var(--viz-8)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Nodes visited" : "Nodos visitados"} value={frame ? `${frame.visited.length} ${en ? 'of' : 'de'} 31` : '0'} color="var(--viz-2)" />
          <Readout label={en ? "Pending tags" : "Etiquetas pendientes"} value={String(pending)} color="var(--viz-5)" />
          {last && <Readout label={`${en ? 'Last query' : 'Última consulta'}, [${last.l}, ${last.r}]`} value={done || frames.length === 0 ? `${last.got} (${en ? 'actual' : 'real'} ${last.truth})` : '…'} emphasis />}
          <Readout label={en ? "Incorrect queries" : "Consultas erróneas"} value={`${wrong} ${en ? 'of' : 'de'} ${log.length}`} color={wrong ? 'var(--viz-8)' : undefined} />
          {wrong > 0 && (
            <Callout tone="warn">
              <RichText text={en ? "An assignment inherited an earlier addition: when pushed, the children receive $v$ plus that addition." : "Una asignación ha heredado una suma anterior: al empujarla, los hijos reciben $v$ más esa suma."} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={H} role="img" aria-label={en ? "Segment tree with 16 leaves, minima and pending tags" : "Árbol de segmentos de 16 hojas con mínimos y etiquetas pendientes"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* aristas */}
          {Array.from({ length: SEG_N - 1 }, (_, k) => k + 1).flatMap((node) =>
            [2 * node, 2 * node + 1].map((c) => {
              const a = nodeBox(node);
              const b = nodeBox(c);
              const on = visited.has(node) && visited.has(c);
              return (
                <line key={`e${c}`} x1={a.cx} y1={px(a.y + nodeH)} x2={b.cx} y2={b.y} stroke={on ? 'var(--viz-2)' : 'var(--ink-3)'} strokeWidth={on ? 2 : 1} opacity={on ? 0.85 : 0.45} />
              );
            }),
          )}
          {/* nodos */}
          {Array.from({ length: 2 * SEG_N - 1 }, (_, k) => k + 1).map((node) => {
            const { cx, y, w: bw } = nodeBox(node);
            const isCur = node === cur;
            const vis = visited.has(node);
            const kc = isCur ? KIND_COLOR[curKind] ?? 'var(--ink-2)' : undefined;
            const st = stale(node);
            const tag = node < SEG_N ? s.tag[node] : null;
            const fill = isCur
              ? `color-mix(in srgb, ${kc} 30%, var(--viz-surface))`
              : touched.has(node)
                ? 'color-mix(in srgb, var(--viz-5) 18%, var(--viz-surface))'
                : vis
                  ? 'color-mix(in srgb, var(--viz-2) 9%, var(--viz-surface))'
                  : 'var(--viz-surface)';
            return (
              <g key={`n${node}`}>
                <rect
                  x={px(cx - bw / 2)}
                  y={y}
                  width={bw}
                  height={nodeH}
                  rx={5}
                  fill={fill}
                  stroke={isCur ? kc : st ? 'var(--ink-3)' : vis ? 'var(--viz-2)' : 'var(--ink-3)'}
                  strokeWidth={isCur ? 2.5 : vis ? 1.4 : 1}
                  strokeDasharray={st || (isCur && curKind === 'out') ? '3 2' : undefined}
                  style={{ transition: 'fill 0.25s' }}
                />
                <text x={cx} y={px(y + nodeH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: fs, fontWeight: 600, fill: st ? 'var(--ink-3)' : 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                  {sgn(s.val[node])}
                </text>
                {tag && !isId(tag) && (
                  <g>
                    <rect x={px(cx - 20)} y={px(y + nodeH + 3)} width={40} height={15} rx={7.5} fill="color-mix(in srgb, var(--viz-5) 22%, var(--viz-surface))" stroke="var(--viz-5)" strokeWidth={1} />
                    <text x={cx} y={px(y + nodeH + 10.5)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, fontWeight: 700, fill: 'var(--ink)' }}>
                      {tagText(tag)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          {/* array real */}
          <text x={m.l} y={arrY - 8} style={{ font: '600 0.72rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {narrow ? 'Array real' : 'Array real (lo que debería haber en las hojas)'}
          </text>
          {naive.map((x, i) => {
            const x0 = px(m.l + i * cw + 1);
            const inR = i >= lo && i <= hi;
            const mism = s.val[SEG_N + i] !== x;
            return (
              <g key={`a${i}`}>
                <rect x={x0} y={arrY} width={px(cw - 2)} height={cellH} rx={4} fill={inR ? 'color-mix(in srgb, var(--viz-1) 16%, var(--viz-surface))' : 'var(--surface-sunken)'} stroke={mism ? 'var(--ink-3)' : 'var(--viz-grid)'} strokeDasharray={mism ? '3 2' : undefined} />
                <text x={px(x0 + cw / 2 - 1)} y={px(arrY + cellH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontSize: fs, fontWeight: 600, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                  {sgn(x)}
                </text>
                <text x={px(x0 + cw / 2 - 1)} y={arrY + cellH + 12} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}>
                  {i}
                </text>
              </g>
            );
          })}
          {/* corchete del rango */}
          <path
            d={`M ${px(m.l + lo * cw + 2)} ${arrY + cellH + 18} v 6 H ${px(m.l + (hi + 1) * cw - 2)} v -6`}
            fill="none"
            stroke="var(--viz-1)"
            strokeWidth={1.8}
          />
        </svg>
        <Legend
          items={[
            { label: en ? 'fully covered: use or tag' : 'cubierto entero: se usa o se etiqueta', color: 'var(--viz-3)', kind: 'area' },
            { label: en ? 'partially covered: push and descend' : 'parcial: se empuja y se baja', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'pending tag' : 'etiqueta pendiente', color: 'var(--viz-5)', kind: 'area' },
            { label: en ? 'stale node: a pending tag is above it' : 'nodo desfasado: tiene una etiqueta pendiente encima', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
        {frames.length > 1 && (
          <div style={{ marginTop: '0.45rem' }}>
            <Player locale={locale} stepper={stepper} label={(k) => `${en ? 'step' : 'paso'} ${k + 1} / ${frames.length}`} />
          </div>
        )}
        <div style={{ marginTop: '0.4rem', minHeight: '3em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText
            text={
              frame
                ? (en ? englishRangeMessage(frame.msg) : frame.msg)
                : (en ? 'Starting state: 3 was lazily added on [2, 12]. Internal nodes [2, 3], [4, 7] and [8, 11] carry the +3 tag (leaf [12] is updated without a tag), and their descendants (dashed border) have not yet received it.' : 'Estado de partida: se ha sumado 3 en [2, 12] de forma perezosa. Los nodos internos de la descomposición, [2, 3], [4, 7] y [8, 11], llevan la etiqueta +3 (la hoja [12] se actualiza sin etiqueta), y todo lo que cuelga de ellos (borde discontinuo) aún no se ha enterado.')
            }
          />
        </div>
        {log.length > 0 && (
          <div style={{ marginTop: '0.3rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem 0.8rem', font: '0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
            {log.map((e, i) => (
              <span key={i} style={{ color: e.got === e.truth ? 'var(--ink-2)' : 'var(--viz-8)', fontVariantNumeric: 'tabular-nums' }}>
                {`${en ? 'min' : 'mín'} [${e.l}, ${e.r}] = ${sgn(e.got)} ${e.got === e.truth ? '✓' : `✗ (${en ? 'actual' : 'real'} ${sgn(e.truth)})`}`}
              </span>
            ))}
          </div>
        )}
      </div>
    </Widget>
  );
}
