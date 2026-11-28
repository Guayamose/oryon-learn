import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Segmented, Button, Readout, Callout, Legend, RichText, useWidth, r2, num, ROLE } from '@/widgets/kit';
import { hiddenData, hiddenResp, hiddenCounts, hiddenMStep, hiddenLogLik, patternBits, TRUE_NET, N_ROWS, NSYM, type HiddenNet, type HiddenCounts } from './lib';

/*
  Interactivo 3 de m14-l09: conteos esperados en una red con un nodo oculto.
  Pregunta: ¿en qué se diferencia el aprendizaje con una causa oculta del aprendizaje con datos completos?
  Modelo explícito: D (causa, binaria y oculta) con tres hijos S1, S2, S3 (síntomas binarios observados), 7 parámetros:
  P(D = 1) y P(S_i = 1 | D = d). Los datos son 300 filas simuladas de TRUE_NET (lib.ts, semilla 1): se muestran
  agrupadas por patrón de síntomas, y el generador conoce la causa real de cada una (solo se enseña en el modo
  «D observada», para comparar). EM se calcula aquí con las fórmulas de la lección: paso E (posterior de D por
  patrón, es decir, la marginal de la familia de cada nodo) y paso M (frecuencias relativas de los conteos).
*/

const THETA0: HiddenNet = { pi: 0.5, a: [[0.4, 0.45, 0.35], [0.6, 0.55, 0.65]] };
const C0 = ROLE.u;
const C1 = ROLE.e1;
const DATA = hiddenData(1);

interface Ctr {
  r: number[];
  n0: number[];
  n1: number[];
  c: HiddenCounts;
}

const eStep = (t: HiddenNet): Ctr => {
  const r = hiddenResp(t);
  const n0 = DATA.n.map((n, x) => n * (1 - r[x]));
  const n1 = DATA.n.map((n, x) => n * r[x]);
  return { r, n0, n1, c: hiddenCounts(n0, n1) };
};

const completeCtr = (): Ctr => {
  const n0 = DATA.cnt.map((c) => c[0]);
  const n1 = DATA.cnt.map((c) => c[1]);
  return { r: DATA.n.map((n, x) => (n ? n1[x] / n : 0)), n0, n1, c: hiddenCounts(n0, n1) };
};

const maxErr = (t: HiddenNet) => {
  const e = (s: boolean) => {
    const pi = s ? 1 - t.pi : t.pi;
    const a: [number[], number[]] = s ? [t.a[1], t.a[0]] : [t.a[0], t.a[1]];
    let m = Math.abs(pi - TRUE_NET.pi);
    for (let d = 0; d < 2; d++) for (let i = 0; i < NSYM; i++) m = Math.max(m, Math.abs(a[d][i] - TRUE_NET.a[d][i]));
    return m;
  };
  return Math.min(e(false), e(true));
};

const mono: CSSProperties = { fontVariantNumeric: 'tabular-nums' };

