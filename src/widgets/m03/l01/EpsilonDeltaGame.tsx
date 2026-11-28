import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Plot, PointMark, Segment, Slider, Select, Segmented, Button, Readout, Callout, RichText, Legend, LiveTex, usePlot, useNarrow, num, ROLE } from '@/widgets/kit';
import { RangeGraph, Rect, PlotText, sinInvRange, ampSinInvRange, smoothRange, sci, px, type RangeFn } from './lib';

/*
  Interactivo 1 de m03-l01: el juego ε-δ.
  Pregunta: ¿qué significa exactamente que f(x) → L cuando x → a?
  El adversario fija ε (franja horizontal alrededor de L); el lector elige δ (franja vertical alrededor de a, sin el
  propio a). Gana la ronda si toda la gráfica dentro de la franja vertical cae dentro de la caja. Con x² y x·sin(1/x)
  siempre hay respuesta; con el salto, sin(1/x) o la función de Thomae con L = f(a), hay un ε para el que ningún δ
  sirve, y el panel escribe entonces la negación de la definición con un testigo concreto.
  Los sup se calculan de forma exacta o semianalítica (no por muestreo regular, que sin(1/x) engaña).
*/

type Key = 'sq' | 'jump' | 'xsin' | 'sin1x' | 'thomae';

interface Spec {
  label: string;
  tex: string; // expresión de f(x)
  a: number;
  aTex: string;
  fa: number; // valor en a (se dibuja, pero no cuenta)
  L0: number;
  Lrange: [number, number];
  limit: number | null;
  f: (x: number) => number;
  range?: RangeFn;
  /** sup de |f(x) − L| en 0 < |x − a| < δ y un testigo x donde se alcanza (o casi) */
  dev: (L: number, d: number) => { dev: number; x: number; irr?: boolean; fx?: number };
  view: { x: [number, number]; y: [number, number] };
}

const TAU = 2 * Math.PI;
const gcd = (p: number, q: number): number => {
  p = Math.abs(p);
  q = Math.abs(q);
  while (q) [p, q] = [q, p % q];
  return p;
};

const thomae = (x: number) => {
  // solo para testigos racionales construidos aquí (p/q exactos); los demás puntos se tratan como irracionales
  for (let q = 1; q <= 2000; q++) {
    const p = Math.round(x * q);
    if (Math.abs(p / q - x) < 1e-12) return 1 / q;
  }
  return 0;
};

/** menor denominador q de un racional p/q ≠ a en (a − δ, a + δ), con el numerador correspondiente */
function minDen(a: number, d: number): { q: number; p: number } {
  for (let q = 1; q < 5_000_000; q++) {
    const lo = Math.floor(q * (a - d)) + 1;
    const hi = Math.ceil(q * (a + d)) - 1;
    for (let p = lo; p <= hi; p++) if (Math.abs(p / q - a) > 1e-15) return { q, p };
  }
  return { q: Infinity, p: 0 };
}

