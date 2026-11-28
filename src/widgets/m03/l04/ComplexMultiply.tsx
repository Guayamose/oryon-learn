import { useState } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  Parametric,
  Polygon,
  Curve,
  PointMark,
  Draggable,
  Slider,
  Segmented,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  num,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { sci, tn, Cross, PlotText } from './lib';

/*
  Interactivo de m03-l04: multiplicar complejos es girar y escalar.
  Pregunta: ¿qué hace geométricamente el producto zw, y por qué la serie geométrica Σ zᵏ converge en un disco?
  Modo «producto»: el usuario arrastra z y w; zw se dibuja con los ángulos de los tres y los dos triángulos
  semejantes (0, 1, z) y (0, w, zw): multiplicar por w lleva el primero al segundo, girando arg w y escalando |w|.
  Modo «potencias»: las potencias zᵏ forman una espiral que se cierra si |z| < 1 y se abre si |z| > 1, y las sumas
  parciales de Σ zᵏ llegan a 1/(1 − z) exactamente cuando z está dentro del disco unidad.
*/

type Mode = 'prod' | 'pow';
type Cx = [number, number];
const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const mod = (a: Cx) => Math.hypot(a[0], a[1]);
const argDeg = (a: Cx) => (Math.atan2(a[1], a[0]) * 180) / Math.PI;
const wrapDeg = (d: number) => {
  let v = ((d + 180) % 360 + 360) % 360 - 180;
  if (v === -180) v = 180;
  return v;
};
const polar = (a: Cx) => `${num(mod(a), 2)} ∠ ${num(argDeg(a), 1)}°`;
/** a + bi en LaTeX, con dos decimales sin ceros sobrantes */
const short = (v: number) => tn(v).replace(/\.?0+$/, '');
const cxTex = (a: Cx) => `${short(a[0])} ${a[1] < 0 ? '-' : '+'} ${short(Math.abs(a[1]))}i`;
/** desplazamiento en píxeles de la etiqueta de un vector, en la dirección del propio vector */
const along = (a: Cx, d = 16): Vec2 => {
  const m = mod(a) || 1;
  return [Math.round((d * a[0]) / m), Math.round((-d * a[1]) / m)];
};

const ZC = ROLE.e1;
const WC = ROLE.e2;
const PC = ROLE.w;
const SC = ROLE.u;
const X: [number, number] = [-2.6, 2.6];
const Y: [number, number] = [-1.6, 2.6];
const Z0: Vec2 = [1.3, 0.75];
const W0: Vec2 = [0.5, 1.2];
const ZP0: Vec2 = [0.62, 0.55];

function Arc({ r, a0, a1, color, width = 2 }: { r: number; a0: number; a1: number; color: string; width?: number }) {
  const lo = Math.min(a0, a1);
  const hi = Math.max(a0, a1);
  if (hi - lo < 1e-3) return null;
  return <Parametric f={(t) => [r * Math.cos(t), r * Math.sin(t)]} t={[lo, hi]} color={color} width={width} samples={60} />;
}

