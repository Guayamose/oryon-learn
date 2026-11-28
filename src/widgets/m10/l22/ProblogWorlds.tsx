import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, useWidth, num, pct, VIZ } from '@/widgets/kit';
import { PL_FACTS, PL_SHORT, PL_DEFAULT, plWorlds } from './lib';

/*
  Interactivo 4 de m10-l22: los mundos de un programa ProbLog.
  Pregunta: ¿qué significa la probabilidad de una consulta en la semántica de distribución?
  Datos: el programa del propio interactivo (cuatro hechos probabilísticos y dos reglas). plWorlds (lib.ts) enumera
  las 2^4 elecciones totales, calcula para cada una el modelo mínimo del programa definido que resulta y suma la
  probabilidad de los mundos donde la consulta es cierta. Es el mismo cálculo que la celda de ProbLog con
  get_evaluatable("sdd"), que lo hace sin enumerar.
*/

type Q = 'app' | 'db';
type E = 'ninguna' | 'app0' | 'app1' | 'db1';
const TRUE = VIZ(3);
const FALSE = 'var(--ink-3)';
const HIT = VIZ(1);
const OUT = VIZ(8);

export default function ProblogWorlds({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [probs, setProbs] = useState<number[]>(PL_DEFAULT);
  const [query, setQuery] = useState<Q>('db');
  const [evid, setEvid] = useState<E>('ninguna');
  const [sorted, setSorted] = useState(true);
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const narrow = width < 560;

  const worlds = useMemo(() => plWorlds(probs), [probs]);
  const consistent = (w: (typeof worlds)[number]) =>
    evid === 'ninguna' ? true : evid === 'app0' ? !w.model.app : evid === 'app1' ? w.model.app : w.model.db;
  const qTrue = (w: (typeof worlds)[number]) => w.model[query];
  const list = sorted ? [...worlds].sort((a, b) => b.p - a.p) : worlds;
  const pE = worlds.filter(consistent).reduce((s, w) => s + w.p, 0);
  const pQE = worlds.filter((w) => consistent(w) && qTrue(w)).reduce((s, w) => s + w.p, 0);
  const pQ = worlds.filter(qTrue).reduce((s, w) => s + w.p, 0);
  const maxP = Math.max(...worlds.map((w) => w.p));
  const nTrue = worlds.filter((w) => consistent(w) && qTrue(w) && w.p > 0).length;

  const reset = () => {
    setProbs(PL_DEFAULT);
    setQuery('db');
    setEvid('ninguna');
    setSorted(true);
  };
  const evLabel: Record<E, string> = {
    ninguna: en ? 'none' : 'ninguna',
    app0: en ? 'app not compromised' : 'app no comprometida',
    app1: en ? 'app compromised' : 'app comprometida',
    db1: en ? 'db compromised' : 'db comprometida',
  };

  const cols = narrow ? '18px repeat(4, minmax(0, 0.7fr)) 30px minmax(0, 2fr)' : '26px repeat(4, minmax(0, 1fr)) minmax(0, 1.1fr) minmax(0, 1.6fr)';
  const heads = narrow ? ['ent', 'w→a', 'w→d', 'a→d'] : PL_SHORT;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Each row is a world: a choice of the four facts. Change a probability to see which row weights change; add evidence to see which are discarded.' : 'Cada fila es un mundo: una elección de los cuatro hechos. Mueve una probabilidad y mira qué filas cambian de peso; añade evidencia y mira cuáles se descartan.'}
      controls={
        <>
            {PL_FACTS.map((f, j) => (
              <Slider key={f} label={`${f}`} value={probs[j]} min={0} max={1} step={0.05} onChange={(v) => setProbs(probs.map((p, k) => (k === j ? v : p)))} format={(v) => num(v, 2)} />
            ))}
            <Segmented label={en ? 'Query' : 'Consulta'} value={query} onChange={setQuery} options={[{ value: 'app', label: 'comp(app)' }, { value: 'db', label: 'comp(db)' }]} />
            <Segmented
              label={en ? 'Evidence' : 'Evidencia'}
              value={evid}
              onChange={setEvid}
              options={[
                { value: 'ninguna', label: en ? 'none' : 'ninguna' },
                { value: 'app0', label: en ? 'app = false' : 'app = falso' },
                { value: 'app1', label: en ? 'app = true' : 'app = cierto' },
                { value: 'db1', label: en ? 'db = true' : 'db = cierto' },
              ]}
            />
            <Toggle label={en ? 'Sort by probability' : 'Ordenar por probabilidad'} checked={sorted} onChange={setSorted} />
        </>
      }
      readouts={
        <>
          <Readout label={`P(comp(${query}))`} value={num(pQ, 4)} color={HIT} emphasis={evid === 'ninguna'} />
          {evid !== 'ninguna' && (
            <>
              <Readout label={`P(${en ? 'evidence' : 'evidencia'}: ${evLabel[evid]})`} value={num(pE, 4)} />
              <Readout label={`P(comp(${query}) | ${en ? 'evidence' : 'evidencia'})`} value={pE > 0 ? num(pQE / pE, 4) : (en ? 'undefined' : 'indefinida')} color={HIT} emphasis />
            </>
          )}
          <Readout label={en ? 'Worlds satisfying the query' : 'Mundos que hacen cierta la consulta'} value={`${nTrue} ${en ? 'of' : 'de'} ${evid === 'ninguna' ? 16 : worlds.filter(consistent).length}`} />
          {query === 'db' && evid === 'ninguna' && (
            <Callout tone="info">
              <RichText text={en ? `The two proofs of comp(db) sum to ${num(probs[0] * probs[2], 3)} + ${num(probs[0] * probs[1] * probs[3], 3)} = ${num(probs[0] * probs[2] + probs[0] * probs[1] * probs[3], 3)}, more than ${num(pQ, 3)}: worlds satisfying both would be counted twice.` : `Las dos demostraciones de comp(db) suman ${num(probs[0] * probs[2], 3)} + ${num(probs[0] * probs[1] * probs[3], 3)} = ${num(probs[0] * probs[2] + probs[0] * probs[1] * probs[3], 3)}, más que ${num(pQ, 3)}: los mundos donde se cumplen las dos se contarían dos veces.`} />
            </Callout>
          )}
          {evid === 'db1' && query === 'app' && (
            <Callout tone="info">
              <RichText text={en ? `Knowing that the database fell raises $P(\\text{comp(app)})$ from ${num(pQ, 3)} to ${num(pQE / pE, 3)}: reasoning from effect to cause, which no program rule explicitly states.` : `Saber que la base de datos cayó sube $P(\\text{comp(app)})$ de ${num(pQ, 3)} a ${num(pQE / pE, 3)}: razonamiento de efecto a causa, que ninguna regla del programa escribe.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <pre style={{ margin: '0 0 10px', padding: '8px 10px', background: 'var(--surface-2)', borderRadius: 8, font: `${narrow ? 11 : 12.5}px/1.5 var(--font-mono)`, color: 'var(--ink)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {PL_FACTS.map((f, j) => `${num(probs[j], 2)}::${f}.`).join(narrow ? '\n' : '  ').replace(/(salto\(web,app\)\.)\s+/, '$1\n')}
          {'\n'}comp(X) :- entrada(X).{'\n'}comp(Y) :- comp(X), salto(X, Y).{'\n'}query(comp({query})).
        </pre>
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 4, alignItems: 'end', font: '600 10.5px var(--font-sans)', color: 'var(--ink-2)', padding: '0 2px 4px', minWidth: 0 }}>
          <span>#</span>
          {heads.map((s) => (
            <span key={s} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {s}
            </span>
          ))}
          <span>{narrow ? 'M' : (en ? 'model' : 'modelo')}</span>
          <span>P({en ? 'world' : 'mundo'})</span>
        </div>
        <div style={{ display: 'grid', gap: 2 }}>
          {list.map((w) => {
            const idx = worlds.indexOf(w);
            const cons = consistent(w);
            const hit = cons && qTrue(w);
            return (
              <div
                key={idx}
                style={{
                  display: 'grid',
                  gridTemplateColumns: cols,
                  gap: 4,
                  alignItems: 'center',
                  padding: '2px',
                  borderRadius: 5,
                  background: hit ? 'color-mix(in srgb, var(--viz-1) 13%, transparent)' : 'transparent',
                  opacity: cons ? 1 : 0.32,
                  minWidth: 0,
                }}
              >
                <span style={{ font: '10.5px var(--font-mono)', color: 'var(--ink-3)' }}>{idx + 1}</span>
                {w.bits.map((b, j) => (
                  <span key={j} style={{ font: '600 12px var(--font-sans)', color: b ? TRUE : FALSE, textAlign: 'center' }}>
                    {b ? '✓' : '✗'}
                  </span>
                ))}
                <span style={{ font: '11px var(--font-mono)', color: 'var(--ink-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {(['web', 'app', 'db'] as const)
                    .filter((h) => w.model[h])
                    .map((h) => (narrow ? h[0] : h))
                    .join(narrow ? '' : ', ') || '∅'}
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 44px', gap: 4, alignItems: 'center', minWidth: 0 }}>
                  <div style={{ height: 9, background: 'var(--viz-grid)', borderRadius: 3, position: 'relative', minWidth: 0 }}>
                    <div style={{ position: 'absolute', inset: 0, width: `${maxP > 0 ? ((100 * w.p) / maxP).toFixed(2) : 0}%`, background: hit ? HIT : cons ? 'var(--ink-3)' : OUT, borderRadius: 3 }} />
                  </div>
                  <span style={{ font: '10.5px var(--font-mono)', color: hit ? HIT : 'var(--ink-2)', textAlign: 'right' }}>{pct(w.p, 1)}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-2)', marginTop: 6 }}>
          {en ? `✓ selected fact, ✗ discarded fact. ${narrow ? '“M”' : '“Model”'}: compromised machines in that world's least model${narrow ? ' (w = web, a = app, d = db)' : ''}. Blue rows satisfy the query${evid !== 'ninguna' ? '; dim rows contradict the evidence and are discarded' : ''}.` : `✓ hecho elegido, ✗ hecho descartado. ${narrow ? '«M»' : '«Modelo»'}: máquinas comprometidas en el modelo mínimo de ese mundo${narrow ? ' (w = web, a = app, d = db)' : ''}. Filas azules: hacen cierta la consulta${evid !== 'ninguna' ? '; filas tenues: contradicen la evidencia y se descartan' : ''}.`}
        </div>
      </div>
    </Widget>
  );
}
