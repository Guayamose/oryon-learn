import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Select, Button, Toggle, Readout, Callout, RichText, ControlGroup, useWidth, VIZ } from '@/widgets/kit';
import { pattern, conflicts, greedyColor, PAT_N, type PatKey } from './lib';

/*
  Interactivo 4 de m09-l16: colorear un jacobiano disperso.
  Pregunta: ¿cuántos JVPs hacen falta para un jacobiano con este patrón, y por qué?
  A la izquierda, el patrón n × n (n = 12). Pinta columnas con el pincel elegido: columnas del mismo color se suman en
  una semilla y dan un solo JVP. Una fila con dos no nulos del mismo color queda en conflicto (en rojo): en el JVP
  comprimido esas dos entradas se suman y no se pueden separar. A la derecha, la matriz comprimida B = J S, con una
  columna por color: cada casilla dice si la entrada se recupera (un solo no nulo), choca (dos o más) o está vacía.
  «Voraz» aplica el coloreado voraz en orden natural; «Fila densa por VJP» saca la fila con más no nulos del problema
  y la obtiene con un VJP (modo reverse), como en el coloreado bidireccional.
*/

const PRESETS: Record<PatKey, { label: string; init: (n: number) => number[] }> = {
  penta: { label: 'Pentadiagonal', init: (n) => Array.from({ length: n }, (_, j) => j % 2) },
  tri: { label: 'Tridiagonal', init: (n) => Array.from({ length: n }, (_, j) => j) },
  flecha: { label: 'Flecha (fila y columna densas)', init: (n) => Array.from({ length: n }, (_, j) => j) },
  aleatorio: { label: 'Disperso aleatorio', init: (n) => Array.from({ length: n }, (_, j) => j) },
};
const colorOf = (c: number) => VIZ((c % 8) + 1);
/** los colores 9 a 12 repiten tono: se distinguen por el número y por un borde */
const strokeOf = (c: number) => (c >= 8 ? 'var(--ink)' : 'none');