const SPECS: Record<Key, Spec> = {
  sq: {
    label: 'x² en a = 1',
    tex: 'x^2',
    a: 1,
    aTex: '1',
    fa: 1,
    L0: 1,
    Lrange: [0, 2],
    limit: 1,
    f: (x) => x * x,
    range: (x1, x2) => {
      const r = smoothRange((x) => x * x, x1, x2);
      return x1 < 0 && x2 > 0 ? [0, r[1]] : r;
    },
    dev: (L, d) => {
      const c = [1 - d * 0.9999, 1 + d * 0.9999];
      if (1 - d < 0) c.push(0);
      let best = { dev: -1, x: 1 };
      for (const x of c) {
        const v = Math.abs(x * x - L);
        if (v > best.dev) best = { dev: v, x };
      }
      return best;
    },
    view: { x: [-0.4, 2.4], y: [-0.4, 3.2] },
  },
  jump: {
    label: 'Salto en a = 0',
    tex: '\\begin{cases} x/2 & x < 0 \\\\ 1 + x/2 & x \\ge 0 \\end{cases}',
    a: 0,
    aTex: '0',
    fa: 1,
    L0: 0.5,
    Lrange: [-0.5, 1.5],
    limit: null,
    f: (x) => (x < 0 ? x / 2 : 1 + x / 2),
    range: (x1, x2) => (x1 < 0 && x2 > 0 ? null : x2 <= 0 ? [x1 / 2, x2 / 2] : [1 + x1 / 2, 1 + x2 / 2]),
    dev: (L, d) => {
      const c: [number, number][] = [
        [-d * 0.9999, -d / 2],
        [-d * 1e-4, 0],
        [d * 1e-4, 1],
        [d * 0.9999, 1 + d / 2],
      ];
      let best = { dev: -1, x: 0 };
      for (const [x, v] of c) if (Math.abs(v - L) > best.dev) best = { dev: Math.abs(v - L), x };
      return best;
    },
    view: { x: [-1.5, 1.5], y: [-1, 2] },
  },
  xsin: {
    label: 'x·sin(1/x) en a = 0',
    tex: 'x\\sin(1/x)',
    a: 0,
    aTex: '0',
    fa: 0,
    L0: 0,
    Lrange: [-0.5, 0.5],
    limit: 0,
    f: (x) => (x === 0 ? 0 : x * Math.sin(1 / x)),
    range: (x1, x2) => {
      if (x1 < 0 && x2 > 0) {
        const m = Math.max(-x1, x2);
        return [-m, m];
      }
      if (x2 <= 0) return ampSinInvRange((t) => t, -x2, -x1);
      return ampSinInvRange((t) => t, x1, x2);
    },
    dev: (L, d) => {
      // primer periodo en u = 1/x dentro de la banda: ahí está el mayor rizo; más cerca de 0 la amplitud es menor
      let best = { dev: Math.abs(L), x: d * 1e-6 };
      const u0 = 1 / d;
      for (let i = 0; i <= 400; i++) {
        const u = u0 * (1 + 1e-9) + (2 * TAU * i) / 400;
        const x = 1 / u;
        const v = Math.abs(x * Math.sin(u) - L);
        if (v > best.dev) best = { dev: v, x };
      }
      return best;
    },
    view: { x: [-0.6, 0.6], y: [-0.45, 0.6] },
  },
  sin1x: {
    label: 'sin(1/x) en a = 0',
    tex: '\\sin(1/x)',
    a: 0,
    aTex: '0',
    fa: 0,
    L0: 0,
    Lrange: [-1, 1],
    limit: null,
    f: (x) => (x === 0 ? 0 : Math.sin(1 / x)),
    range: (x1, x2) => (x1 < 0 && x2 > 0 ? [-1, 1] : sinInvRange(x1, x2)),
    dev: (L, d) => {
      // en toda banda hay periodos completos: el sup es 1 + |L|; el testigo es un x < δ con sin(1/x) = ∓1
      const target = L <= 0 ? Math.PI / 2 : (3 * Math.PI) / 2;
      const k = Math.max(0, Math.ceil((1 / d - target) / TAU) + 1);
      const x = 1 / (target + TAU * k);
      return { dev: 1 + Math.abs(L), x };
    },
    view: { x: [-0.6, 0.6], y: [-1.4, 1.4] },
  },
  thomae: {
    label: 'Thomae en a = 1/2',
    tex: '\\begin{cases} 1/q & x = p/q \\text{ irreducible} \\\\ 0 & x \\notin \\mathbb{Q} \\end{cases}',
    a: 0.5,
    aTex: '1/2',
    fa: 0.5,
    L0: 0.5,
    Lrange: [-0.2, 0.6],
    limit: 0,
    f: thomae,
    dev: (L, d) => {
      const { q, p } = minDen(0.5, d);
      const vq = Math.abs(1 / q - L);
      if (vq >= Math.abs(L)) return { dev: vq, x: p / q, fx: 1 / q };
      return { dev: Math.abs(L), x: 0.5 + d * (Math.SQRT2 - 1), irr: true };
    },
    view: { x: [0, 1], y: [-0.08, 0.58] },
  },
};

const EPS_SEQ = [0.5, 0.25, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002, 0.001];

