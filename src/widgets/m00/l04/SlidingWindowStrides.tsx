import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, ControlGroup, Segmented, Select, Slider, Readout, Callout, Legend, Player, useStepper, RichText } from '@/widgets/kit';
import { SERIES, seriesBuffer, fmtAny, tup, r2, useNarrow } from './lib';

type Mode = 'swv' | 'as';
type Preset = 'ok' | 'elem' | 'extra' | 'zero' | 'custom';
const NB = SERIES.length * 8; // 96 bytes de buffer
const C_OK = 'var(--viz-1)';
const C_MIS = 'var(--viz-4)';
const C_OUT = 'var(--viz-8)';
const C_ROW = 'var(--viz-5)';

interface Read {
  b: number; // byte inicial
  kind: 'ok' | 'mis' | 'out';
  v: number | null;
}

const correctRows = (k: number, s: number) => Math.floor((SERIES.length - k) / s) + 1;

/**
 * Interactivo 3 de m00-l04: la matriz de ventanas de una serie es una vista con strides (s·8, 8).
 * Con sliding_window_view la forma se calcula y se comprueba; con as_strided el lector elige forma y
 * strides a mano y ve leer bytes desalineados o fuera del buffer (valores reales de un buffer float64).
 */
export default function SlidingWindowStrides({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('swv');
  const [k, setK] = useState(4);
  const [s, setS] = useState(2);
  const [m, setM] = useState(5);
  const [sr, setSr] = useState(16);
  const [sc, setSc] = useState(8);
  const [preset, setPreset] = useState<Preset>('ok');
  const [sel, setSel] = useState<[number, number] | null>([1, 0]);
  const narrow = useNarrow();
  const dv = useMemo(() => seriesBuffer(), []);

  const rows = mode === 'swv' ? correctRows(k, s) : m;
  const rs = mode === 'swv' ? 8 * s : sr;
  const cs = mode === 'swv' ? 8 : sc;
  const stepper = useStepper(rows + 1, { interval: 650, startAtEnd: true });
  const step = Math.min(stepper.step, rows);
  const allShown = step >= rows;

  const reads: Read[][] = useMemo(
    () =>
      Array.from({ length: rows }, (_, i) =>
        Array.from({ length: k }, (_, j) => {
          const b = i * rs + j * cs;
          if (b < 0 || b + 8 > NB) return { b, kind: 'out' as const, v: null };
          if (b % 8 !== 0) return { b, kind: 'mis' as const, v: dv.getFloat64(b, true) };
          return { b, kind: 'ok' as const, v: SERIES[b / 8] };
        }),
      ),
    [rows, k, rs, cs, dv],
  );
  const flat = reads.flat();
  const nOut = flat.filter((r) => r.kind === 'out').length;
  const nMis = flat.filter((r) => r.kind === 'mis').length;
  const coverage = new Array(SERIES.length).fill(0);
  flat.forEach((r) => r.kind === 'ok' && (coverage[r.b / 8] += 1));

  const applyPreset = (p: Preset, kk = k) => {
    setPreset(p);
    const base = correctRows(kk, 2);
    if (p === 'ok') {
      setM(base);
      setSr(16);
      setSc(8);
    } else if (p === 'elem') {
      setM(base);
      setSr(2);
      setSc(1);
    } else if (p === 'extra') {
      setM(base + 1);
      setSr(16);
      setSc(8);
    } else if (p === 'zero') {
      setM(4);
      setSr(0);
      setSc(8);
    }
    stepper.setPlaying(false);
    stepper.setStep(9999);
  };

  /* ------------------------------ geometría ------------------------------ */
  const CW = narrow ? 36 : 44; // un elemento de 8 bytes en la tira
  const extra = narrow ? 2 : 4; // celdas dibujadas fuera del buffer
  const maxEnd = flat.reduce((mx, r) => Math.max(mx, r.b + 8), 0);
  const cells = Math.max(SERIES.length + extra, Math.min(Math.ceil(maxEnd / 8), SERIES.length + 8));
  const PAD = 16;
  const stripW = cells * CW;
  const fs = narrow ? 1.5 : 1; // en móvil la figura se reduce mucho: textos más grandes en unidades SVG
  const MW = narrow ? 36 : 30; // celda de la matriz de ventanas
  const meanW = narrow ? 66 : 54;
  const matW = 22 + k * MW + meanW;
  const width = Math.max(stripW, matW) + 2 * PAD;
  const sx = PAD;
  const xb = (byte: number) => sx + (byte / 8) * CW;
  const barsH = 10 + k * 6;
  const stripY = 30 * fs + barsH;
  const matY = stripY + CW + 52 * fs;
  const mx = PAD + (width - 2 * PAD - matW) / 2;
  const height = matY + 10 + rows * MW + 10;
  const curRow = allShown ? (sel ? sel[0] : -1) : step;
  const curReads = curRow >= 0 && curRow < rows ? reads[curRow] : [];
  const colorOf = (r: Read) => (r.kind === 'ok' ? C_OK : r.kind === 'mis' ? C_MIS : C_OUT);

  const selRead = sel && sel[0] < rows && sel[1] < k ? reads[sel[0]][sel[1]] : null;
  const rowMean = (i: number) => (reads[i].every((r) => r.kind === 'ok') ? reads[i].reduce((a, r) => a + (r.v as number), 0) / k : null);

  const code = mode === 'swv' ? `W = sliding_window_view(x, ${k})[::${s}]` : `W = as_strided(x, shape=(${m}, ${k}), strides=(${sr}, ${sc}))`;

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={en ? "Play the sequence to build the matrix one row at a time. Select a cell to see the bytes it reads." : "Reproduce para ver construirse la matriz fila a fila. Toca una celda de la matriz para ver qué bytes lee."}
      onReset={() => {
        setMode('swv');
        setK(4);
        setS(2);
        setM(5);
        setSr(16);
        setSc(8);
        setPreset('ok');
        setSel([1, 0]);
        stepper.setPlaying(false);
        stepper.setStep(9999);
      }}
      controls={
        <>
          <ControlGroup title={en ? "Construction" : "Construcción"}>
            <Segmented
              label={en ? "Function" : "Función"}
              value={mode}
              onChange={(v) => {
                setMode(v);
                if (v === 'as') applyPreset('extra');
                else {
                  stepper.setPlaying(false);
                  stepper.setStep(9999);
                }
              }}
              options={[
                { value: 'swv', label: 'sliding_window_view' },
                { value: 'as', label: 'as_strided' },
              ]}
            />
            <Slider
              label={en ? "Window size $k$" : "Tamaño de ventana $k$"}
              value={k}
              min={1}
              max={12}
              step={1}
              onChange={(v) => {
                setK(v);
                if (mode === 'as' && preset !== 'custom') applyPreset(preset, v);
                stepper.setStep(9999);
              }}
              color={C_ROW}
            />
            {mode === 'swv' && <Slider label={en ? "Step between windows $s$" : "Paso entre ventanas $s$"} value={s} min={1} max={6} step={1} onChange={(v) => { setS(v); stepper.setStep(9999); }} color={C_OK} />}
          </ControlGroup>
          {mode === 'as' && (
            <ControlGroup title={en ? "Manual as_strided" : "as_strided a mano"}>
              <Select
                label={en ? "Examples" : "Ejemplos"}
                value={preset}
                onChange={(p) => p !== 'custom' && applyPreset(p)}
                options={[
                  ...(preset === 'custom' ? [{ value: 'custom' as Preset, label: (en ? "Custom" : "Personalizado") }] : []),
                  { value: 'ok', label: (en ? "Correct: strides (16, 8)" : "Correcto: strides (16, 8)") },
                  { value: 'elem', label: (en ? "Strides in elements: (2, 1)" : "Strides en elementos: (2, 1)") },
                  { value: 'extra', label: (en ? "One extra row" : "Una fila de más") },
                  { value: 'zero', label: (en ? "Row stride 0" : "Stride de fila 0") },
                ]}
              />
              <Slider label={en ? "Rows $m$" : "Filas $m$"} value={m} min={1} max={14} step={1} onChange={(v) => { setM(v); setPreset('custom'); stepper.setStep(9999); }} />
              <Slider label={en ? "Row stride (bytes)" : "Stride de fila (bytes)"} value={sr} min={0} max={40} step={1} onChange={(v) => { setSr(v); setPreset('custom'); stepper.setStep(9999); }} />
              <Slider label={en ? "Column stride (bytes)" : "Stride de columna (bytes)"} value={sc} min={0} max={16} step={1} onChange={(v) => { setSc(v); setPreset('custom'); stepper.setStep(9999); }} />
            </ControlGroup>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "shape of `W`" : "forma de `W`"} value={tup([rows, k])} />
          <Readout label="strides (bytes)" value={tup([rs, cs])} emphasis />
          <Readout label={en ? "new memory for the view" : "memoria nueva de la vista"} value={en ? "0 B (uses the 96 B of x)" : "0 B (usa los 96 B de x)"} color={C_OK} />
          <Readout label={en ? "memory required for a copy" : "una copia ocuparía"} value={`${rows * k * 8} B`} />
          {mode === 'as' && <Readout label={en ? "misaligned · out-of-bounds reads" : "lecturas desalineadas · fuera"} value={`${nMis} · ${nOut}`} color={nOut ? C_OUT : nMis ? C_MIS : undefined} />}
          {selRead && sel && (
            <Readout
              label={`$W[${sel[0]}, ${sel[1]}]$ ${en ? 'reads byte' : 'lee el byte'} ${sel[0]}·${rs} + ${sel[1]}·${cs}`}
              value={`${selRead.b} → ${selRead.kind === 'out' ? (en ? "outside the buffer" : "fuera del buffer") : fmtAny(selRead.v as number)}`}
              color={colorOf(selRead)}
            />
          )}
          {mode === 'swv' ? (
            <Callout tone="info">
              <RichText text={(en ? `Rows: $m = \\lfloor (12 - ${k}) / ${s} \\rfloor + 1 = ${rows}$. The most shared element appears in ${Math.max(...coverage)} windows, at most $\\lceil k/s \\rceil = ${Math.ceil(k / s)}$, with one copy in memory.` : `Filas: $m = \\lfloor (12 - ${k}) / ${s} \\rfloor + 1 = ${rows}$. El elemento más compartido aparece en ${Math.max(...coverage)} ventanas (nunca más de $\\lceil k/s \\rceil = ${Math.ceil(k / s)}$) sin estar repetido en memoria.`)} />
            </Callout>
          ) : nOut || nMis ? (
            <Callout tone="warn">
              <RichText
                text={`${nOut ? (en ? `${nOut} reads fall outside the 96 bytes of \`x\`. In NumPy these reads could return unrelated data or crash the process. ` : `${nOut} lecturas caen fuera de los 96 bytes de \`x\`: NumPy leería lo que haya en esa memoria, o el proceso moriría. `) : ''}${nMis ? (en ? `${nMis} reads start in the middle of a float64 and mix bytes from two elements, producing garbage values. ` : `${nMis} lecturas empiezan a mitad de un float64 y mezclan bytes de dos elementos: valores basura. `) : ''}${en ? '`as_strided` does not perform these checks.' : '`as_strided` no comprueba nada.'}`}
              />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={en ? "All reads are valid and aligned." : "Todas las lecturas son válidas y alineadas."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.4rem', minWidth: 0 }}>
        <code style={{ fontSize: '0.95em', overflowWrap: 'anywhere' }}>{code}</code>
      </div>
      <svg viewBox={`0 0 ${r2(width)} ${r2(height)}`} width="100%" style={{ display: 'block', maxWidth: `${Math.round(width * 1.15)}px`, margin: '0 auto', touchAction: 'manipulation' }} role="img" aria-label={en ? "Series in memory and window matrix" : "Serie en memoria y matriz de ventanas"}>
        <defs>
          <pattern id="swv-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--viz-8)" strokeWidth="1.5" opacity="0.45" />
          </pattern>
        </defs>
        <text x={sx} y={r2(12 * fs)} fontSize={11.5 * fs} fontWeight={600} fill="var(--ink-2)">
          {curRow >= 0 && curRow < rows ? (en ? `x in memory · bars show the bytes read by row ${curRow} of W` : `x en memoria · barras: bytes que lee la fila ${curRow} de W`) : (en ? "x in memory (float64, 8 bytes per element)" : "x en memoria (float64, 8 bytes por elemento)")}
        </text>
        {/* barras de lectura de la fila actual */}
        {curReads.map((r, j) => (
          <rect key={j} x={r2(xb(r.b) + 1)} y={r2(stripY - 8 - (j + 1) * 6)} width={r2(CW - 2)} height={4} rx={2} fill={colorOf(r)} opacity={0.9} />
        ))}
        {/* tira de memoria */}
        {Array.from({ length: cells }, (_, e) => {
          const inside = e < SERIES.length;
          const x = sx + e * CW;
          const hit = curReads.some((r) => r.kind === 'ok' && r.b === e * 8);
          return (
            <g key={e}>
              <rect x={r2(x + 1)} y={stripY} width={CW - 2} height={CW - 2} rx={4} fill={inside ? C_OK : 'url(#swv-hatch)'} fillOpacity={inside ? (hit ? 0.42 : 0.14) : 1} stroke={inside ? (hit ? C_ROW : C_OK) : C_OUT} strokeWidth={hit ? 2.2 : 1} strokeDasharray={inside ? undefined : '3 2'} />
              {Array.from({ length: 7 }, (_, t) => (
                <line key={t} x1={r2(x + ((t + 1) * CW) / 8)} x2={r2(x + ((t + 1) * CW) / 8)} y1={r2(stripY + CW - 7)} y2={r2(stripY + CW - 2)} stroke="var(--ink-3)" strokeWidth={0.6} opacity={0.6} />
              ))}
              <text x={r2(x + CW / 2)} y={r2(stripY + CW / 2 + (narrow ? 6 : 1))} textAnchor="middle" fontSize={14 * fs} fontFamily="var(--font-mono)" fill={inside ? 'var(--ink)' : C_OUT}>
                {inside ? SERIES[e] : '?'}
              </text>
              <text x={r2(x + 2)} y={r2(stripY + CW + 11 * fs)} fontSize={10 * fs} fontFamily="var(--font-mono)" fill="var(--ink-3)">
                {e * 8}
              </text>
              {inside && allShown && coverage[e] > 0 && (
                <text x={r2(x + CW / 2)} y={r2(stripY + CW + 25 * fs)} textAnchor="middle" fontSize={10.5 * fs} fontWeight={700} fill={C_ROW}>
                  ×{coverage[e]}
                </text>
              )}
            </g>
          );
        })}
        <line x1={r2(xb(NB))} x2={r2(xb(NB))} y1={r2(stripY - 6)} y2={r2(stripY + CW + 4)} stroke={C_OUT} strokeWidth={2} />
        <text x={r2(xb(NB) + 4)} y={r2(stripY - 10)} fontSize={10 * fs} fill={C_OUT} fontWeight={600}>
          {en ? 'end of buffer' : 'fin del buffer'}
        </text>
        {/* matriz de ventanas */}
        <text x={r2(mx)} y={r2(matY)} fontSize={11.5 * fs} fontWeight={600} fill="var(--ink-2)">
          W, {en ? 'shape' : 'forma'} {tup([rows, k])}
        </text>
        <text x={r2(mx + 22 + k * MW + meanW / 2)} y={r2(matY)} textAnchor="middle" fontSize={10.5 * fs} fill="var(--ink-3)">
          {en ? 'mean' : 'media'}
        </text>
        {reads.map((row, i) => {
          const visible = allShown || i <= step;
          const y = matY + 10 + i * MW;
          const mean = rowMean(i);
          return (
            <g key={i} opacity={visible ? 1 : 0.12}>
              <text x={r2(mx + 14)} y={r2(y + MW / 2 + 4 * fs)} textAnchor="end" fontSize={10 * fs} fontFamily="var(--font-mono)" fill={i === curRow ? C_ROW : 'var(--ink-3)'} fontWeight={i === curRow ? 700 : 400}>
                {i}
              </text>
              {row.map((r, j) => {
                const x = mx + 22 + j * MW;
                const isSel = sel && sel[0] === i && sel[1] === j;
                return (
                  <g key={j} onClick={() => setSel([i, j])} onPointerEnter={() => allShown && setSel([i, j])} style={{ cursor: 'pointer' }}>
                    <rect x={r2(x + 1)} y={r2(y + 1)} width={MW - 2} height={MW - 2} rx={3} fill={r.kind === 'out' ? 'url(#swv-hatch)' : colorOf(r)} fillOpacity={r.kind === 'out' ? 1 : 0.22} stroke={isSel ? 'var(--ink)' : i === curRow ? C_ROW : colorOf(r)} strokeWidth={isSel ? 2.4 : i === curRow ? 1.8 : 0.8} />
                    <text x={r2(x + MW / 2)} y={r2(y + MW / 2 + 4.5 * fs)} textAnchor="middle" fontSize={12 * fs} fontFamily="var(--font-mono)" fill={r.kind === 'ok' ? 'var(--ink)' : colorOf(r)} fontWeight={r.kind === 'ok' ? 400 : 700}>
                      {r.kind === 'ok' ? (r.v as number) : '?'}
                    </text>
                  </g>
                );
              })}
              <text x={r2(mx + 22 + k * MW + meanW / 2)} y={r2(y + MW / 2 + 4.5 * fs)} textAnchor="middle" fontSize={11.5 * fs} fontFamily="var(--font-mono)" fill={mean === null ? C_OUT : 'var(--ink-2)'}>
                {mean === null ? '?' : mean.toFixed(2)}
              </text>
            </g>
          );
        })}
      </svg>
      <div style={{ padding: '0.4rem 0.25rem 0', display: 'grid', gap: '0.45rem', minWidth: 0 }}>
        <Player locale={locale} stepper={stepper} label={(st) => (st >= rows ? (en ? "complete" : "completa") : `${en ? 'row' : 'fila'} ${st}`)} />
        <Legend
          items={[
            { label: (en ? "aligned read" : "lectura alineada"), color: C_OK, kind: 'area' },
            { label: (en ? "misaligned (garbage)" : "desalineada (basura)"), color: C_MIS, kind: 'area' },
            { label: (en ? "outside the buffer" : "fuera del buffer"), color: C_OUT, kind: 'area' },
            { label: (en ? "×n: windows sharing the element" : "×n: ventanas que comparten ese elemento"), color: C_ROW, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
