import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { ismcts, determinizedValues, trueValues } from './lib';

const SHORT = ['plantarte', 'mirar', 'adivinar'];

/*
  Interactivo 4 de m10-l08: fusión de estrategias.
  Juego de la carta oculta (lib.ts): el rival tiene una carta roja o negra con probabilidad 1/2. Plantarte gana con
  probabilidad pP; mirar pagando te deja ver la carta y nombrarla, premio pM; adivinar a ciegas gana 1 si aciertas.
  Valores reales: pP, pM y 1/2. La determinización resuelve cada mundo con información perfecta y da a «adivinar»
  un 1 en los dos; SO-ISMCTS comparte el nodo de después de «adivinar» entre los dos mundos (UCB1, c = 0.7).
*/

type Mode = 'det' | 'is';
const IS_ITERS = 400;
const COL = { est: 'var(--viz-1)', truth: 'var(--ink-2)', red: 'var(--viz-8)', black: 'var(--ink)', info: 'var(--viz-5)', good: 'var(--viz-3)' };

const DET_STEPS = [
  'Los dos mundos posibles: la carta es roja o negra con probabilidad 1/2.',
  'Mundo rojo, resuelto con información perfecta: tras «adivinar», el buscador nombra «roja» y gana. Adivinar vale 1.',
  'Mundo negro: ahora nombra «negra» y gana. Adivinar vuelve a valer 1.',
  'Media de los dos mundos: plantarte $p_P$, mirar $p_M$, adivinar 1. La determinización elige adivinar.',
  'Pero en el nodo de después de «adivinar» no sabes de qué mundo vienes: es un solo conjunto de información. Una estrategia fija («roja» o «negra») acierta la mitad de las veces: adivinar vale 1/2.',
];

