import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Toggle, Readout, Callout, Player, useStepper, useWidth, VIZ } from '@/widgets/kit';
import {
  runProduction,
  specificity,
  ruleText,
  fmtFact,
  TRIAGE_RULES,
  TRIAGE_FACTS,
  COUNTER_FACTS,
  counterRules,
  type Strategy,
  type Inst,
} from './lib';

/*
  Interactivo 2 de m10-l18: la agenda y sus estrategias.
  Pregunta: ¿cuánto depende el resultado de un sistema de producción del orden en que se disparan las reglas?
  Datos: runProduction (lib.ts) ejecuta el ciclo reconocer-actuar con emparejamiento completo, la estrategia elegida,
  refracción opcional y modify como retirar más insertar. Es el modelo de la celda «Un sistema de producción mínimo»
  y da sus mismas secuencias; las de LEX, MEA y especificidad coinciden además con las de CLIPS (celda local).
*/

const FIRE = VIZ(5);
const NEW = VIZ(3);
const GONE = VIZ(8);
const KEY = VIZ(1);

const STRATS: { value: Strategy; label: string }[] = [
  { value: 'textual', label: 'Orden del fichero' },
  { value: 'prioridad', label: 'Prioridad' },
  { value: 'recencia', label: 'Recencia' },
  { value: 'especificidad', label: 'Especificidad' },
  { value: 'LEX', label: 'LEX' },
  { value: 'MEA', label: 'MEA' },
];

type Scen = 'triaje' | 'contador';

function keyText(s: Strategy, i: Inst, en = false): string {
  const rec = `(${[...i.tags].sort((a, b) => b - a).join(',')})`;
  const sp = `esp ${specificity(i.rule)}`;
  switch (s) {
    case 'textual':
      return en ? 'file position' : 'posición en el fichero';
    case 'prioridad':
      return `salience ${i.rule.salience ?? 0}`;
    case 'recencia':
      return `${en ? 'recency' : 'recencia'} ${rec}`;
    case 'especificidad':
      return sp;
    case 'LEX':
      return `${rec} · ${sp}`;
    case 'MEA':
      return `${en ? '1st' : '1.º'} CE ${i.tags[0]} · ${rec}`;
  }
}

