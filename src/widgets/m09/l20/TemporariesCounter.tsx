import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Slider, Segmented, Select, Toggle, Readout, Callout, RichText, Legend, useWidth, useNarrow, num, fmtCount, r2 } from '@/widgets/kit';
import { parseExpr, plan, type Node } from './lib';

/*
  Interactivo 2 de m09-l20: contador de temporales.
  Pregunta: ¿cuántos bytes mueve una expresión de arrays de NumPy y cuántos movería un kernel fusionado?
  Modelo explícito (el de la lección): cada operación con algún operando array es un ufunc que recorre la memoria
  entera, lee cada operando array (n·s bytes) y escribe un array nuevo (n·s bytes). Las constantes no cuestan nada.
  La versión con out= hace las mismas pasadas en buffers reservados de antemano: mismos bytes, cero memoria nueva.
  La versión fusionada lee una vez cada variable distinta y escribe una vez el resultado. Opcionalmente, cada escritura
  cuenta además una lectura previa de la línea (write-allocate). El tiempo previsto es bytes / ancho de banda.
*/

const PRESETS = [
  'a*b + c*d - e',
  'a*b + c*d',
  '2*a + 3*b',
  'sqrt(a*a + b*b)',
  'exp(-(a - m)*(a - m)/2)',
  '(a - m)/s',
  'a*x + y',
];

interface Laid {
  node: Node;
  x: number;
  y: number;
  kids: Laid[];
}

function layout(root: Node): { tree: Laid; leaves: number; depth: number } {
  let leaf = 0;
  let depth = 0;
  const go = (n: Node, d: number): Laid => {
    depth = Math.max(depth, d);
    if (n.kind === 'var' || n.kind === 'num') return { node: n, x: leaf++, y: d, kids: [] };
    const kids = n.kind === 'bin' ? [go(n.l, d + 1), go(n.r, d + 1)] : [go(n.x, d + 1)];
    return { node: n, x: kids.reduce((s, k) => s + k.x, 0) / kids.length, y: d, kids };
  };
  const tree = go(root, 0);
  return { tree, leaves: leaf, depth };
}

/** Texto de un operando en la lista de pasadas: variable, constante o el temporal que lo calculó. */
function operand(n: Node, label: Map<Node, string>): string {
  if (n.kind === 'var') return n.name;
  if (n.kind === 'num') return String(n.value);
  return label.get(n) ?? '(constante)';
}

/** La pasada en notación infija: t1 = a × b, y = exp(t3), t2 = −t1. */
function passText(n: Node, label: Map<Node, string>): string {
  if (n.kind === 'bin') return `${operand(n.l, label)} ${opText(n)} ${operand(n.r, label)}`;
  if (n.kind === 'neg') return `−${operand(n.x, label)}`;
  if (n.kind === 'fn') return `${n.name}(${operand(n.x, label)})`;
  return '';
}

const opText = (n: Node) => (n.kind === 'bin' ? (n.op === '*' ? '×' : n.op === '-' ? '−' : n.op) : n.kind === 'neg' ? '−·' : n.kind === 'fn' ? n.name : '');

