import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Readout, Callout, RichText, useWidth, r2, num, VIZ } from '@/widgets/kit';
import { SUBSETS, combineDS, bel, pl, subsetLabel, type Mass, type Rule } from './lib';

/*
  Interactivo 2 de m10-l22: combinación de Dempster.
  Pregunta: ¿qué hace la regla de Dempster con dos fuentes, y por qué la normalización engaña cuando chocan?
  Modelo: marco de discernimiento de tres hipótesis; cada fuente es una función de masa sobre sus 7 subconjuntos
  no vacíos (la masa de Θ es lo que sobra). combineDS (lib.ts) es la misma regla que la celda «Dempster-Shafer
  desde cero». El cuadrado unidad dibuja la suma ortogonal: columnas = focales de m1, filas = focales de m2, cada
  rectángulo con área m1(A)·m2(B) coloreado por A ∩ B; los rectángulos con intersección vacía forman el conflicto K.
*/

type Preset = 'zadeh' | 'acuerdo' | 'ignorante' | 'bayes';
const PRESETS: Record<Preset, { label: string; names: string[]; m1: Mass; m2: Mass }> = {
  zadeh: { label: 'Ejemplo de Zadeh', names: ['M', 'C', 'T'], m1: { 1: 0.99, 4: 0.01 }, m2: { 2: 0.99, 4: 0.01 } },
  acuerdo: { label: 'Fuentes compatibles', names: ['a', 'b', 'c'], m1: { 1: 0.5, 3: 0.3, 7: 0.2 }, m2: { 2: 0.6, 6: 0.2, 7: 0.2 } },
  ignorante: { label: 'Una fuente ignorante', names: ['a', 'b', 'c'], m1: { 1: 0.6, 6: 0.3, 7: 0.1 }, m2: { 7: 1 } },
  bayes: { label: 'Dos fuentes bayesianas', names: ['a', 'b', 'c'], m1: { 1: 0.6, 2: 0.3, 4: 0.1 }, m2: { 1: 0.2, 2: 0.5, 4: 0.3 } },
};

/** color de cada subconjunto: singletons con los tres primeros colores, pares con mezclas, Θ en gris */
const COLOR: Record<number, string> = { 1: VIZ(1), 2: VIZ(2), 4: VIZ(3), 3: VIZ(7), 5: VIZ(4), 6: VIZ(6), 7: 'var(--ink-3)' };
const CONFLICT = VIZ(8);

const clean = (m: Mass): Mass => {
  const out: Mass = {};
  let s = 0;
  for (const A of SUBSETS) if (A !== 7) {
    out[A] = m[A] ?? 0;
    s += out[A];
  }
  out[7] = Math.max(0, 1 - s);
  return out;
};

