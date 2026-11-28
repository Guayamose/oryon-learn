import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useWidth, useNarrow, num, r2, errImp, giniImp, entImp, SvgText, panelTitle } from './lib';

/*
  Interactivo 2 de m11-l14: Gini, entropía y error como funciones de la proporción p de la clase positiva.
  Pregunta: ¿por qué el error de clasificación no sirve para hacer crecer el árbol?
  El lector parte un nodo padre con P positivos y N negativos eligiendo cuántos de cada clase van a la izquierda.
  Cada hijo es un punto (p_L, i(p_L)) y (p_R, i(p_R)) sobre cada curva; la impureza media ponderada de los hijos es
  el punto de la cuerda que une ambos en la abscisa p del padre (porque p = w_L p_L + w_R p_R). La ganancia es la
  distancia vertical entre la curva y la cuerda en p.
  Descubre: con una curva estrictamente cóncava la cuerda queda por debajo en cuanto p_L ≠ p_R; el error es lineal
  a trozos y, si los dos hijos quedan del mismo lado de 1/2, la cuerda coincide con la curva: ganancia exactamente 0.
  Datos: los recuentos del ejemplo de la lección (70, 30) y los dos cortes de ESL §9.2.3 sobre (400, 400).
*/

type Preset = 'ciego' | 'eslA' | 'eslB' | 'libre';
const PRESETS: Record<Preset, { P: number; N: number; a: number; b: number }> = {
  ciego: { P: 70, N: 30, a: 40, b: 5 },
  eslA: { P: 400, N: 400, a: 300, b: 100 },
  eslB: { P: 400, N: 400, a: 200, b: 400 },
  libre: { P: 70, N: 30, a: 50, b: 10 },
};

const COL = { error: 'var(--viz-8)', gini: 'var(--viz-5)', entropy: 'var(--viz-3)' };

function gains(P: number, N: number, a: number, b: number) {
  const n = P + N;
  const nl = a + b;
  const nr = n - nl;
  const p = P / n;
  if (nl === 0 || nr === 0) return null;
  const pl = a / nl;
  const pr = (P - a) / nr;
  const wl = nl / n;
  const wr = nr / n;
  const g = (f: (q: number) => number) => f(p) - wl * f(pl) - wr * f(pr);
  return { p, pl, pr, wl, wr, nl, nr, error: g(errImp), gini: g(giniImp), entropy: g(entImp) };
}