export default function TemporariesCounter() {
  const [text, setText] = useState(PRESETS[0]);
  const [preset, setPreset] = useState(PRESETS[0]);
  const [p, setP] = useState(8); // n = 10^p
  const [dtype, setDtype] = useState<'f32' | 'f64'>('f64');
  const [bw, setBw] = useState(25);
  const [rfo, setRfo] = useState(false);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(620);

  const parsed = useMemo(() => parseExpr(text), [text]);
  const ok = 'node' in parsed;
  const pl = useMemo(() => (ok ? plan(parsed.node) : null), [parsed, ok]);
  const lay = useMemo(() => (ok ? layout(parsed.node) : null), [parsed, ok]);

  const n = 10 ** p;
  const s = dtype === 'f64' ? 8 : 4;
  const passes = pl?.passes.length ?? 0;
  const reads = pl ? pl.passes.reduce((acc, q) => acc + q.reads.length, 0) : 0;
  const writes = passes;
  const nv = pl?.vars.length ?? 0;
  const k = rfo ? 2 : 1; // write-allocate: cada escritura lee antes la línea
  const naive = { r: reads * n * s, w: writes * n * s * k };
  const fused = passes ? { r: nv * n * s, w: n * s * k } : { r: 0, w: 0 };
  const totN = naive.r + naive.w;
  const totF = fused.r + fused.w;
  const fitsL3 = (nv + 1) * n * s <= 36 * 2 ** 20;

  // árbol
  const W = Math.max(280, width);
  const leaves = lay?.leaves ?? 1;
  const depth = lay?.depth ?? 0;
  const rowH = narrow ? 50 : 56;
  const treeH = (depth + 1) * rowH + 26;
  const X = (x: number) => r2(28 + (leaves <= 1 ? (W - 56) / 2 : (x * (W - 56)) / (leaves - 1)));
  const Y = (d: number) => r2(20 + d * rowH);

  const renderTree = (t: Laid): ReactElement[] => {
    const out: ReactElement[] = [];
    for (const c of t.kids) {
      out.push(<line key={`e${X(t.x)}-${Y(t.y)}-${X(c.x)}-${Y(c.y)}`} x1={X(t.x)} y1={Y(t.y)} x2={X(c.x)} y2={Y(c.y)} stroke="var(--ink-3)" strokeWidth={1} />);
      out.push(...renderTree(c));
    }
    const nd = t.node;
    const key = `n${X(t.x)}-${Y(t.y)}`;
    if (nd.kind === 'var') {
      out.push(
        <g key={key}>
          <circle cx={X(t.x)} cy={Y(t.y)} r={13} fill="var(--viz-1)" fillOpacity={0.18} stroke="var(--viz-1)" strokeWidth={1.5} />
          <text x={X(t.x)} y={Y(t.y) + 4} textAnchor="middle" style={{ fill: 'var(--ink)', font: '600 12px var(--font-mono)' }}>
            {nd.name}
          </text>
        </g>,
      );
    } else if (nd.kind === 'num') {
      out.push(
        <text key={key} x={X(t.x)} y={Y(t.y) + 4} textAnchor="middle" style={{ fill: 'var(--ink-3)', font: '400 12px var(--font-mono)' }}>
          {String(nd.value)}
        </text>,
      );
    } else {
      const lab = pl?.label.get(nd);
      const isRes = lab === 'y';
      const col = lab ? (isRes ? 'var(--viz-3)' : 'var(--viz-5)') : 'var(--ink-3)';
      out.push(
        <g key={key}>
          <rect x={X(t.x) - 17} y={Y(t.y) - 12} width={34} height={24} rx={6} fill="var(--viz-surface)" stroke={col} strokeWidth={lab ? 1.75 : 1} />
          <text x={X(t.x)} y={Y(t.y) + 4} textAnchor="middle" style={{ fill: 'var(--ink)', font: '600 12px var(--font-mono)' }}>
            {opText(nd)}
          </text>
          {lab && (
            <text x={X(t.x) + 20} y={Y(t.y) - 8} style={{ fill: col, font: '700 11px var(--font-mono)' }}>
              {lab}
            </text>
          )}
        </g>,
      );
    }
    return out;
  };

  // barras
  const maxB = Math.max(totN, 1);
  const barL = 6;
  const barW = W - barL - 10;
  const rows = [
    { name: 'NumPy: temporales nuevos', r: naive.r, w: naive.w, alloc: passes },
    { name: 'Con out= (buffers reutilizados)', r: naive.r, w: naive.w, alloc: 0 },
    { name: 'Fusionada: una pasada', r: fused.r, w: fused.w, alloc: 0 },
  ];
  const rowStep = 40;
  const barsH = rows.length * rowStep + 8;
  const gb = (b: number) => `${num(b / 1e9, b / 1e9 >= 10 ? 1 : 2)} GB`;
  const ms = (b: number) => {
    const t = b / (bw * 1e9);
    return t >= 1 ? `${num(t, 2)} s` : `${num(t * 1e3, t * 1e3 >= 10 ? 0 : 1)} ms`;
  };

  return (
    <Widget
      onReset={() => {
        setText(PRESETS[0]);
        setPreset(PRESETS[0]);
        setP(8);
        setDtype('f64');
        setBw(25);
        setRfo(false);
      }}
      hint="Escribe tu propia expresión (variables de una o más letras, + − × /, paréntesis y exp, log, sqrt, sin, cos, abs, tanh)."
      controls={
        <>
          <Select
            label="Ejemplos"
            value={preset}
            options={PRESETS.map((q) => ({ value: q, label: q }))}
            onChange={(q) => {
              setPreset(q);
              setText(q);
            }}
          />
          <label style={{ display: 'grid', gap: 4, font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
            Expresión
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              aria-label="Expresión de arrays"
              style={{ font: '400 0.92rem var(--font-mono)', padding: '0.35rem 0.5rem', borderRadius: 6, border: `1px solid ${ok ? 'var(--line-strong)' : 'var(--viz-8)'}`, background: 'var(--surface)', color: 'var(--ink)', minWidth: 0, width: '100%', boxSizing: 'border-box' }}
            />
          </label>
          <Slider label="Elementos $n$" value={p} min={5} max={9} step={0.5} onChange={setP} format={(v) => fmtCount(10 ** v)} />
          <Segmented
            label="Tipo"
            value={dtype}
            options={[
              { value: 'f64', label: 'float64' },
              { value: 'f32', label: 'float32' },
            ]}
            onChange={setDtype}
          />
          <Slider label="Ancho de banda (GB/s)" value={bw} min={5} max={100} step={1} onChange={setBw} format={(v) => `${v}`} />
          <Toggle label="Escritura con lectura previa (write-allocate)" checked={rfo} onChange={setRfo} />
        </>
      }
      readouts={
        ok && pl ? (
          <>
            <Readout label="Pasadas por memoria (ufuncs)" value={`${passes}`} />
            <Readout label="Con temporales: lee · escribe" value={`${reads}n · ${writes}n${rfo ? ' (+ lecturas previas)' : ''}`} />
            <Readout label="Fusionada: lee · escribe" value={`${nv}n · 1n`} />
            <Readout label="Tráfico con temporales / fusionada" value={`${num(totN / Math.max(1, totF), 2)}×`} emphasis />
            <Readout label="Arrays nuevos vivos a la vez (pico)" value={`${pl.peakLive}  (${gb(pl.peakLive * n * s)})`} />
            {fitsL3 && (
              <Callout tone="warn">
                <RichText text="Con este $n$ todos los arrays caben en la L3 de 36 MiB: los temporales no llegan a la DRAM y el modelo de bytes sobreestima el coste." />
              </Callout>
            )}
          </>
        ) : (
          <Callout tone="warn">{'error' in parsed ? parsed.error : ''}</Callout>
        )
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        {ok && lay && (
          <svg viewBox={`0 0 ${W} ${treeH}`} width="100%" height={treeH} style={{ display: 'block' }} role="img" aria-label="Árbol de evaluación con un temporal por operación">
            {renderTree(lay.tree)}
          </svg>
        )}
        {ok && pl && (
          <div style={{ font: '400 0.78rem var(--font-mono)', color: 'var(--ink-2)', margin: '0.2rem 0 0.5rem', display: 'grid', gridTemplateColumns: `repeat(${narrow ? 1 : 2}, minmax(0, 1fr))`, gap: '0.1rem 1rem' }}>
            {pl.passes.map((q, i) => (
              <div key={i} style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <span style={{ color: q.out === 'y' ? 'var(--viz-3)' : 'var(--viz-5)', fontWeight: 700 }}>{q.out}</span>
                {` = ${passText(q.node, pl.label)}   lee ${q.reads.length}n, escribe 1n`}
              </div>
            ))}
          </div>
        )}
        {ok && pl && (
          <svg viewBox={`0 0 ${W} ${barsH}`} width="100%" height={barsH} style={{ display: 'block' }} role="img" aria-label="Bytes movidos por cada estrategia">
            {rows.map((row, i) => {
              const y0 = 4 + i * rowStep;
              const by = y0 + 16;
              const wr = (row.r / maxB) * barW;
              const ww = (row.w / maxB) * barW;
              return (
                <g key={row.name}>
                  <text x={barL} y={y0 + 11} style={{ fill: 'var(--ink-2)', font: '600 11px var(--font-sans)' }}>
                    {row.name}
                  </text>
                  <text x={W - 6} y={y0 + 11} textAnchor="end" style={{ fill: 'var(--ink)', font: '600 11px var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>
                    {`${gb(row.r + row.w)} · ${ms(row.r + row.w)}`}
                  </text>
                  <rect x={barL} y={by} width={r2(Math.max(0, wr))} height={16} fill="var(--viz-1)" fillOpacity={0.75} />
                  <rect x={r2(barL + wr)} y={by} width={r2(Math.max(0, ww))} height={16} fill="var(--viz-2)" fillOpacity={0.75} />
                </g>
              );
            })}
          </svg>
        )}
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: 'bytes leídos', color: 'var(--viz-1)', kind: 'area' },
            { label: rfo ? 'bytes escritos (con su lectura previa)' : 'bytes escritos', color: 'var(--viz-2)', kind: 'area' },
            { label: 'temporal', color: 'var(--viz-5)', kind: 'line' },
            { label: 'resultado', color: 'var(--viz-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
