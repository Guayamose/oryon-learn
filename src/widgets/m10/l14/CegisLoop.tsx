import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Player, useStepper, Readout, Callout, Segmented, Select, Button, useNarrow, VIZ } from '@/widgets/kit';
import { OPS, runSketch, max32, countConsistent, SKETCH_HOLES, type SketchKey, type Holes } from './lib';
import data from './cegis-data.json';

/*
  Interactivo 4 de m10-l14: el bucle CEGIS.
  Pregunta: ¿cómo bastan unos pocos ejemplos para fijar un programa correcto en las 2^64 entradas de 32 bits?
  Las trazas (candidato y contraejemplo de cada vuelta) son la salida real del laboratorio «CEGIS para superoptimizar
  bit tricks» con Z3 (dos solvers: síntesis y verificación), guardada en cegis-data.json. El recuento de candidatos
  compatibles con los ejemplos se calcula aquí, recorriendo todo el espacio del sketch, y la prueba con tus entradas
  evalúa el candidato con aritmética de 32 bits en complemento a dos.
*/

type Step = { cand: Holes | null; cex: [number, number] | null };
const TRACES = data as unknown as Record<string, Step[]>;
const STARTS = ['0,0', '5,-3', '-100,100'] as const;
type Start = (typeof STARTS)[number];

const HOLE = VIZ(2);
const CEX = VIZ(8);
const OK = VIZ(3);
const fmtI = (v: number) => (v < 0 ? `−${-v}` : `${v}`);

function Hole({ children }: { children: ReactNode }) {
  return (
    <span style={{ color: HOLE, fontWeight: 700, background: `color-mix(in srgb, ${HOLE} 14%, transparent)`, borderRadius: 3, padding: '0 2px' }}>{children}</span>
  );
}

function programText(sk: SketchKey, h: Holes | null): ReactNode {
  const o = (k: string) => <Hole>{h ? OPS[h[k]] : `?${k}`}</Hole>;
  const kk = <Hole>{h ? h.k : '?k'}</Hole>;
  if (sk === 'corto')
    return (
      <>
        y ^ ((x {o('a')} y) &amp; ~((x {o('b')} y) &gt;&gt; {kk}))
      </>
    );
  return (
    <>
      y ^ ((x ^ y) &amp; ~(((x {o('a')} y) ^ ((x {o('b')} y) &amp; ((x {o('c')} y) {o('d')} x))) &gt;&gt; {kk}))
    </>
  );
}

const PRESETS: [string, number, number][] = [
  ['(3, 7)', 3, 7],
  ['(−1, 0)', -1, 0],
  ['(2³¹ − 1, −1)', 2147483647, -1],
  ['(−2³¹, 1)', -2147483648, 1],
];

