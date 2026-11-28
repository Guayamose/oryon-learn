import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { Widget, Plot, Segment, Draggable, Toggle, Player, useStepper, Readout, Callout, Legend, RichText, clamp, type Vec2 } from '@/widgets/kit';
import { PlotRect, PlotText, PlotDot, AxisTicks, panelTitle, num, rng, range, useNarrow } from './lib';

/*
  Interactivo 3 de m04-l16: mapa de implicaciones.
  Cuatro modos (casi seguro, probabilidad, L^p, distribución). Cada flecha es un botón: las verdaderas muestran un esbozo de la prueba; las
  que no se cumplen, un contraejemplo animado (máquina de escribir, pico n·1{U<1/n}, signo alternante) y, con el interruptor de la
  hipótesis adicional (integrabilidad uniforme, dominación, límite constante, subsucesión, rapidez sumable), la flecha pasa a cumplirse.
*/

type NodeId = 'as' | 'P' | 'Lp' | 'd';
type Cond = 'ui' | 'dom' | 'cte' | 'sub' | 'sum';
type Counter = 'typewriter' | 'spike' | 'alt';

interface EdgeDef {
  id: string;
  from: NodeId;
  to: NodeId;
  holds: boolean;
  conds?: Cond[];
  counter?: Counter;
  statement: string;
  why: string; // esbozo de la prueba (si holds) o descripción del contraejemplo
  condWhy?: Partial<Record<Cond, string>>;
}

