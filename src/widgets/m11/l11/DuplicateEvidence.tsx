import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, r2, pct, clamp, expit, logit, panelTitle, TXT } from './lib';

/*
  Interactivo 4 de m11-l11: la evidencia contada dos veces (el ejemplo de Domingos y Pazzani, 1997).
  Pregunta: si la independencia condicional es falsa, ¿cuánto se equivoca Naive Bayes al clasificar y cuánto al estimar
  probabilidades?
  Modelo: dos clases equiprobables y dos atributos independientes dados la clase, A y C, con p = P(+ | A) y q = P(+ | C).
  A se copia m veces (con m = 2, el atributo B = A del artículo). La regla óptima ignora las copias: elige + si
  logit p + logit q > 0, es decir, q > 1 − p. Naive Bayes cuenta A m veces: elige + si m logit p + logit q > 0.
  El lector mueve m y arrastra el punto (p, q).
  Descubre: las dos fronteras solo difieren en dos regiones estrechas (con m = 2, un 9.7 % del cuadrado), pero las
  probabilidades de Naive Bayes se alejan de las verdaderas en casi todo el cuadrado y siempre hacia los extremos.
  Datos: las fórmulas exactas de arriba; el área se integra con la regla de Simpson.
*/

const nbBoundary = (p: number, m: number) => {
  const a = Math.pow(1 - p, m);
  const b = Math.pow(p, m);
  return a / (a + b);
};

function disagreementArea(m: number): number {
  const N = 2000;
  let s = 0;
  for (let i = 0; i <= N; i++) {
    const p = i / N;
    const f = Math.abs(nbBoundary(p, m) - (1 - p));
    s += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * f;
  }
  return (s / (3 * N));
}