export default function StrategyFusion({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const short = en ? ['stand','peek','guess'] : SHORT;
  const stepsEn = ['Two possible worlds: the card is red or black with probability 1/2.', 'Red world, solved with perfect information: after guessing, the search names red and wins. Guessing is worth 1.', 'Black world: it now names black and wins. Guessing is again worth 1.', 'Average across worlds: stand $p_P$, peek $p_M$, guess 1. Determinization chooses guess.', 'But after guessing you do not know which world you came from: there is one information set. A fixed strategy (red or black) succeeds half the time, so guessing is worth 1/2.'];
  const [mode, setMode] = useState<Mode>('det');
  const [pP, setPP] = useState(0.6);
  const [pM, setPM] = useState(0.8);
  const stepper = useStepper(mode === 'det' ? DET_STEPS.length : IS_ITERS + 1, { interval: mode === 'det' ? 1800 : 60, startAtEnd: true });
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const snaps = useMemo(() => ismcts(IS_ITERS, pP, pM, 3), [pP, pM]);
  const det = determinizedValues(pP, pM);
  const truth = trueValues(pP, pM);
  const step = Math.min(stepper.step, mode === 'det' ? DET_STEPS.length - 1 : IS_ITERS);
  const snap = snaps[Math.min(step, IS_ITERS)];

  // estimación que muestra cada modo en este paso
  const est: (number | null)[] =
    mode === 'det'
      ? step === 0
        ? [null, null, null]
        : step === 1
          ? det.perWorld[0]
          : step === 2
            ? det.perWorld[1]
            : det.mean
      : snap.Q.map((q) => (Number.isNaN(q) ? null : q));
  const argmax = (xs: number[]) => xs.indexOf(Math.max(...xs));
  const detChoice = argmax(det.mean);
  const isChoice = argmax(snap.N);
  const trueBest = argmax(truth);

  // geometría del árbol
  const Wd = Math.max(300, width);
  const H = narrow ? 300 : 300;
  const rootX = Wd / 2;
  const xs = [Wd * 0.16, Wd * 0.47, Wd * 0.8].map(r2);
  const yRoot = 26;
  const yMove = 112;
  const yGuess = 190;
  const font = (w: number, s: number) => `${w} ${narrow ? s - 1 : s}px var(--font-sans)`;
  const showWorld = mode === 'det' && (step === 1 || step === 2) ? (step === 1 ? 0 : 1) : null;
  const fusion = mode === 'det' && step >= 4;
  const gOff = narrow ? r2(Wd * 0.105) : Math.min(46, r2(Wd * 0.085));

  const valueTag = (x: number, y: number, v: number | null, color: string) =>
    v === null ? null : (
      <text x={x} y={y} textAnchor="middle" style={{ font: font(700, 12), fill: color }}>
        {num(v, 2)}
      </text>
    );

  // nodos tras «adivinar»: dos (uno por mundo) en la determinización, uno compartido en ISMCTS
  const guessNodes =
    mode === 'det'
      ? [0, 1].map((w) => {
          const gx = r2(xs[2] + (w === 0 ? -1 : 1) * gOff);
          const active = showWorld === null || showWorld === w;
          const color = w === 0 ? COL.red : COL.black;
          const pick = w === 0 ? (en ? "red" : 'roja') : (en ? "black" : 'negra');
          return (
            <g key={`g${w}`} opacity={active ? 1 : 0.3}>
              <line x1={xs[2]} y1={yMove + 12} x2={gx} y2={yGuess - 12} stroke="var(--ink-3)" strokeWidth={1.2} />
              <circle cx={gx} cy={yGuess} r={10} fill="var(--surface)" stroke={color} strokeWidth={2} />
              <text x={gx} y={yGuess + 4} textAnchor="middle" style={{ font: font(700, 10), fill: color }}>
                {w === 0 ? 'R' : 'N'}
              </text>
              {step >= 1 && (
                <text x={gx} y={yGuess + 38} textAnchor="middle" style={{ font: font(600, 10.5), fill: color }}>
                  {narrow ? pick : `${en ? 'names' : 'nombra'} ${pick}`}
                </text>
              )}
              {step >= 1 && (
                <text x={gx} y={yGuess + 52} textAnchor="middle" style={{ font: font(700, 11), fill: fusion ? 'var(--ink-3)' : COL.good }}>
                  {fusion ? (en ? "correct 1/2" : 'acierta 1/2') : (en ? "wins: 1" : 'gana: 1')}
                </text>
              )}
            </g>
          );
        })
      : [
          <g key="gis">
            <line x1={xs[2]} y1={yMove + 12} x2={xs[2]} y2={yGuess - 12} stroke="var(--ink-3)" strokeWidth={1.2} />
            <circle cx={xs[2]} cy={yGuess} r={11} fill="var(--surface)" stroke={COL.info} strokeWidth={2.2} />
            <text x={xs[2]} y={yGuess + 4} textAnchor="middle" style={{ font: font(700, 10), fill: COL.info }}>
              ?
            </text>
            {([(en ? "red" : 'roja'), (en ? "black" : 'negra')] as const).map((c, g) => (
              <text key={c} x={r2(xs[2] + (g === 0 ? -1 : 1) * Math.min(44, Wd * 0.08))} y={yGuess + 30} textAnchor="middle" style={{ font: font(600, 10.5), fill: g === 0 ? COL.red : COL.black }}>
                {`${c}: ${Number.isNaN(snap.guessQ[g]) ? '·' : num(snap.guessQ[g], 2)} (${snap.guessN[g]})`}
              </text>
            ))}
          </g>,
        ];

  const caption =
    mode === 'det'
      ? DET_STEPS[step]
      : step === 0
        ? 'ISMCTS: cada iteración sortea un mundo, pero todas bajan por el mismo árbol de conjuntos de información.'
        : `Iteración ${step}: mundo ${snap.card === 0 ? (en ? "red" : 'rojo') : (en ? "black" : 'negro')}, baja por «${[(en ? "stand" : 'plantarte'), (en ? "peek" : 'mirar'), (en ? "guess" : 'adivinar')][snap.move]}». El nodo «?» es el mismo en los dos mundos: cada color acierta en uno de los dos mundos, así que los dos tienden a 1/2.`;

  const captionEn = step === 0 ? 'ISMCTS: each iteration samples a world, but all descend the same information-set tree.' : `Iteration ${step}: ${snap.card === 0 ? 'red' : 'black'} world, follows ${['stand','peek','guess'][snap.move]}. The ? node is shared by both worlds: each color succeeds in one of them, so both converge to 1/2.`;
  const statusTone = mode === 'det' ? (step >= 3 && detChoice !== trueBest ? 'warn' : 'info') : isChoice === trueBest ? 'good' : 'info';

  return (
    <Widget
      onReset={() => {
        setMode('det');
        setPP(0.6);
        setPM(0.8);
        stepper.setPlaying(false);
        stepper.setStep(DET_STEPS.length - 1);
      }}
      hint={en ? "Step through both modes and then change $p_P$ and $p_M$." : "Avanza paso a paso en los dos modos y después cambia $p_P$ y $p_M$."}
      controls={
        <>
          <Segmented
            label={en ? "Method" : "Método"}
            value={mode}
            options={[
              { value: 'det', label: (en ? "Determinization" : 'Determinización') },
              { value: 'is', label: 'ISMCTS' },
            ]}
            onChange={(v) => {
              setMode(v);
              stepper.setPlaying(false);
              stepper.setStep(v === 'det' ? DET_STEPS.length - 1 : IS_ITERS);
            }}
          />
          <Slider label={en ? "$p_P$: stand" : "$p_P$: plantarte"} value={pP} min={0.3} max={0.95} step={0.05} onChange={setPP} format={(v) => num(v, 2)} />
          <Slider label={en ? "$p_M$: pay to peek" : "$p_M$: mirar pagando"} value={pM} min={0.3} max={0.95} step={0.05} onChange={setPM} format={(v) => num(v, 2)} />
          <Player stepper={stepper} label={(s) => (mode === 'det' ? `${en ? 'step' : 'paso'} ${s + 1} ${en ? 'of' : 'de'} ${DET_STEPS.length}` : `${en ? 'iteration' : 'iteración'} ${s}`)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Determinization chooses" : "Elige la determinización"} value={`${short[detChoice]} (${num(truth[detChoice], 2)})`} />
          <Readout label={`${en ? 'ISMCTS chooses' : 'Elige ISMCTS'} (${IS_ITERS} ${en ? 'iterations' : 'iteraciones'})`} value={`${short[argmax(snaps[IS_ITERS].N)]} (${num(truth[argmax(snaps[IS_ITERS].N)], 2)})`} />
          <Readout label={en ? "Best actual move" : "Mejor jugada real"} value={`${short[trueBest]} (${num(truth[trueBest], 2)})`} />
          <Callout tone={statusTone}>
            <RichText text={mode === 'det' ? (en ? stepsEn[step] : DET_STEPS[step]) : en ? captionEn : caption} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${Wd} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? "Hidden-card game tree" : "Árbol del juego de la carta oculta"}>
          {/* raíz */}
          <rect x={r2(rootX - 52)} y={yRoot - 13} width={104} height={26} rx={6} fill="var(--surface)" stroke="var(--ink-2)" strokeWidth={1.4} />
          <text x={rootX} y={yRoot + 4} textAnchor="middle" style={{ font: font(650, 11.5), fill: 'var(--ink)' }}>
            {en ? 'You (cannot see it)' : 'Tú (no la ves)'}
          </text>
          {mode === 'det' && showWorld !== null && (
            <text x={rootX} y={yRoot + 30} textAnchor="middle" style={{ font: font(700, 11), fill: showWorld === 0 ? COL.red : COL.black }}>
              {showWorld === 0 ? (en ? "red world: the card is red" : 'mundo rojo: la carta es roja') : (en ? "black world: the card is black" : 'mundo negro: la carta es negra')}
            </text>
          )}
          {mode === 'is' && step > 0 && (
            <text x={r2(rootX + 60)} y={yRoot + 4} textAnchor="start" style={{ font: font(600, 10.5), fill: 'var(--ink-2)' }}>
              {`N = ${step}`}
            </text>
          )}
          {/* aristas y nodos de las tres jugadas */}
          {xs.map((x, a) => {
            const v = est[a];
            const n = mode === 'is' ? snap.N[a] : null;
            const chosen = mode === 'det' ? step >= 3 && a === detChoice : step > 0 && a === isChoice;
            return (
              <g key={a}>
                <line x1={rootX} y1={yRoot + 13} x2={x} y2={yMove - 12} stroke={chosen ? COL.est : 'var(--ink-3)'} strokeWidth={chosen ? 3 : 1.3} />
                <rect x={r2(x - 44)} y={yMove - 12} width={88} height={24} rx={5} fill="var(--surface)" stroke={chosen ? COL.est : 'var(--ink-3)'} strokeWidth={chosen ? 2 : 1.2} />
                <text x={x} y={yMove + 4} textAnchor="middle" style={{ font: font(600, 10.5), fill: 'var(--ink)' }}>
                  {[(en ? "stand" : 'plantarte'), (en ? "peek" : 'mirar'), (en ? "guess" : 'adivinar')][a]}
                </text>
                {valueTag(r2(x + (a === 2 ? -58 : 0)), a === 2 ? yMove - 20 : yMove + 30, v, COL.est)}
                {n !== null && (
                  <text x={r2(x + (a === 2 ? -58 : 0))} y={a === 2 ? yMove - 34 : yMove + 44} textAnchor="middle" style={{ font: font(400, 10), fill: 'var(--ink-2)' }}>
                    {`n = ${n}`}
                  </text>
                )}
                {a < 2 && (
                  <text x={x} y={a === 1 ? yMove + 58 : yMove + 58} textAnchor="middle" style={{ font: font(400, 10), fill: 'var(--ink-2)' }}>
                    {a === 0 ? `${en ? 'wins with' : 'gana con'} ${num(pP, 2)}` : `${en ? 'peek and succeed' : 'ves y aciertas'}: ${num(pM, 2)}`}
                  </text>
                )}
              </g>
            );
          })}
          {/* nodos de después de «adivinar» */}
          {mode === 'det' && (
            <g>
              <rect
                x={r2(xs[2] - gOff - 20)}
                y={yGuess - 22}
                width={r2(2 * gOff + 40)}
                height={44}
                rx={10}
                fill="none"
                stroke={COL.info}
                strokeWidth={fusion ? 2 : 1.2}
                strokeDasharray="5 4"
                opacity={step >= 3 ? 1 : 0.5}
              />
              {step >= 4 && (
                <text x={xs[2]} y={yGuess + 72} textAnchor="middle" style={{ font: font(650, 10), fill: COL.info }}>
                  {en ? 'one information set' : 'un solo conjunto de información'}
                </text>
              )}
            </g>
          )}
          {guessNodes}
          {/* valores reales */}
          <text x={6} y={H - 8} style={{ font: font(400, 10.5), fill: 'var(--ink-2)' }}>
            {en ? `true values: stand ${num(truth[0], 2)} · peek ${num(truth[1], 2)} · guess ${num(truth[2], 2)}` : `valores reales: plantarte ${num(truth[0], 2)} · mirar ${num(truth[1], 2)} · adivinar ${num(truth[2], 2)}`}
          </text>
        </svg>
        <Legend
          items={[
            { label: mode === 'det' ? (en ? "value assigned by determinization" : 'valor que asigna la determinización') : (en ? "mean value estimated by ISMCTS" : 'valor medio estimado por ISMCTS'), color: COL.est },
            { label: (en ? "node after guessing" : 'nodo de después de «adivinar»'), color: COL.info, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