const EDGES: EdgeDef[] = [
  {
    id: 'as-P',
    from: 'as',
    to: 'P',
    holds: true,
    statement: '$X_n \\to X$ casi seguro $\\;\\Rightarrow\\;$ $X_n \\to X$ en probabilidad',
    why: 'Si $X_n \\to X$ casi seguro, entonces $\\Pr(\\sup_{k \\ge n}|X_k - X| > \\varepsilon) \\to 0$ (continuidad de $\\Pr$ desde arriba, porque los sucesos decrecen a $\\{|X_k - X| > \\varepsilon \\text{ i.o.}\\}$, de probabilidad $0$). Y $\\Pr(|X_n - X| > \\varepsilon)$ es menor o igual que eso.',
  },
  {
    id: 'Lp-P',
    from: 'Lp',
    to: 'P',
    holds: true,
    statement: '$X_n \\to X$ en $L^p$ $\\;\\Rightarrow\\;$ $X_n \\to X$ en probabilidad',
    why: 'Desigualdad de Markov: $\\Pr(|X_n - X| > \\varepsilon) \\le \\E|X_n - X|^p / \\varepsilon^p \\to 0$.',
  },
  {
    id: 'P-d',
    from: 'P',
    to: 'd',
    holds: true,
    statement: '$X_n \\to X$ en probabilidad $\\;\\Rightarrow\\;$ $X_n \\to X$ en distribución',
    why: 'Sea $x$ un punto de continuidad de $F$. Para $\\varepsilon > 0$: $F_n(x) \\le F(x + \\varepsilon) + \\Pr(|X_n - X| > \\varepsilon)$ y $F_n(x) \\ge F(x - \\varepsilon) - \\Pr(|X_n - X| > \\varepsilon)$. Se hace $n \\to \\infty$ y luego $\\varepsilon \\to 0$.',
  },
  {
    id: 'P-as',
    from: 'P',
    to: 'as',
    holds: false,
    conds: ['sub', 'sum'],
    counter: 'typewriter',
    statement: '$X_n \\to X$ en probabilidad $\\;\\not\\Rightarrow\\;$ casi seguro',
    why: 'Máquina de escribir: $X_n = \\ind_{I_n}(U)$ con $I_n$ el intervalo diádico $[j/2^k, (j+1)/2^k)$, $n = 2^k + j$. Como $\\Pr(X_n = 1) = 2^{-k} \\to 0$, converge a $0$ en probabilidad (y en $L^p$). Pero cada $\\omega$ cae en un intervalo de cada nivel $k$: $X_n(\\omega) = 1$ para infinitos $n$, y la sucesión no converge para ningún $\\omega$.',
    condWhy: {
      sub: 'Toda sucesión que converge en probabilidad tiene una subsucesión que converge casi seguro: se elige $n_k$ con $\\Pr(|X_{n_k} - X| > 2^{-k}) < 2^{-k}$ y Borel-Cantelli I da $X_{n_k} \\to X$ c.s.',
      sum: 'Si $\\sum_n \\Pr(|X_n - X| > \\varepsilon) < \\infty$ para todo $\\varepsilon > 0$ (convergencia completa), Borel-Cantelli I da que $|X_n - X| > \\varepsilon$ solo ocurre finitas veces: convergencia casi segura.',
    },
  },
  {
    id: 'Lp-as',
    from: 'Lp',
    to: 'as',
    holds: false,
    conds: ['sub', 'sum'],
    counter: 'typewriter',
    statement: '$X_n \\to X$ en $L^p$ $\\;\\not\\Rightarrow\\;$ casi seguro',
    why: 'La misma máquina de escribir: $\\E|X_n|^p = \\Pr(X_n = 1) = 2^{-k} \\to 0$ para todo $p$, pero la sucesión no converge en ningún punto $\\omega$.',
    condWhy: {
      sub: 'Como $L^p$ implica en probabilidad, una subsucesión converge casi seguro. Con $L^p$ se puede elegir explícitamente: $n_k$ con $\\E|X_{n_k} - X|^p < 2^{-k}$.',
      sum: 'Con $\\sum_n \\Pr(|X_n - X| > \\varepsilon) < \\infty$, Borel-Cantelli I concluye. En términos de momentos basta $\\sum_n \\E|X_n - X|^p < \\infty$, porque Markov da $\\sum_n \\Pr(|X_n - X| > \\varepsilon) \\le \\varepsilon^{-p}\\sum_n \\E|X_n - X|^p$.',
    },
  },
  {
    id: 'P-Lp',
    from: 'P',
    to: 'Lp',
    holds: false,
    conds: ['ui', 'dom'],
    counter: 'spike',
    statement: '$X_n \\to X$ en probabilidad $\\;\\not\\Rightarrow\\;$ en $L^p$',
    why: 'Pico que escapa: $X_n = n\\,\\ind\\{U < 1/n\\}$. $\\Pr(X_n \\neq 0) = 1/n \\to 0$, así que $X_n \\to 0$ en probabilidad, pero $\\E X_n = n \\cdot \\tfrac1n = 1$ para todo $n$: toda la masa de la esperanza escapa a un conjunto de probabilidad que se desvanece.',
    condWhy: {
      ui: 'Vitali: si $X_n \\to X$ en probabilidad y $\\{|X_n|^p\\}$ es uniformemente integrable, entonces $X_n \\to X$ en $L^p$. La integrabilidad uniforme prohíbe justo que la masa escape (aquí $\\E[X_n \\ind\\{X_n > K\\}] = 1$ para $n > K$).',
      dom: 'Si $|X_n| \\le Y \\in L^p$, la familia $\\{|X_n|^p\\}$ está dominada por $Y^p$ y es uniformemente integrable: Vitali concluye (es la convergencia dominada en probabilidad).',
    },
  },
  {
    id: 'as-Lp',
    from: 'as',
    to: 'Lp',
    holds: false,
    conds: ['ui', 'dom'],
    counter: 'spike',
    statement: '$X_n \\to X$ casi seguro $\\;\\not\\Rightarrow\\;$ en $L^p$',
    why: 'El mismo pico $X_n = n\\,\\ind\\{U < 1/n\\}$ (un solo $U$): para cada $\\omega$ con $U(\\omega) > 0$, $X_n(\\omega) = 0$ a partir de $n > 1/U(\\omega)$, luego converge a $0$ casi seguro. Pero $\\E X_n = 1$.',
    condWhy: {
      ui: 'Casi seguro implica en probabilidad, y con $\\{|X_n|^p\\}$ uniformemente integrable Vitali da la convergencia en $L^p$.',
      dom:'Convergencia dominada: si $|X_n| \\le Y$ con $Y \\in L^p$ y $X_n \\to X$ casi seguro, entonces $|X_n - X|^p \\le (2Y)^p$ es integrable y tiende a $0$ puntualmente, luego $\\E|X_n - X|^p \\to 0$.',
    },
  },
  {
    id: 'd-P',
    from: 'd',
    to: 'P',
    holds: false,
    conds: ['cte'],
    counter: 'alt',
    statement: '$X_n \\to X$ en distribución $\\;\\not\\Rightarrow\\;$ en probabilidad',
    why: 'Sea $Z \\sim \\Normal(0, 1)$ y $X_n = (-1)^n Z$. Todas las $X_n$ tienen la ley $\\Normal(0, 1)$, así que $X_n \\to Z$ en distribución. Pero para $n$ impar $|X_n - Z| = 2|Z|$: no hay convergencia en probabilidad a $Z$ (ni a nada). La convergencia en distribución solo compara leyes, no variables.',
    condWhy: { cte: 'Si el límite es una constante $c$: $\\Pr(|X_n - c| > \\varepsilon) \\le 1 - F_n(c + \\varepsilon/2) + F_n(c - \\varepsilon/2) \\to 1 - 1 + 0 = 0$, porque $F$ es el escalón en $c$ y $c \\pm \\varepsilon/2$ son puntos de continuidad.' },
  },
];

