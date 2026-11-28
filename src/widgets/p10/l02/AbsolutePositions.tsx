import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Select, Readout, Legend, Callout, useWidth, r2 } from '@/widgets/kit';

/*
  Interactivo 3 de p10-l02: el índice que no se reinicia.
  Pregunta: cuando entran K consultas nuevas con S posiciones ya en la caché, ¿qué claves puede ver cada una
  y con qué distancia relativa las compara RoPE?
  Filas: consultas (posiciones absolutas S..S+K-1). Columnas: claves 0..S+K-1. El lector elige entre el contrato
  correcto y tres errores reales (máscara alineada arriba a la izquierda, bloque sin máscara, RoPE reiniciada) y
  pulsa una celda para ver, en una frecuencia de RoPE, el ángulo que separa consulta y clave.
*/

type Mode = 'abs' | 'topleft' | 'nomask' | 'relpos';
type Kind = 'ok' | 'leak' | 'missing' | 'wrongDist' | 'blocked';
const INITIAL = { S: 5, K: 3, mode: 'abs' as Mode };
const OMEGA = 0.55; // radianes por posición en la frecuencia dibujada

function classify(mode: Mode, S: number, i: number, j: number) {
  const m = S + i; // posición absoluta de la consulta
  const should = j <= m;
  const allowed = mode === 'abs' || mode === 'relpos' ? should : mode === 'topleft' ? j <= i : true;
  // posiciones con las que se rota: la consulta y las claves nuevas se reinician en el error de RoPE
  const qRot = mode === 'relpos' ? i : m;
  const kRot = mode === 'relpos' && j >= S ? j - S : j;
  const seen = qRot - kRot;
  const truth = m - j;
  let kind: Kind;
  if (allowed && !should) kind = 'leak';
  else if (!allowed && should) kind = 'missing';
  else if (!allowed) kind = 'blocked';
  else kind = seen === truth ? 'ok' : 'wrongDist';
  return { kind, seen, truth, qRot, kRot, m };
}

const FILL: Record<Kind, string> = {
  ok: 'var(--viz-1)',
  leak: 'var(--viz-2)',
  wrongDist: 'var(--viz-8)',
  missing: 'var(--viz-surface)',
  blocked: 'var(--viz-surface)',
};