export default function JacobianColoring({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, width] = useWidth<HTMLDivElement>(560, 280);
  const [k, setK] = useState<PatKey>('penta');
  const [color, setColor] = useState<number[]>(PRESETS.penta.init(PAT_N));
  const [brush, setBrush] = useState(0);
  const [bidir, setBidir] = useState(false);
  const P = useMemo(() => pattern(k), [k]);
  const n = PAT_N;

  const rowNnz = P.map((r) => r.filter(Boolean).length);
  const denseRow = rowNnz.indexOf(Math.max(...rowNnz));
  const skip = bidir ? denseRow : null;
  const bad = conflicts(P, color, skip);
  const used = Array.from(new Set(color)).sort((a, b) => a - b);
  const p = used.length;
  const lower = Math.max(...rowNnz.filter((_, i) => i !== skip));
  const greedyCount = useMemo(() => Math.max(...greedyColor(P, skip)) + 1, [P, skip]);

  const setPattern = (key: PatKey) => {
    setK(key);
    setColor(PRESETS[key].init(PAT_N));
    setBidir(false);
  };

  // geometría: patrón n columnas + hueco + comprimida p columnas
  const gap = 28;
  const label = 22;
  const cell = Math.max(12, Math.min(26, Math.floor((width - gap - label - 4) / (n + Math.max(p, 3)))));
  const W = label + n * cell + gap + p * cell + 4;
  const H = label + n * cell + 4;
  const x0 = label, y0 = label, xb = label + n * cell + gap;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setPattern('penta');
        setBrush(0);
      }}
      hint={tr("Elige un color del pincel y pulsa una columna (o su círculo) para pintarla. El objetivo: el menor número de colores sin ninguna fila en rojo.", "Choose a brush color and click a column (or its circle) to color it. The goal: the fewest colors with no red rows.")}
      controls={
        <>
          <ControlGroup title={tr("Patrón", "Pattern")}>
            <Select label="J" value={k} options={(Object.keys(PRESETS) as PatKey[]).map((key) => ({ value: key, label: locale === 'en' ? ({ penta: 'Pentadiagonal', tri: 'Tridiagonal', flecha: 'Arrowhead (dense row and column)', aleatorio: 'Random sparse' })[key] : PRESETS[key].label }))} onChange={setPattern} />
          </ControlGroup>
          <ControlGroup title={tr("Pincel", "Brush")}>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }} role="radiogroup" aria-label={tr("color del pincel", "brush color")}>
              {Array.from({ length: 8 }, (_, c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={brush === c}
                  aria-label={`color ${c + 1}`}
                  onClick={() => setBrush(c)}
                  style={{ width: 26, height: 26, borderRadius: 13, background: colorOf(c), border: brush === c ? '3px solid var(--ink)' : '2px solid var(--bg)', cursor: 'pointer', color: 'var(--bg)', font: '600 0.7rem var(--font-sans)' }}
                >
                  {c + 1}
                </button>
              ))}
            </div>
          </ControlGroup>
          <ControlGroup title={tr("Estrategia", "Strategy")}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={() => setColor(greedyColor(P, skip))}>
                {tr("Voraz", "Greedy")}
              </Button>
              <Button onClick={() => setColor(Array.from({ length: n }, (_, j) => j))}>{tr("Un color por columna", "One color per column")}</Button>
            </div>
            {(k === 'flecha' || k === 'aleatorio') && <Toggle label={`${tr('Fila densa por VJP (fila', 'Dense row by VJP (row')} ${denseRow + 1})`} checked={bidir} onChange={setBidir} />}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Colores = JVPs", "Colors = JVPs")} value={String(p)} emphasis />
          {bidir && <Readout label={tr("VJPs (fila densa)", "VJPs (dense row)")} value="1" />}
          <Readout label={tr("Pasadas en total", "Total passes")} value={String(p + (bidir ? 1 : 0))} />
          <Readout label={tr("Cota inferior: máx. no nulos por fila", "Lower bound: max. nonzeros per row")} value={String(lower)} />
          <Readout label={tr("Voraz en orden natural", "Greedy in natural order")} value={`${greedyCount} ${tr('colores', 'colors')}`} />
          <Readout label={tr("Filas en conflicto", "Conflicting rows")} value={bad.length === 0 ? tr("ninguna", "none") : bad.length > 4 ? `${bad.length} ${tr('de', 'of')} ${n}` : bad.map((i) => i + 1).join(', ')} color={bad.length ? 'var(--viz-8)' : undefined} />
          {bad.length > 0 ? (
            <Callout tone="warn">
              <RichText text={tr("En las filas rojas, dos columnas del mismo color tienen un no nulo: el JVP comprimido da su suma y no se pueden separar.", "In red rows, two columns of the same color have nonzero entries: the compressed JVP gives their sum, so they cannot be separated.")} />
            </Callout>
          ) : p === lower ? (
            <Callout tone="good">
              <RichText text={(locale === 'en' ? `Valid and optimal: ${p} JVPs achieve the lower bound, because a row with ${lower} nonzeros needs ${lower} distinct colors.` : `Válido y óptimo: ${p} JVPs alcanzan la cota inferior, porque una fila con ${lower} no nulos necesita ${lower} colores distintos.`)} />
            </Callout>
          ) : (
            <Callout tone="info">
              <RichText text={(locale === 'en' ? `Valid with ${p} JVPs. The lower bound is ${lower}: can you use fewer?` : `Válido con ${p} JVPs. La cota inferior es ${lower}: ¿puedes bajar?`)} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, overflowX: 'auto' }}>
        <svg width={W} height={H + 18} role="img" aria-label={tr("Patrón del jacobiano coloreado por columnas y matriz comprimida", "Jacobian pattern colored by columns and compressed matrix")} style={{ display: 'block', margin: '0 auto', maxWidth: '100%' }}>
          {/* círculos de color de cada columna */}
          {color.map((c, j) => (
            <g key={`h${j}`} style={{ cursor: 'pointer' }} onClick={() => setColor(color.map((cc, jj) => (jj === j ? brush : cc)))}>
              <circle cx={x0 + j * cell + cell / 2} cy={label / 2} r={Math.min(9, cell / 2 - 1)} fill={colorOf(c)} stroke={strokeOf(c)} strokeWidth={1.5} />
              <text x={x0 + j * cell + cell / 2} y={label / 2 + 3.5} textAnchor="middle" style={{ font: '600 9px var(--font-sans)', fill: 'var(--bg)', pointerEvents: 'none' }}>
                {c + 1}
              </text>
            </g>
          ))}
          {/* patrón */}
          {P.map((row, i) => {
            const conflict = bad.includes(i);
            const skipped = i === skip;
            return (
              <g key={`r${i}`}>
                <text x={label - 5} y={y0 + i * cell + cell / 2 + 3.5} textAnchor="end" style={{ font: '500 9px var(--font-sans)', fill: 'var(--ink-3)' }}>
                  {i + 1}
                </text>
                <rect x={x0} y={y0 + i * cell} width={n * cell} height={cell} fill={conflict ? 'var(--viz-8)' : skipped ? 'var(--ink-3)' : 'transparent'} opacity={conflict ? 0.18 : skipped ? 0.18 : 0} />
                {row.map((nz, j) => (
                  <rect
                    key={j}
                    x={x0 + j * cell + 1.5}
                    y={y0 + i * cell + 1.5}
                    width={cell - 3}
                    height={cell - 3}
                    rx={2}
                    fill={nz ? (skipped ? 'var(--ink-3)' : colorOf(color[j])) : 'var(--viz-grid)'}
                    opacity={nz ? 0.9 : 0.35}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setColor(color.map((cc, jj) => (jj === j ? brush : cc)))}
                  />
                ))}
              </g>
            );
          })}
          {/* matriz comprimida B = J S */}
          <text x={xb + (p * cell) / 2} y={label / 2 + 4} textAnchor="middle" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-2)' }}>
            B = J S
          </text>
          {P.map((row, i) =>
            used.map((c, q) => {
              const cnt = row.filter((nz, j) => nz && color[j] === c).length;
              const skipped = i === skip;
              const x = xb + q * cell, y = y0 + i * cell;
              return (
                <g key={`b${i}-${q}`}>
                  <rect x={x + 1.5} y={y + 1.5} width={cell - 3} height={cell - 3} rx={2} fill={skipped ? 'var(--ink-3)' : cnt === 1 ? colorOf(c) : cnt > 1 ? 'var(--viz-8)' : 'var(--viz-grid)'} opacity={skipped ? 0.25 : cnt ? 0.9 : 0.35} />
                  {cnt > 1 && !skipped && (
                    <text x={x + cell / 2} y={y + cell / 2 + 3.5} textAnchor="middle" style={{ font: '700 10px var(--font-sans)', fill: 'var(--bg)' }}>
                      {cnt}
                    </text>
                  )}
                </g>
              );
            }),
          )}
          <text x={x0} y={H + 14} style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {`J (${n}×${n}), ${tr('columnas pintadas', 'colored columns')}`}
          </text>
          <text x={xb} y={H + 14} style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {`${n}×${p}`}
          </text>
        </svg>
      </div>
    </Widget>
  );
}