const EN_EDGE_TEXT: Record<string, Pick<EdgeDef, 'statement' | 'why' | 'condWhy'>> = {
  'as-P': {
    statement: String.raw`$X_n \to X$ almost surely $\;\Rightarrow\;$ $X_n \to X$ in probability`,
    why: String.raw`If $X_n \to X$ almost surely, then $\Pr(\sup_{k \ge n}|X_k - X| > \varepsilon) \to 0$ (continuity of $\Pr$ from above: the events decrease to $\{|X_k - X| > \varepsilon \text{ i.o.}\}$, which has probability $0$). The probability $\Pr(|X_n - X| > \varepsilon)$ is bounded by this quantity.`,
  },
  'Lp-P': {
    statement: String.raw`$X_n \to X$ in $L^p$ $\;\Rightarrow\;$ $X_n \to X$ in probability`,
    why: String.raw`Markov's inequality: $\Pr(|X_n - X| > \varepsilon) \le \E|X_n - X|^p / \varepsilon^p \to 0$.`,
  },
  'P-d': {
    statement: String.raw`$X_n \to X$ in probability $\;\Rightarrow\;$ $X_n \to X$ in distribution`,
    why: String.raw`Let $x$ be a continuity point of $F$. For $\varepsilon > 0$: $F_n(x) \le F(x + \varepsilon) + \Pr(|X_n - X| > \varepsilon)$ and $F_n(x) \ge F(x - \varepsilon) - \Pr(|X_n - X| > \varepsilon)$. Let $n \to \infty$ and then $\varepsilon \to 0$.`,
  },
  'P-as': {
    statement: String.raw`$X_n \to X$ in probability $\;\not\Rightarrow\;$ almost surely`,
    why: String.raw`Typewriter: $X_n = \ind_{I_n}(U)$ with $I_n$ the dyadic interval $[j/2^k, (j+1)/2^k)$, $n = 2^k + j$. Since $\Pr(X_n = 1) = 2^{-k} \to 0$, it converges to $0$ in probability (and in $L^p$). But each $\omega$ lies in an interval at every level $k$: $X_n(\omega) = 1$ for infinitely many $n$, so the sequence converges for no $\omega$.`,
    condWhy: {
      sub: String.raw`Every sequence converging in probability has an almost surely convergent subsequence: choose $n_k$ with $\Pr(|X_{n_k} - X| > 2^{-k}) < 2^{-k}$ and Borel–Cantelli I gives $X_{n_k} \to X$ almost surely.`,
      sum: String.raw`If $\sum_n \Pr(|X_n - X| > \varepsilon) < \infty$ for every $\varepsilon > 0$ (complete convergence), Borel–Cantelli I says $|X_n - X| > \varepsilon$ occurs only finitely often: almost sure convergence.`,
    },
  },
  'Lp-as': {
    statement: String.raw`$X_n \to X$ in $L^p$ $\;\not\Rightarrow\;$ almost surely`,
    why: String.raw`The same typewriter: $\E|X_n|^p = \Pr(X_n = 1) = 2^{-k} \to 0$ for every $p$, but the sequence converges at no point $\omega$.`,
    condWhy: {
      sub: String.raw`Since $L^p$ implies convergence in probability, a subsequence converges almost surely. In $L^p$ one can choose it explicitly: $n_k$ with $\E|X_{n_k} - X|^p < 2^{-k}$.`,
      sum: String.raw`If $\sum_n \Pr(|X_n - X| > \varepsilon) < \infty$, apply Borel–Cantelli I. In terms of moments $\sum_n \E|X_n - X|^p < \infty$ suffices, since Markov gives $\sum_n \Pr(|X_n - X| > \varepsilon) \le \varepsilon^{-p}\sum_n \E|X_n - X|^p$.`,
    },
  },
  'P-Lp': {
    statement: String.raw`$X_n \to X$ in probability $\;\not\Rightarrow\;$ in $L^p$`,
    why: String.raw`Escaping spike: $X_n = n\,\ind\{U < 1/n\}$. Since $\Pr(X_n \neq 0) = 1/n \to 0$, $X_n \to 0$ in probability, but $\E X_n = n \cdot \tfrac1n = 1$ for every $n$: all expectation mass escapes to a vanishing-probability set.`,
    condWhy: {
      ui: String.raw`Vitali: if $X_n \to X$ in probability and $\{|X_n|^p\}$ is uniformly integrable, then $X_n \to X$ in $L^p$. Uniform integrability prevents precisely this escape of mass (here $\E[X_n \ind\{X_n > K\}] = 1$ for $n > K$).`,
      dom: String.raw`If $|X_n| \le Y \in L^p$, the family $\{|X_n|^p\}$ is dominated by $Y^p$ and uniformly integrable, so Vitali applies (dominated convergence in probability).`,
    },
  },
  'as-Lp': {
    statement: String.raw`$X_n \to X$ almost surely $\;\not\Rightarrow\;$ in $L^p$`,
    why: String.raw`The same spike $X_n = n\,\ind\{U < 1/n\}$ (one $U$): for each $\omega$ with $U(\omega) > 0$, $X_n(\omega) = 0$ for $n > 1/U(\omega)$, hence convergence to $0$ almost surely. But $\E X_n = 1$.`,
    condWhy: {
      ui: String.raw`Almost sure convergence implies convergence in probability, and uniform integrability of $\{|X_n|^p\}$ gives $L^p$ convergence by Vitali.`,
      dom: String.raw`Dominated convergence: if $|X_n| \le Y$ with $Y \in L^p$ and $X_n \to X$ almost surely, then $|X_n - X|^p \le (2Y)^p$ is integrable and tends to $0$ pointwise, hence $\E|X_n - X|^p \to 0$.`,
    },
  },
  'd-P': {
    statement: String.raw`$X_n \to X$ in distribution $\;\not\Rightarrow\;$ in probability`,
    why: String.raw`Let $Z \sim \Normal(0, 1)$ and $X_n = (-1)^n Z$. All $X_n$ have law $\Normal(0, 1)$, so $X_n \to Z$ in distribution. But for odd $n$, $|X_n - Z| = 2|Z|$: there is no convergence in probability to $Z$ (or anything else). Distributional convergence compares laws, not variables.`,
    condWhy: { cte: String.raw`If the limit is a constant $c$: $\Pr(|X_n - c| > \varepsilon) \le 1 - F_n(c + \varepsilon/2) + F_n(c - \varepsilon/2) \to 1 - 1 + 0 = 0$, because $F$ is the step function at $c$ and $c \pm \varepsilon/2$ are continuity points.` },
  },
};
const EN_COND_LABEL: Record<Cond, string> = {
  ui: String.raw`$\{|X_n|^p\}$ uniformly integrable`,
  dom: String.raw`domination: $|X_n| \le Y \in L^p$`,
  cte: 'the limit is a constant', sub: 'pass to a subsequence',
  sum: String.raw`summable rate: $\sum_n \Pr(|X_n - X| > \varepsilon) < \infty$`,
};
const EN_NODE_LABEL: Record<NodeId, string> = { as: 'almost surely', P: 'in probability', Lp: 'in L', d: 'in distribution' };

