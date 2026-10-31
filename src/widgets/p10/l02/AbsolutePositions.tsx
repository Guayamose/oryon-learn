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

export default function AbsolutePositions() {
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

  return <Widget
    layout="bottom"
    onReset={reset}
    hint="Elige cada modo y busca las celdas de color. Pulsa una celda para ver el ángulo que RoPE pone entre esa consulta y esa clave."
    controls={<>
      <Select label="Implementación" value={mode} onChange={setMode} options={[
        { value: 'abs', label: 'Correcta: índices absolutos' },
        { value: 'topleft', label: 'Error: triángulo alineado arriba a la izquierda' },
        { value: 'nomask', label: 'Error: bloque nuevo sin máscara' },
        { value: 'relpos', label: 'Error: RoPE reiniciada en cada llamada' },
      ]} />
      <Slider label="Posiciones ya en la caché $S$" value={S} min={0} max={9} step={1} onChange={setS} format={(v) => String(v)} />
      <Slider label="Tokens nuevos en la llamada $K$" value={K} min={1} max={5} step={1} onChange={setK} format={(v) => String(v)} />
    </>}
    readouts={<>
      <Readout label="Claves futuras visibles" value={String(leaks)} color="var(--viz-2)" />
      <Readout label="Claves pasadas ocultas" value={String(missing)} color="var(--viz-8)" />
      <Readout label="Distancias de RoPE erróneas" value={String(wrong)} color="var(--viz-8)" />
      <Readout label="Celda elegida" value={`q${cur.m} · k${sj}: ${cur.kind === 'blocked' || cur.kind === 'missing' ? 'oculta' : `vista ${cur.seen}, real ${cur.truth}`}`} />
    </>}
  >
    <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-start' }}>
      <div style={{ flex: '1 1 260px', minWidth: 0, overflowX: 'auto' }}>
        <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} role="img" style={{ display: 'block', maxWidth: '100%', height: 'auto' }}
          aria-label={`Máscara de ${K} consultas nuevas frente a ${cols} claves con ${S} posiciones en caché`}>
          {S > 0 && <text x={r2(left + (S * cell) / 2)} y={11} textAnchor="middle" fill="var(--ink-2)" fontSize="10">caché</text>}
          <text x={r2(left + S * cell + (K * cell) / 2)} y={11} textAnchor="middle" fill="var(--ink-2)" fontSize="10">bloque nuevo</text>
          {Array.from({ length: cols }, (_, j) =>
            <text key={j} x={r2(left + j * cell + cell / 2)} y={top - 6} textAnchor="middle" fill="var(--ink-2)" fontSize="9">{j}</text>)}
          <text x={left - 6} y={top - 6} textAnchor="end" fill="var(--ink-2)" fontSize="9">clave</text>
          {S > 0 && <line x1={r2(left + S * cell)} x2={r2(left + S * cell)} y1={14} y2={svgH - 4} stroke="var(--line-strong)" strokeDasharray="3 3" />}
          {Array.from({ length: K }, (_, i) => {
            const y = top + i * cell;
            return <g key={i}>
              <text x={left - 6} y={r2(y + cell * 0.65)} textAnchor="end" fill="var(--ink-2)" fontSize="9">{`consulta ${S + i}`}</text>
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
        <svg width={dialW} height={150} viewBox={`0 0 ${dialW} 150`} role="img" aria-label="Ángulo entre consulta y clave en una frecuencia de RoPE" style={{ display: 'block' }}>
          <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--line)" />
          {cur.kind !== 'blocked' && cur.kind !== 'missing' && <>
            <line x1={cx} y1={cy} x2={pt(aTrue)[0]} y2={pt(aTrue)[1]} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="4 3" />
            <line x1={cx} y1={cy} x2={pt(aK)[0]} y2={pt(aK)[1]} stroke="var(--viz-3)" strokeWidth={2.5} />
            <circle cx={pt(aK)[0]} cy={pt(aK)[1]} r={3.5} fill="var(--viz-3)" />
            <line x1={cx} y1={cy} x2={pt(aQ)[0]} y2={pt(aQ)[1]} stroke="var(--viz-2)" strokeWidth={2.5} />
            <circle cx={pt(aQ)[0]} cy={pt(aQ)[1]} r={3.5} fill="var(--viz-2)" />
          </>}
          <text x={cx} y={144} textAnchor="middle" fill="var(--ink-2)" fontSize="10">una frecuencia de RoPE</text>
        </svg>
      </div>
    </div>
    <Legend items={[
      { label: 'Visible, distancia correcta (número: distancia vista)', color: 'var(--viz-1)', kind: 'area' },
      { label: 'Clave futura visible', color: 'var(--viz-2)', kind: 'area' },
      { label: 'Visible con distancia errónea', color: 'var(--viz-8)', kind: 'area' },
      { label: 'Clave pasada oculta por error', color: 'var(--viz-8)', kind: 'dash' },
      { label: 'Clave $\\vb{k}_n$ rotada', color: 'var(--viz-3)', kind: 'line' },
      { label: 'Consulta $\\vb{q}_m$ rotada', color: 'var(--viz-2)', kind: 'line' },
      { label: 'Donde debería estar la consulta', color: 'var(--ink-2)', kind: 'dash' },
    ]} />
    <Callout tone={fine ? 'good' : 'warn'}>
      {fine
        ? `Contrato cumplido: la consulta de la posición S + i ve exactamente las claves 0 a S + i, y cada par se rota con sus posiciones absolutas.`
        : mode === 'topleft'
          ? `La máscara trata las consultas como si fueran las posiciones 0 a ${K - 1}: oculta ${missing} claves del pasado. Es lo que hace una máscara causal cuadrada recortada a un rectángulo.`
          : mode === 'nomask'
            ? `Las primeras consultas del bloque ven ${leaks} claves de su futuro. Con un único token nuevo no pasaría: el error solo aparece con bloques de K > 1.`
            : `Las consultas y las claves nuevas se rotan como si empezaran en 0: frente a la caché, la distancia vista es S = ${S} menos que la real.`}
    </Callout>
  </Widget>;
}
