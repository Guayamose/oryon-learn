import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Slider, Segmented, Readout, Callout, RichText, LiveTex, Player, useStepper, useNarrow } from '@/widgets/kit';
import { MATH_FONT, V, Not, And, Or, showF, nnfTrace, measure, RULE_LABEL, type Fm, type MeasureParams, type Rule } from './lib';

/*
  Interactivo 3 de m01-l07: buscar la medida que decrece.
  Pregunta: ¿por qué termina la conversión a forma normal negativa, si sus llamadas recursivas no son sobre subfórmulas?
  La conversión está escrita «por reescritura»: aplica De Morgan o la doble negación y vuelve a llamar sobre el
  resultado. Cada fila de la traza es una llamada con el valor de una medida candidata μ y su comparación con la
  llamada que la hizo. Con el tamaño, De Morgan hace crecer el argumento. El lector ajusta una familia de medidas
  ponderadas hasta que todas las llamadas decrecen, y ve las condiciones generales que lo garantizan para toda fórmula.
*/

type FKey = 'a' | 'b' | 'c' | 'd';
const p = V('p');
const q = V('q');
const r = V('r');
const s = V('s');
const FORMULAS: Record<FKey, { label: string; f: Fm }> = {
  a: { label: '¬(p ∧ ¬(q ∨ r))', f: Not(And(p, Not(Or(q, r)))) },
  b: { label: '¬(¬p ∨ q ∧ ¬¬r)', f: Not(Or(Not(p), And(q, Not(Not(r))))) },
  c: { label: '¬(p ∧ q ∧ r ∧ s)', f: Not(And(And(And(p, q), r), s)) },
  d: { label: '¬¬(p ∨ q) ∧ ¬(¬r ∨ s)', f: And(Not(Not(Or(p, q))), Not(Or(Not(r), s))) },
};

type MKey = 'size' | 'double' | 'good' | 'custom';
const MEASURES: Record<Exclude<MKey, 'custom'>, { label: string; m: MeasureParams }> = {
  size: { label: 'Tamaño (nodos del árbol)', m: { k: 1, wNot: 1, wBin: 1 } },
  double: { label: 'Duplicar bajo cada ¬', m: { k: 2, wNot: 1, wBin: 1 } },
  good: { label: 'Duplicar, con ¬ sin peso', m: { k: 2, wNot: 0, wBin: 1 } },
};

const C_DOWN = 'var(--viz-3)';
const C_TIE = 'var(--viz-4)';
const C_UP = 'var(--viz-8)';
const RULE_COLOR: Record<Rule, string> = {
  literal: 'var(--ink-3)',
  dobleneg: 'var(--viz-7)',
  'morgan-and': 'var(--viz-2)',
  'morgan-or': 'var(--viz-2)',
  'split-and': 'var(--viz-1)',
  'split-or': 'var(--viz-1)',
};

