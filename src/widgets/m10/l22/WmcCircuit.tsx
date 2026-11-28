import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Segmented, Readout, Callout, RichText, LiveTex, Player, useStepper, useWidth, r2, num, VIZ } from '@/widgets/kit';
import {
  FORMULAS,
  truthTable,
  compileDDNNF,
  proofsDNF,
  cutsCNF,
  smoothCircuit,
  evaluate,
  wmcEnum,
  reachable,
  checkProps,
  layoutCircuit,
  type Circuit,
} from './lib';

/*
  Interactivo 3 de m10-l22: conteo ponderado sobre un circuito.
  Pregunta: ¿por qué basta multiplicar en los AND y sumar en los OR, y qué propiedad del circuito lo justifica?
  Datos: la fórmula es la de la consulta (red de tres máquinas del programa ProbLog, o el puente de s a t).
  El circuito d-DNNF lo construye compileDDNNF (descomposición en componentes + expansión de Shannon con tabla
  única: la traza del contador de la celda «#SAT y WMC desde cero»). Las variantes sin determinismo (OR de las
  demostraciones) y sin descomponibilidad (AND de cláusulas de cortes) salen de la misma tabla de verdad. El valor
  exacto se calcula por enumeración de las 2^n asignaciones. Nada está escrito a mano.
*/

type Mode = 'ddnnf' | 'dnf' | 'cnf';
type Ev = 'libre' | '1' | '0';
const BAD = VIZ(8);
const OK = VIZ(3);
const CUR = VIZ(2);
const VAL = VIZ(1);