const COND_LABEL: Record<Cond, string> = {
  ui: '$\\{|X_n|^p\\}$ uniformemente integrable',
  dom: 'dominación: $|X_n| \\le Y \\in L^p$',
  cte: 'el límite es una constante',
  sub: 'pasar a una subsucesión',
  sum: 'rapidez sumable: $\\sum_n \\Pr(|X_n - X| > \\varepsilon) < \\infty$',
};

const NODE_LABEL: Record<NodeId, string> = { as: 'casi seguro', P: 'en probabilidad', Lp: 'en L', d: 'en distribución' };

const COL_OK = 'var(--viz-6)';
const COL_NO = 'var(--viz-8)';

interface Layout {
  W: number;
  H: number;
  bw: number;
  bh: number;
  pos: Record<NodeId, Vec2>;
}
const WIDE: Layout = { W: 620, H: 290, bw: 150, bh: 46, pos: { as: [105, 60], Lp: [105, 232], P: [315, 146], d: [525, 146] } };
const NARROW: Layout = { W: 340, H: 400, bw: 118, bh: 44, pos: { as: [78, 50], Lp: [262, 50], P: [170, 180], d: [170, 340] } };

function geometry(e: EdgeDef, L: Layout) {
  const A = L.pos[e.from];
  const B = L.pos[e.to];
  const dx = B[0] - A[0];
  const dy = B[1] - A[1];
  const len = Math.hypot(dx, dy);
  const u: Vec2 = [dx / len, dy / len];
  const nrm: Vec2 = [-u[1], u[0]];
  const off = 13;
  const gap = 6;
  const hx = L.bw / 2 + gap;
  const hy = L.bh / 2 + gap;
  // desde el punto desplazado (relativo al centro del nodo), distancia a lo largo de d hasta salir del rectángulo
  const exitT = (rel: Vec2, d: Vec2) => {
    const tx = d[0] > 1e-9 ? (hx - rel[0]) / d[0] : d[0] < -1e-9 ? (-hx - rel[0]) / d[0] : Infinity;
    const ty = d[1] > 1e-9 ? (hy - rel[1]) / d[1] : d[1] < -1e-9 ? (-hy - rel[1]) / d[1] : Infinity;
    return Math.max(0, Math.min(tx, ty));
  };
  const rel: Vec2 = [nrm[0] * off, nrm[1] * off];
  const ts = exitT(rel, u);
  const te = exitT(rel, [-u[0], -u[1]]);
  const s: Vec2 = [A[0] + rel[0] + u[0] * ts, A[1] + rel[1] + u[1] * ts];
  const f: Vec2 = [B[0] + rel[0] - u[0] * te, B[1] + rel[1] - u[1] * te];
  const mid: Vec2 = [(s[0] + f[0]) / 2, (s[1] + f[1]) / 2];
  return { s, f, mid, u, nrm };
}
const r2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Contraejemplos animados                                             */
/* ------------------------------------------------------------------ */

const N_SEQ = 63;

function level(k: number) {
  const l = Math.floor(Math.log2(k));
  const w = 2 ** l;
  return { l, lo: (k - w) / w, hi: (k - w + 1) / w, j: k - w };
}