export default function ConflictAgenda({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const strategiesEn: Record<Strategy, string> = { textual: 'File order', prioridad: 'Priority', recencia: 'Recency', especificidad: 'Specificity', LEX: 'LEX', MEA: 'MEA' };
  const [scen, setScen] = useState<Scen>('triaje');
  const [strategy, setStrategy] = useState<Strategy>('LEX');
  const [refraction, setRefraction] = useState(true);
  const [consume, setConsume] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(680, 280);
  const narrow = width < 600;

  const rules = useMemo(() => (scen === 'triaje' ? TRIAGE_RULES : counterRules(consume)), [scen, consume]);
  const facts = scen === 'triaje' ? TRIAGE_FACTS : COUNTER_FACTS;
  const run = useMemo(() => runProduction(rules, facts, strategy, refraction, 12), [rules, facts, strategy, refraction]);
  const stepper = useStepper(run.cycles.length, { interval: 1000 });
  const { setStep, setPlaying } = stepper;
  useEffect(() => {
    setPlaying(false);
    setStep(0);
  }, [run, setStep, setPlaying]);
  const k = Math.min(stepper.step, run.cycles.length - 1);
  const cyc = run.cycles[k];
  const firedSoFar = run.cycles.slice(0, k + 1).filter((c) => c.fired);

  const outcome = (() => {
    if (scen === 'triaje') {
      const a = run.final.find(([, f]) => f[0] === 'alerta');
      return a ? `${en ? 'alert' : 'alerta'} ${a[1][3]}` : '';
    }
    const c = run.final.find(([, f]) => f[0] === 'intentos');
    return c ? (en ? `intentos = ${c[1][2]} (there are 2 failures)` : `intentos = ${c[1][2]} (hay 2 fallos)`) : '';
  })();

  let msg: { tone: 'info' | 'good' | 'warn'; text: string };
  if (run.end === 'límite')
    msg = {
      tone: 'warn',
      text:
        scen === 'triaje'
          ? 'Sin refracción, la misma activación vuelve a ganar en cada ciclo: el sistema no termina (se corta a los 12 ciclos).'
          : 'modify retira el hecho y lo inserta con una etiqueta nueva: la instancia es otra y la refracción no la frena. Bucle infinito (cortado a los 12 ciclos).',
    };
  else if (scen === 'triaje')
    msg = { tone: 'info', text: `Con «${STRATS.find((s) => s.value === strategy)!.label}» la primera regla que toca la alerta decide: ${outcome}. Cambia de estrategia y compara.` };
  else msg = { tone: 'good', text: 'Retirar el fallo al contarlo hace que cada instancia desaparezca tras disparar: termina con la cuenta correcta.' };
  if (en) {
    if (run.end === 'límite') msg = { tone: 'warn', text: scen === 'triaje' ? 'Without refraction, the same activation wins every cycle: the system does not terminate (stopped at 12 cycles).' : 'modify retracts the fact and inserts it with a new tag: the instance changes and refraction does not stop it. Infinite loop (stopped at 12 cycles).' };
    else if (scen === 'triaje') msg = { tone: 'info', text: `With “${strategiesEn[strategy]}”, the first rule to touch the alert decides: ${outcome}. Change strategy and compare.` };
    else msg = { tone: 'good', text: 'Retracting a failure when counting it removes each instance after firing: the process terminates with the correct count.' };
  }

  const panel = (title: string, children: ReactNode) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 11.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{title}</div>
      {children}
    </div>
  );
  const mono = { font: '12px/1.6 var(--font-mono)', overflowWrap: 'anywhere' as const };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setScen('triaje');
        setStrategy('LEX');
        setRefraction(true);
        setConsume(false);
      }}
      hint={en ? 'Choose a strategy and advance cycle by cycle: the first agenda row fires. Also try disabling refraction and the counter scenario.' : 'Elige una estrategia y avanza ciclo a ciclo: la primera fila de la agenda es la que se dispara. Prueba también sin refracción y el escenario del contador.'}
      controls={
        <>
          <Segmented
            label={en ? 'Scenario' : 'Escenario'}
            value={scen}
            options={[
              { value: 'triaje', label: en ? 'Triage: order decides' : 'Triaje: el orden decide' },
              { value: 'contador', label: en ? 'Counter with modify' : 'Contador con modify' },
            ]}
            onChange={(v) => setScen(v)}
          />
          <Segmented label={en ? 'Strategy' : 'Estrategia'} value={strategy} options={en ? STRATS.map((s) => ({ ...s, label: strategiesEn[s.value] })) : STRATS} onChange={setStrategy} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            <Toggle label={en ? 'Refraction' : 'Refracción'} checked={refraction} onChange={setRefraction} />
            {scen === 'contador' && <Toggle label={en ? 'Consume the failure (retract)' : 'Consumir el fallo (retract)'} checked={consume} onChange={setConsume} />}
          </div>
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'cycle' : 'ciclo'} ${Math.min(s, run.cycles.length - 1) + 1} ${en ? 'of' : 'de'} ${run.cycles.length}${run.end === 'límite' ? (en ? ' (limit)' : ' (límite)') : ''}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Firings up to this cycle' : 'Disparos hasta este ciclo'} value={firedSoFar.map((c) => c.fired!.rule.name).join(' → ') || (en ? 'none' : 'ninguno')} color={FIRE} emphasis />
          <Readout label={en ? 'Final outcome' : 'Resultado al terminar'} value={`${outcome} · ${run.end === 'reposo' ? (en ? 'empty agenda' : 'agenda vacía') : (en ? 'does not terminate' : 'no termina')}`} />
          <Callout tone={msg.tone}>{msg.text}</Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 0.8fr) minmax(0, 1fr)', gap: 14 }}>
        {panel(
          en ? 'Rules' : 'Reglas',
          <div style={{ display: 'grid', gap: 6 }}>
            {rules.map((r) => {
              const on = cyc.fired?.rule.name === r.name;
              return (
                <div key={r.name} style={{ borderLeft: `3px solid ${on ? FIRE : 'var(--viz-grid)'}`, paddingLeft: 7, minWidth: 0 }}>
                  <div style={{ font: '600 12.5px var(--font-sans)', color: on ? FIRE : 'var(--ink)' }}>
                    {r.name}
                    <span style={{ fontWeight: 400, color: 'var(--ink-3)' }}>
                      {' '}
                      · esp {specificity(r)}
                      {r.salience ? ` · salience ${r.salience}` : ''}
                    </span>
                  </div>
                  <div style={{ ...mono, fontSize: 11, color: 'var(--ink-2)' }}>{ruleText(r)}</div>
                </div>
              );
            })}
          </div>,
        )}
        {panel(
          en ? 'Working memory' : 'Memoria de trabajo',
          <div style={mono}>
            {cyc.wm.map(([t, f]) => {
              const gone = cyc.removed.includes(t);
              const isNew = k > 0 && run.cycles[k - 1].added.includes(t);
              return (
                <div key={t} style={{ color: gone ? GONE : isNew ? NEW : 'var(--ink)', textDecoration: gone ? 'line-through' : undefined, fontWeight: isNew ? 700 : 400 }}>
                  <span style={{ color: 'var(--ink-3)' }}>{t} </span>
                  {fmtFact(f)}
                </div>
              );
            })}
          </div>,
        )}
        {panel(
          `Agenda (${strategy === 'textual' ? (en ? 'file order' : 'orden del fichero') : strategy})`,
          <div style={{ display: 'grid', gap: 4 }}>
            {cyc.agenda.length === 0 && <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-3)' }}>{en ? 'empty: the system stops' : 'vacía: el sistema se detiene'}</div>}
            {cyc.agenda.map((i, n) => (
              <div
                key={i.key}
                style={{
                  ...mono,
                  padding: '2px 6px',
                  borderRadius: 5,
                  background: n === 0 ? `color-mix(in srgb, ${FIRE} 18%, transparent)` : 'var(--viz-grid)',
                  border: `1px solid ${n === 0 ? FIRE : 'transparent'}`,
                }}
              >
                <b style={{ color: n === 0 ? FIRE : 'var(--ink)' }}>{i.rule.name}</b>[{i.tags.join(',')}]
                <div style={{ font: '10.5px var(--font-sans)', color: KEY }}>{keyText(strategy, i, en)}</div>
              </div>
            ))}
            {cyc.blocked.length > 0 && (
              <div style={{ font: '11px var(--font-sans)', color: 'var(--ink-3)', marginTop: 4 }}>
                {en ? 'Already fired (refraction)' : 'Ya disparadas (refracción)'}: {cyc.blocked.map((i) => `${i.rule.name}[${i.tags.join(',')}]`).join(', ')}
              </div>
            )}
          </div>,
        )}
      </div>
    </Widget>
  );
}