export default function WmcCircuit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fk, setFk] = useState<'red' | 'puente'>('red');
  const F = FORMULAS.find((f) => f.key === fk)!;
  const [mode, setMode] = useState<Mode>('ddnnf');
  const [weights, setWeights] = useState<'prob' | 'count'>('prob');
  const [smooth, setSmooth] = useState(false);
  const [probs, setProbs] = useState<number[]>(F.probs);
  const [ev, setEv] = useState<Ev[]>(F.probs.map(() => 'libre'));
  const [sel, setSel] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const narrow = width < 520;

  const t = useMemo(() => truthTable(F), [F]);
  const C: Circuit = useMemo(() => {
    const base = mode === 'ddnnf' ? compileDDNNF(t, F.n) : mode === 'dnf' ? proofsDNF(t, F.n) : cutsCNF(t, F.n);
    return smooth ? smoothCircuit(base) : base;
  }, [t, F, mode, smooth]);

  const wPos = probs.map((p, j) => (ev[j] === '0' ? 0 : weights === 'prob' ? p : 1));
  const wNeg = probs.map((p, j) => (ev[j] === '1' ? 0 : weights === 'prob' ? 1 - p : 1));
  const vals = useMemo(() => evaluate(C, wPos, wNeg), [C, wPos.join(), wNeg.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const exact = wmcEnum(t, F.n, wPos, wNeg);
  const reach = useMemo(() => reachable(C), [C]);
  const internal = reach.filter((id) => C.nodes[id].kids.length > 0);
  const viol = useMemo(() => checkProps(C), [C]);
  const lay = useMemo(() => layoutCircuit(C), [C]);
  const stepper = useStepper(internal.length + 1, { interval: 900 });
  useEffect(() => stepper.setStep(internal.length), [C]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = new Set(internal.slice(0, stepper.step));
  const current = stepper.step > 0 && stepper.step <= internal.length ? internal[stepper.step - 1] : -1;
  const rootVal = vals[C.root];
  const evMass = ev.reduce((s, e, j) => (e === 'libre' ? s : s * (e === '1' ? probs[j] : 1 - probs[j])), 1);
  const anyEv = ev.some((e) => e !== 'libre');

  const has = (prop: 'desc' | 'det' | 'suave') => !viol.some((v) => v.prop === prop);
  const rootCovers = (C.nodes[C.root].vars & ((1 << F.n) - 1)) === (1 << F.n) - 1;
  const badNodes = new Set(viol.filter((v) => v.prop !== 'suave').map((v) => v.node));

  const changeFormula = (k: 'red' | 'puente') => {
    const nf = FORMULAS.find((f) => f.key === k)!;
    setFk(k);
    setProbs(nf.probs);
    setEv(nf.probs.map(() => 'libre'));
    setSel(0);
  };
  const reset = () => {
    changeFormula('red');
    setMode('ddnnf');
    setWeights('prob');
    setSmooth(false);
  };

  // ---------- geometría ----------
  const W = Math.max(280, width);
  const levelH = narrow ? 50 : 58;
  const Hh = lay.maxLevel * levelH + 56;
  const xOf = (s: number) => 18 + ((W - 36) * (s + 0.5)) / lay.slots;
  const yOf = (lv: number) => 26 + (lay.maxLevel - lv) * levelH;
  const pos = new Map(lay.nodes.map((ln) => [ln.key, ln]));
  const leafFont = lay.slots > 18 || narrow ? 9.5 : 11.5;

  const opText = (id: number) => {
    const nd = C.nodes[id];
    const parts = nd.kids.map((k) => num(vals[k], 3));
    return `${nd.kind === 'and' ? '∧' : '∨'}: ${parts.join(nd.kind === 'and' ? ' × ' : ' + ')} = ${num(vals[id], 4)}`;
  };

  const status = (() => {
    const err = Math.abs(rootVal - exact) > 1e-9;
    if (en) {
      if (!err) {
        if (mode === 'ddnnf' && !smooth && weights === 'count') return null;
        return { tone: 'good' as const, text: 'The root matches the sum over models.' };
      }
      if (!has('det')) return { tone: 'warn' as const, text: `Without determinism: a model satisfying several proofs is summed once for each. The root gives ${num(rootVal, 4)} and the exact value is ${num(exact, 4)}.` };
      if (!has('desc')) return { tone: 'warn' as const, text: `Without decomposability: AND multiplies factors sharing variables as if independent. The root gives ${num(rootVal, 4)} versus ${num(exact, 4)}.` };
      return { tone: 'warn' as const, text: String.raw`Unsmooth circuit: some OR children (or the root) lack variables, and when weights do not sum to 1 their factors $w(v) + w(\bar v)$ are lost. Enable “Smooth”.` };
    }
    if (!err) {
      if (mode === 'ddnnf' && !smooth && weights === 'count') return null;
      return { tone: 'good' as const, text: 'La raíz coincide con la suma sobre los modelos.' };
    }
    if (!has('det')) return { tone: 'warn' as const, text: `Sin determinismo: un modelo que cumple varias demostraciones se suma una vez por cada una. La raíz da ${num(rootVal, 4)} y el valor exacto es ${num(exact, 4)}.` };
    if (!has('desc')) return { tone: 'warn' as const, text: `Sin descomponibilidad: el AND multiplica factores que comparten variables, como si fueran independientes. La raíz da ${num(rootVal, 4)} frente a ${num(exact, 4)}.` };
    return { tone: 'warn' as const, text: `Circuito sin suavizar: a algunos hijos de un OR (o a la raíz) les faltan variables, y con pesos que no suman 1 sus factores $w(v) + w(\\bar v)$ se pierden. Activa «Suavizar».` };
  })();

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Play the bottom-up evaluation. Switch to “proof DNF” or “cut CNF” to break a property, and to “count models” to see why smoothing is needed.' : 'Reproduce la evaluación de abajo arriba. Cambia a «DNF de demostraciones» o «CNF de cortes» para romper una propiedad, y a «contar modelos» para ver por qué hace falta suavizar.'}
      controls={
        <>
            <Segmented label={en ? 'Formula' : 'Fórmula'} value={fk} onChange={changeFormula} options={FORMULAS.map((f) => ({ value: f.key as 'red' | 'puente', label: en ? (f.key === 'red' ? 'Three-machine network' : 'Bridge (s to t)') : f.label }))} />
            <Segmented
              label={en ? 'Circuit' : 'Circuito'}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'ddnnf', label: en ? 'compiled d-DNNF' : 'd-DNNF compilado' },
                { value: 'dnf', label: en ? 'proof DNF' : 'DNF de demostraciones' },
                { value: 'cnf', label: en ? 'cut CNF' : 'CNF de cortes' },
              ]}
            />
            <Segmented
              label={en ? 'Weights' : 'Pesos'}
              value={weights}
              onChange={setWeights}
              options={[
                { value: 'prob', label: en ? 'probabilities' : 'probabilidades' },
                { value: 'count', label: en ? 'count models (1 and 1)' : 'contar modelos (1 y 1)' },
              ]}
            />
            <Toggle label={en ? String.raw`Smooth (add $v \vee \bar v$ where $v$ is missing)` : String.raw`Suavizar (añadir $v \vee \bar v$ donde falte $v$)`} checked={smooth} onChange={setSmooth} />
            <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
              <Player locale={locale} stepper={stepper} label={(s) => (s === 0 ? (en ? 'leaves' : 'hojas') : s >= internal.length ? (en ? 'root evaluated' : 'raíz evaluada') : `${en ? 'node' : 'nodo'} ${s} ${en ? 'of' : 'de'} ${internal.length}`)} />
            </div>
            <Segmented
              label={en ? 'Fact' : 'Hecho'}
              value={String(sel)}
              onChange={(v) => setSel(Number(v))}
              options={F.short.map((s, j) => ({ value: String(j), label: s }))}
            />
            <Slider
              label={`$p$ de ${F.short[sel]}: ${F.names[sel]}`}
              value={probs[sel]}
              min={0.05}
              max={0.95}
              step={0.05}
              onChange={(v) => setProbs(probs.map((p, j) => (j === sel ? v : p)))}
              format={(v) => num(v, 2)}
              disabled={weights === 'count'}
            />
            <Segmented
              label={en ? 'Evidence about this fact' : 'Evidencia sobre este hecho'}
              value={ev[sel]}
              onChange={(v) => setEv(ev.map((e, j) => (j === sel ? v : e)))}
              options={[
                { value: 'libre', label: en ? 'free' : 'libre' },
                { value: '1', label: en ? 'true' : 'cierto' },
                { value: '0', label: en ? 'false' : 'falso' },
              ]}
            />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Circuit root' : 'Raíz del circuito'} value={num(rootVal, 5)} color={VAL} emphasis />
          <Readout label={en ? 'Exact WMC (enumeration)' : 'WMC exacto (enumeración)'} value={num(exact, 5)} />
          {weights === 'prob' && anyEv && <Readout label="$P(q \mid e) = \mathrm{WMC}(q \wedge e) / \mathrm{WMC}(e)$" value={num(exact / evMass, 4)} />}
          <Readout label={en ? 'Decomposable' : 'Descomponible'} value={has('desc') ? (en ? 'yes' : 'sí') : 'no'} color={has('desc') ? OK : BAD} />
          <Readout label={en ? 'Deterministic' : 'Determinista'} value={has('det') ? (en ? 'yes' : 'sí') : 'no'} color={has('det') ? OK : BAD} />
          <Readout label={en ? 'Smooth' : 'Suave'} value={has('suave') && rootCovers ? (en ? 'yes' : 'sí') : 'no'} color={has('suave') && rootCovers ? OK : 'var(--ink-2)'} />
          <Readout label={en ? 'Nodes' : 'Nodos'} value={String(reach.length)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <LiveTex tex={F.tex} />
        <div style={{ font: '11.5px var(--font-sans)', color: 'var(--ink-2)', textAlign: 'center', marginTop: -4 }}>
          {F.short.map((s, j) => `${s} = ${F.names[j]}`).join(' · ')}
        </div>
        <svg viewBox={`0 0 ${r2(W)} ${r2(Hh)}`} width="100%" height={Hh} role="img" aria-label={en ? 'NNF circuit with each node value' : 'Circuito NNF con los valores de cada nodo'}>
          {lay.edges.map((e, i) => {
            const a = pos.get(e.from)!;
            const b = pos.get(e.to)!;
            return <line key={i} x1={r2(xOf(a.x))} y1={r2(yOf(a.level) + 12)} x2={r2(xOf(b.x))} y2={r2(yOf(b.level) - 10)} stroke="var(--viz-axis)" strokeWidth={1.1} opacity={0.8} />;
          })}
          {lay.nodes.map((ln) => {
            const nd = C.nodes[ln.id];
            const X = xOf(ln.x);
            const Y = yOf(ln.level);
            if (ln.leaf) {
              const label = nd.kind === 'true' ? '⊤' : nd.kind === 'false' ? '⊥' : `${nd.lit! < 0 ? '¬' : ''}${F.short[Math.abs(nd.lit!) - 1]}`;
              const j = nd.lit ? Math.abs(nd.lit) - 1 : -1;
              const evd = j >= 0 && ev[j] !== 'libre';
              return (
                <g key={ln.key} opacity={nd.smooth ? 0.6 : 1}>
                  <rect x={r2(X - 15)} y={r2(Y - 10)} width={30} height={20} rx={5} fill="var(--surface-2)" stroke={evd ? CUR : 'var(--ink-3)'} strokeWidth={evd ? 1.8 : 1} strokeDasharray={nd.smooth ? '3 2' : undefined} />
                  <text x={r2(X)} y={r2(Y + 4)} textAnchor="middle" style={{ font: `${leafFont}px var(--font-sans)`, fill: 'var(--ink)' }}>
                    {label}
                  </text>
                  {!(narrow && lay.slots > 12) && (
                    <text x={r2(X)} y={r2(Y + 22)} textAnchor="middle" style={{ font: `${leafFont - 1}px var(--font-mono)`, fill: VAL }}>
                      {num(vals[ln.id], 2)}
                    </text>
                  )}
                </g>
              );
            }
            const isCur = ln.id === current;
            const isDone = done.has(ln.id);
            const bad = badNodes.has(ln.id);
            return (
              <g key={ln.key} opacity={nd.smooth ? 0.65 : 1}>
                <circle cx={r2(X)} cy={r2(Y)} r={12} fill={isCur ? CUR : 'var(--surface)'} fillOpacity={isCur ? 0.25 : 1} stroke={bad ? BAD : isCur ? CUR : 'var(--ink-2)'} strokeWidth={bad || isCur ? 2.2 : 1.2} strokeDasharray={nd.smooth ? '3 2' : undefined} />
                <text x={r2(X)} y={r2(Y + 5)} textAnchor="middle" style={{ font: '600 14px var(--font-sans)', fill: 'var(--ink)' }}>
                  {nd.kind === 'and' ? '∧' : '∨'}
                </text>
                {(isDone || isCur) && (
                  <text x={r2(X + 15)} y={r2(Y - 8)} style={{ font: `600 ${narrow ? 9.5 : 11}px var(--font-mono)`, fill: VAL }}>
                    {num(vals[ln.id], 3)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div style={{ minHeight: 22, font: '12.5px var(--font-mono)', color: current >= 0 ? CUR : 'var(--ink-2)', overflowWrap: 'anywhere' }}>
          {current >= 0 ? opText(current) : stepper.step === 0 ? (en ? 'Leaves have their weight: w(x) or w(¬x).' : 'Las hojas valen su peso: w(x) o w(¬x).') : `${en ? 'Root' : 'Raíz'} = ${num(rootVal, 5)}`}
        </div>
      </div>
    </Widget>
  );
}
