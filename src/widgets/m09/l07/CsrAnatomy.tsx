import type { Locale } from '@/lib/i18n';
import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Player, useStepper, useWidth, r2, fmtBytes, ROLE } from '@/widgets/kit';

/*
  Interactivo 4 de m09-l07: anatomía de CSR (y de COO y CSC, para comparar).
  Pregunta: ¿qué guarda exactamente cada formato y por qué CSR es rápido para y = A x y lento para modificar?
  El lector pulsa no nulos para ver dónde viven en data, indices e indptr; en modo «Insertar» pulsa un hueco y ve
  cuántas entradas hay que desplazar y cuántos punteros actualizar; en modo «Producto» recorre y = A x paso a paso.
*/

type Fmt = 'coo' | 'csr' | 'csc';
type Mode = 'explorar' | 'insertar' | 'producto';
interface Entry {
  i: number;
  j: number;
  v: number;
}

const N = 6;
const X = [1, 2, 3, 4, 5, 6];
const INITIAL: Entry[] = [
  { i: 0, j: 0, v: 4 },
  { i: 0, j: 2, v: 1 },
  { i: 1, j: 1, v: 5 },
  { i: 1, j: 4, v: 2 },
  { i: 2, j: 0, v: 1 },
  { i: 2, j: 2, v: 6 },
  { i: 2, j: 3, v: 3 },
  { i: 3, j: 3, v: 7 },
  { i: 4, j: 1, v: 2 },
  { i: 4, j: 4, v: 8 },
  { i: 4, j: 5, v: 1 },
  { i: 5, j: 2, v: 9 },
  { i: 5, j: 5, v: 3 },
];

/** Orden de almacenamiento: por filas (CSR y la COO que se obtiene de ella) o por columnas (CSC). */
const order = (f: Fmt) => (a: Entry, b: Entry) => (f === 'csc' ? a.j - b.j || a.i - b.i : a.i - b.i || a.j - b.j);

function layout(entries: Entry[], f: Fmt) {
  const sorted = f === 'coo' ? entries : [...entries].sort(order(f));
  const ptr = Array(N + 1).fill(0);
  if (f !== 'coo') {
    for (const e of sorted) ptr[(f === 'csr' ? e.i : e.j) + 1]++;
    for (let r = 0; r < N; r++) ptr[r + 1] += ptr[r];
  }
  return { sorted, ptr };
}

const box = (bg: string, fg = 'var(--ink)', border = 'var(--viz-grid)'): CSSProperties => ({
  minWidth: 30,
  height: 30,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  font: '600 0.82rem var(--font-mono, monospace)',
  background: bg,
  color: fg,
  border: `1.5px solid ${border}`,
  borderRadius: 5,
  padding: '0 4px',
});

