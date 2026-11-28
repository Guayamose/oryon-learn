import { useCallback, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  InfiniteLine,
  Contours,
  HeatmapImage,
  Label,
  Slider,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  Toggle,
  Button,
  ControlGroup,
  useThemeTokens,
  useTween,
  fmt,
  type Vec2,
} from '@/widgets/kit';
import { useMounted, useElementWidth, eigSym2, quad2, inertia, diverging, tx } from './lib';

/*
  Curvas de nivel de una forma cuadrática q(x) = xᵀAx con A = [[a, b], [b, c]].
  Pregunta: ¿qué forma tienen los conjuntos q(x) = const y quién decide sus ejes?
  Se dibujan las curvas q = ±(0.5)², ±1, ±(1.5)², ... (rojo positivas, azul negativas), los ejes propios y los
  semiejes 1/√|λᵢ| de la curva q = ±1. Al pasar un autovalor por cero la elipse se abre en dos rectas paralelas
  (canal) y después en hipérbolas. «Girar a los ejes propios» aplica el cambio y = Qᵀx: la forma queda λ₁y₁² + λ₂y₂².
*/

const DEF = { a: 2, b: 1, c: 1.5 }; // con b fijo, el canal (ac = b²) queda en c = 0.5, alcanzable con el deslizador
const LEVELS_POS = [0.25, 2.25, 4, 6.25, 9];
const LEVELS = [...LEVELS_POS.map((l) => -l).reverse(), ...LEVELS_POS];

/**
 * Interactivo de m02-l12: curvas de nivel de xᵀAx, ejes principales dados por los autovectores, semiejes 1/√λ y
 * transición elipse → canal → hipérbola al cambiar el signo de un autovalor.
 */