export default function ComplexMultiply({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('prod');
  const [z, setZ] = useState<Vec2>(Z0);
  const [w, setW] = useState<Vec2>(W0);
  const [zp, setZp] = useState<Vec2>(ZP0);
  const [N, setN] = useState(12);

  const clamp = (p: Vec2): Vec2 => [Math.round(Math.max(-2.4, Math.min(2.4, p[0])) * 100) / 100, Math.round(Math.max(-1.4, Math.min(2.4, p[1])) * 100) / 100];
  const zw = cmul(z, w);
  const tz = Math.atan2(z[1], z[0]);
  const tw = Math.atan2(w[1], w[0]);
  const sumArg = wrapDeg(argDeg(z) + argDeg(w));

  // potencias y sumas parciales de la serie geométrica
  const pows: Cx[] = [[1, 0]];
  for (let k = 1; k <= N; k++) pows.push(cmul(pows[k - 1], zp));
  const sums: Cx[] = [[0, 0]];
  for (let k = 0; k <= N; k++) sums.push([sums[k][0] + pows[k][0], sums[k][1] + pows[k][1]]);
  const SN = sums[N + 1];
  const den: Cx = [1 - zp[0], -zp[1]];
  const d2 = den[0] ** 2 + den[1] ** 2;
  const lim: Cx = [den[0] / d2, -den[1] / d2];
  const rz = mod(zp);
  const inside = rz < 1;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setMode('prod');
        setZ(Z0);
        setW(W0);
        setZp(ZP0);
        setN(12);
      }}
      hint={mode === 'prod' ? (en ? 'Drag $z$ and $w$. Move $w$ to $i$ (point $(0, 1)$) and see what happens to $zw$.' : 'Arrastra $z$ y $w$. Lleva $w$ hasta $i$ (el punto $(0, 1)$) y mira qué le pasa a $zw$.') : (en ? 'Drag $z$ inside and outside the unit circle and increase the number of terms.' : 'Arrastra $z$ dentro y fuera del círculo unidad y sube el número de términos.')}
      controls={
        <>
          <Segmented
            label={en ? 'View' : 'Qué mirar'}
            value={mode}
            options={[
              { value: 'prod', label: en ? 'Product zw' : 'Producto zw' },
              { value: 'pow', label: en ? 'Powers zᵏ' : 'Potencias zᵏ' },
            ]}
            onChange={(v) => setMode(v as Mode)}
          />
          {mode === 'pow' && <Slider label={en ? 'Terms $N$' : 'Términos $N$'} value={N} min={1} max={40} step={1} onChange={setN} format={(v) => String(v)} />}
        </>
      }
      readouts={
        mode === 'prod' ? (
          <>
            <LiveTex tex={`\\begin{aligned} zw &= (${cxTex(z)})(${cxTex(w)}) \\\\ &= ${cxTex(zw)} \\end{aligned}`} />
            <Readout label={en ? '$z$ (modulus ∠ argument)' : '$z$ (módulo ∠ argumento)'} value={polar(z)} color={ZC} />
            <Readout label="$w$" value={polar(w)} color={WC} />
            <Readout label="$zw$" value={polar(zw)} color={PC} emphasis />
            <Readout label="$|z|\,|w|$" value={num(mod(z) * mod(w), 2)} />
            <Readout label="$\arg z + \arg w$" value={`${num(sumArg, 1)}°`} />
            <Callout tone="info">
              <RichText text={en ? 'Triangles $(0, 1, z)$ and $(0, w, zw)$ are similar: multiplying by $w$ rotates the first by $\\arg w$ and scales it by $|w|$.' : 'El triángulo $(0, 1, z)$ y el triángulo $(0, w, zw)$ son semejantes: multiplicar por $w$ gira el primero $\\arg w$ y lo escala por $|w|$.'} />
            </Callout>
          </>
        ) : (
          <>
            <Readout label="$|z|$" value={num(rz, 3)} color={ZC} emphasis />
            <Readout label={`$|z|^{${N}}$`} value={sci(rz ** N)} />
            <Readout label={`$S_{${N}} = \\sum_{k=0}^{${N}} z^k$`} value={`${num(SN[0], 3)} ${SN[1] < 0 ? '−' : '+'} ${num(Math.abs(SN[1]), 3)}i`} color={SC} />
            <Readout label="$1/(1 - z)$" value={`${num(lim[0], 3)} ${lim[1] < 0 ? '−' : '+'} ${num(Math.abs(lim[1]), 3)}i`} color={PC} />
            <Readout label={`$|S_{${N}} - 1/(1 - z)| = |z|^{${N + 1}}/|1 - z|$`} value={sci(mod([SN[0] - lim[0], SN[1] - lim[1]]))} />
            <Callout tone={inside ? 'good' : 'warn'}>
              <RichText
                text={
                  inside
                    ? (en ? '$|z| < 1$: the power spiral closes toward 0 and partial sums reach $1/(1 - z)$. The convergence set of $\\sum z^k$ is the unit disk.' : '$|z| < 1$: la espiral de potencias se cierra hacia 0 y las sumas parciales llegan a $1/(1 - z)$. El conjunto de convergencia de $\\sum z^k$ es el disco unidad.')
                    : (en ? '$|z| \\ge 1$: powers do not tend to 0 and the series diverges, even though $1/(1 - z)$ still exists (except at $z = 1$).' : '$|z| \\ge 1$: las potencias no tienden a 0 y la serie diverge, aunque $1/(1 - z)$ siga existiendo (salvo en $z = 1$).')
                }
              />
            </Callout>
          </>
        )
      }
    >
      <Plot x={X} y={Y} height={420} grid="major" xStep={1} yStep={1} ariaLabel={mode === 'prod' ? (en ? 'Product of two complex numbers' : 'Producto de dos números complejos') : (en ? 'Powers of z and geometric-series sums' : 'Potencias de z y sumas de la serie geométrica')}>
        <Parametric f={(t) => [Math.cos(t), Math.sin(t)]} t={[0, 2 * Math.PI]} color="var(--ink-3)" width={1.25} dashed />
        <PlotText at={[X[1], 0]} anchor="end" offset={[-6, -10]}>
          Re
        </PlotText>
        <PlotText at={[0, Y[1]]} anchor="start" offset={[8, 10]}>
          Im
        </PlotText>
        {mode === 'prod' ? (
          <>
            <Polygon points={[[0, 0], [1, 0], z]} fill={ZC} fillOpacity={0.14} stroke={ZC} width={1} />
            <Polygon points={[[0, 0], w, zw as Vec2]} fill={PC} fillOpacity={0.12} stroke={PC} width={1} />
            <Arc r={0.32} a0={0} a1={tz} color={ZC} />
            <Arc r={0.46} a0={0} a1={tw} color={WC} />
            <Arc r={0.6} a0={0} a1={tz + tw} color={PC} />
            <PointMark at={[1, 0]} color="var(--ink-2)" r={3.5} />
            <Arrow to={zw as Vec2} color={PC} width={2.5} label="zw" labelOffset={along(zw, 18)} />
            <Arrow to={z} color={ZC} width={2} headSize={8} />
            <Arrow to={w} color={WC} width={2} headSize={8} />
            <Draggable value={z} onChange={(p) => setZ(clamp(p))} constrain={clamp} color={ZC} r={7} label="z" labelOffset={along(z)} name={en ? 'number z' : 'número z'} />
            <Draggable value={w} onChange={(p) => setW(clamp(p))} constrain={clamp} color={WC} r={7} label="w" labelOffset={along(w)} name={en ? 'number w' : 'número w'} />
          </>
        ) : (
          <>
            <Curve points={pows as Vec2[]} color={ZC} width={1.25} opacity={0.6} />
            {pows.map((p, k) => (
              <PointMark key={k} at={p as Vec2} color={ZC} r={k === 0 ? 3.5 : 2.75} />
            ))}
            <Curve points={sums as Vec2[]} color={SC} width={2} />
            <PointMark at={SN as Vec2} color={SC} r={4.5} />
            {d2 > 1e-6 && <Cross at={lim as Vec2} color={PC} />}
            <Draggable value={zp} onChange={(p) => setZp(clamp(p))} constrain={clamp} color={ZC} r={7} label="z" labelOffset={along(zp)} name={en ? 'number z' : 'número z'} />
          </>
        )}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={
            mode === 'prod'
              ? [
                  { label: en ? '$z$ and its angle' : '$z$ y su ángulo', color: ZC, kind: 'line' },
                  { label: en ? '$w$ and its angle' : '$w$ y su ángulo', color: WC, kind: 'line' },
                  { label: en ? '$zw$: angles added' : '$zw$: ángulos sumados', color: PC, kind: 'line' },
                  { label: en ? 'unit circle' : 'círculo unidad', color: 'var(--ink-3)', kind: 'dash' },
                ]
              : [
                  { label: en ? 'powers $z^k$' : 'potencias $z^k$', color: ZC, kind: 'dot' },
                  { label: en ? 'partial sums $S_N$' : 'sumas parciales $S_N$', color: SC, kind: 'line' },
                  { label: en ? 'limit $1/(1 - z)$' : 'límite $1/(1 - z)$', color: PC, kind: 'dot' },
                  { label: en ? 'unit circle' : 'círculo unidad', color: 'var(--ink-3)', kind: 'dash' },
                ]
          }
        />
      </div>
    </Widget>
  );
}
