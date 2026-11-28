import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, ControlGroup, Segmented, Select, Toggle, Button, Readout, Callout, Legend, Tex, RichText } from '@/widgets/kit';
import { type Layout, cStrides, isC, isF, elements, reshapeAsView, reshapeAnalysis, factorizations, prod, tup, int, r2, useNarrow, gridGeom, ROW_COLORS } from './lib';

type Base = '2d' | '3d';
type Dt = 'int8' | 'int16' | 'float32' | 'float64';
const ITEMSIZE: Record<Dt, number> = { int8: 1, int16: 2, float32: 4, float64: 8 };
const BASE_SHAPE: Record<Base, number[]> = { '2d': [3, 4], '3d': [2, 3, 4] };

type Ev = { kind: 'view' | 'copy' | 'noop'; text: string } | null;

interface State {
  layout: Layout;
  onCopy: boolean;
  copyVals: number[] | null;
  expr: string;
  last: Ev;
}

const OP_EXPR: Record<string, string> = { T: '.T', flip: '[::-1]', drop: '[1:]', step: '[..., ::2]' };

/** aplica la cadena de operaciones al array base y registra si la última copió */
function run(base: Base, itemsize: number, ops: string[], en: boolean): State {
  const shape0 = BASE_SHAPE[base];
  let l: Layout = { shape: [...shape0], strides: cStrides(shape0, itemsize), offset: 0, itemsize };
  let onCopy = false;
  let copyVals: number[] | null = null;
  let expr = 'a';
  let last: Ev = null;
  const valueAt = (L: Layout, a: number) => (onCopy && copyVals ? copyVals[a / itemsize] : a / itemsize);
  const materialize = (newShape: number[]) => {
    copyVals = elements(l).map((e) => valueAt(l, e.addr));
    onCopy = true;
    l = { shape: newShape, strides: cStrides(newShape, itemsize), offset: 0, itemsize };
  };
  for (const op of ops) {
    const sh = [...l.shape];
    const st = [...l.strides];
    if (op === 'T') {
      l = { ...l, shape: sh.reverse(), strides: st.reverse() };
      last = { kind: 'view', text: (en ? "Transposing reverses the order of the shape and strides. The bytes stay where they are." : "Transponer invierte el orden de la forma y de los strides. Ningún byte se mueve.") };
    } else if (op === 'flip') {
      l = { ...l, offset: l.offset + (sh[0] - 1) * st[0], strides: [-st[0], ...st.slice(1)] };
      last = { kind: 'view', text: (en ? "Reversing axis 0 negates its stride and moves the offset to the last index of that axis." : "Invertir el eje 0 cambia el signo de su stride y lleva el offset al último índice de ese eje.") };
    } else if (op === 'drop') {
      sh[0] -= 1;
      l = { ...l, shape: sh, offset: l.offset + st[0] };
      last = { kind: 'view', text: (en ? "Starting at index 1 adds one stride to the offset and subtracts one from the axis length." : "Empezar en el índice 1 suma un stride al offset y resta uno a la forma.") };
    } else if (op === 'step') {
      const k = sh.length - 1;
      sh[k] = Math.ceil(sh[k] / 2);
      st[k] *= 2;
      l = { ...l, shape: sh, strides: st };
      last = { kind: 'view', text: (en ? "A step of 2 on the last axis doubles its stride, skipping every other element without a copy." : "Un paso 2 en el último eje duplica su stride: se salta un elemento de cada dos sin copiar.") };
    } else if (op === 'asc') {
      if (isC(l)) last = { kind: 'noop', text: (en ? "The array was already C-contiguous, so `np.ascontiguousarray` returns it without copying." : "Ya era C-contiguo: `np.ascontiguousarray` devuelve el mismo array sin copiar.") };
      else {
        materialize([...l.shape]);
        last = { kind: 'copy', text: (en ? "The array was not C-contiguous. `np.ascontiguousarray` copies elements to a new buffer in logical order." : "No era C-contiguo: `np.ascontiguousarray` copia los elementos, en orden lógico, a un buffer nuevo.") };
      }
      expr = `np.ascontiguousarray(${expr})`;
      continue;
    } else if (op.startsWith('r:')) {
      const ns = op.slice(2).split(',').map(Number);
      const rv = reshapeAsView(l.shape, l.strides, ns);
      if (rv) {
        l = { ...l, shape: ns, strides: rv };
        last = { kind: 'view', text: (en ? `This reshape has strides ${tup(rv)} and returns a view.` : `Este reshape se puede describir con strides ${tup(rv)}: es una vista.`) };
      } else {
        const an = reshapeAnalysis(l.shape, l.strides, ns);
        const br = 'k' in an ? an : null;
        const why = br
          ? (en ? `merging axes ${br.k} and ${br.k1} would require $s_{${br.k}} = n_{${br.k1}}\\,s_{${br.k1}}$, or $${l.strides[br.k]} = ${l.shape[br.k1]} \\cdot ${l.strides[br.k1]}$, which does not hold` : `el reshape fusiona los ejes ${br.k} y ${br.k1}, y eso exigiría $s_{${br.k}} = n_{${br.k1}}\\,s_{${br.k1}}$, es decir, $${l.strides[br.k]} = ${l.shape[br.k1]} \\cdot ${l.strides[br.k1]}$, que no se cumple`)
          : (en ? "no strides describe the result" : "ningún juego de strides describe el resultado");
        materialize(ns);
        last = { kind: 'copy', text: (en ? `The existing buffer cannot represent this reshape with strides: ${why}. NumPy copies.` : `Ningún juego de strides describe este reshape sobre la memoria de antes: ${why}. NumPy copia.`) };
      }
      expr = `${expr}.reshape(${ns.join(', ')})`;
      continue;
    }
    expr += OP_EXPR[op];
  }
  return { layout: l, onCopy, copyVals, expr, last };
}

