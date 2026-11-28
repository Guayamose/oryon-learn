import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  PointMark,
  Segment,
  Label,
  FunctionGraph,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  rng,
  type Vec2,
  type Mat2,
  type LegendItem,
} from '@/widgets/kit';
import { svd2, rot, mul2, apply2, diag2, wrapPi, tx, nf, deg, useMounted, useElementWidth, useAnimatedValue } from './lib';

/*
  Alinear dos nubes de puntos (Procrustes ortogonal y Kabsch).
  Pregunta: ¿qué rotación lleva una nube de puntos lo más cerca posible de otra, y por qué la respuesta sale de una SVD?
  La nube objetivo es la letra F girada (y, si se elige, reflejada) con ruido. El lector gira el modelo a mano y ve el error
  E(θ) = Σ‖Qxᵢ − yᵢ‖², que como función de θ es una sinusoide. «Kabsch» calcula la SVD de M = Σ yᵢxᵢᵀ y salta a la mejor
  rotación; con datos reflejados, el factor polar UVᵀ es una reflexión (det = −1) y hay que corregir el signo.
*/

// La letra F: un trazo vertical y dos horizontales (asimétrica respecto a cualquier espejo)
const STROKES: Vec2[][] = [
  [[-0.6, -1.3], [-0.6, -0.65], [-0.6, 0], [-0.6, 0.65], [-0.6, 1.3]],
  [[-0.6, 1.3], [0, 1.3], [0.6, 1.3], [1.15, 1.3]],
  [[-0.6, 0.15], [-0.05, 0.15], [0.5, 0.15]],
];
const RAW: Vec2[] = (() => {
  const seen = new Set<string>();
  const out: Vec2[] = [];
  for (const s of STROKES) for (const p of s) if (!seen.has(p.join())) (seen.add(p.join()), out.push(p));
  return out;
})();
const CENTER: Vec2 = [RAW.reduce((a, p) => a + p[0], 0) / RAW.length, RAW.reduce((a, p) => a + p[1], 0) / RAW.length];
const X: Vec2[] = RAW.map((p) => [p[0] - CENTER[0], p[1] - CENTER[1]]);
const idx = (p: Vec2) => RAW.findIndex((q) => q[0] === p[0] && q[1] === p[1]);
const STROKE_IDX = STROKES.map((s) => s.map(idx));
const FLIP: Mat2 = diag2(1, -1);
const THETA_TRUE = (118 * Math.PI) / 180;

type DataKind = 'rot' | 'refl';
const MODEL = 'var(--viz-2)';
const TARGET = 'var(--viz-1)';
const RESID = 'var(--ink-3)';