function Typewriter({ n, omega, setOmega, narrow }: { n: number; omega: number; setOmega: (w: number) => void; narrow: boolean }) {
  const en = useWidgetLocale() === 'en';
  const cur = level(n);
  let ones = 0;
  for (let k = 1; k <= n; k++) {
    const q = level(k);
    if (omega >= q.lo && omega < q.hi) ones++;
  }
  return (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={en ? "Typewriter: interval $I_n$ on $\\Omega = [0, 1)$. Drag $\\omega$." : "Máquina de escribir: intervalo $I_n$ sobre $\\Omega = [0, 1)$. Arrastra $\\omega$."} />
      </div>
      <Plot x={[-0.03, 1.03]} y={[0, 1]} equal={false} height={narrow ? 88 : 96} grid={false} axes={false} margin={{ left: 12, right: 12, bottom: 18, top: 12 }} ariaLabel={en ? "Current dyadic interval" : "Intervalo diádico actual"}>
        <AxisTicks xs={[[0, '0'], [1, '1']]} xAt={0} />
        <Segment from={[0, 0.18]} to={[1, 0.18]} color="var(--ink-3)" width={2} />
        {range(2 ** cur.l).map((j) => (
          <PlotRect key={j} x0={j / 2 ** cur.l} x1={(j + 1) / 2 ** cur.l} y0={0.34} y1={0.72} fill="var(--viz-2)" opacity={j === cur.j ? 0.9 : 0.12} stroke="var(--viz-surface)" strokeWidth={1} />
        ))}
        <Segment from={[omega, 0.18]} to={[omega, 0.8]} color="var(--viz-1)" width={1.4} dashed />
        <Draggable value={[omega, 0.18]} onChange={(p) => setOmega(clamp(p[0], 0.004, 0.996))} constrain={(p) => [clamp(p[0], 0.004, 0.996), 0.18]} color="var(--viz-1)" r={6} name="punto omega" />
        <PlotText at={[0.5, 0.88]} style={{ fontSize: 11, fontWeight: 600 }}>{`n = ${n}  (nivel k = ${cur.l}, j = ${cur.j})`}</PlotText>
      </Plot>
      <div style={panelTitle}>
        <RichText text={`$X_k(\\omega)$ ${en ? "for" : "para"} $k \\le n$: ${en ? "equals $1$ on" : "vale $1$ en"} **${ones}** ${en ? "occasions and does not stop" : "ocasiones y no se detiene"}`} />
      </div>
      <Plot x={[0.4, N_SEQ + 0.6]} y={[-0.1, 1.15]} equal={false} height={50} grid={false} axes={false} margin={{ left: 12, right: 12, bottom: 18, top: 2 }} ariaLabel={en ? "Sequence values at omega" : "Valores de la sucesión en el punto omega"}>
        <AxisTicks xs={[[1, '1'], [16, '16'], [32, '32'], [48, '48'], [63, '63']]} xAt={-0.1} />
        {range(N_SEQ).map((i) => {
          const k = i + 1;
          const q = level(k);
          const hit = omega >= q.lo && omega < q.hi;
          return k <= n ? <PlotRect key={k} x0={k - 0.42} x1={k + 0.42} y0={0} y1={hit ? 1 : 0.14} fill={hit ? 'var(--viz-2)' : 'var(--ink-3)'} opacity={hit ? 0.95 : 0.35} /> : null;
        })}
      </Plot>
    </div>
  );
}