export default function DuplicateEvidence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(420, 240);
  const [m, setM] = useState(2);
  const [pt, setPt] = useState<[number, number]>([0.8, 0.3]);
  const [drag, setDrag] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const S = Math.min(Math.max(240, w), narrow ? 340 : 420);
  const M = { l: 40, r: 12, t: 12, b: 36 };
  const side = S - M.l - M.r;
  const Wd = S;
  const Hd = r2(side + M.t + M.b);
  const sx = (p: number) => r2(M.l + p * side);
  const sy = (q: number) => r2(M.t + (1 - q) * side);

  const area = useMemo(() => disagreementArea(m), [m]);
  const curve = useMemo(() => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 200; i++) {
      const p = i / 200;
      pts.push([p, nbBoundary(p, m)]);
    }
    return pts;
  }, [m]);
  const nbPath = curve.map(([p, q], i) => `${i ? 'L' : 'M'}${sx(p)},${sy(q)}`).join('');
  const lobes = nbPath + curve
    .slice()
    .reverse()
    .map(([p]) => `L${sx(p)},${sy(1 - p)}`)
    .join('') + 'Z';

  const [p, q] = pt;
  const lp = logit(p);
  const lq = logit(q);
  const pTrue = expit(lp + lq);
  const pNB = expit(m * lp + lq);
  const agree = (pTrue > 0.5) === (pNB > 0.5);

  const toLocal = (e: RPointerEvent) => {
    const rc = svgRef.current!.getBoundingClientRect();
    const px = ((e.clientX - rc.left) * Wd) / rc.width;
    const py = ((e.clientY - rc.top) * Hd) / rc.height;
    return [clamp((px - M.l) / side, 0.01, 0.99), clamp(1 - (py - M.t) / side, 0.01, 0.99)] as [number, number];
  };

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const msg = agree
    ? (en ? `Here both rules choose the same class, although Naive Bayes reports ${pct(pNB, 1)} and the true probability is ${pct(pTrue, 1)}.` : `Aquí las dos reglas eligen la misma clase, aunque Naive Bayes dice ${pct(pNB, 1)} y la probabilidad verdadera es ${pct(pTrue, 1)}.`)
    : (en ? `This point is in a shaded region: Naive Bayes chooses ${pNB > 0.5 ? "+" : "−"} and the optimal rule ${pTrue > 0.5 ? "+" : "−"}.` : `Este punto está en una de las regiones sombreadas: Naive Bayes elige ${pNB > 0.5 ? '+' : '−'} y la regla óptima ${pTrue > 0.5 ? '+' : '−'}.`);

  return (
    <Widget
      onReset={() => {
        setM(2);
        setPt([0.8, 0.3]);
      }}
      hint={en ? "Drag point $(p, q)$ and increase the number $m$ of copies of feature A." : "Arrastra el punto $(p, q)$ y sube el número de copias $m$ del atributo A."}
      controls={<Slider label={en ? "Copies of A, $m$" : "Copias de A, $m$"} value={m} min={1} max={10} step={1} onChange={setM} />}
      readouts={
        <>
          <Readout label={en ? "True P(+ | E)" : "P(+ | E) verdadera"} value={pct(pTrue, 1)} color="var(--ink-2)" />
          <Readout label={en ? "Naive Bayes P(+ | E)" : "P(+ | E) de Naive Bayes"} value={pct(pNB, 1)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Area where decisions disagree" : "Área en la que discrepan las decisiones"} value={pct(area, 1)} />
          <Callout tone={agree ? 'info' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Plane $(p, q)$ with $p = P(+ \\mid A)$, $q = P(+ \\mid C)$: above each curve class + is chosen` : `Plano $(p, q)$ con $p = P(+ \\mid A)$, $q = P(+ \\mid C)$: por encima de cada curva se elige la clase +`} />
      </div>
      <div ref={ref} style={{ minWidth: 0, width: '100%', touchAction: 'none' }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${Wd} ${Hd}`}
          width={Wd}
          height={Hd}
          role="img"
          aria-label={en ? "Optimal and Naive Bayes decision boundaries in the p, q plane" : "Fronteras de decisión óptima y de Naive Bayes en el plano p, q"}
          style={{ display: 'block', maxWidth: '100%' }}
          onPointerMove={(e) => drag && setPt(toLocal(e))}
          onPointerUp={() => setDrag(false)}
          onPointerCancel={() => setDrag(false)}
        >
          <rect
            x={M.l}
            y={M.t}
            width={side}
            height={side}
            fill="var(--viz-surface)"
            stroke="var(--viz-axis)"
            onPointerDown={(e) => {
              svgRef.current?.setPointerCapture(e.pointerId);
              setPt(toLocal(e));
              setDrag(true);
            }}
          />
          {ticks.map((t) => (
            <g key={t} aria-hidden="true">
              <line x1={sx(t)} x2={sx(t)} y1={M.t} y2={M.t + side} stroke="var(--viz-grid)" />
              <line y1={sy(t)} y2={sy(t)} x1={M.l} x2={M.l + side} stroke="var(--viz-grid)" />
              <text x={sx(t)} y={M.t + side + 14} textAnchor="middle" style={TXT}>
                {t}
              </text>
              <text x={M.l - 6} y={sy(t) + 4} textAnchor="end" style={TXT}>
                {t}
              </text>
            </g>
          ))}
          <text x={M.l + side / 2} y={Hd - 4} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
            p = P(+ | A)
          </text>
          <text x={12} y={M.t + side / 2} textAnchor="middle" transform={`rotate(-90 12 ${M.t + side / 2})`} style={{ ...TXT, fill: 'var(--ink-2)' }}>
            q = P(+ | C)
          </text>
          <path d={lobes} fill="var(--viz-5)" fillOpacity={0.22} fillRule="evenodd" stroke="none" pointerEvents="none" />
          <line x1={sx(0)} y1={sy(1)} x2={sx(1)} y2={sy(0)} stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="6 5" pointerEvents="none" />
          <path d={nbPath} fill="none" stroke="var(--viz-5)" strokeWidth={2.4} pointerEvents="none" />
          <g
            role="slider"
            tabIndex={0}
            aria-label={en ? "point (p, q)" : "punto (p, q)"}
            aria-valuetext={`p = ${p.toFixed(2)}, q = ${q.toFixed(2)}`}
            style={{ cursor: 'grab' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              svgRef.current?.setPointerCapture(e.pointerId);
              setDrag(true);
            }}
            onKeyDown={(e) => {
              const s = e.shiftKey ? 0.01 : 0.05;
              const d: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] };
              const dd = d[e.key];
              if (!dd) return;
              e.preventDefault();
              setPt([clamp(p + dd[0], 0.01, 0.99), clamp(q + dd[1], 0.01, 0.99)]);
            }}
          >
            <circle cx={sx(p)} cy={sy(q)} r={14} fill="transparent" />
            <circle cx={sx(p)} cy={sy(q)} r={6.5} fill={agree ? 'var(--viz-1)' : 'var(--viz-8)'} stroke="var(--viz-surface)" strokeWidth={2} />
          </g>
        </svg>
      </div>
      <Legend
        items={[
          { label: en ? 'optimal rule: q = 1 − p' : 'regla óptima: q = 1 − p', color: 'var(--ink-2)', kind: 'dash' },
          { label: en ? `Naive Bayes counting A ${m} ${m === 1 ? 'time' : 'times'}` : `Naive Bayes con A contado ${m} ${m === 1 ? 'vez' : 'veces'}`, color: 'var(--viz-5)', kind: 'line' },
          { label: en ? 'decisions disagree' : 'las decisiones discrepan', color: 'var(--viz-5)', kind: 'area' },
        ]}
      />
    </Widget>
  );
}