/** Interactivo de m02-l15: Procrustes ortogonal y algoritmo de Kabsch en el plano, con el caso en que la solución ingenua es una reflexión. */
export default function ProcrustesAlign({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 660 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [data, setData] = useState<DataKind>('rot');
  const [noise, setNoise] = useState(0.12);
  const [seed, setSeed] = useState(1);
  const [reflect, setReflect] = useState(false);
  const [theta, setTheta, animateTheta] = useAnimatedValue(0);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const narrow = width < 520;

  // nube objetivo: Y = R(θ₀) [F] X + ruido, y vuelta a centrar
  const Y: Vec2[] = useMemo(() => {
    const r = rng(seed * 101 + 7);
    const T = data === 'rot' ? rot(THETA_TRUE) : mul2(rot(THETA_TRUE), FLIP);
    const pts = X.map((p) => {
      const q = apply2(T, p);
      return [q[0] + noise * r.normal(), q[1] + noise * r.normal()] as Vec2;
    });
    const c: Vec2 = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
    return pts.map((p) => [p[0] - c[0], p[1] - c[1]] as Vec2);
  }, [data, noise, seed]);

  // M = Σ yᵢ xᵢᵀ y su SVD
  const M: Mat2 = useMemo(() => {
    const m: Mat2 = [
      [0, 0],
      [0, 0],
    ];
    X.forEach((x, i) => {
      const y = Y[i];
      m[0][0] += y[0] * x[0];
      m[0][1] += y[0] * x[1];
      m[1][0] += y[1] * x[0];
      m[1][1] += y[1] * x[1];
    });
    return m;
  }, [Y]);
  const S = svd2(M);
  const [u1, u2] = S.u;
  const [v1, v2] = S.v;
  const outer = (a: Vec2, b: Vec2, k = 1): Mat2 => [
    [k * a[0] * b[0], k * a[0] * b[1]],
    [k * a[1] * b[0], k * a[1] * b[1]],
  ];
  const add = (P: Mat2, Q: Mat2): Mat2 => [
    [P[0][0] + Q[0][0], P[0][1] + Q[0][1]],
    [P[1][0] + Q[1][0], P[1][1] + Q[1][1]],
  ];
  const Qpolar = add(outer(u1, v1), outer(u2, v2));
  const detPolar = Qpolar[0][0] * Qpolar[1][1] - Qpolar[0][1] * Qpolar[1][0];
  const dsign = detPolar < 0 ? -1 : 1;
  const Rk = add(outer(u1, v1), outer(u2, v2, dsign));
  const thetaKabsch = Math.atan2(Rk[1][0], Rk[0][0]);
  const thetaPolar = Math.atan2(Qpolar[1][0], Qpolar[0][0]);

  const Sx = X.reduce((a, p) => a + p[0] ** 2 + p[1] ** 2, 0);
  const Sy = Y.reduce((a, p) => a + p[0] ** 2 + p[1] ** 2, 0);
  const Erot = (t: number) => Sx + Sy - 2 * (Math.cos(t) * (M[0][0] + M[1][1]) + Math.sin(t) * (M[1][0] - M[0][1]));
  const Eref = (t: number) => Sx + Sy - 2 * (Math.cos(t) * (M[0][0] - M[1][1]) + Math.sin(t) * (M[1][0] + M[0][1]));
  const E = reflect ? Eref : Erot;
  const Q: Mat2 = reflect ? mul2(rot(theta), FLIP) : rot(theta);
  const QX = X.map((p) => apply2(Q, p));
  const eNow = E(theta);
  const eRot = Erot(thetaKabsch);
  const eOrth = detPolar < 0 ? Eref(thetaPolar) : eRot;
  const ampRot = Math.hypot(M[0][0] + M[1][1], M[1][0] - M[0][1]);
  const ampRef = Math.hypot(M[0][0] - M[1][1], M[1][0] + M[0][1]);
  const eMinFamily = Sx + Sy - 2 * (reflect ? ampRef : ampRot);
  const atOptimum = eNow - eMinFamily < 2e-3 * (Sx + Sy);

  const goKabsch = () => {
    setReflect(false);
    const target = theta + wrapPi(thetaKabsch - theta);
    animateTheta(target, 900, () => setTheta(wrapPi(target)));
  };
  const goPolar = () => {
    const wantReflect = detPolar < 0;
    setReflect(wantReflect);
    const target = theta + wrapPi(thetaPolar - theta);
    animateTheta(target, 900, () => setTheta(wrapPi(target)));
  };

  const legend: LegendItem[] = [
    { label: (en ? 'target ' : 'objetivo ') + '$\\vb{y}_i$', color: TARGET, kind: 'line' },
    { label: (en ? 'model ' : 'modelo ') + '$\\mat{Q}\\vb{x}_i$', color: MODEL, kind: 'line' },
    { label: (en ? "residuals" : "residuos"), color: RESID, kind: 'line' },
  ];
  const legendChart: LegendItem[] = [
    { label: (en ? 'rotations ' : 'rotaciones ') + '$\\mat{R}_\\theta$', color: 'var(--viz-1)', kind: 'line' },
    { label: (en ? 'reflections ' : 'reflexiones ') + '$\\mat{R}_\\theta\\mat{F}$', color: 'var(--viz-2)', kind: 'dash' },
  ];

  let callout: { tone: 'info' | 'good' | 'warn'; text: string };
  if (data === 'refl' && reflect && atOptimum)
    callout = { tone: 'warn', text: (en ? 'It fits better, but it is a reflection: $\\det\\mat{Q} = -1$. No rigid motion in the plane produces this pose. For a rotation, press “Kabsch”.' : 'Encaja mejor, pero es una reflexión: $\\det\\mat{Q} = -1$. Ningún movimiento rígido del plano produce esta pose. Si buscas una rotación, pulsa «Kabsch».') };
  else if (data === 'refl')
    callout = { tone: 'info', text: (en ? `Reflected data: the polar factor $\\mat{U}\\mat{V}\\T$ has $\\det = ${dsign}$. Kabsch changes the sign of $\\vb{u}_2\\vb{v}_2\\T$ and finds the best rotation, which fits worse than the reflection.` : `Datos reflejados: el factor polar $\\mat{U}\\mat{V}\\T$ tiene $\\det = ${dsign}$. Kabsch cambia el signo de $\\vb{u}_2\\vb{v}_2\\T$ y obtiene la mejor rotación, que encaja peor que la reflexión.`) };
  else if (atOptimum)
    callout = { tone: 'good', text: (en ? 'Minimum reached: what remains is noise. $\\mat{U}\\mat{V}\\T$ is already a rotation ($\\det = 1$) and agrees with Kabsch.' : 'Mínimo alcanzado: lo que queda es ruido. $\\mat{U}\\mat{V}\\T$ ya es una rotación ($\\det = 1$) y coincide con Kabsch.') };
  else callout = { tone: 'info', text: (en ? 'Rotate the model by hand. The curve below shows the error for every angle: a sinusoid with a single minimum.' : 'Gira el modelo a mano. La curva de abajo muestra el error para todos los ángulos: una sinusoide, con un único mínimo.') };

  const tScale = deg(theta);
  const yMax = (Sx + Sy + 2 * Math.max(ampRot, ampRef)) * 1.05;

  return (
    <Widget
      locale={locale}
      hint={en ? "Rotate the model with the $\\theta$ slider and observe the error. Then press “Kabsch”. Switch to reflected data and compare." : "Gira el modelo con el deslizador $\\theta$ y observa el error. Después pulsa «Kabsch». Cambia a datos reflejados y compara."}
      onReset={() => {
        setData('rot');
        setNoise(0.12);
        setSeed(1);
        setReflect(false);
        setTheta(0);
      }}
      controls={
        <>
          <Segmented
            label={en ? "Data" : "Datos"}
            value={data}
            onChange={(v) => {
              setData(v);
              setReflect(false);
              setTheta(0);
            }}
            options={[
              { value: 'rot', label: (en ? "Rotated" : "Girados") },
              { value: 'refl', label: (en ? "Rotated and reflected" : "Girados y reflejados") },
            ]}
          />
          <Slider label={en ? "Noise" : "Ruido"} value={noise} min={0} max={0.35} step={0.01} onChange={setNoise} />
          <Slider label={en ? "Model rotation $\\theta$" : "Giro del modelo $\\theta$"} value={((tScale + 540) % 360) - 180} min={-180} max={180} step={1} onChange={(v) => setTheta((v * Math.PI) / 180)} format={(v) => `${Math.round(v)}°`} color={MODEL} />
          <Toggle label={en ? "Reflect the model" : "Reflejar el modelo"} checked={reflect} onChange={setReflect} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button onClick={goKabsch} variant="primary">
              Kabsch
            </Button>
            <Button onClick={goPolar}>
              <RichText text={en ? "Polar factor $\\mat{U}\\mat{V}\\T$" : "Factor polar $\\mat{U}\\mat{V}\\T$"} />
            </Button>
            <Button onClick={() => setSeed((k) => k + 1)}>{en ? "New noise" : "Nuevo ruido"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{M} = \\textstyle\\sum_i \\vb{y}_i\\vb{x}_i\\T = \\begin{bmatrix} ${tx(M[0][0])} & ${tx(M[0][1])} \\\\ ${tx(M[1][0])} & ${tx(M[1][1])} \\end{bmatrix}`} />
          <Readout label={en ? "$\\sigma_1, \\sigma_2$ of $\\mat{M}$" : "$\\sigma_1, \\sigma_2$ de $\\mat{M}$"} value={`${nf(S.s[0])}, ${nf(S.s[1])}`} />
          <Readout label="$\det(\mat{U}\mat{V}\T)$" value={dsign > 0 ? '+1' : '−1'} emphasis />
          <Readout label={en ? "Current error $E$" : "Error actual $E$"} value={nf(eNow, 3)} color={MODEL} emphasis />
          <Readout label={en ? "Minimum $E$ with rotation" : "$E$ mín. con rotación"} value={`${nf(eRot, 3)} ${en ? "at" : "en"} ${nf(deg(thetaKabsch), 1)}°`} />
          <Readout label={en ? "Minimum $E$ with an orthogonal matrix" : "$E$ mín. con ortogonal"} value={nf(eOrth, 3)} />
          <Callout tone={callout.tone}>
            <RichText text={callout.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref}>
        <div style={{ padding: '0 2px 4px' }}>
          <Legend items={legend} />
        </div>
        <Plot x={[-2.3, 2.3]} y={[-2, 2]} height={narrow ? 300 : 360} ticks={false} grid="major" xStep={1} yStep={1} ariaLabel={en ? "Target point cloud and rotated model" : "Nube objetivo y modelo girado"}>
          {X.map((x, i) => (
            <Segment key={`r${i}`} from={QX[i]} to={Y[i]} color={RESID} width={1.4} opacity={0.75} />
          ))}
          {STROKE_IDX.map((s, k) => (
            <Curve key={`y${k}`} points={s.map((i) => Y[i])} color={TARGET} width={2} />
          ))}
          {STROKE_IDX.map((s, k) => (
            <Curve key={`m${k}`} points={s.map((i) => QX[i])} color={MODEL} width={2.4} />
          ))}
          {Y.map((p, i) => (
            <PointMark key={`py${i}`} at={p} r={4} color={TARGET} hollow />
          ))}
          {QX.map((p, i) => (
            <PointMark key={`pm${i}`} at={p} r={3.6} color={MODEL} />
          ))}
          <PointMark at={[0, 0]} r={3} color="var(--ink-2)" />
        </Plot>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 6, padding: '10px 4px 0' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--ink-2)' }}>
            <RichText text={en ? "Error $E(\\theta) = \\sum_i \\norm{\\mat{Q}\\vb{x}_i - \\vb{y}_i}^2$" : "Error $E(\\theta) = \\sum_i \\norm{\\mat{Q}\\vb{x}_i - \\vb{y}_i}^2$"} />
          </span>
          <Legend items={legendChart} />
        </div>
        <Plot x={[-Math.PI, Math.PI]} y={[0, yMax]} equal={false} height={narrow ? 120 : 140} grid="major" xStep={Math.PI / 2} yStep={yMax > 30 ? 10 : 5} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 22 }} ariaLabel={en ? "Error as a function of angle" : "Error en función del ángulo"}>
          <FunctionGraph f={Erot} color="var(--viz-1)" width={2} samples={200} />
          <FunctionGraph f={Eref} color="var(--viz-2)" width={1.8} dashed samples={200} />
          <PointMark at={[wrapPi(thetaKabsch), eRot]} r={3.5} color="var(--viz-1)" hollow />
          <PointMark at={[wrapPi(theta), eNow]} r={5} color={reflect ? 'var(--viz-2)' : 'var(--viz-1)'} />
          {['-180°', '-90°', '0°', '90°', '180°'].map((l, i) => (
            <Label key={l} at={[-Math.PI + (i * Math.PI) / 2, 0]} text={l.replace('-', '−')} offset={[i === 0 ? 14 : i === 4 ? -16 : 0, 12]} size={11} color="var(--ink-3)" />
          ))}
        </Plot>
      </div>
    </Widget>
  );
}