function Spike({ n, omega, setOmega, narrow }: { n: number; omega: number; setOmega: (w: number) => void; narrow: boolean }) {
  const en = useWidgetLocale() === 'en';
  const ymax = n + 1;
  const top = Math.min(N_SEQ, Math.max(10, 1 / omega)) * 1.08;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={en ? `Escaping spike: $X_n = n$ on $[0, 1/n)$ and $0$ outside; area $= \\E X_n = 1$. Drag $\\omega$.` : `Pico que escapa: $X_n = n$ sobre $[0, 1/n)$ y $0$ fuera; área $= \\E X_n = 1$. Arrastra $\\omega$.`} />
      </div>
      <Plot x={[-0.02, 1.02]} y={[-ymax * 0.08, ymax * 1.08]} equal={false} height={narrow ? 92 : 108} grid={false} axes={false} margin={{ left: 12, right: 12, bottom: 18, top: 4 }} ariaLabel={en ? "Rectangle of height n and width 1/n" : "Rectángulo de alto n y ancho 1/n"}>
        <AxisTicks xs={[[0, '0'], [1, '1']]} xAt={-ymax * 0.08} />
        <Segment from={[0, 0]} to={[1, 0]} color="var(--ink-3)" width={2} />
        {[5, 4, 3, 2, 1].map((d) => (n - d >= 1 ? <PlotRect key={d} x0={0} x1={1 / (n - d)} y0={0} y1={n - d} fill="var(--viz-2)" opacity={0.06} /> : null))}
        <PlotRect x0={0} x1={1 / n} y0={0} y1={n} fill="var(--viz-2)" opacity={0.85} />
        <Segment from={[omega, 0]} to={[omega, ymax]} color="var(--viz-1)" width={1.4} dashed />
        <Draggable value={[omega, 0]} onChange={(p) => setOmega(clamp(p[0], 0.004, 0.996))} constrain={(p) => [clamp(p[0], 0.004, 0.996), 0]} color="var(--viz-1)" r={6} name="punto omega" />
        <PlotText at={[0.98, ymax * 0.9]} anchor="end" style={{ fontSize: 11 }}>{`n = ${n}, ancho 1/${n}`}</PlotText>
      </Plot>
      <div style={panelTitle}>
        <RichText text={en ? `$X_k(\\omega)$ for $k \\le n$: ${omega * n >= 1 ? 'is zero for $k > 1/\\omega$' : 'still inside the spikes'}; the path ends at $0$` : `$X_k(\\omega)$ para $k \\le n$: ${omega * n >= 1 ? 'es nula desde $k > 1/\\omega$' : 'aún dentro de los picos'}; la trayectoria acaba en $0$`} />
      </div>
      <Plot x={[0.4, N_SEQ + 0.6]} y={[-top * 0.06, top]} equal={false} height={64} grid={false} axes={false} margin={{ left: 12, right: 12, bottom: 18, top: 2 }} ariaLabel={en ? "Sequence values at omega" : "Valores de la sucesión en el punto omega"}>
        <AxisTicks xs={[[1, '1'], [16, '16'], [32, '32'], [48, '48'], [63, '63']]} xAt={-top * 0.06} />
        {range(N_SEQ).map((i) => {
          const k = i + 1;
          return k <= n ? <PlotRect key={k} x0={k - 0.42} x1={k + 0.42} y0={0} y1={omega < 1 / k ? k : top * 0.02} fill={omega < 1 / k ? 'var(--viz-2)' : 'var(--ink-3)'} opacity={omega < 1 / k ? 0.95 : 0.4} /> : null;
        })}
      </Plot>
    </div>
  );
}