function ArrayRow({ name, values, hl, soft, note }: { name: string; values: (number | string)[]; hl: Set<number>; soft: Set<number>; note?: string }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '4.6rem minmax(0, 1fr)', alignItems: 'start', gap: '0.4rem', marginTop: '0.45rem' }}>
      <div style={{ font: '600 0.8rem var(--font-mono, monospace)', color: 'var(--ink-2)', paddingTop: 6 }}>{name}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
          {values.map((v, k) => (
            <div key={k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <span style={box(hl.has(k) ? 'var(--accent)' : soft.has(k) ? 'color-mix(in srgb, var(--accent) 38%, transparent)' : 'var(--viz-surface)', hl.has(k) ? 'var(--viz-surface)' : 'var(--ink)', hl.has(k) ? 'var(--accent)' : 'var(--viz-grid)')}>{v}</span>
              <span style={{ font: '0.62rem var(--font-mono, monospace)', color: 'var(--ink-3)' }}>{k}</span>
            </div>
          ))}
        </div>
        {note && (
          <div style={{ font: '0.72rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>
            <RichText text={note} />
          </div>
        )}
      </div>
    </div>
  );
}

export default function CsrAnatomy({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [fmt, setFmt] = useState<Fmt>('csr');
  const [mode, setMode] = useState<Mode>('explorar');
  const [entries, setEntries] = useState<Entry[]>(INITIAL);
  const [sel, setSel] = useState<{ i: number; j: number } | null>({ i: 2, j: 3 });
  const [last, setLast] = useState<{ kind: 'insert' | 'delete'; moved: number; ptrs: number; i: number; j: number; fmt: Fmt } | null>(null);
  const [ref, w] = useWidth<HTMLDivElement>(560, 260);
  const stepper = useStepper(fmt === 'coo' ? entries.length + 1 : N + 1, { interval: 900 });

  const { sorted, ptr } = useMemo(() => layout(entries, fmt), [entries, fmt]);
  const nnz = entries.length;
  const at = (i: number, j: number) => entries.find((e) => e.i === i && e.j === j);

  // celdas y posiciones resaltadas
  const hl = new Set<number>();
  const soft = new Set<number>();
  const ptrHl = new Set<number>();
  const cellHl = new Set<string>();
  const cellSoft = new Set<string>();
  let yPartial: number[] | null = null;
  const s = stepper.step;
  if (mode === 'producto') {
    yPartial = Array(N).fill(0);
    if (fmt === 'coo') {
      for (let k = 0; k < Math.min(s, nnz); k++) yPartial[sorted[k].i] += sorted[k].v * X[sorted[k].j];
      if (s >= 1 && s <= nnz) {
        hl.add(s - 1);
        cellHl.add(`${sorted[s - 1].i},${sorted[s - 1].j}`);
      }
    } else {
      const cur = s - 1; // fila (CSR) o columna (CSC) que se procesa en este paso
      for (let k = 0; k < (s >= 1 ? ptr[Math.min(s, N)] : 0); k++) {
        const e = sorted[k];
        yPartial[e.i] += e.v * X[e.j];
      }
      if (cur >= 0 && cur < N) {
        for (let k = ptr[cur]; k < ptr[cur + 1]; k++) {
          hl.add(k);
          cellHl.add(`${sorted[k].i},${sorted[k].j}`);
        }
        ptrHl.add(cur);
        ptrHl.add(cur + 1);
      }
    }
  } else if (sel && mode === 'explorar') {
    const k = sorted.findIndex((e) => e.i === sel.i && e.j === sel.j);
    if (k >= 0) {
      hl.add(k);
      cellHl.add(`${sel.i},${sel.j}`);
      if (fmt !== 'coo') {
        const line = fmt === 'csr' ? sel.i : sel.j;
        for (let q = ptr[line]; q < ptr[line + 1]; q++) if (q !== k) soft.add(q);
        ptrHl.add(line);
        ptrHl.add(line + 1);
        for (let q = ptr[line]; q < ptr[line + 1]; q++) cellSoft.add(`${sorted[q].i},${sorted[q].j}`);
      }
    }
  }
  if (mode === 'insertar' && last && last.kind === 'insert' && last.fmt === fmt) {
    const k = sorted.findIndex((e) => e.i === last.i && e.j === last.j);
    if (k >= 0) {
      hl.add(k);
      for (let q = k + 1; q < nnz; q++) soft.add(q);
      cellHl.add(`${last.i},${last.j}`);
      const line = fmt === 'csr' ? last.i : last.j;
      if (fmt !== 'coo') for (let r = line + 1; r <= N; r++) ptrHl.add(r);
    }
  }

  const click = (i: number, j: number) => {
    const e = at(i, j);
    if (mode === 'explorar') {
      setSel(e ? { i, j } : null);
      return;
    }
    if (mode !== 'insertar') return;
    const line = fmt === 'csr' ? i : j;
    if (e) {
      const k = sorted.findIndex((q) => q.i === i && q.j === j);
      setEntries(entries.filter((q) => q !== e));
      setLast({ kind: 'delete', moved: fmt === 'coo' ? nnz - 1 - k : nnz - 1 - k, ptrs: fmt === 'coo' ? 0 : N - line, i, j, fmt });
    } else {
      const ne = { i, j, v: ((i * 7 + j * 3) % 9) + 1 };
      const next = [...entries, ne];
      const pos = fmt === 'coo' ? nnz : [...next].sort(order(fmt)).indexOf(ne);
      setEntries(next);
      setLast({ kind: 'insert', moved: nnz - pos, ptrs: fmt === 'coo' ? 0 : N - line, i, j, fmt });
    }
  };

  const cs = Math.max(30, Math.min(44, Math.floor((w - 70) / N)));
  const W = cs * N;
  const ptrName = fmt === 'csc' ? 'indptr' : 'indptr';
  const bytes = fmt === 'coo' ? nnz * (8 + 4 + 4) : nnz * (8 + 4) + (N + 1) * 4;

  const reset = () => {
    setFmt('csr');
    setMode('explorar');
    setEntries(INITIAL);
    setSel({ i: 2, j: 3 });
    setLast(null);
    stepper.reset();
  };

  const lineWord = fmt === 'csc' ? tr('columna', 'column') : tr('fila', 'row');
  const selInfo = (() => {
    if (mode !== 'explorar' || !sel) return null;
    const e = at(sel.i, sel.j);
    if (!e) return null;
    const k = sorted.findIndex((q) => q.i === sel.i && q.j === sel.j);
    if (fmt === 'coo' && locale === 'en') return `$a_{${sel.i},${sel.j}} = ${e.v}$ is at position ${k}: ` + `\`row[${k}] = ${sel.i}\`, \`col[${k}] = ${sel.j}\`, \`data[${k}] = ${e.v}\`.`;
    if (fmt === 'coo') return `$a_{${sel.i},${sel.j}} = ${e.v}$ está en la posición ${k}: \`row[${k}] = ${sel.i}\`, \`col[${k}] = ${sel.j}\`, \`data[${k}] = ${e.v}\`.`;
    const line = fmt === 'csr' ? sel.i : sel.j;
    if (locale === 'en') return `The ${lineWord} ${line} occupies \`data[${ptr[line]}:${ptr[line + 1]}]\`, between \`indptr[${line}] = ${ptr[line]}\` and \`indptr[${line + 1}] = ${ptr[line + 1]}\`. Its entry $a_{${sel.i},${sel.j}} = ${e.v}$ is at position ${k}, with \`indices[${k}] = ${fmt === 'csr' ? sel.j : sel.i}\`.`;
    return `La ${lineWord} ${line} ocupa \`data[${ptr[line]}:${ptr[line + 1]}]\`, entre \`indptr[${line}] = ${ptr[line]}\` e \`indptr[${line + 1}] = ${ptr[line + 1]}\`. Su entrada $a_{${sel.i},${sel.j}} = ${e.v}$ está en la posición ${k}, con \`indices[${k}] = ${fmt === 'csr' ? sel.j : sel.i}\`.`;
  })();

  const lastInfo = (() => {
    if (mode !== 'insertar') return null;
    if (locale === 'en') {
      if (!last || last.fmt !== fmt) return { tone: 'info' as const, text: 'Click an empty cell to insert a nonzero, or an existing one to delete it.' };
      const verb = last.kind === 'insert' ? 'Inserting' : 'Deleting';
      if (fmt === 'coo') return { tone: 'good' as const, text: last.kind === 'insert' ? 'Inserting in COO appends: 0 entries moved. That is why matrices are built in COO and converted once.' : `Deleting in COO shifts ${last.moved} entries (or it can be marked and compacted later).` };
      return { tone: 'warn' as const, text: `${verb} $a_{${last.i},${last.j}}$ shifts ${last.moved} of ${last.kind === 'insert' ? nnz - 1 : nnz + 1} entries in \`data\` and \`indices\`, and updates ${last.ptrs} \`indptr\` pointers. With $10^7$ nonzeros, one number moves megabytes.` };
    }
    if (!last || last.fmt !== fmt) return { tone: 'info' as const, text: 'Pulsa una casilla vacía para insertar un no nulo, o uno existente para borrarlo.' };
    const verb = last.kind === 'insert' ? 'Insertar' : 'Borrar';
    if (fmt === 'coo') return { tone: 'good' as const, text: last.kind === 'insert' ? `${verb} en COO es añadir al final: 0 entradas desplazadas. Por eso se construye en COO y se convierte una vez.` : `${verb} en COO desplaza ${last.moved} entradas (o se marca y se compacta después).` };
    return { tone: 'warn' as const, text: `${verb} $a_{${last.i},${last.j}}$ obliga a desplazar ${last.moved} de ${last.kind === 'insert' ? nnz - 1 : nnz + 1} entradas de \`data\` e \`indices\` y a actualizar ${last.ptrs} punteros de \`indptr\`. En una matriz con $10^7$ no nulos, eso es mover megabytes por un solo número.` };
  })();

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Pulsa un no nulo para ver dónde vive en cada array; cambia de formato y de modo.", "Click a nonzero to see where it lives in each array; change format and mode.")}
      controls={
        <>
          <Segmented
            label={tr("Formato", "Format")}
            value={fmt}
            options={[
              { value: 'coo', label: 'COO' },
              { value: 'csr', label: 'CSR' },
              { value: 'csc', label: 'CSC' },
            ]}
            onChange={(f) => {
              setFmt(f);
              stepper.reset();
            }}
          />
          <Segmented
            label={tr("Modo", "Mode")}
            value={mode}
            options={[
              { value: 'explorar', label: tr("Explorar", "Explore") },
              { value: 'insertar', label: tr("Insertar o borrar", "Insert or delete") },
              { value: 'producto', label: tr("Producto y = Ax", "Product y = Ax") },
            ]}
            onChange={(m) => {
              setMode(m);
              stepper.reset();
            }}
          />
          {mode === 'producto' && <Player stepper={stepper} label={(st) => (st === 0 ? tr("inicio", "start") : fmt === 'coo' ? `${tr('entrada', 'entry')} ${st - 1}` : `${lineWord} ${st - 1}`)} />}
        </>
      }
      readouts={
        <>
          <Readout label={tr("no nulos", "nonzeros")} value={String(nnz)} />
          <Readout label={`${tr('memoria', 'memory')} ${fmt.toUpperCase()} (float64, ${tr('índices', 'indices')} int32)`} value={fmtBytes(bytes)} />
          <Readout label={tr("memoria densa", "dense memory")} value={fmtBytes(N * N * 8)} />
          {selInfo && (
            <Callout tone="info">
              <RichText text={selInfo} />
            </Callout>
          )}
          {lastInfo && (
            <Callout tone={lastInfo.tone}>
              <RichText text={lastInfo.text} />
            </Callout>
          )}
          {mode === 'producto' && (
            <Callout tone={fmt === 'csc' ? 'warn' : 'info'}>
              <RichText
                text={
                  locale === 'en' ? (fmt === 'csr' ? 'CSR: each $y_i$ is a dot product of a contiguous section of `data` with the $\\vb{x}$ entries indicated by `indices`. Each $y_i$ is written once.' : fmt === 'csc' ? 'CSC: each step adds $x_j$ times column $j$ to scattered rows of $\\vb{y}$. This works, but writes jump, and threads splitting columns may write the same $y_i$ concurrently. For $\\mat{A}\\T\\vb{x}$, CSC is the good traversal: one dot product per output.' : 'COO: each entry adds $a_{ij}x_j$ to $y_i$. It works, but reads three arrays per nonzero and does not know where each row starts.') : fmt === 'csr'
                    ? 'CSR: cada $y_i$ es un producto escalar de un tramo contiguo de `data` con las entradas de $\\vb{x}$ que indica `indices`. Cada $y_i$ se escribe una sola vez.'
                    : fmt === 'csc'
                      ? 'CSC: cada paso suma $x_j$ veces la columna $j$ en filas dispersas de $\\vb{y}$. Funciona, pero las escrituras en $\\vb{y}$ saltan, y si repartes las columnas entre hilos, dos hilos pueden escribir a la vez en el mismo $y_i$. Para $\\mat{A}\\T\\vb{x}$, en cambio, CSC es el recorrido bueno: un producto escalar por salida.'
                      : 'COO: cada entrada suma $a_{ij}x_j$ en $y_i$. Funciona, pero lee tres arrays por no nulo y no sabe dónde empieza cada fila.'
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <svg width={W + 22} height={W + 22} role="img" aria-label={tr("Matriz dispersa de 6 por 6", "6 by 6 sparse matrix")}>
            {Array.from({ length: N }, (_, q) => (
              <g key={q}>
                <text x={r2(22 + q * cs + cs / 2)} y={13} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
                  {q}
                </text>
                <text x={10} y={r2(22 + q * cs + cs / 2 + 4)} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
                  {q}
                </text>
              </g>
            ))}
            {Array.from({ length: N * N }, (_, idx) => {
              const i = Math.floor(idx / N);
              const j = idx % N;
              const e = at(i, j);
              const key = `${i},${j}`;
              const isHl = cellHl.has(key);
              const isSoft = cellSoft.has(key);
              const fill = isHl ? 'var(--accent)' : isSoft ? 'color-mix(in srgb, var(--accent) 38%, transparent)' : e ? 'color-mix(in srgb, var(--viz-1) 12%, var(--viz-surface))' : 'var(--viz-surface)';
              return (
                <g key={idx} onClick={() => click(i, j)} style={{ cursor: mode === 'producto' ? 'default' : 'pointer' }}>
                  <rect x={22 + j * cs + 1} y={22 + i * cs + 1} width={cs - 2} height={cs - 2} rx={4} fill={fill} stroke="var(--viz-grid)" />
                  {e && (
                    <text x={r2(22 + j * cs + cs / 2)} y={r2(22 + i * cs + cs / 2 + 5)} textAnchor="middle" fontSize={14} fontWeight={650} fill={isHl ? 'var(--viz-surface)' : 'var(--ink)'}>
                      {e.v}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {mode === 'producto' && yPartial && (
            <div style={{ display: 'flex', gap: '0.6rem', font: '0.8rem var(--font-mono, monospace)', color: 'var(--ink-2)' }}>
              <div>
                <div style={{ fontWeight: 650, height: 22, textAlign: 'center' }}>x</div>
                {X.map((v, q) => (
                  <div key={q} style={{ ...box('var(--viz-surface)'), display: 'flex', height: cs - 6, marginBottom: 6, minWidth: 34 }}>
                    {v}
                  </div>
                ))}
              </div>
              <div>
                <div style={{ fontWeight: 650, height: 22, textAlign: 'center', color: ROLE.w }}>y</div>
                {yPartial.map((v, q) => (
                  <div key={q} style={{ ...box('var(--viz-surface)', 'var(--ink)', ROLE.w), display: 'flex', height: cs - 6, marginBottom: 6, minWidth: 34 }}>
                    {v}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        {fmt === 'coo' ? (
          <>
            <ArrayRow name="row" values={sorted.map((e) => e.i)} hl={hl} soft={soft} />
            <ArrayRow name="col" values={sorted.map((e) => e.j)} hl={hl} soft={soft} />
            <ArrayRow name="data" values={sorted.map((e) => e.v)} hl={hl} soft={soft} note={tr("Tripletas en el orden en que se añadieron: sin orden obligatorio y con duplicados permitidos (se suman al convertir).", "Triplets in insertion order: no required ordering and duplicates allowed (summed on conversion).")} />
          </>
        ) : (
          <>
            <ArrayRow name="data" values={sorted.map((e) => e.v)} hl={hl} soft={soft} />
            <ArrayRow name="indices" values={sorted.map((e) => (fmt === 'csr' ? e.j : e.i))} hl={hl} soft={soft} note={fmt === 'csr' ? tr("columna de cada no nulo", "column of each nonzero") : tr("fila de cada no nulo", "row of each nonzero")} />
            <ArrayRow name={ptrName} values={ptr} hl={ptrHl} soft={new Set()} note={locale === 'en' ? `the ${lineWord} $r$ occupies positions \`indptr[r]\` to \`indptr[r+1] − 1\`; \`indptr[${N}] = nnz\`` : `la ${lineWord} $r$ ocupa las posiciones \`indptr[r]\` a \`indptr[r+1] − 1\`; \`indptr[${N}] = nnz\``} />
          </>
        )}
      </div>
    </Widget>
  );
}