export default function MeasureDecrease({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [fk, setFk] = useState<FKey>('a');
  const [mk, setMk] = useState<MKey>('size');
  const [m, setM] = useState<MeasureParams>(MEASURES.size.m);
  const calls = useMemo(() => nnfTrace(FORMULAS[fk].f), [fk]);
  const mu = useMemo(() => calls.map((c) => measure(c.arg, m)), [calls, m]);
  const stepper = useStepper(calls.length, { interval: 900, startAtEnd: true });
  const narrow = useNarrow();

  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(calls.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fk]);

  const status = calls.map((c, i) => (c.parent < 0 ? 'root' : mu[i] < mu[c.parent] ? 'down' : mu[i] === mu[c.parent] ? 'tie' : 'up'));
  const nonRoot = calls.length - 1;
  const nDown = status.filter((x) => x === 'down').length;
  const nTie = status.filter((x) => x === 'tie').length;
  const nUp = status.filter((x) => x === 'up').length;
  const maxMu = Math.max(...mu);

  // condiciones generales, válidas para cualquier φ, ψ
  const condMorgan = (m.k - 1) * m.wBin > m.wNot;
  const condDouble = m.k > 1 || m.wNot > 0;
  const allGeneral = condMorgan && condDouble;
  const allHere = nTie + nUp === 0;
  const firstBad = status.findIndex((x) => x === 'tie' || x === 'up');

  const setParam = (patch: Partial<MeasureParams>) => {
    setM({ ...m, ...patch });
    setMk('custom');
  };

  const muNot = `\\mu(\\lnot\\varphi) = ${m.k === 1 ? '' : m.k}\\,\\mu(\\varphi) + ${m.wNot}`;
  const muBin = `\\mu(\\varphi \\circ \\psi) = \\mu(\\varphi) + \\mu(\\psi) + ${m.wBin}`;
  const muTex = narrow
    ? `\\begin{gathered} \\mu(p) = 1,\\quad ${muNot}, \\\\ ${muBin} \\end{gathered}`
    : `\\mu(p) = 1,\\quad ${muNot},\\quad ${muBin}`;

  return (
    <Widget
      locale={locale}
      hint={en ? 'Choose a measure or adjust its weights until no row is red or yellow. Then change the formula: does it still work?' : 'Elige una medida o ajusta sus pesos hasta que ninguna fila quede en rojo ni en amarillo. Después cambia de fórmula: ¿sigue funcionando?'}
      onReset={() => {
        setFk('a');
        setMk('size');
        setM(MEASURES.size.m);
        stepper.setPlaying(false);
        stepper.setStep(nnfTrace(FORMULAS.a.f).length - 1);
      }}
      controls={
        <>
          <Select label={en ? 'Formula' : 'Fórmula'} value={fk} onChange={setFk} options={(Object.keys(FORMULAS) as FKey[]).map((k) => ({ value: k, label: FORMULAS[k].label }))} />
          <Select
            label={en ? 'Candidate measure' : 'Medida candidata'}
            value={mk}
            onChange={(k) => {
              if (k === 'custom') return;
              setMk(k);
              setM(MEASURES[k].m);
            }}
            options={[
              ...(Object.keys(MEASURES) as Exclude<MKey, 'custom'>[]).map((k) => ({ value: k as MKey, label: en ? ({ size: 'Size (tree nodes)', double: 'Double under each ¬', good: 'Double, with zero weight for ¬' } as const)[k] : MEASURES[k].label })),
              ...(mk === 'custom' ? [{ value: 'custom' as MKey, label: en ? 'Custom' : 'Personalizada' }] : []),
            ]}
          />
          <Segmented
            label={en ? 'Factor $k$ in $\\mu(\\lnot\\varphi) = k\\,\\mu(\\varphi) + w_\\lnot$' : 'Factor $k$ en $\\mu(\\lnot\\varphi) = k\\,\\mu(\\varphi) + w_\\lnot$'}
            value={String(m.k)}
            onChange={(v) => setParam({ k: Number(v) })}
            options={[
              { value: '1', label: '$k = 1$' },
              { value: '2', label: '$k = 2$' },
              { value: '3', label: '$k = 3$' },
            ]}
          />
          <Slider label={en ? 'Weight $w_\\lnot$ of each negation' : 'Peso $w_\\lnot$ de cada negación'} value={m.wNot} min={0} max={3} step={1} onChange={(v) => setParam({ wNot: v })} color={RULE_COLOR.dobleneg} />
          <Slider label={en ? 'Weight $w_\\circ$ of each $\\land$, $\\lor$' : 'Peso $w_\\circ$ de cada $\\land$, $\\lor$'} value={m.wBin} min={0} max={3} step={1} onChange={(v) => setParam({ wBin: v })} color={RULE_COLOR['split-and']} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'calls compared' : 'llamadas comparadas'} value={String(nonRoot)} />
          <Readout label={en ? 'μ decreases' : 'μ decrece'} value={String(nDown)} color={C_DOWN} />
          <Readout label={en ? 'μ unchanged' : 'μ no cambia'} value={String(nTie)} color={C_TIE} />
          <Readout label={en ? 'μ increases' : 'μ crece'} value={String(nUp)} color={C_UP} emphasis={nUp > 0} />
        </>
      }
    >
      <LiveTex tex={muTex} />
      <div role="list" aria-label={en ? 'Recursive call trace' : 'Traza de llamadas recursivas'} style={{ display: 'grid', gap: '0.22rem', marginTop: '0.4rem' }}>
        {calls.map((c, i) => {
          if (i > stepper.step) return null;
          const st = status[i];
          const col = st === 'down' ? C_DOWN : st === 'tie' ? C_TIE : st === 'up' ? C_UP : 'var(--ink-3)';
          const cur = i === stepper.step;
          const parentMu = c.parent >= 0 ? mu[c.parent] : null;
          return (
            <div
              key={c.id}
              role="listitem"
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 8.6rem)',
                gap: '0.5rem',
                alignItems: 'center',
                padding: '0.22rem 0.4rem',
                borderRadius: 8,
                background: cur ? 'var(--surface-3)' : 'var(--surface-2)',
                borderLeft: `4px solid ${col}`,
              }}
            >
              <div style={{ minWidth: 0, paddingLeft: `${Math.min(c.depth, 6) * 0.85}rem`, display: 'flex', alignItems: 'baseline', gap: '0.4rem', flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: RULE_COLOR[c.rule],
                    border: `1px solid ${RULE_COLOR[c.rule]}`,
                    borderRadius: 5,
                    padding: '0 0.3rem',
                    whiteSpace: 'nowrap',
                    lineHeight: 1.5,
                  }}
                >
                  {RULE_LABEL[c.rule]}
                </span>
                <span style={{ font: `0.98rem ${MATH_FONT}`, color: 'var(--ink)', overflowWrap: 'anywhere' }}>
                  nnf({showF(c.arg)})
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
                <div style={{ height: 8, borderRadius: 4, background: 'var(--surface)', overflow: 'hidden' }} aria-hidden="true">
                  <div style={{ width: `${(100 * mu[i]) / maxMu}%`, height: '100%', background: col, opacity: 0.85 }} />
                </div>
                <span style={{ font: '650 0.78rem var(--font-mono)', color: 'var(--ink)', whiteSpace: 'nowrap', textAlign: 'right', minWidth: '4.6rem' }}>
                  {parentMu === null ? `μ = ${mu[i]}` : `${parentMu} → ${mu[i]} ${st === 'down' ? '↓' : st === 'tie' ? '=' : '↑'}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: '0.55rem' }}>
        <Player locale={locale} stepper={stepper} label={(k) => `${en ? 'call' : 'llamada'} ${k + 1} ${en ? 'of' : 'de'} ${calls.length}`} />
      </div>
      <div style={{ marginTop: '0.6rem', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.3fr) auto', gap: '0.3rem 0.7rem', fontSize: 'var(--text-sm)', alignItems: 'baseline' }}>
        <div style={{ color: 'var(--ink-3)', fontSize: 'var(--text-xs)' }}>{en ? 'Call' : 'Llamada'}</div>
        <div style={{ color: 'var(--ink-3)', fontSize: 'var(--text-xs)' }}>{en ? 'Decreases for all φ, ψ if and only if' : 'Decrece para toda φ, ψ si y solo si'}</div>
        <div />
        <div style={{ color: RULE_COLOR['morgan-and'], fontWeight: 650 }}>De Morgan</div>
        <div style={{ minWidth: 0 }}>
          <RichText text={`$(k - 1)\\,w_\\circ > w_\\lnot$: $\\;${(m.k - 1) * m.wBin} > ${m.wNot}$`} />
        </div>
        <div style={{ color: condMorgan ? 'var(--success-ink)' : 'var(--danger-ink)', fontWeight: 700 }}>{condMorgan ? '✓' : '✗'}</div>
        <div style={{ color: RULE_COLOR.dobleneg, fontWeight: 650 }}>{en ? 'Double negation' : 'Doble negación'}</div>
        <div style={{ minWidth: 0 }}>
          <RichText text={en ? '$k > 1$ or $w_\\lnot > 0$' : '$k > 1$ o $w_\\lnot > 0$'} />
        </div>
        <div style={{ color: condDouble ? 'var(--success-ink)' : 'var(--danger-ink)', fontWeight: 700 }}>{condDouble ? '✓' : '✗'}</div>
        <div style={{ color: RULE_COLOR['split-and'], fontWeight: 650 }}>{en ? 'Split ∧, ∨' : 'Descomponer ∧, ∨'}</div>
        <div style={{ minWidth: 0 }}>
          <RichText text={en ? 'always: $\\mu(\\psi) \\ge 1$' : 'siempre: $\\mu(\\psi) \\ge 1$'} />
        </div>
        <div style={{ color: 'var(--success-ink)', fontWeight: 700 }}>✓</div>
      </div>
      <div style={{ marginTop: '0.55rem' }}>
        {allGeneral ? (
          <Callout tone="good">
            <RichText text={en ? 'Valid measure: with these weights $\\mu$ strictly decreases in **every** call for **any** formula. Since $\\mu$ takes values in $\\N$, the recursion terminates.' : 'Medida válida: con estos pesos $\\mu$ decrece estrictamente en **todas** las llamadas de **cualquier** fórmula. Como $\\mu$ toma valores en $\\N$, la recursión termina.'} />
          </Callout>
        ) : allHere ? (
          <Callout tone="info">
            <RichText text={en ? 'For this formula all calls decrease, but a general condition fails: this measure does not work for some formulas. Change the formula to find one.' : 'En esta fórmula todas las llamadas decrecen, pero alguna condición general falla: hay fórmulas en las que esta medida no sirve. Cambia de fórmula para encontrar una.'} />
          </Callout>
        ) : (
          <Callout tone="warn">
            <RichText
              text={en ? `Call ${firstBad + 1} does not decrease: $\\mu$ goes from ${mu[calls[firstBad].parent]} to ${mu[firstBad]}. ${m.k === 1 ? 'With $k = 1$ no choice of weights fixes De Morgan: the new argument has one more negation.' : 'Check the De Morgan condition.'}` : `La llamada ${firstBad + 1} no decrece: $\\mu$ pasa de ${mu[calls[firstBad].parent]} a ${mu[firstBad]}. ${
                m.k === 1 ? 'Con $k = 1$ ninguna elección de pesos arregla De Morgan: el argumento nuevo tiene una negación más.' : 'Revisa la condición de De Morgan.'
              }`}
            />
          </Callout>
        )}
      </div>
    </Widget>
  );
}