function Alternating({ n, narrow }: { n: number; narrow: boolean }) {
  const en = useWidgetLocale() === 'en';
  const Z = useMemo(() => {
    const r = rng(31);
    return range(110).map(() => r.normal());
  }, []);
  const sign = n % 2 === 0 ? 1 : -1;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={panelTitle}>
        <RichText text={en ? "Each point is one realization: horizontal coordinate $Z$, vertical coordinate $X_n = (-1)^n Z$" : "Cada punto es una realización: abscisa $Z$, ordenada $X_n = (-1)^n Z$"} />
      </div>
      <Plot x={[-3, 3]} y={[-3, 3]} height={narrow ? 190 : 220} grid={false} axes={false} margin={{ left: 12, right: 12, bottom: 18, top: 4 }} ariaLabel={en ? "Scatter of Z versus X_n" : "Dispersión de Z frente a X_n"}>
        <AxisTicks xs={[[-2, '−2'], [0, '0'], [2, '2']]} ys={[[-2, '−2'], [2, '2']]} xAt={-3} yAt={-3} />
        <Segment from={[-3, 0]} to={[3, 0]} color="var(--viz-grid)" width={1} />
        <Segment from={[0, -3]} to={[0, 3]} color="var(--viz-grid)" width={1} />
        <Segment from={[-3, -3]} to={[3, 3]} color="var(--viz-1)" width={sign > 0 ? 1.6 : 1} dashed={sign < 0} opacity={sign > 0 ? 0.8 : 0.35} />
        <Segment from={[-3, 3]} to={[3, -3]} color="var(--viz-2)" width={sign < 0 ? 1.6 : 1} dashed={sign > 0} opacity={sign < 0 ? 0.8 : 0.35} />
        {Z.map((z, i) => (
          <PlotDot key={i} at={[z, sign * z]} r={3} fill={sign > 0 ? 'var(--viz-1)' : 'var(--viz-2)'} opacity={0.8} />
        ))}
        <PlotText at={[-2.95, -2.7]} anchor="start" style={{ fontSize: 11 }}>{`n = ${n} (${sign > 0 ? 'par' : 'impar'}): X_n = ${sign > 0 ? '' : '−'}Z`}</PlotText>
      </Plot>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Widget                                                              */
/* ------------------------------------------------------------------ */

export default function ImplicationsMap({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const L = narrow ? NARROW : WIDE;
  const [sel, setSel] = useState('P-as');
  const [conds, setConds] = useState<Record<Cond, boolean>>({ ui: false, dom: false, cte: false, sub: false, sum: false });
  const [omega, setOmega] = useState(0.13);
  const stepper = useStepper(N_SEQ, { interval: 380, startAtEnd: true });
  const n = stepper.step + 1;

  const rawEdge = EDGES.find((e) => e.id === sel)!;
  const edge = en ? { ...rawEdge, ...EN_EDGE_TEXT[rawEdge.id] } : rawEdge;
  const condLabels = en ? EN_COND_LABEL : COND_LABEL;
  const activeConds = (e: EdgeDef) => (e.conds ?? []).filter((c) => conds[c]);
  const edgeState = (e: EdgeDef): 'true' | 'cond' | 'false' => (e.holds ? 'true' : activeConds(e).length ? 'cond' : 'false');
  const state = edgeState(edge);
  const act = activeConds(edge);

  const reset = () => {
    setSel('P-as');
    setConds({ ui: false, dom: false, cte: false, sub: false, sum: false });
    setOmega(0.13);
    stepper.setPlaying(false);
    stepper.setStep(N_SEQ - 1);
  };
  const pickOmega = (key: Counter, w: number) => setOmega(key === 'spike' ? Math.min(w, 0.5) : w);
  const counterOmega = edge.counter === 'spike' ? Math.min(omega, 0.5) : omega;

  const lineProps = (st: 'true' | 'cond' | 'false', selected: boolean) => ({
    stroke: st === 'false' ? COL_NO : COL_OK,
    strokeWidth: selected ? 3.4 : 2,
    strokeDasharray: st === 'true' ? undefined : st === 'cond' ? '7 4' : '2 4',
    opacity: selected ? 1 : st === 'false' ? 0.7 : 0.9,
  });

  const onKey = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSel(id);
    }
  };

  const counterReadouts =
    edge.counter === 'typewriter' ? (
      <>
        <Readout label={`$\\Pr(X_n = 1) = \\E|X_n|^p$ ${en ? "at" : "en"} $n = ${n}$`} value={`1/${2 ** level(n).l} = ${num(2 ** -level(n).l, 4)}`} />
      </>
    ) : edge.counter === 'spike' ? (
      <>
        <Readout label={`$\\Pr(X_n \\ne 0)$ ${en ? "at" : "en"} $n = ${n}$`} value={num(1 / n, 4)} />
        <Readout label="$\E X_n$" value="1" emphasis color="var(--viz-2)" />
      </>
    ) : edge.counter === 'alt' ? (
      <>
        <Readout label={en ? "law of $X_n$" : "ley de $X_n$"} value={en ? "Normal(0, 1), always" : "Normal(0, 1), siempre"} />
        <Readout label={`$|X_n - Z|$ ${en ? "at" : "en"} $n = ${n}$`} value={n % 2 === 0 ? '0' : '2|Z|'} color={n % 2 === 0 ? 'var(--viz-1)' : 'var(--viz-2)'} />
      </>
    ) : null;

  const nodeEls = (Object.keys(L.pos) as NodeId[]).map((id) => {
    const [cx, cy] = L.pos[id];
    return (
      <g key={id}>
        <rect x={r2(cx - L.bw / 2)} y={r2(cy - L.bh / 2)} width={L.bw} height={L.bh} rx={10} fill="var(--surface)" stroke="var(--ink-2)" strokeWidth={1.6} />
        <text x={cx} y={r2(cy + 1)} textAnchor="middle" dominantBaseline="middle" fontFamily="var(--font-sans)" fontSize={narrow ? 13 : 14.5} fontWeight={700} fill="var(--ink)">
          {(en ? EN_NODE_LABEL : NODE_LABEL)[id]}
          {id === 'Lp' && (
            <tspan fontSize={narrow ? 10 : 11} dy={-5}>
              p
            </tspan>
          )}
        </text>
      </g>
    );
  });

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Click any arrow's circle. Green arrows always hold; red ones fail and show an animated counterexample. Enable an additional assumption and the corresponding red arrow becomes dashed green." : "Pulsa el círculo de cualquier flecha. Las verdes se cumplen siempre; las rojas fallan y traen un contraejemplo animado. Activa una hipótesis adicional y la flecha roja correspondiente pasa a verde discontinua."}
      controls={
        <>
          {(Object.keys(COND_LABEL) as Cond[]).map((c) => (
            <Toggle key={c} label={condLabels[c]} checked={conds[c]} onChange={(v) => setConds((s) => ({ ...s, [c]: v }))} color="var(--viz-6)" />
          ))}
          {edge.counter && <Player locale={localeOverride} stepper={stepper} label={(s) => `n = ${s + 1}`} />}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "selected arrow" : "flecha elegida"} value={state === 'true' ? (en ? "always holds" : 'siempre se cumple') : state === 'cond' ? (en ? "holds under the assumption" : 'se cumple con la hipótesis') : (en ? "fails in general" : 'falla en general')} color={state === 'false' ? COL_NO : COL_OK} emphasis />
          {!edge.holds && edge.counter && counterReadouts}
          <Callout tone={state === 'false' ? 'warn' : 'good'}>
            <RichText text={state === 'cond' ? edge.statement.replace('\\not\\Rightarrow', '\\Rightarrow') + (en ? " (with the assumption enabled)" : ' (con la hipótesis activada)') : edge.statement} />
          </Callout>
        </>
      }
    >
      <svg viewBox={`0 0 ${L.W} ${L.H}`} style={{ width: '100%', maxWidth: narrow ? L.W : 760, display: 'block', margin: '0 auto', height: 'auto' }} role="group" aria-label={en ? "Map of implications between modes of convergence" : "Mapa de implicaciones entre los modos de convergencia"}>
        {EDGES.map((e) => {
          const g = geometry(e, L);
          const st = edgeState(e);
          const selected = e.id === sel;
          const lp = lineProps(st, selected);
          const ah = 9;
          const tip = g.f;
          const base: Vec2 = [tip[0] - g.u[0] * ah, tip[1] - g.u[1] * ah];
          const arrow = `${r2(tip[0])},${r2(tip[1])} ${r2(base[0] + g.nrm[0] * 4.6)},${r2(base[1] + g.nrm[1] * 4.6)} ${r2(base[0] - g.nrm[0] * 4.6)},${r2(base[1] - g.nrm[1] * 4.6)}`;
          const color = st === 'false' ? COL_NO : COL_OK;
          return (
            <g
              key={e.id}
              role="button"
              tabIndex={0}
              aria-label={(en ? EN_EDGE_TEXT[e.id].statement : e.statement).replace(/\$/g, '')}
              aria-pressed={selected}
              style={{ cursor: 'pointer', outline: 'none' }}
              onClick={() => setSel(e.id)}
              onKeyDown={(ev) => onKey(ev, e.id)}
            >
              <line x1={r2(g.s[0])} y1={r2(g.s[1])} x2={r2(g.f[0] - g.u[0] * ah * 0.5)} y2={r2(g.f[1] - g.u[1] * ah * 0.5)} {...lp} strokeLinecap="round" />
              <polygon points={arrow} fill={color} opacity={lp.opacity} />
              <line x1={r2(g.s[0])} y1={r2(g.s[1])} x2={r2(g.f[0])} y2={r2(g.f[1])} stroke="transparent" strokeWidth={16} />
              <circle cx={r2(g.mid[0])} cy={r2(g.mid[1])} r={selected ? 12.5 : 11} fill={st === 'false' ? 'var(--surface)' : color} stroke={color} strokeWidth={selected ? 3 : 2} />
              {st === 'false' ? (
                <path d={`M${r2(g.mid[0] - 4.2)},${r2(g.mid[1] - 4.2)}l8.4,8.4m0,-8.4l-8.4,8.4`} stroke={COL_NO} strokeWidth={2.2} strokeLinecap="round" fill="none" />
              ) : (
                <path d={`M${r2(g.mid[0] - 4.8)},${r2(g.mid[1] + 0.2)}l3.4,3.6l6.2,-7.4`} stroke="var(--on-accent)" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              )}
            </g>
          );
        })}
        {nodeEls}
      </svg>
      <Legend
        items={[
          { label: (en ? "valid implication" : 'implicación válida'), color: COL_OK, kind: 'line' },
          { label: (en ? "valid with the assumption enabled" : 'válida con la hipótesis activada'), color: COL_OK, kind: 'dash' },
          { label: (en ? "does not hold in general" : 'no se cumple en general'), color: COL_NO, kind: 'dash' },
        ]}
      />
      <div style={{ display: 'grid', gridTemplateColumns: narrow || !edge.counter ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', marginTop: '0.6rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0, fontSize: '0.9rem', lineHeight: 1.55, color: 'var(--ink)' }}>
          <div style={{ ...panelTitle, marginBottom: 4 }}>{edge.holds ? (en ? "Proof sketch" : 'Esbozo de la prueba') : (en ? "Counterexample" : 'Contraejemplo')}</div>
          <RichText text={edge.why} />
          {!edge.holds && (
            <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--line)' }}>
              <div style={{ ...panelTitle, marginBottom: 4 }}>{en ? "With an additional assumption" : "Con una hipótesis más"}</div>
              {act.length ? (
                act.map((c) => (
                  <div key={c} style={{ marginBottom: 4 }}>
                    <RichText text={`${en ? "Assumption" : "Hipótesis"}: ${condLabels[c]}. ${edge.condWhy?.[c] ?? ''}`} />
                  </div>
                ))
              ) : (
                <RichText text={`${en ? "Enable" : "Activa"} ${(edge.conds ?? []).map((c) => '«' + condLabels[c] + '»').join(en ? ' or ' : ' o ')} ${en ? "to see when the implication holds." : "para ver cuándo la flecha sí se cumple."}`} />
              )}
            </div>
          )}
        </div>
        {edge.counter === 'typewriter' && <Typewriter n={n} omega={counterOmega} setOmega={(w) => pickOmega('typewriter', w)} narrow={narrow} />}
        {edge.counter === 'spike' && <Spike n={n} omega={counterOmega} setOmega={(w) => pickOmega('spike', w)} narrow={narrow} />}
        {edge.counter === 'alt' && <Alternating n={n} narrow={narrow} />}
      </div>
    </Widget>
  );
}
