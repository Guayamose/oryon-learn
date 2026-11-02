import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, RichText, useWidth, useNarrow, num, fmtCount } from '@/widgets/kit';
import { PROBLEMS, factorValue, px, type Factor, type Problem } from './lib';

/*
  Interactivo 4 de m08-l32: el paisaje de la aproximabilidad.
  Pregunta: ¿dónde está cada problema entre «tan cerca del óptimo como quieras» e «inaproximable», y cuánto falta por saber?
  Cada fila es un problema. El punto lleno es el mejor algoritmo conocido; la barra vertical, la mejor cota de dureza
  (por debajo de ese factor es NP-difícil). La franja entre ambos es el hueco abierto. El eje es doblemente logarítmico
  en el factor (log log), para que quepan a la vez 1.01 y n^0.99. El tamaño n mueve los factores que dependen de n.
  Los datos son resultados publicados, citados en la lección y en el detalle de cada fila; no hay nada medido aquí.
*/

const BLUE = 'var(--viz-1)';
const RED = 'var(--viz-8)';
const MAG = 'var(--viz-5)';

// eje: x = log10(log2(rho)); columnas especiales para 1 + eps y para «sin factor»
const LO = -2.2;
const HI = 1.6;
const TICKS: [number, string][] = [
  [1.01, '1.01'],
  [1.05, '1.05'],
  [1.25, '1.25'],
  [2, '2'],
  [16, '16'],
  [65536, '2¹⁶'],
];

const t = (rho: number) => Math.log10(Math.log2(rho));

function factorText(f: Factor, n: number): string {
  if (f.kind === 'exact') return '1 (solo el exacto)';
  if (f.kind === 'eps') return '1 + ε';
  if (f.kind === 'const') return num(f.v, 3);
  if (f.kind === 'ln') return num(factorValue(f, n), 2);
  if (f.kind === 'poly') return `n^${f.e} ≈ ${fmtCount(Math.round(factorValue(f, n)))}`;
  return '∞';
}

