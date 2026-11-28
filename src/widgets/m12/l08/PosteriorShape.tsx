import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend, LiveTex } from '@/widgets/kit';
import { useWidth, useNarrow, num, Chart, pathOf, SvgText, panelTitle, COMP, minus } from './lib';

/*
  Interactivo 2 de m12-l08: la forma de la posterior.
  Pregunta: ¿qué curva es p(z = 1 | x) en una mezcla de dos gaussianas 1D, y cuántas fronteras tiene?
  Modelo explícito (no hay datos): p(x) = pi1 N(x; mu1, s1^2) + (1 - pi1) N(x; mu2, s2^2). La posterior es r1(x) = 1 / (1 + exp(-L(x))) con
  la razón de log-verosimilitudes L(x) = a x^2 + b x + c escrita en la lección; los cortes de r1 = 1/2 son las raíces de ese polinomio.
*/

const LO = -6;
const HI = 10;
const NG = 321;
const XS = Array.from({ length: NG }, (_, i) => LO + ((HI - LO) * i) / (NG - 1));
const norm = (x: number, m: number, s: number) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));

// límites del deslizador de log σ como literales: Math.log difiere en el último bit entre Node y el navegador y rompería la hidratación
const LS_MIN = -1.2;
const LS_MAX = 1.1;
type Mode = 'equal' | 'free';
const INIT = { m1: 0, m2: 3, s1: 1, s2: 1, p1: 0.5, x0: 1 };

