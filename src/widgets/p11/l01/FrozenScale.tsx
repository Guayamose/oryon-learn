import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Plot, Arrow, DraggableVector, Parametric, InfiniteLine, PointMark, Label, Segmented, Readout, Legend, Callout, RichText, useNarrow, ROLE, type Vec2 } from '@/widgets/kit';
import { fmt, signed } from './lib';

/*
  Interactivo 3 de p11-l01: escala congelada frente a ablación.
  Pregunta: ¿por qué las barras de atribución directa suman exactamente el logit y, aun así, no predicen qué pasa si se
  quita un componente?
  Residual en d = 3. El centrado de LayerNorm borra la dirección (1, 1, 1), así que solo dibujamos el plano centrado
  (coordenadas en una base ortonormal de ese plano). Tres escrituras c₁, c₂, c₃ se encadenan y suman r; LayerNorm
  (γ = 1, β = 0, ε pequeño) lleva r a r̂ = r/s(r), sobre la circunferencia de radio √3. El logit es z = uᵀr̂ y la
  barra de cada escritura es d_k = uᵀc_k / s(r). Quitar una escritura cambia s: la barra no es el efecto de quitarla.
*/

const D = 3;
const EPS = 1e-5;
// Estado inicial: u unitario y c₁ casi ortogonal a u pero larga (barra pequeña positiva, gran efecto en la escala).
const INIT = { c1: [-2.22, 2.04] as Vec2, c2: [1, 0.5] as Vec2, c3: [-0.2, 0.4] as Vec2, u: [0.6, 0.8] as Vec2 };
const SUB = ['₁', '₂', '₃'];
const R3 = Math.sqrt(D);
const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
const scale = (r: Vec2) => Math.sqrt(dot(r, r) / D + EPS);
const hat = (r: Vec2): Vec2 => [r[0] / scale(r), r[1] / scale(r)];
const r2 = (x: number) => Math.round(x * 100) / 100;
const snap = (p: Vec2): Vec2 => [r2(p[0]), r2(p[1])];

type Ablate = 'none' | '0' | '1' | '2';
const COLORS = [ROLE.e1, ROLE.e2, ROLE.e3];

