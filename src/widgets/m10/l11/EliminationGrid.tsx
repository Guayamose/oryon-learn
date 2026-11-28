import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Readout, Callout, Legend, useNarrow, VIZ } from '@/widgets/kit';

/*
  Interactivo 5 de m10-l11: la cuenta de la eliminación acotada de variables.
  Pregunta: ¿cuándo se puede eliminar una variable por resolución sin que crezca la fórmula, y por qué las
  definiciones de puertas (las que deja Tseitin) se eliminan casi gratis?
  El lector elige la fórmula y la variable; la rejilla cruza cada cláusula con v (filas) con cada una con ¬v
  (columnas) y muestra el resolvente, tachado si es tautológico y atenuado si repite otro. Datos: cálculo exacto en
  vivo sobre las cláusulas que se ven.
*/

type Lit = string; // 'x' o '-x'
const neg = (l: Lit) => (l.startsWith('-') ? l.slice(1) : `-${l}`);
const show = (l: Lit) => (l.startsWith('-') ? `¬${l.slice(1)}` : l);

const FORMULAS: Record<'gate' | 'plain', { label: string; clauses: Lit[][]; note: string }> = {
  gate: {
    label: 'Con una puerta',
    clauses: [
      ['-x', 'a'],
      ['-x', 'b'],
      ['x', '-a', '-b'],
      ['x', 'c'],
      ['x', '-d', 'e'],
      ['-x', '-c', 'd'],
      ['a', 'c', 'e'],
      ['-b', '-e'],
    ],
    note: 'Las tres primeras cláusulas son la definición de Tseitin de x ↔ (a ∧ b).',
  },
  plain: {
    label: 'Sin estructura',
    clauses: [
      ['x', 'a', 'b'],
      ['x', '-c'],
      ['x', 'd', '-e'],
      ['-x', 'c', 'e'],
      ['-x', '-a', 'd'],
      ['-x', 'b', '-d'],
      ['a', '-b', 'c'],
      ['-a', 'e'],
    ],
    note: 'Las mismas seis variables, sin ninguna definición escondida.',
  },
};
const VARS = ['x', 'a', 'b', 'c', 'd', 'e'];

function resolve(C: Lit[], D: Lit[], v: string): { lits: Lit[]; taut: boolean } {
  const out = [...C.filter((l) => l !== v), ...D.filter((l) => l !== `-${v}`)];
  const set = Array.from(new Set(out));
  const taut = set.some((l) => set.includes(neg(l)));
  const order = (l: Lit) => VARS.indexOf(l.replace('-', '')) * 2 + (l.startsWith('-') ? 1 : 0);
  return { lits: set.sort((p, q) => order(p) - order(q)), taut };
}