export default function AbsolutePositions({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [S, setS] = useState(INITIAL.S);
  const [K, setK] = useState(INITIAL.K);
  const [mode, setMode] = useState<Mode>(INITIAL.mode);
  const [sel, setSel] = useState<[number, number]>([INITIAL.K - 1, 0]);
  const [ref, width] = useWidth<HTMLDivElement>();

  const cols = S + K;
  const si = Math.min(sel[0], K - 1);
  const sj = Math.min(sel[1], cols - 1);
  const reset = () => { setS(INITIAL.S); setK(INITIAL.K); setMode(INITIAL.mode); setSel([INITIAL.K - 1, 0]); };

  let leaks = 0, missing = 0, wrong = 0;
  for (let i = 0; i < K; i++) for (let j = 0; j < cols; j++) {
    const c = classify(mode, S, i, j).kind;
    if (c === 'leak') leaks++;
    if (c === 'missing') missing++;
    if (c === 'wrongDist') wrong++;
  }
  const fine = leaks + missing + wrong === 0;
  const cur = classify(mode, S, si, sj);

  const dialW = 150;
  const gridW = Math.max(200, width >= 560 ? width - dialW - 16 : width);
  const left = 64;
  const top = 34;
  const cell = Math.max(16, Math.min(46, Math.floor((gridW - left - 6) / cols)));
  const svgW = left + cols * cell + 6;
  const svgH = top + K * cell + 6;
  const showNums = cell >= 20;

  // dial: una frecuencia de RoPE; la puntuación depende del ángulo entre consulta y clave
  const R = 52;
  const cx = 75, cy = 72;
  const pt = (a: number, r = R): [number, number] => [r2(cx + r * Math.cos(a)), r2(cy - r * Math.sin(a))];
  const aK = cur.kRot * OMEGA;
  const aQ = cur.qRot * OMEGA;
  const aTrue = aK + cur.truth * OMEGA;

  return <Widget locale={locale}
    layout="bottom"
    onReset={reset}
    hint={tr("Elige cada modo y busca las celdas de color. Pulsa una celda para ver el ángulo que RoPE pone entre esa consulta y esa clave.", "Choose each mode and find the colored cells. Select a cell to see the RoPE angle between that query and key.")}
    controls={<>
      <Select label={tr("Implementación", "Implementation")} value={mode} onChange={setMode} options={[
        { value: 'abs', label: tr("Correcta: índices absolutos", "Correct: absolute indices") },
        { value: 'topleft', label: tr("Error: triángulo alineado arriba a la izquierda", "Error: top-left aligned triangle") },
        { value: 'nomask', label: tr("Error: bloque nuevo sin máscara", "Error: unmasked new block") },
        { value: 'relpos', label: tr("Error: RoPE reiniciada en cada llamada", "Error: RoPE reset on every call") },
      ]} />
      <Slider label={tr("Posiciones ya en la caché $S$", "Positions already in cache $S$")} value={S} min={0} max={9} step={1} onChange={setS} format={(v) => String(v)} />
      <Slider label={tr("Tokens nuevos en la llamada $K$", "New tokens in call $K$")} value={K} min={1} max={5} step={1} onChange={setK} format={(v) => String(v)} />
    </>}
    readouts={<>
      <Readout label={tr("Claves futuras visibles", "Visible future keys")} value={String(leaks)} color="var(--viz-2)" />
      <Readout label={tr("Claves pasadas ocultas", "Hidden past keys")} value={String(missing)} color="var(--viz-8)" />
      <Readout label={tr("Distancias de RoPE erróneas", "Incorrect RoPE distances")} value={String(wrong)} color="var(--viz-8)" />
      <Readout label={tr("Celda elegida", "Selected cell")} value={`q${cur.m} · k${sj}: ${cur.kind === 'blocked' || cur.kind === 'missing' ? tr("oculta", "hidden") : `${tr("vista ", "observed ")}${cur.seen}${tr(", real ", ", actual ")}${cur.truth}`}`} />
    </>}
  >
    <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-start' }}>
      <div style={{ flex: '1 1 260px', minWidth: 0, overflowX: 'auto' }}>
        <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} role="img" style={{ display: 'block', maxWidth: '100%', height: 'auto' }}
          aria-label={`${tr("Máscara de ", "Mask for ")}${K}${tr(" consultas nuevas frente a ", " new queries against ")}${cols}${tr(" claves con ", " keys with ")}${S}${tr(" posiciones en caché", " cached positions")}`}>
          {S > 0 && <text x={r2(left + (S * cell) / 2)} y={11} textAnchor="middle" fill="var(--ink-2)" fontSize="10">{tr("caché", "cache")}</text>}
          <text x={r2(left + S * cell + (K * cell) / 2)} y={11} textAnchor="middle" fill="var(--ink-2)" fontSize="10">{tr("bloque nuevo", "new block")}</text>
          {Array.from({ length: cols }, (_, j) =>
            <text key={j} x={r2(left + j * cell + cell / 2)} y={top - 6} textAnchor="middle" fill="var(--ink-2)" fontSize="9">{j}</text>)}
          <text x={left - 6} y={top - 6} textAnchor="end" fill="var(--ink-2)" fontSize="9">{tr("clave", "key")}</text>
          {S > 0 && <line x1={r2(left + S * cell)} x2={r2(left + S * cell)} y1={14} y2={svgH - 4} stroke="var(--line-strong)" strokeDasharray="3 3" />}
          {Array.from({ length: K }, (_, i) => {
            const y = top + i * cell;
            return <g key={i}>
              <text x={left - 6} y={r2(y + cell * 0.65)} textAnchor="end" fill="var(--ink-2)" fontSize="9">{`${tr("consulta ", "query ")}${S + i}`}</text>
              {Array.from({ length: cols }, (_, j) => {
                const c = classify(mode, S, i, j);
                const isSel = i === si && j === sj;
                const x = left + j * cell;
                return <g key={j} onClick={() => setSel([i, j])} style={{ cursor: 'pointer' }}>
                  <rect x={r2(x + 1)} y={r2(y + 1)} width={cell - 2} height={cell - 2} rx={2}
                    fill={FILL[c.kind]} fillOpacity={c.kind === 'ok' ? 0.85 : c.kind === 'blocked' || c.kind === 'missing' ? 1 : 0.9}
                    stroke={c.kind === 'missing' ? 'var(--viz-8)' : isSel ? 'var(--ink)' : 'var(--line)'}
                    strokeWidth={isSel ? 2 : c.kind === 'missing' ? 1.5 : 0.6} strokeDasharray={c.kind === 'missing' ? '3 2' : undefined} />
                  {showNums && (c.kind === 'ok' || c.kind === 'leak' || c.kind === 'wrongDist') &&
                    <text x={r2(x + cell / 2)} y={r2(y + cell * 0.64)} textAnchor="middle" fontSize={cell >= 34 ? 13 : 10}
                      fill={c.kind === 'ok' ? 'var(--surface)' : 'var(--ink)'} style={{ pointerEvents: 'none' }}>{c.seen}</text>}
                </g>;
              })}
            </g>;
          })}
        </svg>
      </div>
      <div style={{ flex: '0 0 150px', width: 150 }}>
        <svg width={dialW} height={150} viewBox={`0 0 ${dialW} 150`} role="img" aria-label={tr("Ángulo entre consulta y clave en una frecuencia de RoPE", "Angle between query and key at one RoPE frequency")} style={{ display: 'block' }}>
          <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--line)" />
          {cur.kind !== 'blocked' && cur.kind !== 'missing' && <>
            <line x1={cx} y1={cy} x2={pt(aTrue)[0]} y2={pt(aTrue)[1]} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="4 3" />
            <line x1={cx} y1={cy} x2={pt(aK)[0]} y2={pt(aK)[1]} stroke="var(--viz-3)" strokeWidth={2.5} />
            <circle cx={pt(aK)[0]} cy={pt(aK)[1]} r={3.5} fill="var(--viz-3)" />
            <line x1={cx} y1={cy} x2={pt(aQ)[0]} y2={pt(aQ)[1]} stroke="var(--viz-2)" strokeWidth={2.5} />
            <circle cx={pt(aQ)[0]} cy={pt(aQ)[1]} r={3.5} fill="var(--viz-2)" />
          </>}
          <text x={cx} y={144} textAnchor="middle" fill="var(--ink-2)" fontSize="10">{tr("una frecuencia de RoPE", "one RoPE frequency")}</text>
        </svg>
      </div>
    </div>
    <Legend items={[
      { label: tr("Visible, distancia correcta (número: distancia vista)", "Visible, correct distance (number: observed distance)"), color: 'var(--viz-1)', kind: 'area' },
      { label: tr("Clave futura visible", "Visible future key"), color: 'var(--viz-2)', kind: 'area' },
      { label: tr("Visible con distancia errónea", "Visible with incorrect distance"), color: 'var(--viz-8)', kind: 'area' },
      { label: tr("Clave pasada oculta por error", "Past key hidden in error"), color: 'var(--viz-8)', kind: 'dash' },
      { label: tr("Clave $\\vb{k}_n$ rotada", "Rotated key $\\vb{k}_n$"), color: 'var(--viz-3)', kind: 'line' },
      { label: tr("Consulta $\\vb{q}_m$ rotada", "Rotated query $\\vb{q}_m$"), color: 'var(--viz-2)', kind: 'line' },
      { label: tr("Donde debería estar la consulta", "Where the query should be"), color: 'var(--ink-2)', kind: 'dash' },
    ]} />
    <Callout tone={fine ? 'good' : 'warn'}>
      {fine
        ? tr("Contrato cumplido: la consulta de la posición S + i ve exactamente las claves 0 a S + i, y cada par se rota con sus posiciones absolutas.", "Contract satisfied: the query at position S + i sees exactly keys 0 through S + i, and each pair is rotated with its absolute positions.")
        : mode === 'topleft'
          ? `${tr("La máscara trata las consultas como si fueran las posiciones 0 a ", "The mask treats queries as positions 0 through ")}${K - 1}${tr(": oculta ", ": hides ")}${missing}${tr(" claves del pasado. Es lo que hace una máscara causal cuadrada recortada a un rectángulo.", " past keys. This happens when a square causal mask is cropped to a rectangle.")}`
          : mode === 'nomask'
            ? `${tr("Las primeras consultas del bloque ven ", "The first queries in the block see ")}${leaks}${tr(" claves de su futuro. Con un único token nuevo no pasaría: el error solo aparece con bloques de K > 1.", " future keys. A single new token would not show this: the error occurs only for blocks with K > 1.")}`
            : `${tr("Las consultas y las claves nuevas se rotan como si empezaran en 0: frente a la caché, la distancia vista es S = ", "Queries and new keys are rotated as if they started at 0: relative to the cache, the observed distance is S = ")}${S}${tr(" menos que la real.", " less than the actual distance.")}`}
    </Callout>
  </Widget>;
}