export default function ImpurityChords({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(560, 260);
  const [preset, setPreset] = useState<Preset>('ciego');
  const [P, setP] = useState(70);
  const [N, setN] = useState(30);
  const [a, setA] = useState(40);
  const [b, setB] = useState(5);
  const [half, setHalf] = useState<'mitad' | 'bits'>('mitad');

  const load = (k: Preset) => {
    const s = PRESETS[k];
    setPreset(k);
    setP(s.P);
    setN(s.N);
    setA(s.a);
    setB(s.b);
  };
  const reset = () => {
    load('ciego');
    setHalf('mitad');
  };

  const G = gains(P, N, a, b);
  const scaleE = half === 'mitad' ? 0.5 : 1;
  const curves = [
    { key: 'error' as const, f: errImp, s: 1, label: 'error $\\min(p, 1 - p)$' },
    { key: 'gini' as const, f: giniImp, s: 1, label: 'Gini $2p(1 - p)$' },
    { key: 'entropy' as const, f: entImp, s: scaleE, label: half === 'mitad' ? (en ? 'entropy $H(p)/2$ (bits)' : 'entropía $H(p)/2$ (bits)') : (en ? 'entropy $H(p)$ (bits)' : 'entropía $H(p)$ (bits)') },
  ];

  const W = Math.max(260, w);
  const H = narrow ? 250 : 300;
  const m = { l: 34, r: 10, t: 12, b: 34 };
  const ymax = half === 'mitad' ? 0.55 : 1.05;
  const sx = (p: number) => r2(m.l + p * (W - m.l - m.r));
  const sy = (v: number) => r2(H - m.b - (v / ymax) * (H - m.t - m.b));
  const path = (f: (q: number) => number, s: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 200; i++) {
      const q = i / 200;
      pts.push(`${i ? 'L' : 'M'}${sx(q)},${sy(s * f(q))}`);
    }
    return pts.join(' ');
  };
  const yTicks = half === 'mitad' ? [0, 0.1, 0.2, 0.3, 0.4, 0.5] : [0, 0.2, 0.4, 0.6, 0.8, 1];

  const blind = G && Math.abs(G.error) < 1e-12 && G.gini > 1e-6;
  const A = gains(400, 400, 300, 100)!;
  const B = gains(400, 400, 200, 400)!;
  const isEsl = preset === 'eslA' || preset === 'eslB';

  const msg = (() => {
    if (!G) return (en ? "One child is empty: there is no split." : "Un hijo queda vacío: no hay corte.");
    if (isEsl)
      return (en ? `Both ESL splits leave the same error ($0.25$): error gain ${num(A.error, 3)} for both. Gini prefers B (${num(B.gini, 3)} versus ${num(A.gini, 3)}) and so does entropy (${num(B.entropy, 3)} versus ${num(A.entropy, 3)} bits): B creates a pure child.` : `Los dos cortes de ESL dejan el mismo error ($0.25$): ganancia de error ${num(A.error, 3)} en ambos. Gini prefiere B (${num(B.gini, 3)} frente a ${num(A.gini, 3)}) y la entropía también (${num(B.entropy, 3)} frente a ${num(A.entropy, 3)} bits): B crea un hijo puro.`);
    if (blind)
      return (en ? `Both children have the same majority class as the parent: error does not change (gain 0), but Gini (${num(G.gini, 3)}) and entropy (${num(G.entropy, 3)} bits) detect that the left child is much purer.` : `Los dos hijos tienen la misma clase mayoritaria que el padre: el error no cambia (ganancia 0), pero Gini (${num(G.gini, 3)}) y entropía (${num(G.entropy, 3)} bits) sí detectan que el hijo izquierdo es mucho más puro.`);
    if (Math.abs(G.pl - G.pr) < 1e-12) return (en ? "With $p_L = p_R$ both children copy the parent: no impurity improves. This is the only zero-gain case for Gini and entropy." : "Con $p_L = p_R$ los dos hijos son copias del padre: ninguna impureza mejora. Es el único caso de ganancia 0 para Gini y entropía.");
    return (en ? "Move the counts until both children are on the same side of $p = 1/2$ and watch the error chord." : "Mueve los recuentos hasta que los dos hijos queden del mismo lado de $p = 1/2$ y mira la cuerda del error.");
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? "Choose how many positives and negatives go to the left child. Each criterion’s gain is the vertical gap between its curve and chord at the parent’s $p$." : "Elige cuántos positivos y negativos van al hijo izquierdo. La ganancia de cada criterio es el salto vertical entre su curva y su cuerda en la $p$ del padre."}
      controls={
        <>
          <Segmented
            label={en ? "Example" : "Ejemplo"}
            value={preset}
            onChange={load}
            options={[
              { value: 'ciego', label: '70/30' },
              { value: 'eslA', label: 'ESL A' },
              { value: 'eslB', label: 'ESL B' },
              { value: 'libre', label: en ? "Free" : "Libre" },
            ]}
          />
          <Slider
            label={en ? "Positives on left" : "Positivos a la izquierda"}
            value={a}
            min={0}
            max={P}
            step={1}
            onChange={(v) => {
              setA(v);
              setPreset('libre');
            }}
            format={(v) => `${v} de ${P}`}
          />
          <Slider
            label={en ? "Negatives on left" : "Negativos a la izquierda"}
            value={b}
            min={0}
            max={N}
            step={1}
            onChange={(v) => {
              setB(v);
              setPreset('libre');
            }}
            format={(v) => `${v} de ${N}`}
          />
          <Segmented
            label={en ? "Entropy scale" : "Escala de la entropía"}
            value={half}
            onChange={setHalf}
            options={[
              { value: 'mitad', label: 'H/2' },
              { value: 'bits', label: en ? "H in bits" : "H en bits" },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Parent (+, −)" : "Padre (+, −)"} value={`(${P}, ${N})`} />
          {G && <Readout label={en ? "Children (+, −)" : "Hijos (+, −)"} value={`(${a}, ${b}) ${en ? 'and' : 'y'} (${P - a}, ${N - b})`} />}
          <Readout label={en ? "Parent $p$" : "$p$ del padre"} value={num(P / (P + N), 3)} />
          {G && <Readout label={en ? "$p_L$ and $p_R$" : "$p_L$ y $p_R$"} value={`${num(G.pl, 3)} ${en ? 'and' : 'y'} ${num(G.pr, 3)}`} />}
          {G && <Readout label={en ? "Weights $w_L$ and $w_R$" : "Pesos $w_L$ y $w_R$"} value={`${num(G.wl, 2)} ${en ? 'and' : 'y'} ${num(G.wr, 2)}`} />}
          <Readout label={en ? "Error gain" : "Ganancia de error"} value={G ? num(G.error, 4) : '−'} color={COL.error} emphasis={!!blind} />
          <Readout label={en ? "Gini gain" : "Ganancia de Gini"} value={G ? num(G.gini, 4) : '−'} color={COL.gini} />
          <Readout label={en ? "Entropy gain (bits)" : "Ganancia de entropía (bits)"} value={G ? num(G.entropy, 4) : '−'} color={COL.entropy} />
          <Callout tone={blind || isEsl ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Node impurity versus positive fraction $p$; points: children; chords: their weighted mean" : "Impureza de un nodo frente a la proporción $p$ de positivos; puntos: los hijos; cuerdas: su media ponderada"} />
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={en ? "Impurity curves and split chords" : "Curvas de impureza con las cuerdas de un corte"} style={{ display: 'block', maxWidth: '100%' }}>
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={W - m.r} y1={sy(v)} y2={sy(v)} stroke="var(--viz-grid)" />
              <SvgText x={m.l - 5} y={sy(v) + 4} anchor="end" size={10.5} weight={400} color="var(--viz-text)" halo={false}>
                {String(v)}
              </SvgText>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <SvgText key={v} x={sx(v)} y={H - m.b + 14} anchor="middle" size={10.5} weight={400} color="var(--viz-text)" halo={false}>
              {String(v)}
            </SvgText>
          ))}
          <line x1={m.l} x2={W - m.r} y1={sy(0)} y2={sy(0)} stroke="var(--viz-axis)" strokeWidth={1.25} />
          <line x1={sx(0.5)} x2={sx(0.5)} y1={sy(0)} y2={sy(ymax)} stroke="var(--viz-grid)" strokeDasharray="3 3" />
          {curves.map((c) => (
            <path key={c.key} d={path(c.f, c.s)} fill="none" stroke={COL[c.key]} strokeWidth={2} opacity={0.9} />
          ))}
          {G && (
            <>
              <line x1={sx(G.p)} x2={sx(G.p)} y1={sy(0)} y2={sy(ymax)} stroke="var(--ink-3)" strokeWidth={1} />
              {curves.map((c) => {
                const yl = c.s * c.f(G.pl);
                const yr = c.s * c.f(G.pr);
                const yp = c.s * c.f(G.p);
                const ych = G.wl * yl + G.wr * yr;
                return (
                  <g key={`c${c.key}`}>
                    <line x1={sx(G.pl)} y1={sy(yl)} x2={sx(G.pr)} y2={sy(yr)} stroke={COL[c.key]} strokeWidth={1.4} strokeDasharray="5 3" />
                    <line x1={sx(G.p)} x2={sx(G.p)} y1={sy(ych)} y2={sy(yp)} stroke={COL[c.key]} strokeWidth={5} strokeOpacity={0.55} strokeLinecap="round" />
                    <circle cx={sx(G.pl)} cy={sy(yl)} r={4} fill={COL[c.key]} stroke="var(--viz-surface)" strokeWidth={1.2} />
                    <circle cx={sx(G.pr)} cy={sy(yr)} r={4} fill={COL[c.key]} stroke="var(--viz-surface)" strokeWidth={1.2} />
                    <circle cx={sx(G.p)} cy={sy(ych)} r={3} fill="var(--viz-surface)" stroke={COL[c.key]} strokeWidth={1.6} />
                  </g>
                );
              })}
              <SvgText x={sx(G.pl)} y={H - m.b + 28} anchor="middle" size={11} color="var(--ink)">
                pL
              </SvgText>
              <SvgText x={sx(G.pr)} y={H - m.b + 28} anchor="middle" size={11} color="var(--ink)">
                pR
              </SvgText>
              <SvgText x={sx(G.p)} y={m.t + 10} anchor="middle" size={11} color="var(--ink)">
                p del padre
              </SvgText>
            </>
          )}
        </svg>
        <Legend items={curves.map((c) => ({ label: c.label, color: COL[c.key], kind: 'line' as const }))} />
      </div>
    </Widget>
  );
}