const CW = 34; // lado de una celda en unidades SVG

export default function StridesMemoryExplorer({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [base, setBase] = useState<Base>('2d');
  const [dt, setDt] = useState<Dt>('float64');
  const [ops, setOps] = useState<string[]>(['T']);
  const [sel, setSel] = useState<number | null>(6);
  const [showPath, setShowPath] = useState(true);
  const narrow = useNarrow();
  const itemsize = ITEMSIZE[dt];
  const N = prod(BASE_SHAPE[base]);

  const st = useMemo(() => run(base, itemsize, ops, en), [base, itemsize, ops, en]);
  const l = st.layout;
  const els = useMemo(() => elements(l), [l]);
  const n = els.length;
  const selIdx = sel !== null && sel < n ? sel : null;
  const valueOf = (a: number) => (st.onCopy && st.copyVals ? st.copyVals[a / itemsize] : a / itemsize);
  const colorOf = (v: number) => ROW_COLORS[Math.floor(v / 4) % 6];
  const C = isC(l);
  const F = isF(l);

  const push = (op: string) => {
    setOps((o) => (o.length >= 8 ? o : [...o, op]));
    setSel(0);
  };

  /* --------------------------- geometría --------------------------- */
  const PAD = 26;
  // posiciones de las celdas lógicas
  // en móvil, filas de 6 u 8 celdas: con 12 o 24 por fila el SVG se encoge hasta hacer ilegibles los textos
  const geom = gridGeom(l.shape, CW, narrow ? 8 : 15, narrow ? (N > 12 ? 8 : 6) : 12);
  const logical = geom.cells;
  const labels = geom.labels;
  const lw = geom.w;
  const lh = geom.h;

  // tiras de memoria
  const per = narrow ? (N > 12 ? 8 : 6) : N;
  const stripRows = Math.ceil(N / per);
  const ROWH = stripRows > 1 ? CW + 72 : CW + 40; // celda, etiquetas de bytes, offset y hueco para los arcos de la fila siguiente
  const stripW = per * CW;
  const width = Math.max(lw, stripW) + 2 * PAD;
  const lx = PAD + (width - 2 * PAD - lw) / 2;
  const ly = 8;
  const strip1Y = ly + lh + 58; // y de la primera fila de la tira original (deja sitio a los arcos)
  const stripH = (stripRows - 1) * ROWH + CW + 40; // la última fila no necesita hueco para arcos posteriores
  // con copia, la tira de la vista (el buffer nuevo) queda arriba, junto a la forma lógica, y el buffer de a,
  // ya sin usar, debajo: así la conexión del elemento seleccionado nunca cruza celdas ajenas
  const oldY = strip1Y + stripH + 28;
  const OLD_ROWH = CW + 18; // el buffer sin usar no lleva arcos ni offset: filas compactas
  const height = (st.onCopy ? oldY + (stripRows - 1) * OLD_ROWH + CW + 14 : strip1Y + stripH) + 8;
  const sx = PAD + (width - 2 * PAD - stripW) / 2;
  const cellPos = (k: number, y0: number, rowH = ROWH) => ({ x: sx + (k % per) * CW, y: y0 + Math.floor(k / per) * rowH });

  const viewY = strip1Y;
  const referenced = new Set(els.map((e) => e.addr / itemsize));
  const selEl = selIdx !== null ? els[selIdx] : null;
  const selK = selEl ? selEl.addr / itemsize : null;

  // arcos del recorrido lógico
  const arcs: { d: string; contiguous: boolean }[] = [];
  if (showPath) {
    for (let f = 0; f + 1 < n; f++) {
      const a = els[f].addr / itemsize;
      const b = els[f + 1].addr / itemsize;
      const pa = cellPos(a, viewY);
      const pb = cellPos(b, viewY);
      const xa = pa.x + CW / 2;
      const xb = pb.x + CW / 2;
      const contiguous = els[f + 1].addr - els[f].addr === itemsize;
      if (pa.y === pb.y) {
        const h = Math.min(30, 7 + Math.abs(b - a) * 2.2);
        arcs.push({ d: `M${r2(xa)},${r2(pa.y - 2)} C${r2(xa)},${r2(pa.y - h)} ${r2(xb)},${r2(pb.y - h)} ${r2(xb)},${r2(pb.y - 2)}`, contiguous });
      }
      // con la tira partida en dos filas (móvil), los saltos entre filas no se dibujan: cruzarían las celdas
    }
  }

  const stripTitle = (y: number, t: string, arcsAbove = true) => (
    <text
      x={sx}
      y={y - (showPath && arcsAbove ? 40 : 10)}
      fontSize={11.5}
      fill="var(--ink-2)"
      fontWeight={600}
      style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 5, strokeLinejoin: 'round', pointerEvents: 'none' }}
    >
      {t}
    </text>
  );

  const strip = (y0: number, isView: boolean, valueAtK: (k: number) => number, isCopy: boolean, count = N, rowH = ROWH) => (
    <g>
      {Array.from({ length: count }, (_, k) => {
        const p = cellPos(k, y0, rowH);
        const v = valueAtK(k);
        const used = isView && referenced.has(k);
        const isSel = isView && selK === k;
        return (
          <g
            key={k}
            onPointerEnter={() => {
              if (!used) return;
              const f = els.findIndex((e) => e.addr / itemsize === k);
              if (f >= 0) setSel(f);
            }}
            style={{ cursor: used ? 'pointer' : 'default' }}
          >
            <rect
              x={r2(p.x + 1)}
              y={r2(p.y)}
              width={CW - 2}
              height={CW - 2}
              rx={4}
              fill={colorOf(v)}
              fillOpacity={used ? 0.32 : isCopy && !isView ? 0.18 : 0.08}
              stroke={isSel ? 'var(--ink)' : used ? colorOf(v) : 'var(--line-strong)'}
              strokeWidth={isSel ? 2.5 : 1}
            />
            <text x={r2(p.x + CW / 2)} y={r2(p.y + CW / 2 + 4.5)} textAnchor="middle" fontSize={13} fontFamily="var(--font-mono)" fill={used ? 'var(--ink)' : 'var(--ink-3)'}>
              {v}
            </text>
            <text x={r2(p.x + CW / 2)} y={r2(p.y + CW + 10)} textAnchor="middle" fontSize={9.5} fontFamily="var(--font-mono)" fill="var(--ink-3)">
              {k * itemsize}
            </text>
          </g>
        );
      })}
    </g>
  );

  // marcador del offset (primer elemento lógico) en la tira de la vista
  const offK = l.offset / itemsize;
  const offP = cellPos(offK, viewY);

  // fórmula de la dirección del elemento seleccionado
  const formula = selEl
    ? `\\text{${en ? 'addr' : 'dir'}}(${selEl.idx.join(', ')}) = ${int(l.offset)}${selEl.idx.map((i, k) => ` + ${i}\\cdot${l.strides[k] < 0 ? `(${int(l.strides[k])})` : l.strides[k]}`).join('')} = ${selEl.addr}\\ \\text{B} \\;\\Rightarrow\\; \\text{${en ? 'position ' : 'posición '}} ${selEl.addr / itemsize}`.replace(/−/g, '-')
    : '';

  const reshapeOpts = factorizations(n).filter((s) => s.join(',') !== l.shape.join(','));

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={en ? "Apply operations and hover or tap an element. The logical shape is above and the buffer below changes only when the operation copies." : "Aplica operaciones y pasa el ratón (o toca) por un elemento: arriba la forma lógica, abajo la memoria, que no se mueve salvo cuando hay copia."}
      onReset={() => {
        setBase('2d');
        setDt('float64');
        setOps(['T']);
        setSel(6);
        setShowPath(true);
      }}
      controls={
        <>
          <ControlGroup title={en ? "Base array" : "Array base"}>
            <Segmented
              label={en ? "Shape of a" : "Forma de a"}
              value={base}
              onChange={(b) => {
                setBase(b);
                setOps([]);
                setSel(0);
              }}
              options={[
                { value: '2d', label: '3 × 4' },
                { value: '3d', label: '2 × 3 × 4' },
              ]}
            />
            <Segmented
              label={en ? "dtype (bytes per element)" : "dtype (bytes por elemento)"}
              value={dt}
              onChange={setDt}
              options={[
                { value: 'int8', label: 'int8' },
                { value: 'int16', label: 'int16' },
                { value: 'float32', label: 'f32' },
                { value: 'float64', label: 'f64' },
              ]}
            />
          </ControlGroup>
          <ControlGroup title={en ? "Operations on the current view" : "Operaciones sobre la vista actual"}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              <Button onClick={() => push('T')} title={en ? "Transpose" : "Transponer"}>
                <code>.T</code>
              </Button>
              <Button onClick={() => push('flip')} title={en ? "Reverse axis 0" : "Invertir el eje 0"}>
                <code>[::-1]</code>
              </Button>
              <Button onClick={() => push('drop')} disabled={l.shape[0] < 2} title={en ? "Drop the first index on axis 0" : "Quitar el primer índice del eje 0"}>
                <code>[1:]</code>
              </Button>
              <Button onClick={() => push('step')} disabled={l.shape[l.shape.length - 1] < 2} title={en ? "Step by 2 on the last axis" : "Paso 2 en el último eje"}>
                <code>[..., ::2]</code>
              </Button>
              <Button onClick={() => push('asc')} title={en ? "Force C order" : "Forzar orden C"}>
                <code>ascontiguousarray</code>
              </Button>
            </div>
            <Select
              label={en ? "Reshape to" : "reshape a"}
              value="none"
              onChange={(v) => {
                if (v !== 'none') push(`r:${v}`);
              }}
              options={[{ value: 'none', label: (en ? "choose a shape…" : "elige una forma…") }, ...reshapeOpts.map((s) => ({ value: s.join(','), label: tup(s) }))]}
            />
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <Button onClick={() => setOps((o) => o.slice(0, -1))} disabled={!ops.length}>
                {en ? 'Undo' : 'Deshacer'}
              </Button>
              <Button onClick={() => setOps([])} disabled={!ops.length}>
                {en ? 'Start again' : 'Empezar de nuevo'}
              </Button>
            </div>
          </ControlGroup>
          <ControlGroup title={en ? "Display" : "Ver"}>
            <Toggle label={en ? "Logical traversal order" : "Recorrido en orden lógico"} checked={showPath} onChange={setShowPath} color="var(--viz-5)" />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "shape" : "forma"} value={tup(l.shape)} />
          <Readout label="strides (bytes)" value={tup(l.strides)} emphasis />
          <Readout label="offset (bytes)" value={int(l.offset)} />
          <Readout label={en ? "C / F contiguous" : "C / F contiguo"} value={`${C ? (en ? "yes" : "sí") : 'no'} / ${F ? (en ? "yes" : "sí") : 'no'}`} />
          <Readout label={en ? "Shares memory with `a`?" : "¿comparte memoria con `a`?"} value={st.onCopy ? (en ? "no (copy)" : "no (copia)") : (en ? "yes (view)" : "sí (vista)")} color={st.onCopy ? 'var(--viz-8)' : 'var(--viz-3)'} />
          {st.last && (
            <Callout tone={st.last.kind === 'copy' ? 'warn' : st.last.kind === 'noop' ? 'good' : 'info'}>
              <RichText text={st.last.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.35rem', display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.3rem 0.8rem', minWidth: 0 }}>
        <code style={{ fontSize: '0.95em', overflowWrap: 'anywhere', minWidth: 0 }}>{st.expr}</code>
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
          {en ? 'with' : 'con'} <code>a = np.arange({N}, dtype=np.{dt}).reshape{tup(BASE_SHAPE[base])}</code>
        </span>
      </div>
      <svg viewBox={`0 0 ${r2(width)} ${r2(height)}`} width="100%" style={{ display: 'block', maxWidth: `${Math.round(width * 1.4)}px`, margin: '0 auto', touchAction: 'manipulation' }} role="img" aria-label={en ? "Logical view shape and linear memory" : "Forma lógica de la vista y memoria lineal"}>
        {/* forma lógica */}
        <g transform={`translate(${r2(lx)}, ${ly})`}>
          {labels.map((t, i) => (
            <text key={i} x={r2(t.x)} y={r2(t.y)} textAnchor={t.anchor} fontSize={10} fontFamily="var(--font-mono)" fill="var(--ink-3)">
              {t.t}
            </text>
          ))}
          {els.map((e, f) => {
            const p = logical[f];
            const v = valueOf(e.addr);
            const isSel = selIdx === f;
            return (
              <g key={f} onPointerEnter={() => setSel(f)} onClick={() => setSel(f)} style={{ cursor: 'pointer' }}>
                <rect x={r2(p.x + 1)} y={r2(p.y + 1)} width={CW - 2} height={CW - 2} rx={4} fill={colorOf(v)} fillOpacity={0.3} stroke={isSel ? 'var(--ink)' : colorOf(v)} strokeWidth={isSel ? 2.5 : 1} />
                <text x={r2(p.x + CW / 2)} y={r2(p.y + CW / 2 + 5)} textAnchor="middle" fontSize={13} fontFamily="var(--font-mono)" fill="var(--ink)">
                  {v}
                </text>
              </g>
            );
          })}
        </g>
        {/* memoria */}
        {showPath && arcs.map((a, i) => <path key={i} d={a.d} fill="none" stroke={a.contiguous ? 'var(--ink-3)' : 'var(--viz-5)'} strokeWidth={a.contiguous ? 1.2 : 1.6} strokeDasharray={a.contiguous ? undefined : '4 3'} opacity={0.9} />)}
        {st.onCopy && st.copyVals ? (
          <>
            {/* el buffer nuevo tiene exactamente los elementos copiados, que pueden ser menos que los de a */}
            {strip(strip1Y, true, (k) => (st.copyVals as number[])[k], true, st.copyVals.length)}
            {strip(oldY, false, (k) => k, false, N, OLD_ROWH)}
          </>
        ) : (
          strip(strip1Y, true, (k) => k, false)
        )}
        {/* offset */}
        <g>
          <path d={`M${r2(offP.x + CW / 2)},${r2(offP.y + CW + 13)} l-5,8 h10 z`} fill="var(--accent)" />
          <text x={r2(Math.min(Math.max(offP.x + CW / 2, sx + 30), sx + stripW - 30))} y={r2(offP.y + CW + 31)} textAnchor="middle" fontSize={10.5} fill="var(--accent)" fontWeight={600}>
            offset
          </text>
        </g>
        {/* conexión del elemento seleccionado */}
        {selEl && selK !== null && (
          (() => {
            const p = logical[selIdx as number];
            const q = cellPos(selK, viewY);
            const x1 = lx + p.x + CW / 2;
            const y1 = ly + p.y + CW;
            const x2 = q.x + CW / 2;
            const y2 = q.y - 1;
            return <line x1={r2(x1)} y1={r2(y1)} x2={r2(x2)} y2={r2(y2)} stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="2 3" opacity={0.75} pointerEvents="none" />;
          })()
        )}
        {/* títulos de las tiras al final, con halo, para que la conexión pase por debajo */}
        {stripTitle(
          strip1Y,
          st.onCopy ? (narrow ? (en ? "new buffer (copy)" : "buffer nuevo (copia)") : (en ? "new buffer (copy): value and first byte" : "buffer nuevo (copia): valor y byte inicial")) : narrow ? (en ? "a buffer and bytes" : "buffer de a y bytes") : (en ? "a buffer: memory position and first byte" : "buffer de a: posición en memoria y byte inicial"),
        )}
        {st.onCopy && stripTitle(oldY, narrow ? (en ? "a buffer (unused)" : "buffer de a (sin usar)") : (en ? "a buffer (unused by this view)" : "buffer de a (ya no lo usa esta vista)"), false)}
      </svg>
      <div style={{ padding: '0.35rem 0.25rem 0', minWidth: 0 }}>
        <Legend
          items={[
            { label: (en ? "contiguous step (+1 element)" : "paso contiguo (+1 elemento)"), color: 'var(--ink-3)', kind: 'line' },
            { label: (en ? "memory jump" : "salto en memoria"), color: 'var(--viz-5)', kind: 'dash' },
            { label: (en ? "color: source row in a" : "color: fila de origen en a"), color: 'var(--viz-2)', kind: 'area' },
          ]}
        />
        {selEl && (
          <div style={{ overflowX: 'auto', overflowY: 'hidden', textAlign: 'center', padding: '0.3rem 0 0.1rem' }}>
            <Tex>{formula}</Tex>
          </div>
        )}
      </div>
    </Widget>
  );
}
