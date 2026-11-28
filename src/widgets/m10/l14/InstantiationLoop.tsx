import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Widget, Player, useStepper, Readout, Callout, Segmented, Legend, LiveTex, useNarrow, VIZ } from '@/widgets/kit';
import { ematchTrace, mbqiTrace, PATTERN_TEX, type PatternKey, type Scenario, type QClass } from './lib';

/*
  Interactivo 3 de m10-l14: el bucle de instanciación.
  Pregunta: ¿por qué un patrón demasiado general no termina y qué hace MBQI distinto?
  Simulación explícita (lib.ts) del axioma ∀x. x ≠ nil → len(x) = 1 + len(next(x)):
  E-matching por rondas (todas las coincidencias del patrón sobre los términos actuales, módulo las igualdades de la
  consulta) y MBQI esquemático (modelo candidato con valores por defecto, comprobación del axioma, instancia donde falla).
  Los recuentos de la lista cerrada coinciden con los de Z3 en el laboratorio (2 instancias con cualquier patrón).
*/

type Mode = 'ematch' | 'mbqi';
const GEN = (g: number) => (g === 0 ? 'var(--ink-3)' : VIZ([1, 3, 2, 7, 4, 6, 5, 8][(g - 1) % 8]));
const INST = VIZ(5);
const FAIL = VIZ(8);

function chainOrder(cl: QClass[]): number[] {
  const out = [0];
  while (true) {
    const c = cl[out[out.length - 1]];
    if (c.next === null || out.includes(c.next)) break;
    out.push(c.next);
  }
  cl.forEach((_, i) => !out.includes(i) && out.push(i));
  return out;
}