export default function PosteriorShape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 280);
  const [mode, setMode] = useState<Mode>('equal');
  const [m1, setM1] = useState(INIT.m1);
  const [m2, setM2] = useState(INIT.m2);
  const [s1, setS1] = useState(INIT.s1);
  const [s2f, setS2] = useState(INIT.s2);
  const [p1, setP1] = useState(INIT.p1);
  const [x0, setX0] = useState(INIT.x0);
  const s2 = mode === 'equal' ? s1 : s2f;

  const m = useMemo(() => {
    const a = -1 / (2 * s1 * s1) + 1 / (2 * s2 * s2);
    const b = m1 / (s1 * s1) - m2 / (s2 * s2);
    const c = Math.log(p1 / (1 - p1)) + Math.log(s2 / s1) - (m1 * m1) / (2 * s1 * s1) + (m2 * m2) / (2 * s2 * s2);
    const L = (x: number) => a * x * x + b * x + c;
    const r1 = (x: number) => 1 / (1 + Math.exp(-L(x)));
    let roots: number[] = [];
    if (Math.abs(a) < 1e-9) {
      if (Math.abs(b) > 1e-9) roots = [-c / b];
    } else {
      const disc = b * b - 4 * a * c;
      if (disc > 0) roots = [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)].sort((u, v) => u - v);
    }
    const f1 = XS.map((x) => p1 * norm(x, m1, s1));
    const f2 = XS.map((x) => (1 - p1) * norm(x, m2, s2));
    const mix = f1.map((v, i) => v + f2[i]);
    const post = XS.map(r1);
    return { a, b, c, L, r1, roots, f1, f2, mix, post };
  }, [m1, m2, s1, s2, p1]);

  const inDom = m.roots.filter((r) => r >= LO && r <= HI);
  const fmt = (v: number, d = 2) => minus(num(v, d));
  const r0 = m.r1(x0);
  const ymax = Math.max(0.1, Math.min(0.9, Math.max(...m.mix) * 1.1));
  const H1 = narrow ? 170 : 190;
  const H2 = narrow ? 140 : 160;
  const reset = () => {
    setMode('equal');
    setM1(INIT.m1);
    setM2(INIT.m2);
    setS1(INIT.s1);
    setS2(INIT.s2);
    setP1(INIT.p1);
    setX0(INIT.x0);
  };

  const sgn = (v: number, d: number) => (num(v, d).startsWith('−') ? ' - ' : ' + ') + num(Math.abs(v), d);
  const texA = Math.abs(m.a) < 1e-9 ? '0' : num(m.a, 3);
  let msg: string;
  if (mode === 'equal' && m.roots.length === 0) msg = String.raw`Con la misma varianza y la misma media las dos componentes son idénticas salvo el peso: $L(x) = \log(\pi_1/\pi_2)$ es constante, $r_1 = \pi_1$ en todas partes y no hay frontera. Separa las medias.`;
  else if (mode === 'equal') msg = `Con la misma varianza el término cuadrático se cancela ($a = 0$) y $L(x)$ es una recta: $r_1$ es una sigmoide, exactamente la forma de la regresión logística, con un único corte${inDom.length ? ` en $x = ${fmt(inDom[0], 2)}$` : ' fuera del dibujo'}. Mueve $\\pi_1$: solo desplaza la sigmoide.`;
  else if (Math.abs(m.a) < 1e-3) msg = 'Las varianzas son casi iguales: el término cuadrático casi desaparece y la posterior vuelve a ser una sigmoide. Aleja una de otra.';
  else if (m.roots.length === 2) msg = `Con varianzas distintas $L(x)$ es una parábola y la frontera tiene dos cortes, ${inDom.length === 2 ? `$x = ${fmt(inDom[0], 2)}$ y $x = ${fmt(inDom[1], 2)}$` : 'uno de ellos fuera del dibujo'}: la componente más ancha vuelve a ganar en las dos colas. Una frontera de decisión de un solo corte no puede reproducir esto.`;
  else msg = 'La parábola $L(x)$ no corta el cero: la componente ancha gana en todas partes, también junto a la media de la estrecha, porque el peso de esta no compensa. Sube el peso de la estrecha o separa las medias para que vuelvan los dos cortes.';

  if (en) {
    if (mode === 'equal' && m.roots.length === 0) msg = String.raw`With equal variances and means, the components differ only in weight: $L(x) = \log(\pi_1/\pi_2)$ is constant, $r_1 = \pi_1$ everywhere, and there is no boundary. Separate the means.`;
    else if (mode === 'equal') msg = String.raw`With equal variances the quadratic term cancels ($a = 0$) and $L(x)$ is linear: $r_1$ is a sigmoid, exactly the logistic-regression form, with one intersection` + (inDom.length ? ' at $x = ' + fmt(inDom[0], 2) + '$' : ' outside the plot') + String.raw`. Move $\pi_1$: it only shifts the sigmoid.`;
    else if (Math.abs(m.a) < 1e-3) msg = 'Variances are nearly equal: the quadratic term nearly vanishes and the posterior becomes a sigmoid again. Separate them.';
    else if (m.roots.length === 2) msg = 'With different variances, $L(x)$ is a parabola and the boundary has two intersections, ' + (inDom.length === 2 ? '$x = ' + fmt(inDom[0], 2) + '$ and $x = ' + fmt(inDom[1], 2) + '$' : 'one outside the plot') + ': the wider component wins in both tails. A single-threshold boundary cannot reproduce this.';
    else msg = 'The parabola $L(x)$ does not cross zero: the wide component wins everywhere, even near the narrow mean, because its weight is insufficient. Increase its weight or separate the means to restore two crossings.';
  }

  const dom: [number, number] = [LO, HI];
  const xTicks = [-6, -4, -2, 0, 2, 4, 6, 8, 10].map((v) => ({ v, label: minus(String(v)) }));

  return (
    <Widget
      onReset={reset}
      hint={en ? "Adjust means, standard deviations and weight. Switch to “Different variances” to free the second component’s deviation. Test point x shows how responsibility is shared." : "Mueve las medias, las desviaciones y el peso. Cambia a «Varianzas distintas» para liberar la desviación de la segunda componente. El punto de prueba x muestra el reparto de responsabilidad en un punto."}
      controls={
        <>
          <Segmented<Mode>
            label={en ? "Variances" : "Varianzas"}
            value={mode}
            onChange={(v) => {
              setMode(v);
              if (v === 'free' && Math.abs(s2f - s1) < 0.05) setS2(Math.min(3, s1 * 2.2));
            }}
            options={[
              { value: 'equal', label: (en ? 'Equal' : 'Iguales') },
              { value: 'free', label: (en ? 'Different' : 'Distintas') },
            ]}
          />
          <Slider label={en ? "Mean $\\mu_1$" : "Media $\\mu_1$"} value={m1} min={-4} max={4} step={0.1} onChange={setM1} format={(v) => fmt(v, 1)} color={COMP[0]} />
          <Slider label={en ? "Mean $\\mu_2$" : "Media $\\mu_2$"} value={m2} min={-2} max={8} step={0.1} onChange={setM2} format={(v) => fmt(v, 1)} color={COMP[1]} />
          <Slider label={mode === 'equal' ? (en ? 'Common deviation $\\sigma$' : 'Desviación común $\\sigma$') : (en ? 'Deviation $\\sigma_1$' : 'Desviación $\\sigma_1$')} value={Math.log(s1)} min={LS_MIN} max={LS_MAX} step={0.01} onChange={(v) => setS1(Math.exp(v))} format={(v) => num(Math.exp(v), 2)} color={COMP[0]} />
          {mode === 'free' && <Slider label={en ? "Standard deviation $\\sigma_2$" : "Desviación $\\sigma_2$"} value={Math.log(s2f)} min={LS_MIN} max={LS_MAX} step={0.01} onChange={(v) => setS2(Math.exp(v))} format={(v) => num(Math.exp(v), 2)} color={COMP[1]} />}
          <Slider label={en ? "Weight $\\pi_1$" : "Peso $\\pi_1$"} value={p1} min={0.05} max={0.95} step={0.01} onChange={setP1} format={(v) => num(v, 2)} />
          <Slider label={en ? "Test point $x$" : "Punto de prueba $x$"} value={x0} min={LO} max={HI} step={0.05} onChange={setX0} format={(v) => fmt(v, 2)} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={String.raw`\log\frac{r_1(x)}{r_2(x)} = ${texA}\,x^2${sgn(m.b, 2)}\,x${sgn(m.c, 2)}`} caption="Razón de log-verosimilitudes: cuadrática en $x$" />
          <Readout label={`$r_1(${fmt(x0, 2)})$`} value={num(r0, 3)} emphasis color={COMP[0]} />
          <Readout label={`$r_2(${fmt(x0, 2)})$`} value={num(1 - r0, 3)} color={COMP[1]} />
          <Readout label={en ? "Intersections of $r_1 = 1/2$" : "Cortes de $r_1 = 1/2$"} value={m.roots.length === 0 ? (en ? 'none' : 'ninguno') : m.roots.map((r) => fmt(r, 2)).join(en ? ' and ' : ' y ')} />
          <Callout tone={mode === 'free' && m.roots.length === 2 && Math.abs(m.a) > 1e-3 ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: '0.5rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Weighted densities $\\pi_k\\,\\mathcal N(x;\\mu_k,\\sigma_k^2)$ and their sum" : "Densidades ponderadas $\\pi_k\\,\\mathcal N(x;\\mu_k,\\sigma_k^2)$ y su suma"} />
        </div>
        <Chart width={w} height={H1} x={{ domain: dom, ticks: xTicks }} y={{ domain: [0, ymax] }} ariaLabel={en ? "Weighted densities of both components" : "Densidades ponderadas de las dos componentes"}>
          {(c) => (
            <g>
              <path d={`${pathOf(XS, m.f1, c)}L${c.sx(HI)},${c.sy(0)}L${c.sx(LO)},${c.sy(0)}Z`} fill={COMP[0]} fillOpacity={0.18} stroke="none" />
              <path d={`${pathOf(XS, m.f2, c)}L${c.sx(HI)},${c.sy(0)}L${c.sx(LO)},${c.sy(0)}Z`} fill={COMP[1]} fillOpacity={0.18} stroke="none" />
              <path d={pathOf(XS, m.f1, c)} fill="none" stroke={COMP[0]} strokeWidth={2} />
              <path d={pathOf(XS, m.f2, c)} fill="none" stroke={COMP[1]} strokeWidth={2} />
              <path d={pathOf(XS, m.mix, c)} fill="none" stroke="var(--ink)" strokeWidth={1.8} strokeDasharray="5 3" />
              {inDom.map((r, i) => (
                <line key={i} x1={c.sx(r)} x2={c.sx(r)} y1={c.y0} y2={c.y1} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="2 3" />
              ))}
              <line x1={c.sx(x0)} x2={c.sx(x0)} y1={c.y0} y2={c.y1} stroke="var(--viz-5)" strokeWidth={1.6} />
            </g>
          )}
        </Chart>
        <div style={panelTitle}>
          <RichText text={en ? "Responsibility $r_1(x) = p(z = 1 \\mid x)$ (curve; blue area below) and $r_2 = 1 - r_1$ (orange area)" : "Responsabilidad $r_1(x) = p(z = 1 \\mid x)$ (curva; área azul bajo ella) y $r_2 = 1 - r_1$ (área naranja)"} />
        </div>
        <Chart width={w} height={H2} x={{ domain: dom, ticks: xTicks, label: 'x' }} y={{ domain: [0, 1], ticks: [0, 0.5, 1].map((v) => ({ v, label: String(v) })) }} ariaLabel={en ? "Posterior probability of component 1" : "Probabilidad posterior de la componente 1"}>
          {(c) => (
            <g>
              <path d={`${pathOf(XS, m.post, c)}L${c.sx(HI)},${c.sy(0)}L${c.sx(LO)},${c.sy(0)}Z`} fill={COMP[0]} fillOpacity={0.16} stroke="none" />
              <path d={`${pathOf(XS, m.post, c)}L${c.sx(HI)},${c.sy(1)}L${c.sx(LO)},${c.sy(1)}Z`} fill={COMP[1]} fillOpacity={0.16} stroke="none" />
              <line x1={c.x0} x2={c.x1} y1={c.sy(0.5)} y2={c.sy(0.5)} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="4 3" />
              <path d={pathOf(XS, m.post, c)} fill="none" stroke="var(--ink)" strokeWidth={2.2} />
              {inDom.map((r, i) => (
                <circle key={i} cx={c.sx(r)} cy={c.sy(0.5)} r={5} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={2} />
              ))}
              <line x1={c.sx(x0)} x2={c.sx(x0)} y1={c.y0} y2={c.y1} stroke="var(--viz-5)" strokeWidth={1.6} />
              <circle cx={c.sx(x0)} cy={c.sy(r0)} r={5.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={2} />
              <SvgText x={c.sx(x0) + (c.sx(x0) > (c.x0 + c.x1) / 2 ? -8 : 8)} y={c.y1 + 12} anchor={c.sx(x0) > (c.x0 + c.x1) / 2 ? 'end' : 'start'} color="var(--viz-5)">
                {`r₁(${fmt(x0, 2)}) = ${num(r0, 3)}`}
              </SvgText>
            </g>
          )}
        </Chart>
      </div>
      <Legend
        items={[
          { label: (en ? 'component 1' : 'componente 1'), color: COMP[0], kind: 'line' },
          { label: (en ? 'component 2' : 'componente 2'), color: COMP[1], kind: 'line' },
          { label: (en ? 'mixture' : 'mezcla'), color: 'var(--ink)', kind: 'dash' },
          { label: (en ? 'intersections $r_1 = 1/2$' : 'cortes $r_1 = 1/2$'), color: 'var(--ink)', kind: 'dot' },
          { label: (en ? 'test point' : 'punto de prueba'), color: 'var(--viz-5)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