export default function FrozenScale({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [c, setC] = useState<Vec2[]>([INIT.c1, INIT.c2, INIT.c3]);
  const [u, setU] = useState<Vec2>(INIT.u);
  const [ablate, setAblate] = useState<Ablate>('0');
  const narrow = useNarrow();

  const r = add(add(c[0], c[1]), c[2]);
  const s = scale(r);
  const rh = hat(r);
  const z = dot(u, rh);
  const d = c.map((ck) => dot(u, ck) / s);
  const k = ablate === 'none' ? -1 : Number(ablate);
  const rp: Vec2 | null = k >= 0 ? [r[0] - c[k][0], r[1] - c[k][1]] : null;
  const zp = rp ? dot(u, hat(rp)) : null;
  const predicted = k >= 0 ? z - d[k] : null;
  const sp = rp ? scale(rp) : null;
  const tips = [c[0], add(c[0], c[1]), r];
  const origins: Vec2[] = [[0, 0], tips[0], tips[1]];
  const bmax = Math.max(0.5, ...d.map(Math.abs), Math.abs(z), zp != null ? Math.abs(zp) : 0);

  const setK = (i: number) => (v: Vec2) => setC((prev) => prev.map((x, j) => (j === i ? snap(v) : x)));
  const reset = () => { setC([INIT.c1, INIT.c2, INIT.c3]); setU(INIT.u); setAblate('0'); };

  const bar = (label: string, v: number, color: string, ghost = false) => {
    const w = (50 * Math.min(Math.abs(v), bmax)) / bmax;
    return (
      <div key={label} style={{ display: 'grid', gridTemplateColumns: narrow ? '7.4rem minmax(0, 1fr) 3rem' : '9.5rem minmax(0, 1fr) 3.4rem', gap: 8, alignItems: 'center', fontSize: narrow ? '0.8rem' : '0.84rem' }}>
        <span style={{ color: 'var(--ink)', whiteSpace: 'nowrap' }}>{label}</span>
        <div style={{ position: 'relative', height: 12, minWidth: 0 }}>
          <div style={{ position: 'absolute', left: '50%', top: -2, bottom: -2, width: 1, background: 'var(--viz-axis)' }} />
          <div style={{ position: 'absolute', top: 1, height: 10, borderRadius: 2, background: color, opacity: ghost ? 0.45 : 1, left: v >= 0 ? '50%' : `${(50 - w).toFixed(2)}%`, width: `${w.toFixed(2)}%` }} />
        </div>
        <span style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right', color: 'var(--ink)' }}>{signed(v, 2)}</span>
      </div>
    );
  };

  return (
    <Widget locale={localeOverride}
      onReset={reset}
      hint={en?'Drag the tips of $\\vb{c}_1, \\vb{c}_2, \\vb{c}_3$ and readout direction $\\vb{u}$. Choose a write to remove and compare its bar prediction with the resulting logit.':'Arrastra las puntas de $\\vb{c}_1, \\vb{c}_2, \\vb{c}_3$ y la dirección de lectura $\\vb{u}$. Elige qué escritura quitar y compara la predicción de su barra con el logit que de verdad resulta.'}
      controls={<>
        <Segmented label={en?'Remove a write':'Quitar una escritura'} value={ablate} onChange={setAblate} options={[
          { value: 'none', label: en?'None':'Ninguna' }, { value: '0', label: '$\\vb{c}_1$' }, { value: '1', label: '$\\vb{c}_2$' }, { value: '2', label: '$\\vb{c}_3$' }]} />
      </>}
      readouts={<>
        <Readout label={en?'Scale $s(\\vb{r})$':'Escala $s(\\vb{r})$'} value={fmt(s, 3)} />
        <Readout label="Logit $z = \vb{u}\T\hat{\vb{r}}$" value={fmt(z, 3)} emphasis />
        <Readout label="$\sum_k d_k$" value={fmt(d[0] + d[1] + d[2], 3)} />
        {k >= 0 && sp != null && zp != null && predicted != null && <>
          <Readout label={en?'Scale after removal':'Escala tras quitar'} value={fmt(sp, 3)} />
          <Readout label={en?'Prediction $z - d_k$':'Predicción $z - d_k$'} value={fmt(predicted, 3)} />
          <Readout label={en?'Actual logit without the write':'Logit real sin la escritura'} value={fmt(zp, 3)} color="var(--viz-5)" emphasis />
          <Callout tone={Math.sign(zp - z) !== Math.sign(-d[k]) && Math.abs(d[k]) > 1e-3 ? 'warn' : Math.abs(zp - predicted) > 0.1 ? 'info' : 'good'}>
            {Math.sign(zp - z) !== Math.sign(-d[k]) && Math.abs(d[k]) > 1e-3
              ? (en ? `The c${SUB[k]} bar is ${d[k] > 0 ? 'positive' : 'negative'}, but removing it makes the logit ${zp > z ? 'rise' : 'fall'}: scale changed from ${fmt(s, 2)} to ${fmt(sp, 2)}.` : `La barra de c${SUB[k]} es ${d[k] > 0 ? 'positiva' : 'negativa'}, pero al quitarla el logit ${zp > z ? 'sube' : 'baja'}: la escala ha cambiado de ${fmt(s, 2)} a ${fmt(sp, 2)}.`)
              : Math.abs(zp - predicted) > 0.1
                ? (en ? `The sign matches, but the bar is off by ${fmt(Math.abs(zp - predicted), 2)}: scale changes from ${fmt(s, 2)} to ${fmt(sp, 2)}.` : `El signo coincide, pero la barra se equivoca en ${fmt(Math.abs(zp - predicted), 2)}: la escala pasa de ${fmt(s, 2)} a ${fmt(sp, 2)}.`)
                : (en?'Here scale barely changes and the bar predicts the effect well. This is a special case, not the rule.':'Aquí la escala apenas cambia y la barra predice bien el efecto. Es un caso particular, no la regla.')}
          </Callout>
        </>}
      </>}
    >
      <Plot x={[-3.4, 3.4]} y={[-2.3, 3.7]} height={narrow ? 330 : 430} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en?'Centered residual plane with three writes, their sum and LayerNorm output':'Plano centrado del residual con tres escrituras, su suma y la salida de LayerNorm'}>
        <Parametric f={(t) => [R3 * Math.cos(t), R3 * Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.25} dashed />
        <InfiniteLine point={[0, 0]} direction={u} color={ROLE.v} width={1} opacity={0.35} />
        {rp && <Arrow to={rp} color="var(--ink-3)" width={1.75} dashed />}
        {rp && <Arrow to={hat(rp)} color="var(--viz-5)" width={2.5} label="\hat{\vb{r}}'" labelOffset={hat(rp)[0] >= 0 ? [8, 14] : [-30, 14]} />}
        <Arrow to={r} color="var(--ink-2)" width={1.75} />
        <Label at={[r[0] * 0.6, r[1] * 0.6]} tex="\vb{r}" offset={r[0] >= 0 ? [-22, -4] : [8, -2]} color="var(--ink-2)" />
        <Arrow to={rh} color="var(--viz-1)" width={3} label="\hat{\vb{r}}" labelOffset={rh[0] >= 0 ? [8, -12] : [-26, -12]} />
        <PointMark at={[(dot(u, rh) * u[0]) / dot(u, u), (dot(u, rh) * u[1]) / dot(u, u)]} color="var(--viz-1)" r={3.5} hollow />
        {c.map((ck, i) => (
          <DraggableVector key={i} origin={origins[i]} value={ck} onChange={setK(i)} color={COLORS[i]}
            label={`\\vb{c}_${i + 1}`} labelOffset={i === 2 ? [-30, -8] : ck[0] >= 0 ? [10, 4] : [-28, -10]} name={`${en?'tip of':'punta de'} c${i + 1}`} />
        ))}
        <DraggableVector value={u} onChange={(p) => setU(snap(Math.hypot(p[0], p[1]) < 0.2 ? u : p))} color={ROLE.v} label="\vb{u}" labelOffset={[8, 16]} name={en?'readout direction u':'dirección de lectura u'} />
      </Plot>
      <div style={{ display: 'grid', gap: 4, margin: '0.6rem 0 0.2rem', minWidth: 0 }}>
        <div style={{ font: '600 0.82rem var(--font-sans)', color: 'var(--ink-2)' }}><RichText text={en?'Bars $d_k$ with frozen scale, and what happens when a write is removed':'Barras $d_k$ con la escala congelada, y lo que pasa al quitar una escritura'} /></div>
        {d.map((v, i) => bar(`c${SUB[i]}`, v, COLORS[i]))}
        {bar(en?'sum of bars = z':'suma de barras = z', z, 'var(--viz-1)')}
        {k >= 0 && predicted != null && zp != null && <>
          {bar(`${en?'prediction':'predicción'} z − d${SUB[k]}`, predicted, 'var(--ink-3)', true)}
          {bar(`${en?'actual z without':'z real sin'} c${SUB[k]}`, zp, 'var(--viz-5)')}
        </>}
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend items={[
          { label: '$\\vb{c}_1$', color: COLORS[0], kind: 'arrow' },
          { label: '$\\vb{c}_2$', color: COLORS[1], kind: 'arrow' },
          { label: en?'$\\vb{c}_3$ (chained writes)':'$\\vb{c}_3$ (escrituras encadenadas)', color: COLORS[2], kind: 'arrow' },
          { label: en?'readout direction $\\vb{u}$':'dirección de lectura $\\vb{u}$', color: ROLE.v, kind: 'arrow' },
          { label: 'residual $\\vb{r} = \\sum_k \\vb{c}_k$', color: 'var(--ink-2)', kind: 'arrow' },
          { label: en?'LayerNorm output $\\hat{\\vb{r}}$':'salida de LayerNorm $\\hat{\\vb{r}}$', color: 'var(--viz-1)', kind: 'arrow' },
          { label: en?'after removing a write':'tras quitar una escritura', color: 'var(--viz-5)', kind: 'arrow' },
          { label: en?'circle of radius $\\sqrt{3}$':'circunferencia de radio $\\sqrt{3}$', color: 'var(--ink-3)', kind: 'dash' },
        ]} />
      </div>
    </Widget>
  );
}
