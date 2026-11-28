import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Toggle, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, ControlGroup } from '@/widgets/kit';
import {
  checkProof,
  clauseStr,
  defaultNames,
  dpllTrace,
  litStr,
  mulberry,
  php,
  pigeonNames,
  r2,
  randomKSat,
  satisfies,
  type Clause,
  type Heuristic,
  type Names,
  type TNode,
} from './lib';

/*
  Interactivo 2 de m01-l19: el árbol de DPLL es una prueba.
  Pregunta: ¿qué queda de una ejecución de DPLL que termina sin modelo, y cuánto ahorran sus reglas?
  El árbol crece paso a paso (orden de creación de los nodos). Las decisiones son aristas etiquetadas con el
  literal, los anillos azules marcan nodos con propagaciones unitarias y las hojas rojas son conflictos. Al activar y
  desactivar la propagación, los literales puros o cambiar la heurística, el árbol se recalcula. Cada nodo de un
  subárbol cerrado lleva una cláusula falsificada por su asignación parcial; la de la raíz es □, y la lista de esas
  resoluciones es una refutación que verifica un comprobador independiente.
*/

interface Preset {
  label: string;
  n: number;
  F: Clause[];
  names: Names;
}
const PRESETS: Record<string, Preset> = {
  aleatoria: { label: '3-SAT aleatorio insatisfacible (12 variables, 66 cláusulas)', n: 12, F: randomKSat(12, 66, 3, mulberry(77 * 12 + 37)), names: defaultNames },
  php: { label: 'Palomar: 4 palomas, 3 huecos', n: 12, F: php(4, 3), names: pigeonNames(3) },
  ciclo: { label: 'Ciclo de implicaciones (3 variables)', n: 3, F: [[1, 2, 3], [-1, 2], [-2, 3], [-3, 1], [-1, -2, -3]], names: defaultNames },
  sat: { label: '3-SAT aleatorio satisfacible (12 variables, 48 cláusulas)', n: 12, F: randomKSat(12, 48, 3, mulberry(91 * 12)), names: defaultNames },
};
const HEUR: { value: Heuristic; label: string }[] = [
  { value: 'jw', label: 'Jeroslow-Wang' },
  { value: 'frecuente', label: 'Variable más frecuente' },
  { value: 'orden', label: 'Orden fijo x₁, x₂, …' },
];