/** Puntos (p/q, 1/q) de la función de Thomae visibles en el encuadre, con los que violan la caja en rojo. */
function ThomaeDots({ box }: { box: { x0: number; x1: number; lo: number; hi: number } }) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  const W = xDomain[1] - xDomain[0];
  const Q = Math.max(3, Math.min(1500, Math.floor(Math.sqrt(1400 / (0.31 * W)))));
  const out: ReactNode[] = [];
  for (let q = 1; q <= Q; q++) {
    const y = 1 / q;
    if (y < yDomain[0] || y > yDomain[1] + 0.05) continue;
    const r = Math.max(1.1, Math.min(4.2, 5.2 / Math.sqrt(q)));
    for (let p = Math.ceil(xDomain[0] * q); p <= Math.floor(xDomain[1] * q); p++) {
      if (gcd(p, q) !== 1) continue;
      const x = p / q;
      const inBand = x > box.x0 && x < box.x1 && Math.abs(x - 0.5) > 1e-12;
      const bad = inBand && (y >= box.hi || y <= box.lo);
      out.push(<circle key={`${p}/${q}`} cx={px(sx(x))} cy={px(sy(y))} r={bad ? r + 0.8 : r} fill={bad ? ROLE.v : ROLE.u} opacity={bad ? 1 : 0.85} />);
    }
  }
  return <g>{out}</g>;
}

