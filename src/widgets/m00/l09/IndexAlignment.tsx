import { useState, type ReactNode } from 'react';
import { Widget, Segmented, Select, Button, Toggle, ControlGroup, Readout, Callout, RichText, Player, useStepper } from '@/widgets/kit';
import { alignPairs, r2, mono, tint, useElementWidth, type Pair } from './lib';

type Mode = 'label' | 'fill' | 'values' | 'reset';
interface S {
  labels: string[];
  values: number[];
}

const LETTERS = ['a', 'b', 'c', 'd', 'e'];
const DIGITS = ['0', '1', '2', '3', '4', '5'];
const MAXROWS = 5;

const PRESETS: Record<string, { label: string; a: S; b: S; pool: string[] }> = {
  p1: { label: 'Desordenadas y solapadas', a: { labels: ['d', 'b', 'a', 'c'], values: [1, 2, 3, 4] }, b: { labels: ['c', 'b', 'e'], values: [10, 20, 30] }, pool: LETTERS },
  p2: { label: 'Mismas etiquetas, otro orden', a: { labels: ['a', 'b', 'c'], values: [1, 2, 3] }, b: { labels: ['c', 'a', 'b'], values: [10, 20, 30] }, pool: LETTERS },
  p3: { label: 'Columna filtrada', a: { labels: ['0', '1', '2', '3', '4'], values: [1, 2, 3, 4, 5] }, b: { labels: ['1', '3', '4'], values: [10, 20, 30] }, pool: DIGITS },
  p4: { label: 'Etiquetas repetidas', a: { labels: ['a', 'a', 'b'], values: [1, 2, 3] }, b: { labels: ['b', 'a', 'c'], values: [10, 20, 30] }, pool: LETTERS },
  p5: { label: 'Índices idénticos (con repetidas)', a: { labels: ['b', 'a', 'a'], values: [1, 2, 3] }, b: { labels: ['b', 'a', 'a'], values: [10, 20, 30] }, pool: LETTERS },
};

const CODE: Record<Mode, string> = {
  label: 'a + b',
  fill: 'a.add(b, fill_value=0)',
  values: 'a.to_numpy() + b.to_numpy()',
  reset: 'a.reset_index(drop=True) + b.reset_index(drop=True)',
};

const C_A = 'var(--viz-2)';
const C_B = 'var(--viz-3)';
const C_R = 'var(--viz-7)'; // violeta: bien distinto del rojo de los ausentes
const C_NA = 'var(--viz-8)';

interface Row extends Pair {
  value: number | null; // null = valor ausente
}

/** resultado de la operación elegida: filas emparejadas, error de NumPy si las formas no casan */
function compute(a: S, b: S, mode: Mode): { rows: Row[]; identical: boolean; error: string | null; reindexed: boolean } {
  if (mode === 'values') {
    if (a.values.length !== b.values.length)
      return { rows: [], identical: false, error: `ValueError: operands could not be broadcast together with shapes (${a.values.length},) (${b.values.length},)`, reindexed: false };
    return { rows: a.values.map((v, k) => ({ i: k, j: k, label: String(k), value: v + b.values[k] })), identical: true, error: null, reindexed: false };
  }
  const la = mode === 'reset' ? a.labels.map((_, k) => String(k)) : a.labels;
  const lb = mode === 'reset' ? b.labels.map((_, k) => String(k)) : b.labels;
  const { pairs, identical } = alignPairs(la, lb);
  const rows = pairs.map((p) => {
    const va = p.i >= 0 ? a.values[p.i] : null;
    const vb = p.j >= 0 ? b.values[p.j] : null;
    const value = mode === 'fill' ? (va ?? 0) + (vb ?? 0) : va === null || vb === null ? null : va + vb;
    return { ...p, value };
  });
  return { rows, identical, error: null, reindexed: pairs.some((p) => p.i < 0 || p.j < 0) };
}

/**
 * Interactivo 1 de m00-l09: alineación por etiquetas.
 * Dos Series se suman: pandas une sus índices (ordenados), empareja por etiqueta y pone NaN donde falta una.
 * La animación recorre el índice resultado fila a fila. Se puede cambiar cada etiqueta pulsándola, comparar con
 * fill_value, con la suma posicional de NumPy y con reset_index, y ver cómo cambia el dtype.
 */