export default function CegisLoop({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [sk, setSk] = useState<SketchKey>('corto');
  const [start, setStart] = useState<Start>('0,0');
  const [tx, setTx] = useState(2147483647);
  const [ty, setTy] = useState(-1);
  const trace = TRACES[`${sk}|${start}`];
  const stepper = useStepper(trace.length, { interval: 1300 });
  const i = Math.min(stepper.step, trace.length - 1);
  const st = trace[i];
  const e0 = start.split(',').map(Number) as [number, number];
  const examples: [number, number][] = useMemo(() => [e0, ...trace.slice(0, i).map((s) => s.cex!)], [start, sk, i]); // eslint-disable-line react-hooks/exhaustive-deps
  const cons = useMemo(() => countConsistent(sk, examples), [sk, examples]);
  const finalOk = trace[trace.length - 1].cand !== null;

  const reset = () => {
    setSk('corto');
    setStart('0,0');
    setTx(2147483647);
    setTy(-1);
    stepper.reset();
  };

  let text: string;
  let tone: 'info' | 'good' | 'warn';
  const enEj = examples.length === 1 ? (en ? 'on the single example' : 'en el único ejemplo') : (en ? `on all ${examples.length} examples` : `en los ${examples.length} ejemplos`);
  if (st.cand === null) {
    tone = 'warn';
    text = en ? `Round ${i + 1}: the synthesis solver returns unsat. No program in the sketch works ${enEj}, so none is correct: the sketch is unrealizable in 32 bits.` : `Vuelta ${i + 1}: el solver de síntesis responde unsat. Ningún programa del sketch acierta ${enEj}, así que ninguno es correcto: el sketch es irrealizable en 32 bits.`;
  } else if (st.cex === null) {
    tone = 'good';
    text = en ? `Round ${i + 1}: the verifier finds no counterexample. The candidate is correct for all 2⁶⁴ inputs, although it was tested ${enEj}.` : `Vuelta ${i + 1}: el verificador no encuentra contraejemplo. El candidato es correcto para las 2⁶⁴ entradas, aunque solo se ha probado ${enEj}.`;
  } else {
    tone = 'info';
    const [x, y] = st.cex;
    const got = runSketch(sk, st.cand, x, y);
    text = en ? `Round ${i + 1}: the candidate works ${enEj}, but the verifier finds x = ${fmtI(x)}, y = ${fmtI(y)}: it returns ${fmtI(got)} instead of ${fmtI(max32(x, y))}. The counterexample becomes another example.` : `Vuelta ${i + 1}: el candidato acierta ${enEj}, pero el verificador encuentra x = ${fmtI(x)}, y = ${fmtI(y)}: devuelve ${fmtI(got)} en lugar de ${fmtI(max32(x, y))}. El contraejemplo pasa a ser un ejemplo más.`;
  }

  const candOut = st.cand ? runSketch(sk, st.cand, tx | 0, ty | 0) : null;
  const want = max32(tx | 0, ty | 0);
  const numInput = (v: number, set: (n: number) => void, label: string) => (
    <label style={{ display: 'grid', gap: 2, font: '12px var(--font-sans)', color: 'var(--ink-2)', minWidth: 0 }}>
      {label}
      <input
        type="number"
        value={v}
        min={-2147483648}
        max={2147483647}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) set(Math.max(-2147483648, Math.min(2147483647, Math.trunc(n))));
        }}
        style={{ font: '13px var(--font-mono)', padding: '3px 6px', borderRadius: 5, border: '1px solid var(--viz-grid)', background: 'var(--viz-surface)', color: 'var(--ink)', minWidth: 0, width: '100%' }}
      />
    </label>
  );

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Replay the rounds. Change the sketch and initial example, then try each candidate with your own inputs.' : 'Reproduce las vueltas. Cambia de sketch y de ejemplo inicial, y prueba el candidato de cada vuelta con tus propias entradas.'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'round' : 'vuelta'} ${Math.min(s, trace.length - 1) + 1} / ${trace.length}`} />
          <Segmented
            label="Sketch"
            value={sk}
            options={[
              { value: 'corto', label: en ? 'short (3 holes)' : 'corto (3 huecos)' },
              { value: 'completo', label: en ? 'complete (5 holes)' : 'completo (5 huecos)' },
            ]}
            onChange={(v) => {
              setSk(v);
              stepper.reset();
            }}
          />
          <Select
            label={en ? 'Initial example (x, y)' : 'Ejemplo inicial (x, y)'}
            value={start}
            options={STARTS.map((s) => ({ value: s, label: `(${s.split(',').map((t) => fmtI(Number(t))).join(', ')})` }))}
            onChange={(v) => {
              setStart(v);
              stepper.reset();
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Examples' : 'Ejemplos'} value={`${examples.length}`} emphasis />
          <Readout label={en ? 'Candidates consistent with examples' : 'Candidatos compatibles con los ejemplos'} value={`${cons.consistent} ${en ? 'of' : 'de'} ${cons.total}`} color={HOLE} />
          <Readout label={en ? 'Loop result' : 'Resultado del bucle'} value={finalOk ? (en ? `correct program in ${trace.length} rounds` : `programa correcto en ${trace.length} vueltas`) : (en ? `unrealizable sketch (${trace.length} rounds)` : `sketch irrealizable (${trace.length} vueltas)`)} />
        </>
      }
    >
      <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <div style={{ font: `${narrow ? 12 : 13.5}px var(--font-mono)`, color: 'var(--ink)', overflowWrap: 'anywhere', lineHeight: 1.6 }}>
          <span style={{ color: 'var(--ink-3)' }}>sketch: </span>
          {programText(sk, null)}
          <br />
          <span style={{ color: 'var(--ink-3)' }}>{en ? 'candidate: ' : 'candidato: '}</span>
          {st.cand ? programText(sk, st.cand) : <span style={{ color: CEX }}>{en ? 'none' : 'ninguno'}</span>}
        </div>
        <Callout tone={tone}>{text}</Callout>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, minWidth: 0 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 3 }}>{en ? 'Examples seen by the synthesizer' : 'Ejemplos que ve el sintetizador'}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '1px 8px', font: '12px var(--font-mono)', color: 'var(--ink-2)' }}>
              <span style={{ color: 'var(--ink-3)' }}>x</span>
              <span style={{ color: 'var(--ink-3)' }}>y</span>
              <span style={{ color: 'var(--ink-3)' }}>{en ? 'max(x, y)' : 'máx(x, y)'}</span>
              {examples.map(([x, y], k) => (
                <span key={k} style={{ display: 'contents' }}>
                  <span style={{ overflowWrap: 'anywhere' }}>{fmtI(x)}</span>
                  <span style={{ overflowWrap: 'anywhere' }}>{fmtI(y)}</span>
                  <span style={{ overflowWrap: 'anywhere' }}>{fmtI(max32(x, y))}</span>
                </span>
              ))}
              {st.cex && (
                <span style={{ display: 'contents', color: CEX, fontWeight: 600 }}>
                  <span style={{ overflowWrap: 'anywhere' }}>{fmtI(st.cex[0])}</span>
                  <span style={{ overflowWrap: 'anywhere' }}>{fmtI(st.cex[1])}</span>
                  <span>← {en ? 'counterexample' : 'contraejemplo'}</span>
                </span>
              )}
            </div>
          </div>
          <div style={{ minWidth: 0, display: 'grid', gap: 6, alignContent: 'start' }}>
            <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'Try the candidate with your inputs' : 'Prueba el candidato con tus entradas'}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
              {numInput(tx, setTx, 'x')}
              {numInput(ty, setTy, 'y')}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {PRESETS.map(([l, a, b]) => (
                <Button
                  key={l}
                  onClick={() => {
                    setTx(a);
                    setTy(b);
                  }}
                >
                  {l}
                </Button>
              ))}
            </div>
            <div style={{ font: '12.5px var(--font-mono)', color: 'var(--ink-2)' }}>
              {candOut === null ? (
                en ? 'no candidate in this round' : 'no hay candidato en esta vuelta'
              ) : (
                <>
                  {en ? 'candidate' : 'candidato'}: {fmtI(candOut)} · {en ? 'max' : 'máx'}: {fmtI(want)}{' '}
                  <span style={{ color: candOut === want ? OK : CEX, fontWeight: 700 }}>{candOut === want ? (en ? 'correct' : 'acierta') : (en ? 'incorrect' : 'falla')}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