export default function EpsilonDeltaGame({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labelsEn: Record<Key, string> = { sq: 'x² at a = 1', jump: 'Jump at a = 0', xsin: 'x·sin(1/x) at a = 0', sin1x: 'sin(1/x) at a = 0', thomae: 'Thomae at a = 1/2' };
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('sq');
  const S = SPECS[key];
  const [logEps, setLogEps] = useState(Math.log10(0.5));
  const [logDelta, setLogDelta] = useState(Math.log10(0.3));
  const [L, setL] = useState(S.L0);
  const [frame, setFrame] = useState<'box' | 'full'>('box');
  const [rounds, setRounds] = useState<{ eps: number; delta: number }[]>([]);

  const eps = 10 ** logEps;
  const delta = 10 ** logDelta;
  const a = S.a;

  const { dev, x: wx, irr, fx } = useMemo(() => S.dev(L, delta), [S, L, delta]);
  const win = dev < eps;

  // δ máximo: el sup es creciente en δ, así que basta una bisección en escala logarítmica
  const deltaStar = useMemo(() => {
    const ok = (d: number) => S.dev(L, d).dev < eps;
    if (!ok(1e-6)) return 0;
    if (ok(1)) return 1;
    let lo = Math.log10(1e-6);
    let hi = 0;
    for (let i = 0; i < 40; i++) {
      const m = 0.5 * (lo + hi);
      if (ok(10 ** m)) lo = m;
      else hi = m;
    }
    return 10 ** lo;
  }, [S, L, eps]);

  const reset = (k: Key = key) => {
    setLogEps(Math.log10(0.5));
    setLogDelta(Math.log10(0.3));
    setL(SPECS[k].L0);
    setRounds([]);
    setFrame('box');
  };

  const nextRound = () => {
    setRounds((r) => [...r, { eps, delta }]);
    const nxt = EPS_SEQ.find((e) => e < eps * 0.999) ?? eps / 2;
    setLogEps(Math.log10(Math.max(1e-3, nxt)));
  };

  const view =
    frame === 'full'
      ? S.view
      : { x: [a - 2.4 * delta, a + 2.4 * delta] as [number, number], y: [L - 2.4 * eps, L + 2.4 * eps] as [number, number] };
  const box = { x0: a - delta, x1: a + delta, lo: L - eps, hi: L + eps };
  const big = 1e6;
  const fw = irr ? 0 : fx ?? S.f(wx);

  const stmt = `\\forall x:\\ 0 < |x - ${S.aTex}| < ${sciTexShort(delta)} \\;\\Rightarrow\\; |f(x) - ${num(L, 2)}| < ${sciTexShort(eps)}`;
  const neg = `\\exists \\varepsilon > 0\\ \\forall \\delta > 0\\ \\exists x:\\ 0 < |x - ${S.aTex}| < \\delta \\,\\wedge\\, |f(x) - ${num(L, 2)}| \\ge \\varepsilon`;

  const status = (() => {
    if (win)
      return {
        tone: 'good' as const,
        text: en ? `You win this round: for $0 < |x - ${S.aTex}| < \\delta$ the largest deviation is $${sciTexShort(dev)} < \\varepsilon$.` : `Ganas la ronda: en $0 < |x - ${S.aTex}| < \\delta$ el mayor desvío es $${sciTexShort(dev)} < \\varepsilon$.`,
      };
    if (deltaStar === 0)
      return {
        tone: 'warn' as const,
        text: en ? `With $L = ${num(L, 2)}$ and this $\\varepsilon$, **no** $\\delta$ works: the negation of the definition holds (below). Witness for your $\\delta$: $x = ${sciTexShort(wx)}$${irr ? ' (irrational)' : ''}, with $|f(x) - L| = ${sciTexShort(dev)}$.` : `Con $L = ${num(L, 2)}$ y este $\\varepsilon$ **ningún** $\\delta$ funciona: se cumple la negación de la definición (debajo). Testigo para tu $\\delta$: $x = ${sciTexShort(wx)}$${irr ? ' (irracional)' : ''}, con $|f(x) - L| = ${sciTexShort(dev)}$.`,
      };
    return {
      tone: 'warn' as const,
      text: en ? `You lose: $x = ${sciTexShort(wx)}$ lies in the vertical band and $|f(x) - L| = ${sciTexShort(dev)} \\ge \\varepsilon$. Some $\\delta$ work: any below $${sciTexShort(deltaStar)}$.` : `Pierdes: $x = ${sciTexShort(wx)}$ está en la franja vertical y $|f(x) - L| = ${sciTexShort(dev)} \\ge \\varepsilon$. Hay $\\delta$ que funcionan: cualquiera por debajo de $${sciTexShort(deltaStar)}$.`,
    };
  })();

  const h = narrow ? 300 : 380;

  return (
    <Widget
      locale={locale}
      onReset={() => reset()}
      hint={en ? 'The adversary chooses $\\varepsilon$. You choose $\\delta$: the entire graph in the vertical band (except at $x = a$) must fit inside the box. Win to advance to the next round.' : 'El adversario fija $\\varepsilon$. Tú eliges $\\delta$: toda la gráfica de la franja vertical (salvo en $x = a$) debe quedar dentro de la caja. Si ganas, pasa a la ronda siguiente.'}
      controls={
        <>
          <Select
            label={en ? 'Function' : 'Función'}
            value={key}
            options={(Object.keys(SPECS) as Key[]).map((k) => ({ value: k, label: en ? labelsEn[k] : SPECS[k].label }))}
            onChange={(k) => {
              setKey(k);
              reset(k);
            }}
          />
          <Slider label={en ? '$\\varepsilon$ (chosen by the adversary)' : '$\\varepsilon$ (lo elige el adversario)'} value={logEps} min={-3} max={0} step={0.01} onChange={setLogEps} format={(v) => sci(10 ** v, 2)} color={ROLE.e1} />
          <Slider label={en ? '$\\delta$ (chosen by you)' : '$\\delta$ (lo eliges tú)'} value={logDelta} min={-5} max={0} step={0.01} onChange={setLogDelta} format={(v) => sci(10 ** v, 2)} color={ROLE.e2} />
          <Slider label={en ? 'Candidate limit $L$' : 'Candidato a límite $L$'} value={L} min={S.Lrange[0]} max={S.Lrange[1]} step={0.01} onChange={setL} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={nextRound} disabled={!win}>
              {en ? 'Next round' : 'Siguiente ronda'}
            </Button>
            <Button onClick={() => deltaStar > 0 && setLogDelta(Math.log10(deltaStar * 0.97))} disabled={deltaStar === 0}>
              {en ? 'Use maximum δ' : 'Usar el δ máximo'}
            </Button>
          </div>
          <Segmented
            label={en ? 'View' : 'Encuadre'}
            value={frame}
            onChange={setFrame}
            options={[
              { value: 'box', label: en ? 'Follow box' : 'Seguir la caja' },
              { value: 'full', label: en ? 'Fixed view' : 'Vista fija' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? '$\\sup |f(x) - L|$ in the band' : '$\\sup |f(x) - L|$ en la franja'} value={sci(dev, 3)} emphasis={!win} />
          <Readout label={en ? 'Maximum $\\delta$ for this $\\varepsilon$' : '$\\delta$ máximo para este $\\varepsilon$'} value={deltaStar === 0 ? (en ? 'none' : 'no existe') : deltaStar >= 1 ? '≥ 1' : sci(deltaStar, 3)} />
          {deltaStar > 0 && deltaStar < 1 && <Readout label="$\delta_{\max} / \varepsilon$" value={num(deltaStar / eps, 3)} />}
          <Readout label={en ? 'Rounds won' : 'Rondas ganadas'} value={rounds.length ? String(rounds.length) : (en ? 'none' : 'ninguna')} />
          {rounds.length > 0 && <Readout label={en ? 'Smallest $\\varepsilon$ beaten' : '$\\varepsilon$ más exigente superado'} value={sci(Math.min(...rounds.map((r) => r.eps)), 2)} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.35rem', overflowX: 'auto', overflowY: 'hidden' }}>
        <LiveTex tex={`f(x) = ${S.tex}`} />
      </div>
      <Plot x={view.x} y={view.y} equal={false} height={h} grid margin={{ left: view.x[0] >= 0 || view.x[1] <= 0 ? 32 : 8 }} ariaLabel={en ? 'Graph of f with the ε band around L and δ band around a' : 'Gráfica de f con la franja ε alrededor de L y la franja δ alrededor de a'}>
        {/* franjas */}
        <Rect x0={-big} x1={big} y0={box.lo} y1={box.hi} fill={ROLE.e1} fillOpacity={0.1} />
        <Rect x0={box.x0} x1={box.x1} y0={-big} y1={big} fill={ROLE.e2} fillOpacity={0.1} />
        <Segment from={[-big, box.lo]} to={[big, box.lo]} color={ROLE.e1} width={1} dashed opacity={0.8} />
        <Segment from={[-big, box.hi]} to={[big, box.hi]} color={ROLE.e1} width={1} dashed opacity={0.8} />
        <Segment from={[box.x0, -big]} to={[box.x0, big]} color={ROLE.e2} width={1} dashed opacity={0.8} />
        <Segment from={[box.x1, -big]} to={[box.x1, big]} color={ROLE.e2} width={1} dashed opacity={0.8} />
        <Segment from={[-big, L]} to={[big, L]} color={ROLE.e1} width={1.25} opacity={0.6} />
        {/* gráfica */}
        {key === 'thomae' ? (
          <>
            <Segment from={[-big, 0]} to={[big, 0]} color="var(--ink-3)" width={1.5} dashed opacity={0.7} />
            {Math.abs(L) >= eps && <Segment from={[box.x0, 0]} to={[box.x1, 0]} color={ROLE.v} width={3.5} />}
            <ThomaeDots box={box} />
          </>
        ) : (
          <RangeGraph range={S.range!} color={ROLE.u} width={2.25} highlight={{ ...box, color: ROLE.v }} />
        )}
        {/* caja */}
        <Rect x0={box.x0} x1={box.x1} y0={box.lo} y1={box.hi} stroke={win ? 'var(--status-good)' : ROLE.v} width={2.25} />
        {/* el punto a no cuenta */}
        <Segment from={[a, -big]} to={[a, big]} color="var(--ink-3)" width={1} dashed opacity={0.6} />
        {key === 'jump' && <PointMark at={[0, 0]} color={ROLE.u} r={4.5} hollow />}
        <PointMark at={[a, S.fa]} color={ROLE.u} r={4.5} />
        {!win && <PointMark at={[wx, irr ? 0 : fw]} color={ROLE.v} r={6} />}
        {!win && (
          <PlotText at={[wx, irr ? 0 : fw]} offset={[0, -16]} style={{ fill: ROLE.v }}>
            {en ? 'witness' : 'testigo'}
          </PlotText>
        )}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'band $|y - L| < \\varepsilon$' : 'franja $|y - L| < \\varepsilon$', color: ROLE.e1, kind: 'area' },
            { label: en ? 'band $0 < |x - a| < \\delta$' : 'franja $0 < |x - a| < \\delta$', color: ROLE.e2, kind: 'area' },
            { label: en ? 'points outside the box' : 'puntos que se salen de la caja', color: ROLE.v, kind: 'line' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.35rem', overflowX: 'auto', overflowY: 'hidden', textAlign: 'center' }}>
        <LiveTex tex={`${stmt}\\quad ${win ? '\\checkmark' : '\\times'}`} />
        {deltaStar === 0 && <LiveTex tex={neg} caption={en ? `The negation of the definition, which holds here with $\\varepsilon = ${sciTexShort(eps)}$.` : `La negación de la definición, que aquí se cumple con $\\varepsilon = ${sciTexShort(eps)}$.`} />}
      </div>
    </Widget>
  );
}

/** Número compacto para LaTeX: 3 cifras significativas, científica si hace falta. */
function sciTexShort(x: number): string {
  if (!Number.isFinite(x)) return '\\infty';
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -3 && e <= 2) return x.toFixed(Math.max(0, 2 - e));
  return `${(x / 10 ** e).toFixed(2)} \\cdot 10^{${e}}`;
}