function Grid({ title, cells, head, color }: { title: string; head: string[]; cells: { text: string; sub?: string }[][]; color?: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 11.5, color: 'var(--ink-3)', marginBottom: 3 }}>
        <RichText text={title} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '34px repeat(4, minmax(0, 1fr))', gap: 2, fontSize: 12, ...mono }}>
        <span />
        {head.map((h) => (
          <span key={h} style={{ textAlign: 'center', color: 'var(--ink-3)', fontSize: 11 }}>
            <RichText text={h} />
          </span>
        ))}
        {cells.map((row, d) => (
          <div key={d} style={{ display: 'contents' }}>
            <span style={{ color: d ? C1 : C0, fontWeight: 650, fontSize: 11.5, alignSelf: 'center' }}>{`D=${d}`}</span>
            {row.map((c, j) => (
              <span key={j} style={{ textAlign: 'center', padding: '3px 0', borderRadius: 4, background: 'var(--surface-2)', border: `1px solid ${color ?? 'var(--line)'}`, minWidth: 0 }}>
                {c.text}
                {c.sub && <span style={{ display: 'block', fontSize: 10, color: 'var(--ink-3)' }}>{c.sub}</span>}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HiddenNodeCounts({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [mode, setMode] = useState<'hidden' | 'complete'>('hidden');
  const [theta, setTheta] = useState<HiddenNet>(THETA0);
  const [ctr, setCtr] = useState<Ctr | null>(() => eStep(THETA0));
  const [hist, setHist] = useState<number[]>(() => [hiddenLogLik(THETA0, DATA.n)]);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const comp = useMemo(completeCtr, []);
  const compTheta = useMemo(() => hiddenMStep(comp.c), [comp]);

  const complete = mode === 'complete';
  const shown = complete ? comp : ctr;
  const th = complete ? compTheta : theta;
  const nmax = Math.max(...DATA.n);

  const doE = () => setCtr(eStep(theta));
  const doM = (c: Ctr | null = ctr) => {
    if (!c) return theta;
    const t = hiddenMStep(c.c);
    setTheta(t);
    setCtr(null);
    setHist((h) => [...h, hiddenLogLik(t, DATA.n)]);
    return t;
  };
  const iterate = (times: number) => {
    let t = theta;
    const h: number[] = [];
    for (let i = 0; i < times; i++) {
      t = hiddenMStep(eStep(t).c);
      h.push(hiddenLogLik(t, DATA.n));
    }
    setTheta(t);
    setHist((x) => [...x, ...h]);
    setCtr(eStep(t));
  };
  const reset = () => {
    setTheta(THETA0);
    setCtr(eStep(THETA0));
    setHist([hiddenLogLik(THETA0, DATA.n)]);
    setMode('hidden');
  };

  const fracs = shown ? shown.n0.concat(shown.n1).some((v) => Math.abs(v - Math.round(v)) > 1e-9) : false;
  const ll = complete ? hiddenLogLik(compTheta, DATA.n) : hist[hist.length - 1];
  const err = maxErr(th);
  const narrow = width < 470;

  // diagrama de la red
  const W = Math.max(width, 240);
  const nodes = {
    D: [r2(W / 2), 26] as [number, number],
    S: [0, 1, 2].map((i) => [r2(W / 2 + (i - 1) * Math.min(96, W / 4)), 92] as [number, number]),
  };

  const countCells = shown
    ? [0, 1].map((d) => [{ text: num(shown.c.nD[d], 1) }, ...[0, 1, 2].map((i) => ({ text: num(shown.c.nS[d][i], 1) }))])
    : [0, 1].map(() => [0, 1, 2, 3].map(() => ({ text: '·' })));
  const paramCells = [0, 1].map((d) => [
    { text: num(d ? th.pi : 1 - th.pi, 3), sub: num(d ? TRUE_NET.pi : 1 - TRUE_NET.pi, 2) },
    ...[0, 1, 2].map((i) => ({ text: num(th.a[d][i], 3), sub: num(TRUE_NET.a[d][i], 2) })),
  ]);

  return (
    <Widget locale={localeOverride} layout="bottom"
      onReset={reset}
      hint={en ? "Step through an E-step and M-step by hand and inspect the counts table. Then switch to “D observed”: it is the same calculation, but with integer counts." : "Recorre un paso E y un paso M a mano y mira la tabla de conteos. Luego cambia a «D observada»: es el mismo cálculo, pero con conteos enteros."}
      controls={
        <>
          <Segmented label={en ? "Data" : "Datos"} value={mode} onChange={(v) => setMode(v)} options={[{ value: 'hidden', label: (en ? "D hidden (EM)" : "D oculta (EM)") }, { value: 'complete', label: (en ? "D observed" : "D observada") }]} />
          {!complete && (
            <>
              <Button onClick={doE} disabled={!!ctr} variant="primary" title={en ? "Distribute each pattern between D = 0 and D = 1 using the posterior" : "Reparte cada patrón entre D = 0 y D = 1 con la posterior"}>
                {en?'E-step':'Paso E'}
              </Button>
              <Button onClick={() => doM()} disabled={!ctr} variant="primary" title={en ? "Normalize expected counts" : "Normaliza los conteos esperados"}>
                {en?'M-step':'Paso M'}
              </Button>
              <Button onClick={() => iterate(1)}>{en?'One complete iteration':'Una iteración completa'}</Button>
              <Button onClick={() => iterate(50)}>{en?'50 iterations':'50 iteraciones'}</Button>
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Log likelihood of observed rows" : "Log-verosimilitud de las filas observadas"} value={num(ll, 3)} emphasis />
          <Readout label={complete ? (en?'Iterations':'Iteraciones') : (en?'EM iterations':'Iteraciones de EM')} value={complete ? (en?'none: one M-step':'ninguna: un paso M') : String(hist.length - 1)} />
          <Readout label={en ? "Maximum error of the 7 parameters (up to permutation of $D$)" : "Error máximo de los 7 parámetros (salvo permutar $D$)"} value={num(err, 3)} color={ROLE.w} />
          <Readout label={en ? "Noninteger counts" : "Conteos no enteros"} value={shown ? (fracs ? (en?'yes':'sí') : 'no') : (en?'after the E-step':'tras el paso E')} color={fracs ? ROLE.v : undefined} />
          {complete && (
            <Callout tone="good">
              <RichText text={en ? "With $D$ observed, counts are integers and the maximum-likelihood estimator is obtained in one step, without iteration." : "Con $D$ observada, los conteos son enteros y el estimador de máxima verosimilitud se obtiene de una vez, sin iterar."} />
            </Callout>
          )}
          {!complete && ctr && (
            <Callout tone="info">
              <RichText text={en ? "Each pattern is split fractionally across D values. In each family, counting all states sums to the number of observed rows." : "Cada patrón se reparte en fracciones entre los valores de D. En cada familia, al contar todos los estados, la suma es el número de filas observadas."} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'grid', gap: '0.65rem' }}>
        <svg width={W} height={124} viewBox={`0 0 ${W} 124`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={en ? "Network with one hidden cause and three symptoms" : "Red con una causa oculta y tres síntomas"}>
          {nodes.S.map((p, i) => (
            <g key={i}>
              <line x1={nodes.D[0]} y1={nodes.D[1] + 20} x2={p[0]} y2={p[1] - 20} stroke="var(--ink-3)" strokeWidth={1.5} />
              <circle cx={p[0]} cy={p[1]} r={19} fill="var(--ink-2)" />
              <text x={p[0]} y={p[1] + 4} textAnchor="middle" fontSize={11.5} style={{ fill: 'var(--ink-inverse)', fontFamily: 'var(--font-sans)', fontWeight: 650 }}>{`S${i + 1}`}</text>
            </g>
          ))}
          <circle cx={nodes.D[0]} cy={nodes.D[1]} r={20} fill="var(--surface)" stroke={complete ? ROLE.u : ROLE.e1} strokeWidth={3} strokeDasharray={complete ? undefined : '5 3'} />
          <text x={nodes.D[0]} y={nodes.D[1] + 4} textAnchor="middle" fontSize={12} style={{ fill: 'var(--ink)', fontFamily: 'var(--font-sans)', fontWeight: 650 }}>D</text>
          <text x={r2(nodes.D[0] + 30)} y={nodes.D[1] + 4} fontSize={11} style={{ fill: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{complete ? (en?'observed':'observada') : (en?'hidden':'oculta')}</text>
        </svg>

        <div>
          <div style={{ display: 'grid', gridTemplateColumns: `${narrow ? 62 : 70}px 34px minmax(0, 1fr) ${narrow ? 74 : 92}px`, gap: '3px 8px', alignItems: 'center', fontSize: 12, ...mono }}>
            <span style={{ color: 'var(--ink-3)', fontSize: 11 }}>S₁ S₂ S₃</span>
            <span style={{ color: 'var(--ink-3)', fontSize: 11, textAlign: 'right' }}>{en?'rows':'filas'}</span>
            <span style={{ color: 'var(--ink-3)', fontSize: 11 }}>{en?'pattern split between D = 0 and D = 1':'reparto del patrón entre D = 0 y D = 1'}</span>
            <span style={{ color: 'var(--ink-3)', fontSize: 11, textAlign: 'right' }}>{en?'counts':'conteos'}</span>
            {Array.from({ length: 8 }, (_, x) => {
              const bits = patternBits(x);
              const n = DATA.n[x];
              const a0 = shown ? shown.n0[x] : n;
              const a1 = shown ? shown.n1[x] : 0;
              return (
                <div key={x} style={{ display: 'contents' }}>
                  <span style={{ display: 'flex', gap: 3 }}>
                    {bits.map((b, i) => (
                      <span key={i} style={{ width: 16, height: 16, borderRadius: 3, background: b ? 'var(--ink-2)' : 'var(--surface-3)', border: '1px solid var(--line-strong)' }} />
                    ))}
                  </span>
                  <span style={{ textAlign: 'right' }}>{n}</span>
                  <span style={{ height: 16, width: `${(100 * n) / nmax}%`, display: 'flex', borderRadius: 3, overflow: 'hidden', background: 'var(--surface-3)', minWidth: 3 }}>
                    {shown ? (
                      <>
                        <span style={{ width: `${(100 * a0) / n}%`, background: C0 }} />
                        <span style={{ width: `${(100 * a1) / n}%`, background: C1 }} />
                      </>
                    ) : (
                      <span style={{ width: '100%', background: 'var(--ink-3)', opacity: 0.4 }} />
                    )}
                  </span>
                  <span style={{ textAlign: 'right', fontSize: 11.5 }}>{shown ? `${num(a0, complete ? 0 : 1)} | ${num(a1, complete ? 0 : 1)}` : `${n} | ?`}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.7rem' }}>
          <Grid title={complete ? (en?'Counts $N$ (integers)':'Conteos $N$ (enteros)') : shown ? (en?'Expected counts $\\bar N$ (fractions)':'Conteos esperados $\\bar N$ (fracciones)') : (en?'Expected counts (E-step missing)':'Conteos esperados (falta el paso E)')} head={['$N(D)$', '$N(S_1,D)$', '$N(S_2,D)$', '$N(S_3,D)$']} cells={countCells} color={C1} />
          <Grid title={complete ? (en?'Maximum-likelihood estimate (truth below)':'Estimador de máxima verosimilitud (verdad debajo)') : (en?'Current parameters (truth below)':'Parámetros actuales (verdad debajo)')} head={['$\\pi_d$', '$P(S_1\\!\\mid\\! d)$', '$P(S_2\\!\\mid\\! d)$', '$P(S_3\\!\\mid\\! d)$']} cells={paramCells} />
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "part of pattern with $D = 0$" : "parte del patrón con $D = 0$"), color: C0, kind: 'area' },
          { label: (en ? "part with $D = 1$" : "parte con $D = 1$"), color: C1, kind: 'area' },
        ]}
      />
    </Widget>
  );
}