export default function EliminationGrid({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Con una puerta":"With a gate","Sin estructura":"No structure","Las tres primeras cláusulas son la definición de Tseitin de x ↔ (a ∧ b).":"The first three clauses are the Tseitin definition of x ↔ (a ∧ b).","Las mismas seis variables, sin ninguna definición escondida.":"The same six variables, with no hidden definition."};
  const [fk, setFk] = useState<'gate' | 'plain'>('gate');
  const [v, setV] = useState('x');
  const narrow = useNarrow();
  const F = FORMULAS[fk];

  const { P, Nn, cells, distinct, nTaut } = useMemo(() => {
    const P = F.clauses.filter((c) => c.includes(v));
    const Nn = F.clauses.filter((c) => c.includes(`-${v}`));
    const seen = new Set<string>();
    let nTaut = 0;
    const cells = P.map((C) =>
      Nn.map((D) => {
        const r = resolve(C, D, v);
        if (r.taut) {
          nTaut++;
          return { ...r, dup: false };
        }
        const key = r.lits.join(',');
        const dup = seen.has(key);
        seen.add(key);
        return { ...r, dup };
      }),
    );
    return { P, Nn, cells, distinct: seen.size, nTaut };
  }, [F, v]);

  const before = P.length + Nn.length;
  const ok = distinct <= before;
  const cellStyle = (taut: boolean, dup: boolean): CSSProperties => ({
    minWidth: 0,
    padding: narrow ? '4px 3px' : '6px 6px',
    borderRadius: 6,
    border: '1px solid var(--ink-3)',
    font: `${narrow ? 11 : 12.5}px var(--font-sans)`,
    textAlign: 'center',
    background: taut ? 'color-mix(in srgb, var(--ink-3) 18%, var(--viz-surface))' : `color-mix(in srgb, ${VIZ(1)} ${dup ? 8 : 20}%, var(--viz-surface))`,
    color: taut ? 'var(--ink-3)' : 'var(--ink)',
    textDecoration: taut ? 'line-through' : undefined,
    opacity: dup ? 0.6 : 1,
    overflowWrap: 'anywhere',
  });
  const head: CSSProperties = { font: `600 ${narrow ? 11 : 12.5}px var(--font-sans)`, color: 'var(--ink-2)', minWidth: 0, overflowWrap: 'anywhere', padding: '2px' };
  const clauseStr = (c: Lit[]) => `(${c.map(show).join(' ∨ ')})`;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setFk('gate');
        setV('x');
      }}
      hint={tr("Elige la fórmula y la variable que quieres eliminar. Cada casilla es un resolvente.", "Choose the formula and variable to eliminate. Each cell is a resolvent.")}
      controls={
        <>
          <Segmented<'gate' | 'plain'>
            label={tr("Fórmula", "Formula")}
            value={fk}
            onChange={setFk}
            options={[
              { value: 'gate', label: tr(FORMULAS.gate.label, globalsEn[FORMULAS.gate.label] ?? FORMULAS.gate.label) },
              { value: 'plain', label: tr(FORMULAS.plain.label, globalsEn[FORMULAS.plain.label] ?? FORMULAS.plain.label) },
            ]}
          />
          <Segmented<string> label={tr("Variable que se elimina", "Variable to eliminate")} value={v} onChange={setV} options={VARS.map((u) => ({ value: u, label: u }))} />
        </>
      }
      readouts={
        <>
          <Readout label={(locale === 'en' ? `Clauses with ${v} and with ¬${v}` : `Cláusulas con ${v} y con ¬${v}`)} value={`${P.length} + ${Nn.length} = ${before}`} />
          <Readout label={tr("Resolventes: todos · tautológicos · distintos útiles", "Resolvents: all · tautological · distinct useful")} value={`${P.length * Nn.length} · ${nTaut} · ${distinct}`} emphasis />
          <Callout tone={ok ? 'good' : 'warn'}>
            {before === 0
              ? (locale === 'en' ? `${v} does not occur in the formula.` : `${v} no aparece en la fórmula.`)
              : P.length === 0 || Nn.length === 0
                ? (locale === 'en' ? `${v} is pure: its ${before} clauses are removed without adding any.` : `${v} es pura: se eliminan sus ${before} cláusulas sin añadir ninguna.`)
                : ok
                  ? (locale === 'en' ? `Eliminated: ${before} clauses leave and ${distinct} enter. To reconstruct the model, keep the ${P.length} clauses containing ${v}.` : `Se elimina: ${before} cláusulas salen y entran ${distinct}. Para reconstruir el modelo se guardan las ${P.length} cláusulas con ${v}.`)
                  : (locale === 'en' ? `Not eliminated: ${before} clauses would leave and ${distinct} would enter.` : `No se elimina: saldrían ${before} cláusulas y entrarían ${distinct}.`)}
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <p style={{ font: '12.5px var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 8px' }}>
          {tr(F.note, globalsEn[F.note] ?? F.note)} {tr(" Fórmula: ", " Formula: ")}{F.clauses.map(clauseStr).join(' ∧ ')}
        </p>
        {P.length > 0 && Nn.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: `minmax(0, 0.9fr) repeat(${Nn.length}, minmax(0, 1fr))`, gap: narrow ? 3 : 5, alignItems: 'stretch' }}>
            <div style={{ ...head, color: 'var(--ink-3)' }}>
              {tr(" con ", " with ")}{v} {tr(" ↓ · con ¬", " ↓ · with ¬")}{v} →
            </div>
            {Nn.map((D, j) => (
              <div key={`h${j}`} style={{ ...head, textAlign: 'center', color: VIZ(8) }}>
                {clauseStr(D)}
              </div>
            ))}
            {P.map((C, i) => (
              <div key={`r${i}`} style={{ display: 'contents' }}>
                <div style={{ ...head, color: VIZ(1) }}>{clauseStr(C)}</div>
                {cells[i].map((r, j) => (
                  <div key={`c${i}-${j}`} style={cellStyle(r.taut, r.dup)}>
                    {r.lits.length ? clauseStr(r.lits) : '□'}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <p style={{ font: '13px var(--font-sans)', color: 'var(--ink-2)' }}>{tr("Sin resolventes que calcular.", "No resolvents to calculate.")}</p>
        )}
        <div style={{ marginTop: 10 }}>
          <Legend
            items={[
              { label: tr("resolvente que hay que añadir", "resolvent to add"), color: VIZ(1), kind: 'area' },
              { label: tr("tautológico: no se añade", "tautological: not added"), color: 'var(--ink-3)', kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