export default function DempsterCombination({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetEn: Record<Preset, string> = { zadeh: 'Zadeh example', acuerdo: 'Compatible sources', ignorante: 'An ignorant source', bayes: 'Two Bayesian sources' };
  const [preset, setPreset] = useState<Preset>('zadeh');
  const [m1, setM1] = useState<Mass>(clean(PRESETS.zadeh.m1));
  const [m2, setM2] = useState<Mass>(clean(PRESETS.zadeh.m2));
  const [edit, setEdit] = useState<'1' | '2'>('1');
  const [rule, setRule] = useState<Rule>('dempster');
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = width < 520;
  const names = PRESETS[preset].names;

  const load = (p: Preset) => {
    setPreset(p);
    setM1(clean(PRESETS[p].m1));
    setM2(clean(PRESETS[p].m2));
    setRule('dempster');
  };
  const res = useMemo(() => combineDS(m1, m2, rule), [m1, m2, rule]);
  const cur = edit === '1' ? m1 : m2;
  const setCur = edit === '1' ? setM1 : setM2;

  const setMass = (A: number, v: number) => {
    const others = SUBSETS.filter((B) => B !== 7 && B !== A).reduce((s, B) => s + (cur[B] ?? 0), 0);
    const nv = Math.min(v, 1 - others);
    setCur(clean({ ...cur, [A]: Math.max(0, Math.round(nv * 1000) / 1000) }));
  };

  // ---------- cuadrado de la suma ortogonal ----------
  const side = Math.min(narrow ? width - 8 : 300, 300);
  const pad = 22;
  const f1 = SUBSETS.filter((A) => (m1[A] ?? 0) > 1e-9);
  const f2 = SUBSETS.filter((A) => (m2[A] ?? 0) > 1e-9);
  const cells: { x: number; y: number; w: number; h: number; C: number; v: number }[] = [];
  let x = 0;
  for (const A of f1) {
    let y = 0;
    for (const B of f2) {
      cells.push({ x, y, w: m1[A], h: m2[B], C: A & B, v: m1[A] * m2[B] });
      y += m2[B];
    }
    x += m1[A];
  }

  // ---------- creencia y plausibilidad de cada hipótesis ----------
  const rows = [
    { key: 'm1', label: '$m_1$', m: m1 },
    { key: 'm2', label: '$m_2$', m: m2 },
    { key: 'm12', label: rule === 'dempster' ? '$m_1 \\oplus m_2$' : rule === 'yager' ? 'Yager' : (en ? 'unnormalized' : 'sin normalizar'), m: res.m },
  ];

  const focalList = SUBSETS.filter((A) => (res.m[A] ?? 0) > 5e-5)
    .map((A) => `${subsetLabel(A, names)}: ${num(res.m[A], 4)}`)
    .join(' · ');

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => load('zadeh')}
      hint={en ? String.raw`Choose a source and distribute its mass among subsets; the remainder goes to $\Theta$ (ignorance). Red cells in the square are conflict $K$.` : String.raw`Elige una fuente y reparte su masa entre los subconjuntos; lo que no repartas va a $\Theta$ (ignorancia). Las celdas rojas del cuadrado son el conflicto $K$.`}
      controls={
        <>
          <Select label={en ? 'Case' : 'Caso'} value={preset} options={(Object.keys(PRESETS) as Preset[]).map((k) => ({ value: k, label: en ? presetEn[k] : PRESETS[k].label }))} onChange={load} />
          <Segmented
            label={en ? 'Rule' : 'Regla'}
            value={rule}
            onChange={setRule}
            options={[
              { value: 'dempster', label: 'Dempster' },
              { value: 'yager', label: 'Yager' },
              { value: 'smets', label: en ? 'Unnormalized' : 'Sin normalizar' },
            ]}
          />
          <Segmented label={en ? 'Edit' : 'Editar'} value={edit} onChange={setEdit} options={[{ value: '1', label: en ? 'Source 1' : 'Fuente 1' }, { value: '2', label: en ? 'Source 2' : 'Fuente 2' }]} />
          <div style={{ gridColumn: '1 / -1', display: 'grid', gap: '4px 18px', gridTemplateColumns: 'repeat(auto-fill, minmax(11rem, 1fr))', minWidth: 0 }}>
            {SUBSETS.filter((A) => A !== 7).map((A) => (
              <Slider key={`${edit}-${A}`} label={`$m_${edit}(${subsetLabel(A, names).replace(/[{}]/g, (s) => (s === '{' ? '\\{' : '\\}'))})$`} value={cur[A] ?? 0} min={0} max={1} step={0.01} onChange={(v) => setMass(A, v)} format={(v) => num(v, 2)} color={COLOR[A]} />
            ))}
            <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-2)', alignSelf: 'center' }}>
              <RichText text={`$m_${edit}(\\Theta) = ${num(cur[7] ?? 0, 2)}$ ${en ? '(remainder)' : '(lo que queda)'}`} />
            </div>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Conflict $K$' : 'Conflicto $K$'} value={num(res.K, 4)} color={CONFLICT} emphasis />
          <Readout label={en ? 'Combined mass' : 'Masa combinada'} value={res.defined ? focalList || (en ? 'none' : 'ninguna') : (en ? 'undefined (K = 1)' : 'indefinida (K = 1)')} />
          {rule === 'smets' && <Readout label={en ? String.raw`Mass on the empty set $m(\emptyset)$` : String.raw`Masa en el vacío $m(\emptyset)$`} value={num(res.empty, 4)} color={CONFLICT} />}
          {res.K > 0.5 && rule === 'dempster' && (
            <Callout tone="warn">
              <RichText text={en ? `The sources contradict each other on ${num(100 * res.K, 2)} % of the mass. Dempster discards that conflict and distributes the remaining ${num(100 * (1 - res.K), 2)} % as if it were all: the result reflects neither source.` : `Las fuentes se contradicen en el ${num(100 * res.K, 2)} % de la masa. Dempster tira ese conflicto y reparte el ${num(100 * (1 - res.K), 2)} % restante como si fuera todo: el resultado no refleja a ninguna de las dos.`} />
            </Callout>
          )}
          {rule === 'yager' && res.K > 0.5 && (
            <Callout tone="info">
              <RichText text={en ? String.raw`Yager sends conflict to $\Theta$: the combination admits ignorance rather than inventing certainty.` : String.raw`Yager manda el conflicto a $\Theta$: la combinación confiesa ignorancia en lugar de inventarse certeza.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `${side + pad + 8}px minmax(0, 1fr)`, gap: 16, minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <svg viewBox={`0 -9 ${r2(side + pad + 10)} ${r2(side + pad + 10)}`} width="100%" style={{ maxWidth: side + pad + 10 }} role="img" aria-label={en ? 'Orthogonal-sum square for the two mass functions' : 'Cuadrado de la suma ortogonal de las dos funciones de masa'}>
            <defs>
              <pattern id="ds-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill={CONFLICT} fillOpacity={0.18} />
                <line x1="0" y1="0" x2="0" y2="6" stroke={CONFLICT} strokeWidth={2} />
              </pattern>
            </defs>
            {cells.map((cl, i) => {
              const X = pad + cl.x * side;
              const Y = cl.y * side;
              const w = cl.w * side;
              const h = cl.h * side;
              return (
                <g key={i}>
                  <rect x={r2(X)} y={r2(Y)} width={r2(Math.max(w, 0.5))} height={r2(Math.max(h, 0.5))} fill={cl.C ? COLOR[cl.C] : 'url(#ds-hatch)'} fillOpacity={cl.C ? 0.55 : 1} stroke="var(--bg)" strokeWidth={1} />
                  {w > 34 && h > 16 && (
                    <text x={r2(X + w / 2)} y={r2(Y + h / 2 + 4)} textAnchor="middle" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink)' }}>
                      {cl.C ? subsetLabel(cl.C, names) : '∅'}
                    </text>
                  )}
                </g>
              );
            })}
            {/* celdas compatibles demasiado pequeñas para verse: se señalan con un anillo y su valor */}
            {cells
              .filter((cl) => cl.C && (cl.w * side < 8 || cl.h * side < 8) && cl.v > 0)
              .sort((a, b) => b.v - a.v)
              .slice(0, 3)
              .map((cl, i) => {
                const cx = pad + (cl.x + cl.w / 2) * side;
                const cy = (cl.y + cl.h / 2) * side;
                const left = cx > pad + side / 2;
                const up = cy > side / 2;
                return (
                  <g key={`tiny${i}`}>
                    <circle cx={r2(cx)} cy={r2(cy)} r={7} fill="none" stroke={COLOR[cl.C]} strokeWidth={2} />
                    <text x={r2(cx + (left ? -11 : 11))} y={r2(cy + (up ? -10 - 14 * i : 16 + 14 * i))} textAnchor={left ? 'end' : 'start'} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)', paintOrder: 'stroke', stroke: 'var(--bg)', strokeWidth: 3 }}>
                      {`${subsetLabel(cl.C, names)}: ${num(cl.v, 4)}`}
                    </text>
                  </g>
                );
              })}
            {/* etiquetas de los focales */}
            {(() => {
              let acc = 0;
              return f1.map((A) => {
                const cx = pad + (acc + m1[A] / 2) * side;
                acc += m1[A];
                return m1[A] * side > 18 ? (
                  <text key={`a${A}`} x={r2(cx)} y={r2(side + 15)} textAnchor="middle" style={{ font: '10.5px var(--font-sans)', fill: COLOR[A] }}>
                    {subsetLabel(A, names).replace('{', '').replace('}', '')}
                  </text>
                ) : null;
              });
            })()}
            {(() => {
              let acc = 0;
              return f2.map((B) => {
                const cy = (acc + m2[B] / 2) * side;
                acc += m2[B];
                return m2[B] * side > 14 ? (
                  <text key={`b${B}`} x={r2(pad - 4)} y={r2(cy + 4)} textAnchor="end" style={{ font: '10.5px var(--font-sans)', fill: COLOR[B] }}>
                    {subsetLabel(B, names).replace('{', '').replace('}', '')}
                  </text>
                ) : null;
              });
            })()}
          </svg>
          <div style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-2)', marginTop: 2 }}>
            <RichText text={en ? 'Columns: focal sets of $m_1$. Rows: focal sets of $m_2$. Area = product of masses; color = intersection.' : 'Columnas: focales de $m_1$. Filas: focales de $m_2$. Área = producto de masas; color = intersección.'} />
          </div>
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 6 }}>
            <RichText text={en ? String.raw`$[\mathrm{Bel}, \mathrm{Pl}]$ interval for each hypothesis` : String.raw`Intervalo $[\mathrm{Bel}, \mathrm{Pl}]$ de cada hipótesis`} />
          </div>
          {[1, 2, 4].map((A) => (
            <div key={A} style={{ marginBottom: 10 }}>
              <div style={{ font: '600 12px var(--font-sans)', color: COLOR[A], marginBottom: 2 }}>{subsetLabel(A, names)}</div>
              {rows.map((r) => {
                const b = res.defined || r.key !== 'm12' ? bel(r.m, A) : NaN;
                const p = res.defined || r.key !== 'm12' ? pl(r.m, A) : NaN;
                return (
                  <div key={r.key} style={{ display: 'grid', gridTemplateColumns: `${narrow ? 56 : 84}px minmax(0, 1fr) ${narrow ? 90 : 96}px`, gap: 6, alignItems: 'center', minWidth: 0 }}>
                    <span style={{ font: '11px var(--font-sans)', color: 'var(--ink-2)', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                      <RichText text={r.label} />
                    </span>
                    <div style={{ position: 'relative', height: 10, background: 'var(--viz-grid)', borderRadius: 3, minWidth: 0 }}>
                      {Number.isFinite(b) && (
                        <>
                          <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${(100 * b).toFixed(2)}%`, background: COLOR[A], borderRadius: 3 }} />
                          <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${(100 * b).toFixed(2)}%`, width: `${(100 * Math.max(0, p - b)).toFixed(2)}%`, background: COLOR[A], opacity: 0.3 }} />
                        </>
                      )}
                    </div>
                    <span style={{ font: '11px var(--font-mono)', color: 'var(--ink-2)', textAlign: 'right', whiteSpace: 'nowrap' }}>{Number.isFinite(b) ? `[${num(b, 2)}, ${num(p, 2)}]` : (en ? 'undefined' : 'indefinido')}</span>
                  </div>
                );
              })}
            </div>
          ))}
          <div style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-2)' }}>
            {en ? 'Solid segment: belief (mass implying the hypothesis). Light segment: additional mass compatible with it.' : 'Tramo sólido: creencia (masa que implica la hipótesis). Tramo claro: lo que además es compatible con ella.'}
          </div>
        </div>
      </div>
    </Widget>
  );
}