export default function IndexAlignment() {
  const [preset, setPreset] = useState('p1');
  const [a, setA] = useState<S>(PRESETS.p1.a);
  const [b, setB] = useState<S>(PRESETS.p1.b);
  const [pool, setPool] = useState<string[]>(LETTERS);
  const [mode, setMode] = useState<Mode>('label');
  const [nullable, setNullable] = useState(false);
  const [ref, W] = useElementWidth<HTMLDivElement>(620);

  const res = compute(a, b, mode);
  const R = res.rows.length;
  const total = res.error ? 2 : R + 3;
  const stepper = useStepper(total, { interval: 950, startAtEnd: true });
  const s = Math.min(stepper.step, total - 1);
  const filled = res.error ? 0 : Math.max(0, Math.min(s - 1, R)); // filas del resultado ya calculadas
  const active = s >= 2 && s - 2 < R ? s - 2 : -1;
  const toEnd = () => {
    stepper.setPlaying(false);
    stepper.setStep(Number.MAX_SAFE_INTEGER);
  };

  const dupProduct =
    !res.error && !res.identical && (mode === 'label' || mode === 'fill') && [...new Set(a.labels)].some((l) => {
      const ca = a.labels.filter((x) => x === l).length;
      const cb = b.labels.filter((x) => x === l).length;
      return ca >= 1 && cb >= 1 && ca * cb > 1;
    });
  const missing = res.rows.filter((r) => r.value === null).length;
  const dtype = res.error ? '' : nullable && mode !== 'values' ? 'Int64' : res.reindexed ? 'float64' : 'int64';
  const fmtV = (v: number | null) => (v === null ? (nullable ? '<NA>' : 'NaN') : dtype === 'float64' ? `${v}.0` : String(v));

  // comparación con la suma posicional (solo si las longitudes coinciden)
  const lab = compute(a, b, 'label');
  const sameLen = a.values.length === b.values.length;
  const posDiff = sameLen ? a.values.filter((v, k) => !(lab.rows.length === a.values.length && lab.rows[k].value === v + b.values[k])).length : null;

  /* ------------------------------ geometría ------------------------------ */
  const narrow = W < 460;
  const CW = Math.min(W, 600); // ancho del contenido, centrado en el lienzo
  const ox = r2((W - CW) / 2);
  const lw = narrow ? 26 : 32; // chip de etiqueta
  const vw = narrow ? 34 : 44; // chip de valor
  const rvw = narrow ? 46 : 60; // valor del resultado
  const ch = 24;
  const pitch = 30;
  const top = 46;
  const ax = 0;
  const bx = CW - (lw + 4 + vw);
  const rx = r2(CW / 2 - (lw + 4 + rvw) / 2);
  const rowsN = Math.max(a.labels.length, b.labels.length, R, 1);
  const H = top + rowsN * pitch + 6;
  const rowY = (k: number) => top + k * pitch;

  const cycle = (which: 'a' | 'b', k: number) => {
    const src = which === 'a' ? a : b;
    const next = { ...src, labels: src.labels.map((x, j) => (j === k ? pool[(pool.indexOf(x) + 1) % pool.length] : x)) };
    (which === 'a' ? setA : setB)(next);
    setPreset('custom');
    toEnd();
  };
  const addRow = (which: 'a' | 'b') => {
    const src = which === 'a' ? a : b;
    if (src.labels.length >= MAXROWS) return;
    const free = pool.find((p) => !src.labels.includes(p)) ?? pool[0];
    const n = src.values.length;
    const next = { labels: [...src.labels, free], values: [...src.values, which === 'a' ? n + 1 : 10 * (n + 1)] };
    (which === 'a' ? setA : setB)(next);
    setPreset('custom');
    toEnd();
  };
  const dropRow = (which: 'a' | 'b') => {
    const src = which === 'a' ? a : b;
    if (src.labels.length <= 1) return;
    (which === 'a' ? setA : setB)({ labels: src.labels.slice(0, -1), values: src.values.slice(0, -1) });
    setPreset('custom');
    toEnd();
  };

  const chip = (key: string, x: number, y: number, w: number, text: string, opts: { fill?: string; stroke?: string; sw?: number; dim?: boolean; bold?: boolean; onClick?: () => void; title?: string; color?: string } = {}) => (
    <g key={key} onClick={opts.onClick} style={{ cursor: opts.onClick ? 'pointer' : undefined }}>
      {opts.title && <title>{opts.title}</title>}
      <rect x={r2(x)} y={r2(y)} width={r2(w)} height={ch} rx={5} fill={opts.fill ? tint(opts.fill) : 'var(--surface-2)'} stroke={opts.stroke ?? 'var(--line-strong)'} strokeWidth={opts.sw ?? 1} />
      <text x={r2(x + w / 2)} y={r2(y + ch / 2 + 4.3)} textAnchor="middle" fontFamily={mono} fontSize={text.length > 5 ? 10.5 : 12} fontWeight={opts.bold ? 700 : 560} fill={opts.color ?? (opts.dim ? 'var(--ink-3)' : 'var(--ink)')}>
        {text}
      </text>
    </g>
  );

  const nodes: ReactNode[] = [];
  // cabeceras
  const head = (key: string, x: number, w: number, title: string, sub: string, color: string) => (
    <g key={key}>
      <text x={r2(x + w / 2)} y={15} textAnchor="middle" fontSize={13} fontWeight={700} fontFamily={mono} fill={color}>
        {title}
      </text>
      <text x={r2(x + w / 2)} y={31} textAnchor="middle" fontSize={10} fontFamily={mono} fill="var(--ink-3)">
        {sub}
      </text>
    </g>
  );
  const bw = lw + 4 + vw;
  const rw = lw + 4 + rvw;
  nodes.push(head('ha', ax, bw, 'a', nullable ? 'Int64' : 'int64', C_A));
  nodes.push(head('hb', bx, bw, 'b', nullable ? 'Int64' : 'int64', C_B));
  nodes.push(head('hr', rx, rw, narrow ? 'resultado' : 'resultado', res.error ? 'error' : s >= 1 ? dtype : '·', C_R));

  // líneas de emparejamiento (debajo de los chips)
  if (!res.error && s >= 1)
    res.rows.forEach((row, r) => {
      if (r >= filled) return;
      const yr = rowY(r) + ch / 2;
      const on = r === active;
      const op = on ? 1 : 0.45;
      const sw = on ? 2.4 : 1.2;
      if (row.i >= 0) {
        const x1 = ax + bw;
        const y1 = rowY(row.i) + ch / 2;
        const x2 = rx;
        const mx = (x1 + x2) / 2;
        nodes.push(<path key={`la${r}`} d={`M${r2(x1)},${r2(y1)} C${r2(mx)},${r2(y1)} ${r2(mx)},${r2(yr)} ${r2(x2)},${r2(yr)}`} fill="none" stroke={C_A} strokeWidth={sw} opacity={op} />);
      }
      if (row.j >= 0) {
        const x1 = bx;
        const y1 = rowY(row.j) + ch / 2;
        const x2 = rx + rw;
        const mx = (x1 + x2) / 2;
        nodes.push(<path key={`lb${r}`} d={`M${r2(x1)},${r2(y1)} C${r2(mx)},${r2(y1)} ${r2(mx)},${r2(yr)} ${r2(x2)},${r2(yr)}`} fill="none" stroke={C_B} strokeWidth={sw} opacity={op} />);
      }
    });

  // Series a y b
  const activeRow = active >= 0 ? res.rows[active] : null;
  a.labels.forEach((l, k) => {
    const hl = activeRow?.i === k;
    nodes.push(chip(`al${k}`, ax, rowY(k), lw, l, { fill: C_A, stroke: hl ? 'var(--ink)' : undefined, sw: hl ? 2 : 1, bold: true, onClick: () => cycle('a', k), title: 'Pulsa para cambiar la etiqueta', dim: mode === 'values' }));
    nodes.push(chip(`av${k}`, ax + lw + 4, rowY(k), vw, String(a.values[k]), { stroke: hl ? 'var(--ink)' : undefined, sw: hl ? 2 : 1 }));
    if (mode !== 'label' && mode !== 'fill')
      nodes.push(
        <text key={`ap${k}`} x={r2(ax + bw + 3)} y={r2(rowY(k) + ch - 3)} fontSize={9} fontFamily={mono} fill="var(--ink-3)">
          {k}
        </text>,
      );
  });
  b.labels.forEach((l, k) => {
    const hl = activeRow?.j === k;
    nodes.push(chip(`bl${k}`, bx, rowY(k), lw, l, { fill: C_B, stroke: hl ? 'var(--ink)' : undefined, sw: hl ? 2 : 1, bold: true, onClick: () => cycle('b', k), title: 'Pulsa para cambiar la etiqueta', dim: mode === 'values' }));
    nodes.push(chip(`bv${k}`, bx + lw + 4, rowY(k), vw, String(b.values[k]), { stroke: hl ? 'var(--ink)' : undefined, sw: hl ? 2 : 1 }));
    if (mode !== 'label' && mode !== 'fill')
      nodes.push(
        <text key={`bp${k}`} x={r2(bx - 3)} y={r2(rowY(k) + ch - 3)} textAnchor="end" fontSize={9} fontFamily={mono} fill="var(--ink-3)">
          {k}
        </text>,
      );
  });

  // resultado
  if (res.error) {
    if (s >= 1)
      nodes.push(
        <g key="err">
          <rect x={r2(rx - 6)} y={top} width={r2(rw + 12)} height={58} rx={6} fill={tint(C_NA, 14)} stroke={C_NA} />
          <text x={r2(rx + rw / 2)} y={top + 24} textAnchor="middle" fontSize={11.5} fontWeight={700} fontFamily={mono} fill={C_NA}>
            ValueError
          </text>
          <text x={r2(rx + rw / 2)} y={top + 42} textAnchor="middle" fontSize={10} fontFamily={mono} fill="var(--ink-2)">
            {`(${a.values.length},) y (${b.values.length},)`}
          </text>
        </g>,
      );
  } else if (s >= 1) {
    res.rows.forEach((row, r) => {
      const done = r < filled;
      const on = r === active;
      const isNA = done && row.value === null;
      nodes.push(chip(`rl${r}`, rx, rowY(r), lw, mode === 'values' ? String(r) : row.label, { fill: mode === 'values' ? undefined : C_R, bold: mode !== 'values', dim: mode === 'values', stroke: on ? 'var(--ink)' : undefined, sw: on ? 2 : 1 }));
      nodes.push(chip(`rv${r}`, rx + lw + 4, rowY(r), rvw, done ? fmtV(row.value) : '·', { fill: isNA ? C_NA : done ? C_R : undefined, stroke: on ? 'var(--ink)' : isNA ? C_NA : undefined, sw: on ? 2 : 1, dim: !done, color: isNA ? C_NA : undefined, bold: done }));
    });
  }

  /* ------------------------------ textos ------------------------------ */
  const explain = (() => {
    if (res.error) return s >= 1 ? 'NumPy no conoce etiquetas: suma posición a posición y exige formas compatibles.' : 'Dos Series con sus índices.';
    if (s === 0) return mode === 'values' ? 'NumPy ignora las etiquetas: solo cuentan las posiciones (números grises).' : 'Dos Series con sus índices. Pulsa reproducir.';
    if (s === 1) {
      if (mode === 'values') return 'Se descartan los índices: el resultado es un ndarray sin etiquetas.';
      if (res.identical) return mode === 'reset' ? 'Tras reset_index los dos índices son 0, 1, 2...: idénticos, así que se opera por posición.' : 'Los índices son idénticos (mismas etiquetas, mismo orden): pandas opera posición a posición, sin ordenar ni unir.';
      return mode === 'reset'
        ? 'Tras reset_index los índices son 0..n−1 de longitudes distintas: se unen como cualquier otro índice.'
        : `Índice del resultado: la unión de los dos índices, ordenada (${R} filas).`;
    }
    if (activeRow) {
      const la = activeRow.i >= 0 ? `a[${mode === 'values' ? activeRow.i : `'${activeRow.label}'`}] = ${a.values[activeRow.i]}` : null;
      const lb = activeRow.j >= 0 ? `b[${mode === 'values' ? activeRow.j : `'${activeRow.label}'`}] = ${b.values[activeRow.j]}` : null;
      const res2 = fmtV(activeRow.value);
      if (la && lb) return `${la} y ${lb}  →  ${res2}`;
      const miss = la ? 'b' : 'a';
      return mode === 'fill' ? `'${activeRow.label}' no está en ${miss}: cuenta como 0  →  ${res2}` : `'${activeRow.label}' no está en ${miss}  →  ${res2}`;
    }
    if (mode === 'values') return `ndarray de ${R} elementos: sin índice.`;
    return res.identical ? `Resultado completo: el mismo índice que los operandos.` : `Resultado completo: ${R} filas, ${missing} ausentes.`;
  })();

  const stepLabel = (st: number) => (st === 0 ? 'operandos' : st === 1 ? (res.error ? 'error' : 'índice del resultado') : st - 2 < R ? `fila ${st - 1} de ${R}` : 'resultado completo');

  return (
    <Widget
      layout="bottom"
      hint="Pulsa reproducir. Pulsa una etiqueta de $a$ o de $b$ para cambiarla y compara las cuatro operaciones."
      onReset={() => {
        setPreset('p1');
        setA(PRESETS.p1.a);
        setB(PRESETS.p1.b);
        setPool(LETTERS);
        setMode('label');
        setNullable(false);
        toEnd();
      }}
      controls={
        <>
          <ControlGroup title="Datos">
            <Select
              label="Ejemplo"
              value={preset}
              onChange={(p) => {
                if (p === 'custom') return;
                setPreset(p);
                setA(PRESETS[p].a);
                setB(PRESETS[p].b);
                setPool(PRESETS[p].pool);
                toEnd();
              }}
              options={[...(preset === 'custom' ? [{ value: 'custom', label: 'Personalizado' }] : []), ...Object.keys(PRESETS).map((k) => ({ value: k, label: PRESETS[k].label }))]}
            />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.35rem' }}>
              <Button onClick={() => addRow('a')} disabled={a.labels.length >= MAXROWS}>+ fila en a</Button>
              <Button onClick={() => addRow('b')} disabled={b.labels.length >= MAXROWS}>+ fila en b</Button>
              <Button onClick={() => dropRow('a')} disabled={a.labels.length <= 1}>− fila en a</Button>
              <Button onClick={() => dropRow('b')} disabled={b.labels.length <= 1}>− fila en b</Button>
            </div>
            <Toggle label="Enteros nullable (`Int64`)" checked={nullable} onChange={setNullable} />
          </ControlGroup>
          <ControlGroup title="Operación">
            <Select
              label="Código"
              value={mode}
              onChange={(m) => {
                setMode(m);
                toEnd();
              }}
              options={[
                { value: 'label' as Mode, label: 'a + b' },
                { value: 'fill' as Mode, label: 'a.add(b, fill_value=0)' },
                { value: 'values' as Mode, label: 'a.to_numpy() + b.to_numpy()' },
                { value: 'reset' as Mode, label: 'reset_index en las dos' },
              ]}
            />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Filas del resultado" value={res.error ? '−' : String(R)} color={C_R} emphasis />
          <Readout label="Valores ausentes" value={res.error ? '−' : String(missing)} color={missing > 0 ? C_NA : undefined} />
          <Readout label="dtype del resultado" value={res.error ? '−' : dtype} />
          <Readout label="`a + b` frente a la suma posicional" value={posDiff === null ? 'longitudes distintas' : posDiff === 0 ? 'coinciden' : `difieren en ${posDiff} de ${a.values.length}`} />
          {res.error ? (
            <Callout tone="warn">
              <RichText text={`Sin etiquetas no hay forma de emparejar ${a.values.length} valores con ${b.values.length}: NumPy falla. Es el mejor caso, porque el error se ve.`} />
            </Callout>
          ) : mode === 'reset' && !res.identical ? (
            <Callout tone="warn">
              <RichText text="`reset_index` ha tirado las etiquetas: ahora se empareja la posición 0 con la 0, aunque vinieran de filas distintas. No hay error, solo números equivocados." />
            </Callout>
          ) : mode === 'reset' && posDiff !== null && posDiff > 0 ? (
            <Callout tone="warn">
              <RichText text={`Tras \`reset_index\` se suma por posición: el resultado difiere de \`a + b\` en ${posDiff} de ${a.values.length} filas, sin ningún aviso.`} />
            </Callout>
          ) : dupProduct ? (
            <Callout tone="warn">
              <RichText text="Una etiqueta repetida que aparece en los dos operandos da una fila por cada pareja posible (producto cartesiano): el resultado puede tener más filas que $a$ y que $b$." />
            </Callout>
          ) : missing > 0 && !nullable ? (
            <Callout tone="info">
              <RichText text="Basta un NaN para que la columna pase de `int64` a `float64`: NumPy no tiene un entero ausente. Activa `Int64`." />
            </Callout>
          ) : null}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ fontFamily: mono, fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: '0.45rem', overflowWrap: 'anywhere' }}>
          <span style={{ color: 'var(--ink-3)' }}>&gt;&gt;&gt; </span>
          {CODE[mode]}
        </div>
        <svg width={W} height={r2(H)} role="img" aria-label="Emparejamiento por etiquetas de dos Series" style={{ display: 'block', overflow: 'visible' }}>
          <g transform={`translate(${ox}, 0)`}>{nodes}</g>
        </svg>
        <div style={{ minHeight: '2.6em', fontFamily: mono, fontSize: 'var(--text-xs)', color: 'var(--ink-2)', margin: '0.35rem 0 0.4rem', textAlign: 'center', overflowWrap: 'anywhere' }}>{explain}</div>
        <Player stepper={stepper} label={stepLabel} />
      </div>
    </Widget>
  );
}