export default function DpllTree({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [pk, setPk] = useState('aleatoria');
  const [unit, setUnit] = useState(true);
  const [pure, setPure] = useState(false);
  const [heur, setHeur] = useState<Heuristic>('jw');
  const [sel, setSel] = useState(0);
  const [wref, width] = useWidth<HTMLDivElement>(640);
  const W = Math.max(300, Math.round(width));
  const P = PRESETS[pk];
  const nm = P.names;

  const tr = useMemo(() => dpllTrace(P.F, P.n, { unit, pure, heuristic: heur }, 4000), [P, unit, pure, heur]);
  const total = tr.nodes.length;
  const stepper = useStepper(total, { interval: total > 60 ? 70 : 380, startAtEnd: true });
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(total - 1);
    setSel(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tr]);
  const step = Math.min(stepper.step, total - 1);
  const check = useMemo(() => (tr.proof ? checkProof(P.F, tr.proof) : null), [tr, P]);

  // disposición: hojas en orden, nodos internos centrados sobre sus hijos
  const lay = useMemo(() => {
    const x = new Array<number>(total).fill(0);
    const last = new Array<number>(total).fill(0); // mayor id del subárbol
    let leaf = 0;
    let maxD = 0;
    const go = (n: TNode): void => {
      maxD = Math.max(maxD, n.depth);
      if (!n.children.length) {
        x[n.id] = leaf++;
        last[n.id] = n.id;
        return;
      }
      n.children.forEach((c) => go(tr.nodes[c]));
      const cs = n.children;
      x[n.id] = (x[cs[0]] + x[cs[cs.length - 1]]) / 2;
      last[n.id] = Math.max(...cs.map((c) => last[c]));
    };
    go(tr.nodes[0]);
    return { x, last, leaves: leaf, maxD };
  }, [tr, total]);

  const padX = 18;
  const spacing = lay.leaves > 1 ? (W - 2 * padX) / (lay.leaves - 1) : 0;
  const dy = Math.min(56, 330 / Math.max(1, lay.maxD));
  const H = r2(44 + lay.maxD * dy + 30);
  const R = Math.max(2.4, Math.min(11, spacing * 0.32 || 11));
  const px = (id: number) => r2(lay.leaves > 1 ? padX + lay.x[id] * spacing : W / 2);
  const py = (id: number) => r2(26 + tr.nodes[id].depth * dy);
  const labels = spacing >= 30 || lay.leaves <= 2;

  const vis = (id: number) => id <= step;
  const closed = (id: number) => lay.last[id] <= step && tr.nodes[id].label !== null;
  const shown = tr.nodes.filter((n) => vis(n.id));
  const cnt = {
    dec: shown.filter((n) => n.id > 0).length,
    prop: shown.reduce((s, n) => s + n.imps.filter((m) => m.reason !== null).length, 0),
    pure: shown.reduce((s, n) => s + n.imps.filter((m) => m.reason === null).length, 0),
    conf: shown.filter((n) => n.status === 'conflict').length,
  };
  const S = tr.nodes[Math.min(sel, total - 1)];
  const sNode = S && vis(S.id) ? S : tr.nodes[0];
  const nRes = tr.proof ? tr.proof.filter((l) => l.from).length : 0;

  const reset = () => {
    setPk('aleatoria');
    setUnit(true);
    setPure(false);
    setHeur('jw');
  };

  const modelOk = tr.model ? P.F.every((c) => satisfies(c, (v) => tr.model![v - 1] > 0)) : false;

  // la cláusula vacía, con un tamaño legible (el glifo □ sale muy pequeño en la fuente del texto)
  const cl = (c: Clause) => (c.length ? clauseStr(c, nm) : <span style={{ fontSize: '1.35em', lineHeight: 1 }}>□</span>);
  const litList = (ls: number[]) => (ls.length ? ls.map((l) => litStr(l, nm)).join(', ') : '∅');

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Play the search and select a node to see its assignment and clause. Disable unit propagation: how much does the tree grow?' : 'Reproduce la búsqueda y pulsa un nodo para ver su asignación y su cláusula. Desactiva la propagación unitaria: ¿cuánto crece el árbol?'}
      controls={
        <>
          <Select label={en ? 'Instance' : 'Instancia'} value={pk} options={Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: en ? ({ aleatoria: 'Random unsatisfiable 3-SAT (12 variables, 66 clauses)', php: 'Pigeonhole: 4 pigeons, 3 holes', ciclo: 'Implication cycle (3 variables)', sat: 'Random satisfiable 3-SAT (12 variables, 48 clauses)' } as Record<string, string>)[k] ?? p.label : p.label }))} onChange={(k) => setPk(k)} />
          <ControlGroup title={en ? 'DPLL rules' : 'Reglas de DPLL'}>
            <Toggle label={en ? 'Unit propagation' : 'Propagación unitaria'} checked={unit} onChange={setUnit} />
            <Toggle label={en ? 'Pure literals' : 'Literales puros'} checked={pure} onChange={setPure} />
          </ControlGroup>
          <Select label={en ? 'Branching heuristic' : 'Heurística de ramificación'} value={heur} options={HEUR.map((h) => ({ ...h, label: en ? ({ jw: 'Jeroslow-Wang', frecuente: 'Most frequent variable', orden: 'Fixed order x₁, x₂, …' } as Record<string, string>)[h.value] ?? h.label : h.label }))} onChange={setHeur} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Nodes (shown / total)' : 'Nodos (mostrados / total)'} value={`${step + 1} / ${total}${tr.sat === null ? '+' : ''}`} />
          <Readout label={en ? 'Decisions · propagations · pure' : 'Decisiones · propagaciones · puros'} value={`${cnt.dec} · ${cnt.prop} · ${cnt.pure}`} />
          <Readout label={en ? 'Conflicts (red leaves)' : 'Conflictos (hojas rojas)'} value={String(cnt.conf)} />
          {tr.sat === null ? (
            <Callout tone="warn">{en ? 'The tree exceeds 4000 nodes and is not fully drawn: enable unit propagation.' : 'El árbol supera los 4000 nodos y no se dibuja entero: activa la propagación unitaria.'}</Callout>
          ) : tr.sat ? (
            <Callout tone="good">
              <RichText text={en ? `**Satisfiable.** Model at the green leaf: ${modelOk ? 'satisfies all ' + P.F.length + ' clauses ✓' : 'some clause fails ✗'}. Subtrees closed before finding it also carry their clause.` : `**Satisfacible.** Modelo en la hoja verde: ${modelOk ? 'satisface las ' + P.F.length + ' cláusulas ✓' : 'falla alguna cláusula ✗'}. Los subárboles cerrados antes de encontrarlo también llevan su cláusula.`} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={en ? `**Unsatisfiable.** The extracted refutation has ${tr.proof!.length} lines: ${tr.proof!.length - nRes} formula clauses and ${nRes} resolution steps. Independent checker: ${check?.ok ? 'valid ✓' : 'error: ' + check?.error}.` : `**Insatisfacible.** La refutación extraída tiene ${tr.proof!.length} líneas: ${tr.proof!.length - nRes} cláusulas de la fórmula y ${nRes} resoluciones. Comprobador independiente: ${check?.ok ? 'correcta ✓' : 'error: ' + check?.error}.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'node' : 'nodo'} ${Math.min(s, total - 1) + 1} ${en ? 'of' : 'de'} ${total}`} />
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', marginTop: '0.4rem', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8 }} role="img" aria-label={en ? 'DPLL search tree' : 'Árbol de búsqueda de DPLL'}>
          {tr.nodes.map((n) => {
            if (n.parent < 0 || !vis(n.id)) return null;
            const x1 = px(n.parent);
            const y1 = py(n.parent);
            const x2 = px(n.id);
            const y2 = py(n.id);
            const mx = r2((x1 + x2) / 2);
            const my = r2((y1 + y2) / 2);
            const left = x2 < x1;
            return (
              <g key={`e${n.id}`}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={n.branch > 0 ? 'var(--ink-2)' : 'var(--ink-3)'} strokeWidth={lay.leaves > 120 ? 0.7 : 1.4} strokeDasharray={n.branch < 0 ? '4 3' : undefined} />
                {labels && (
                  <text x={r2(mx + (left ? -5 : 5))} y={r2(my + 3)} textAnchor={left ? 'end' : 'start'} style={{ font: `500 ${W < 470 ? 10.5 : 11.5}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
                    {litStr(n.branch, nm)}
                  </text>
                )}
              </g>
            );
          })}
          {tr.nodes.map((n) => {
            if (!vis(n.id)) return null;
            const x = px(n.id);
            const y = py(n.id);
            const isSel = sNode.id === n.id;
            const nProp = n.imps.filter((m) => m.reason !== null).length;
            const conflict = n.status === 'conflict';
            const sat = n.status === 'sat';
            const fill = conflict ? 'var(--viz-8)' : sat ? 'var(--viz-3)' : closed(n.id) ? 'var(--viz-surface)' : 'var(--bg)';
            return (
              <g key={`n${n.id}`} onClick={() => setSel(n.id)} style={{ cursor: 'pointer' }}>
                <circle cx={x} cy={y} r={Math.max(R + 6, 9)} fill="transparent" />
                {nProp > 0 && <circle cx={x} cy={y} r={r2(R + 3)} fill="none" stroke="var(--viz-1)" strokeWidth={R > 5 ? 2.4 : 1.4} />}
                {isSel && <circle cx={x} cy={y} r={r2(R + 6.5)} fill="none" stroke="var(--accent)" strokeWidth={2.2} />}
                <circle cx={x} cy={y} r={R} fill={fill} stroke={conflict ? 'var(--viz-8)' : sat ? 'var(--viz-3)' : 'var(--ink-2)'} strokeWidth={R > 5 ? 1.6 : 0.8} />
                {R >= 8 && nProp > 0 && !conflict && !sat && (
                  <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: '700 11px var(--font-sans)', fill: 'var(--viz-1)', pointerEvents: 'none' }}>
                    {nProp}
                  </text>
                )}
                {R >= 6 && conflict && (
                  <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: '700 11px var(--font-sans)', fill: 'var(--bg)', pointerEvents: 'none' }}>
                    ✕
                  </text>
                )}
                {R >= 6 && sat && (
                  <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: '700 11px var(--font-sans)', fill: 'var(--bg)', pointerEvents: 'none' }}>
                    ✓
                  </text>
                )}
              </g>
            );
          })}
          {closed(0) && (
            <text x={r2(px(0) + R + 9)} y={r2(py(0) + 7)} style={{ font: `700 ${W < 470 ? 19 : 22}px var(--font-sans)`, fill: 'var(--viz-8)' }}>
              □
            </text>
          )}
        </svg>
        <div style={{ marginTop: '0.45rem' }}>
          <Legend
            items={[
              { label: en ? 'node with propagations (number)' : 'nodo con propagaciones (número)', color: 'var(--viz-1)', kind: 'dot' },
              { label: en ? 'conflict' : 'conflicto', color: 'var(--viz-8)', kind: 'dot' },
              { label: en ? 'model' : 'modelo', color: 'var(--viz-3)', kind: 'dot' },
              { label: en ? 'positive / negative branch' : 'rama positiva / negativa', color: 'var(--ink-2)', kind: 'line' },
            ]}
          />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: W < 560 ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', marginTop: '0.6rem' }}>
          <div style={{ minWidth: 0, font: '0.84rem var(--font-sans)', color: 'var(--ink)', lineHeight: 1.55 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>{en ? 'Node' : 'Nodo'} {sNode.id + 1}{sNode.id === 0 ? (en ? ' (root)' : ' (raíz)') : ''}</div>
            <div>
              {en ? 'Assignment on arrival:' : 'Asignación al llegar:'} <span style={{ fontWeight: 600 }}>{litList(sNode.path)}</span>
            </div>
            <div>
              {en ? 'Implications:' : 'Implicaciones:'} {sNode.imps.length ? sNode.imps.map((m) => `${litStr(m.lit, nm)} ${m.reason === null ? (en ? '(pure)' : '(puro)') : `(${en ? 'by' : 'por'} ${clauseStr(P.F[m.reason], nm)})`}`).join('; ') : (en ? 'none' : 'ninguna')}
            </div>
            {sNode.status === 'conflict' && (
              <div>
                {en ? 'Conflict:' : 'Conflicto:'} <span style={{ color: 'var(--viz-8)', fontWeight: 600 }}>{clauseStr(P.F[sNode.conflict!], nm)}</span> {en ? 'has all its literals false.' : 'tiene todos sus literales falsos.'}
              </div>
            )}
            {sNode.status === 'sat' && <div style={{ color: 'var(--viz-3)', fontWeight: 600 }}>{en ? 'All clauses satisfied.' : 'Todas las cláusulas satisfechas.'}</div>}
            <div style={{ marginTop: '0.2rem' }}>
              {en ? 'Refutation clause:' : 'Cláusula de la refutación:'}{' '}
              {closed(sNode.id) ? (
                <>
                  <span style={{ fontWeight: 700, color: 'var(--viz-8)' }}>{cl(sNode.label!)}</span>, {en ? 'false under the assignment on arrival' : 'falsa con la asignación al llegar'}{' '}
                  {sNode.label!.every((l) => sNode.path.includes(-l)) ? '✓' : '✗'}
                </>
              ) : (
                <span style={{ color: 'var(--ink-3)' }}>{tr.sat && lay.last[sNode.id] <= step ? (en ? 'its subtree contains the model: no clause' : 'su subárbol contiene el modelo: no hay cláusula') : (en ? 'not yet (subtree still open)' : 'aún no (subárbol sin cerrar)')}</span>
              )}
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>{en ? 'Extracted tree refutation' : 'Refutación en árbol extraída'}</div>
            {tr.proof && step === total - 1 ? (
              <ol style={{ margin: 0, paddingLeft: '2.4em', maxHeight: 190, overflowY: 'auto', font: '0.8rem var(--font-sans)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 6, background: 'var(--viz-surface)' }}>
                {tr.proof.map((l, k) => {
                  const hi = closed(sNode.id) && clauseStr(l.clause, nm) === clauseStr(sNode.label!, nm);
                  return (
                    <li key={k} style={{ padding: '0.05rem 0.3rem', background: hi ? 'color-mix(in srgb, var(--viz-8) 14%, transparent)' : undefined }}>
                      <span style={{ fontWeight: l.clause.length ? 500 : 700 }}>{cl(l.clause)}</span>
                      <span style={{ color: 'var(--ink-3)' }}>{l.from ? `  ⟵ ${l.from[0] + 1}, ${l.from[1] + 1} ${en ? 'on' : 'sobre'} ${nm.str(l.pivot)}` : (en ? '  from the formula' : '  de la fórmula')}</span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <div style={{ font: '0.82rem var(--font-sans)', color: 'var(--ink-3)' }}>{tr.sat ? (en ? 'The formula is satisfiable: there is no refutation, but each closed subtree has its clause.' : 'La fórmula es satisfacible: no hay refutación, pero cada subárbol cerrado tiene su cláusula.') : (en ? 'Completed when the search finishes.' : 'Se completa al terminar la búsqueda.')}</div>
            )}
          </div>
        </div>
      </div>
    </Widget>
  );
}