export default function InstantiationLoop({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [sc, setSc] = useState<Scenario>('abierta');
  const [mode, setMode] = useState<Mode>('ematch');
  const [pat, setPat] = useState<PatternKey>('len');
  const states = useMemo(() => (mode === 'ematch' ? ematchTrace(sc, pat, locale) : mbqiTrace(sc, locale)), [sc, mode, pat, locale]);
  const stepper = useStepper(states.length, { interval: 900 });
  // Estado inicial: tres rondas del bucle con {len(x)} en la lista abierta, para que la cadena creciente se vea sin pulsar nada.
  useEffect(() => stepper.setStep(3), []); // eslint-disable-line react-hooks/exhaustive-deps
  const st = states[Math.min(stepper.step, states.length - 1)];
  const order = chainOrder(st.classes);
  const instTotal = st.classes.filter((c) => c.inst !== null).length + (mode === 'mbqi' ? st.newInst.length : 0);
  const lenTerms = st.classes.filter((c) => c.lenGen !== null).length;

  const reset = () => {
    setSc('abierta');
    setMode('ematch');
    setPat('len');
    stepper.reset();
  };
  const change = <T,>(f: (v: T) => void) => (v: T) => {
    f(v);
    stepper.reset();
  };

  const tone = st.verdict === 'unsat' || st.verdict === 'sat' ? 'good' : st.verdict === 'bucle' || st.verdict === 'unknown' ? 'warn' : 'info';
  const verdictText = (en ? { sigue: 'in progress', unsat: 'unsat', sat: 'sat', unknown: 'unknown (saturated)', bucle: 'unknown (loop)' } : { sigue: 'en curso', unsat: 'unsat', sat: 'sat', unknown: 'unknown (saturado)', bucle: 'unknown (bucle)' })[st.verdict];

  const chip = (color: string, strong: boolean): CSSProperties => ({
    font: `${strong ? 700 : 500} 11.5px var(--font-mono)`,
    padding: '1px 5px',
    borderRadius: 4,
    border: `1px solid ${color}`,
    background: `color-mix(in srgb, ${color} ${strong ? 26 : 12}%, var(--viz-surface))`,
    color: 'var(--ink)',
    whiteSpace: 'nowrap',
  });

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Choose a query, pattern and mode; replay the rounds. Compare {len(x)} with other patterns on the open list, then switch to MBQI.' : 'Elige consulta, patrón y modo; reproduce las rondas. Compara el patrón {len(x)} con los demás en la lista abierta y después pasa a MBQI.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'round' : 'ronda'} ${states[Math.min(s, states.length - 1)].round}`} />
          <Segmented
            label={en ? 'Query' : 'Consulta'}
            value={sc}
            options={[
              { value: 'abierta', label: en ? 'open list: len(b) > 5' : 'lista abierta: len(b) > 5' },
              { value: 'cerrada', label: en ? 'two-cell list: len(a) = 2?' : 'lista de dos celdas: ¿len(a) = 2?' },
            ]}
            onChange={change(setSc)}
          />
          <Segmented
            label={en ? 'Instantiation' : 'Instanciación'}
            value={mode}
            options={[
              { value: 'ematch', label: 'E-matching' },
              { value: 'mbqi', label: 'MBQI' },
            ]}
            onChange={change(setMode)}
          />
          {mode === 'ematch' && (
            <Segmented
              label={en ? 'Pattern' : 'Patrón'}
              value={pat}
              options={(Object.keys(PATTERN_TEX) as PatternKey[]).map((k) => ({ value: k, label: `$${PATTERN_TEX[k]}$` }))}
              onChange={change(setPat)}
            />
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Instances' : 'Instancias'} value={`${instTotal}`} emphasis color={INST} />
          <Readout label={en ? 'len(·) terms' : 'Términos len(·)'} value={`${lenTerms}`} />
          <Readout label={en ? 'Result' : 'Respuesta'} value={verdictText} />
        </>
      }
    >
      <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <LiveTex tex={String.raw`\forall x.\; x \neq \mathrm{nil} \;\rightarrow\; \mathrm{len}(x) = 1 + \mathrm{len}(\mathrm{next}(x))` + (mode === 'ematch' ? String.raw`\qquad ${PATTERN_TEX[pat]}` : '')} />
        <Callout tone={tone}>{st.text}</Callout>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', gap: '8px 4px', minWidth: 0 }}>
          {order.map((ci, pos) => {
            const c = st.classes[ci];
            const isNew = st.newInst.includes(ci);
            const failing = mode === 'mbqi' && st.failing === ci;
            const instanced = c.inst !== null || (mode === 'mbqi' && isNew);
            const border = failing ? FAIL : instanced ? INST : 'var(--viz-grid)';
            const nextIdx = c.next;
            const arrow = pos < order.length - 1 && nextIdx === order[pos + 1];
            const mrow = st.model?.[ci];
            return (
              <div key={ci} style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                <div
                  style={{
                    display: 'grid',
                    gap: 3,
                    justifyItems: 'center',
                    padding: '5px 7px',
                    borderRadius: 8,
                    border: `${instanced || failing ? 2 : 1}px solid ${border}`,
                    background: isNew ? `color-mix(in srgb, ${failing ? FAIL : INST} 12%, var(--viz-surface))` : 'var(--viz-surface)',
                    minWidth: narrow ? 64 : 76,
                  }}
                >
                  {c.lenGen !== null ? <span style={chip(GEN(c.lenGen), c.lenGen === st.round && st.round > 0)}>len</span> : <span style={{ height: 18 }} />}
                  <span style={{ font: `600 ${narrow ? 12 : 13}px var(--font-mono)`, color: c.isNil ? 'var(--ink-2)' : 'var(--ink)' }}>{c.label}</span>
                  {mode === 'mbqi' && mrow && <span style={{ font: '11.5px var(--font-mono)', color: 'var(--ink-2)' }}>len = {mrow.len ?? '?'}</span>}
                  <span style={{ font: '11px var(--font-sans)', color: instanced ? INST : failing ? FAIL : 'var(--ink-3)' }}>
                    {c.isNil ? (st.skipped.includes(ci) ? (en ? 'x := nil, skipped' : 'x := nil, descartada') : (en ? 'false guard' : 'guarda falsa')) : c.inst !== null ? `${en ? 'instance, round' : 'instancia, ronda'} ${c.inst}` : isNew ? (en ? 'instantiating' : 'se instancia') : failing ? (en ? 'fails' : 'falla') : (en ? 'not instantiated' : 'sin instanciar')}
                  </span>
                </div>
                {arrow && <span style={{ font: '12px var(--font-mono)', color: 'var(--ink-3)' }}>{c.nextGen !== null && c.nextGen > 0 ? '→' : '→'}</span>}
                {!arrow && pos < order.length - 1 && <span style={{ width: 12 }} />}
              </div>
            );
          })}
        </div>
        <Legend
          items={[
            { label: en ? 'query term' : 'término de la consulta', color: GEN(0), kind: 'area' },
            { label: en ? 'term created by an instance (color by round)' : 'término creado por una instancia (color por ronda)', color: GEN(1), kind: 'area' },
            { label: en ? 'already instantiated class' : 'clase ya instanciada', color: INST, kind: 'area' },
            ...(mode === 'mbqi' ? [{ label: en ? 'axiom fails here in candidate model' : 'el axioma falla aquí en el modelo candidato', color: FAIL, kind: 'area' as const }] : []),
          ]}
        />
        <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-3)' }}>
          {en ? 'Each box is a class of equal terms (for example, next(next(a)) and nil are the same); the arrow is next. ' : 'Cada caja es una clase de términos iguales (por ejemplo, next(next(a)) y nil son la misma); la flecha es next. '}{mode === 'mbqi' ? (en ? 'In MBQI, unconstrained values take defaults: len is the smallest integer satisfying the query and next(c) is nil if absent from every term.' : 'En MBQI, los valores que nada fija toman un valor por defecto: len el menor entero que cumple la consulta y next(c), si no aparece en ningún término, nil.') : (en ? 'Instance x := c adds terms len(c), next(c) and len(next(c)).' : 'Una instancia x := c añade los términos len(c), next(c) y len(next(c)).')}
        </div>
      </div>
    </Widget>
  );
}