export default function FormaCuadratica({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState(DEF.a);
  const [b, setB] = useState(DEF.b);
  const [c, setC] = useState(DEF.c);
  const [eigenView, setEigenView] = useState(false);
  const [ref, w] = useElementWidth<HTMLDivElement>(560);
  const narrow = w < 470;
  const tk = useThemeTokens();

  const e = eigSym2(a, b, c);
  const inr = inertia([e.l1, e.l2], 1e-9);
  const p = useTween(eigenView ? 1 : 0, 650);
  const alpha = p * e.phi; // el contenido se gira -alpha
  const ca = Math.cos(alpha);
  const sa = Math.sin(alpha);
  // vista: punto x de la pantalla corresponde al punto R(alpha) x del plano original
  const f = useCallback((x: number, y: number) => quad2(a, b, c, ca * x - sa * y, sa * x + ca * y), [a, b, c, ca, sa]);
  const rot = (v: Vec2): Vec2 => [ca * v[0] + sa * v[1], -sa * v[0] + ca * v[1]];
  const q1 = rot(e.q1);
  const q2 = rot(e.q2);

  // fondo suave: el signo de q en tono divergente, saturando despacio (las curvas son lo principal)
  const vscale = Math.max(Math.abs(e.l1), Math.abs(e.l2), 0.3) * 3;
  const heat = useCallback((v: number) => diverging(tk.divNeg, tk.surface, tk.divPos, 0.3 * Math.tanh(v / vscale)), [tk.divNeg, tk.surface, tk.divPos, vscale]);
  const levelColor = useCallback((lv: number) => (lv > 0 ? 'var(--div-pos)' : 'var(--div-neg)'), []);

  // conjunto q = 0: rectas (indefinida) o recta nula (semidefinida)
  const zeroDirs: Vec2[] = [];
  if (inr.pos > 0 && inr.neg > 0) {
    const lp = Math.max(e.l1, e.l2);
    const ln = Math.min(e.l1, e.l2);
    const r = Math.sqrt(lp / -ln); // y2/y1 en la base (q1, q2) con q1 el positivo
    const n1 = Math.hypot(1, r);
    zeroDirs.push([(q1[0] + r * q2[0]) / n1, (q1[1] + r * q2[1]) / n1], [(q1[0] - r * q2[0]) / n1, (q1[1] - r * q2[1]) / n1]);
  } else if (inr.zero === 1) {
    zeroDirs.push(Math.abs(e.l1) < 1e-9 ? q1 : q2);
  }

  const semi = (l: number) => (Math.abs(l) > 1e-9 ? 1 / Math.sqrt(Math.abs(l)) : Infinity);
  const s1 = semi(e.l1);
  const s2 = semi(e.l2);
  const ext = narrow ? 2.7 : 3.1;

  const preset = (pa: number, pb: number, pc: number) => {
    setA(pa);
    setB(pb);
    setC(pc);
  };

  const shapeText: Record<string, string> = {
    'definida positiva': (en ? 'Positive definite: all positive level curves are ellipses, and there are no negative levels.' : 'Definida positiva: todas las curvas de nivel positivas son elipses y no hay niveles negativos.'),
    'definida negativa': (en ? 'Negative definite: ellipses at negative levels.' : 'Definida negativa: elipses en los niveles negativos.'),
    'semidefinida positiva': (en ? 'Semidefinite: one eigenvalue is zero. Level curves are pairs of lines parallel to the null line (a channel).' : 'Semidefinida: un autovalor es cero. Las curvas de nivel son pares de rectas paralelas a la recta nula (un canal).'),
    'semidefinida negativa': (en ? 'Negative semidefinite: inverted channel, lines parallel to the null line.' : 'Semidefinida negativa: canal invertido, rectas paralelas a la recta nula.'),
    indefinida: (en ? 'Indefinite: hyperbolas, with positive and negative levels separated by two lines where $q = 0$.' : 'Indefinida: hipérbolas, con niveles positivos y negativos separados por dos rectas donde $q = 0$.'),
    nula: (en ? 'The form is identically zero.' : 'La forma es idénticamente cero.'),
  };

  return (
    <Widget
      locale={locale}
      hint={en ? "Move $a$, $b$, and $c$ or use the examples. Slowly lower $c$: an eigenvalue crosses zero and the ellipse opens." : "Mueve $a$, $b$ y $c$ o usa los ejemplos. Lleva $c$ hacia abajo despacio: un autovalor cruza el cero y la elipse se abre."}
      onReset={() => {
        preset(DEF.a, DEF.b, DEF.c);
        setEigenView(false);
      }}
      controls={
        <>
          <ControlGroup title={en ? "Entries of the symmetric matrix" : "Entradas de la matriz simétrica"}>
            <Slider label="$a$" value={a} min={-3} max={3} step={0.05} onChange={setA} />
            <Slider label="$b$" value={b} min={-3} max={3} step={0.05} onChange={setB} />
            <Slider label="$c$" value={c} min={-3} max={3} step={0.05} onChange={setC} />
          </ControlGroup>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button onClick={() => preset(DEF.a, DEF.b, DEF.c)}>{en ? "Bowl" : "Cuenco"}</Button>
            <Button onClick={() => preset(1, 1, 1)}>{en ? "Channel" : "Canal"}</Button>
            <Button onClick={() => preset(0.5, 1.5, -0.5)}>{en ? "Saddle" : "Silla"}</Button>
          </div>
          <Toggle label={en ? "Rotate to the eigenaxes" : "Girar a los ejes propios"} checked={eigenView} onChange={setEigenView} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`q = ${tx(a)}x^2 ${b < 0 ? '-' : '+'} ${tx(Math.abs(2 * b))}xy ${c < 0 ? '-' : '+'} ${tx(Math.abs(c))}y^2`} />
          <LiveTex tex={`\\phantom{q} = ${tx(e.l1)}\\,y_1^2 ${e.l2 < 0 ? '-' : '+'} ${tx(Math.abs(e.l2))}\\,y_2^2`} />
          <Readout label="$\lambda_1$" value={fmt(e.l1, 3)} color="var(--viz-2)" />
          <Readout label="$\lambda_2$" value={fmt(e.l2, 3)} color="var(--viz-3)" />
          <Readout label={en ? "Semiaxes $1/\\sqrt{\\abs{\\lambda_i}}$" : "Semiejes $1/\\sqrt{\\abs{\\lambda_i}}$"} value={`${Number.isFinite(s1) ? fmt(s1, 2) : '∞'}, ${Number.isFinite(s2) ? fmt(s2, 2) : '∞'}`} />
          <Readout label={en ? "Inertia $(n_+, n_-, n_0)$" : "Inercia $(n_+, n_-, n_0)$"} value={`(${inr.pos}, ${inr.neg}, ${inr.zero})`} emphasis />
          <Callout tone={inr.kind === 'indefinida' ? 'warn' : inr.zero > 0 ? 'info' : 'good'}>
            <RichText text={shapeText[inr.kind]} />
          </Callout>
        </>
      }
    >
      <div ref={ref}>
        <div style={{ padding: '0 2px 6px' }}>
          <Legend
            items={[
              { label: '$q > 0$', color: 'var(--div-pos)', kind: 'line' },
              { label: '$q < 0$', color: 'var(--div-neg)', kind: 'line' },
              { label: '$q = 0$', color: 'var(--ink-2)', kind: 'dash' },
              { label: (en ? 'axis of $\\lambda_1$' : 'eje de $\\lambda_1$'), color: 'var(--viz-2)', kind: 'arrow' },
              { label: (en ? 'axis of $\\lambda_2$' : 'eje de $\\lambda_2$'), color: 'var(--viz-3)', kind: 'arrow' },
            ]}
          />
        </div>
        <Plot x={[-ext, ext]} y={[-ext, ext]} height={narrow ? 340 : 430} xStep={1} yStep={1} ticks={!narrow} grid="major" ariaLabel={en ? "Level curves of the quadratic form" : "Curvas de nivel de la forma cuadrática"}>
          <HeatmapImage f={f} color={heat} resolution={narrow ? 90 : 130} opacity={0.75} />
          <Contours f={f} levels={LEVELS} color={levelColor} width={1.1} resolution={110} />
          <Contours f={f} levels={[-1, 1]} color={levelColor} width={2.6} resolution={140} />
          {zeroDirs.map((d, i) => (
            <InfiniteLine key={i} point={[0, 0]} direction={d} color="var(--ink-2)" width={1.4} dashed />
          ))}
          <InfiniteLine point={[0, 0]} direction={q1} color="var(--viz-2)" width={1} opacity={0.6} />
          <InfiniteLine point={[0, 0]} direction={q2} color="var(--viz-3)" width={1} opacity={0.6} />
          {Number.isFinite(s1) && s1 < ext * 1.3 && <Arrow to={[q1[0] * s1, q1[1] * s1]} color="var(--viz-2)" width={2.6} />}
          {Number.isFinite(s2) && s2 < ext * 1.3 && <Arrow to={[q2[0] * s2, q2[1] * s2]} color="var(--viz-3)" width={2.6} />}
          {Number.isFinite(s1) && s1 < ext * 0.95 && <Label at={[q1[0] * s1, q1[1] * s1]} tex="|\lambda_1|^{-1/2}\,\vb{q}_1" offset={[10, -4]} size={13} />}
          {Number.isFinite(s2) && s2 < ext * 0.95 && <Label at={[q2[0] * s2, q2[1] * s2]} tex="|\lambda_2|^{-1/2}\,\vb{q}_2" offset={[10, -4]} size={13} />}
        </Plot>
      </div>
    </Widget>
  );
}