export default function ApproximabilityLandscape() {
  const [logN, setLogN] = useState(6);
  const [ugc, setUgc] = useState(false);
  const [sel, setSel] = useState('vc');
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();
  const n = 10 ** logN;

  const nameW = narrow ? 0 : 168;
  const epsW = narrow ? 30 : 40;
  const infW = narrow ? 30 : 40;
  const x0 = nameW + epsW + 6;
  const x1 = W - infW - 6;
  const X = (rho: number) => px(x0 + ((x1 - x0) * (t(rho) - LO)) / (HI - LO));
  const xOf = (f: Factor) => (f.kind === 'eps' || f.kind === 'exact' ? px(nameW + epsW / 2) : f.kind === 'inf' ? px(W - infW / 2) : X(factorValue(f, n)));

  const rowH = narrow ? 36 : 26;
  const top = 40;
  const H = top + rowH * PROBLEMS.length + 26;

  const hardOf = (p: Problem) => (ugc && p.ugc ? p.ugc : p.hard);
  const tight = (p: Problem, withUgc: boolean) => {
    const h = withUgc && p.ugc ? p.ugc : p.hard;
    if (p.closed !== undefined) return p.closed;
    if (p.alg.kind === 'eps') return h.kind === 'eps' || h.kind === 'exact';
    if (p.alg.kind === 'inf') return h.kind === 'inf';
    return Math.abs(factorValue(p.alg, n) / factorValue(h, n) - 1) < 1e-6;
  };
  const closedNP = PROBLEMS.filter((p) => tight(p, false)).length;
  const closedUGC = PROBLEMS.filter((p) => tight(p, true)).length;
  const ln = factorValue({ kind: 'ln', c: 1, add: 1 }, n);

  const rows = PROBLEMS.map((p, i) => {
    const yc = top + rowH * i + (narrow ? 24 : rowH / 2);
    const xa = xOf(p.alg);
    const h = hardOf(p);
    const xh = xOf(h);
    const isSel = p.id === sel;
    const changed = ugc && !!p.ugc;
    return (
      <g key={p.id} onClick={() => setSel(p.id)} style={{ cursor: 'pointer' }}>
        <rect x={0} y={top + rowH * i} width={W} height={rowH} fill={isSel ? 'var(--viz-grid)' : 'transparent'} fillOpacity={isSel ? 0.55 : 0} />
        <text
          x={narrow ? 4 : nameW - 8}
          y={narrow ? top + rowH * i + 11 : yc}
          textAnchor={narrow ? 'start' : 'end'}
          dominantBaseline="central"
          style={{ font: `${isSel ? 700 : 500} ${narrow ? 10.5 : 11.5}px var(--font-sans)`, fill: isSel ? 'var(--ink)' : 'var(--ink-2)' }}
        >
          {p.name}
          {p.sense === 'max' ? ' (máx.)' : ''}
        </text>
        <line x1={nameW} x2={W} y1={yc} y2={yc} stroke="var(--viz-grid)" strokeWidth={1} />
        {xa > xh + 0.5 && <rect x={xh} y={yc - 5} width={px(xa - xh)} height={10} fill={RED} fillOpacity={0.22} />}
        <line x1={xh} x2={xh} y1={yc - 8} y2={yc + 8} stroke={changed ? MAG : RED} strokeWidth={2.6} />
        <circle cx={xa} cy={yc} r={5} fill={BLUE} stroke="var(--surface)" strokeWidth={1.2} />
        {changed && <line x1={xOf(p.hard)} x2={xOf(p.hard)} y1={yc - 6} y2={yc + 6} stroke={RED} strokeWidth={1.4} strokeDasharray="2 2" />}
      </g>
    );
  });

  const p = PROBLEMS.find((q) => q.id === sel) ?? PROBLEMS[0];
  const zoneY = top - 8;

  return (
    <Widget
      onReset={() => {
        setLogN(6);
        setUgc(false);
        setSel('vc');
      }}
      hint="Pulsa una fila para ver de dónde sale cada cota. Mueve $n$ y activa la conjetura de los juegos únicos."
      controls={
        <>
          <Slider label="Tamaño de la instancia $n$" value={logN} min={2} max={9} step={0.1} onChange={setLogN} format={(v) => `10^${num(v, 1)}`} />
          <Toggle label="Suponer la conjetura de los juegos únicos" checked={ugc} onChange={setUgc} color={MAG} />
        </>
      }
      readouts={
        <>
          <Readout label="Huecos cerrados (solo P ≠ NP)" value={`${closedNP} de ${PROBLEMS.length}`} />
          <Readout label="Huecos cerrados con la UGC" value={`${closedUGC} de ${PROBLEMS.length}`} color={MAG} />
          <Readout label="Voraz de cobertura, $\ln n + 1$" value={num(ln, 2)} />
          <Readout label={`${p.name}: algoritmo`} value={factorText(p.alg, n)} color={BLUE} emphasis />
          <Readout label="Dureza" value={factorText(hardOf(p), n)} color={ugc && p.ugc ? MAG : RED} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label="Mejor algoritmo y mejor cota de dureza de cada problema en un eje de factores de aproximación" style={{ display: 'block', maxWidth: '100%' }}>
          {/* zonas */}
          <rect x={nameW} y={zoneY - 14} width={epsW} height={H - zoneY - 6} fill={BLUE} fillOpacity={0.06} />
          <rect x={W - infW} y={zoneY - 14} width={infW} height={H - zoneY - 6} fill={RED} fillOpacity={0.06} />
          <text x={px(nameW + epsW / 2)} y={zoneY - 18} textAnchor="middle" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-2)' }}>
            1+ε
          </text>
          <text x={px(W - infW / 2)} y={zoneY - 18} textAnchor="middle" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-2)' }}>
            ∞
          </text>
          <text x={px((x0 + X(2)) / 2)} y={zoneY - 18} textAnchor="middle" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            constante (APX)
          </text>
          <line x1={X(ln)} x2={X(ln)} y1={zoneY - 12} y2={H - 22} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
          <text x={X(ln)} y={zoneY - 18} textAnchor="middle" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            ln n
          </text>
          <line x1={X(n)} x2={X(n)} y1={zoneY - 12} y2={H - 22} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
          <text x={Math.min(X(n), x1 - 4)} y={zoneY - 18} textAnchor="middle" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            n
          </text>
          {rows}
          {/* eje */}
          <line x1={x0} x2={x1} y1={H - 22} y2={H - 22} stroke="var(--ink-3)" strokeWidth={1} />
          {TICKS.filter(([r]) => !narrow || r !== 1.05).map(([r, lab]) => (
            <g key={lab}>
              <line x1={X(r)} x2={X(r)} y1={H - 25} y2={H - 19} stroke="var(--ink-3)" strokeWidth={1} />
              <text x={X(r)} y={H - 7} textAnchor="middle" style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {lab}
              </text>
            </g>
          ))}
        </svg>
        <Legend
          items={[
            { label: 'mejor algoritmo conocido', color: BLUE, kind: 'dot' },
            { label: 'cota de dureza (P ≠ NP)', color: RED, kind: 'line' },
            { label: 'cota de dureza con la UGC', color: MAG, kind: 'line' },
            { label: 'hueco abierto', color: RED, kind: 'area' },
          ]}
        />
        <div style={{ marginTop: '0.45rem', minHeight: '6.2em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={`**${p.name}.** Algoritmo: ${p.algText} Dureza: ${p.hardText}${p.ugcText ? ` ${ugc ? '' : 'Activa la UGC: '}${p.ugcText}` : ''}${p.sense === 'max' ? ' En maximización el eje muestra OPT/ALG, el inverso del factor $\\alpha \\le 1$.' : ''}`} />
        </div>
        <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-3)' }}>
          <RichText text={`Eje en escala $\\log\\log$ del factor, con $n = 10^{${num(logN, 1)}}$ (${fmtCount(Math.round(n))}).`} />
        </div>
      </div>
    </Widget>
  );
}
