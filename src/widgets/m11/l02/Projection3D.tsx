import { useState } from 'react';
import { Line as DreiLine } from '@react-three/drei';
import {
  Widget,
  Slider,
  Readout,
  Callout,
  ControlGroup,
  RichText,
  Legend,
  Plot,
  PointMark,
  Segment,
  FunctionGraph,
  useThemeTokens,
  useNarrow,
  num,
  ROLE,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D, PlaneSpan } from '@/widgets/kit/Scene3D';
import { symEig, PlotText } from './lib';
import { TipHandle, OrbitTarget, WheelZoomWithModifier } from './lib3d';

/*
  Interactivo 1 de m11-l02: la regresión como proyección.
  Pregunta: ¿qué hace mínimos cuadrados con n = 3 observaciones y dos columnas, 1 y x?
  En R³ (una coordenada por observación) el vector y se proyecta sobre el plano col(X) = span{1, x}: ŷ es el pie
  de la perpendicular y el residuo es ortogonal al plano (Xᵀr = 0). Al lado, las mismas tres observaciones vistas
  como puntos (x_i, y_i) con la recta ajustada: los residuos verticales son las componentes del vector residuo.
  El deslizador «dispersión de x» acerca los x_i a su media: con dispersión 0 la columna x es 0.5·1, el plano
  colapsa en una recta, ŷ sigue siendo única pero hay infinitos coeficientes; se muestra la familia de rectas y
  la de norma mínima (la que devuelve lstsq). Todo se calcula aquí: β⁺ = V diag(1/λ) Vᵀ Xᵀy con XᵀX = V Λ Vᵀ.
*/

// residuo inicial de norma 1.5 (el anterior, 1.0, quedaba casi oculto tras ŷ en la vista inicial)
const Y_INIT: Vec3 = [0.3, 2.8, 1.6];
const S_INIT = 1;
const XC = 0.5; // media de los x_i
const xsOf = (s: number): Vec3 => [XC - 1.5 * s, XC, XC + 1.5 * s];

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3) => Math.sqrt(dot(a, a));
const unit = (a: Vec3): Vec3 => {
  const n = norm(a);
  return n < 1e-12 ? [0, 0, 0] : scale(a, 1 / n);
};
const clampY = (v: number) => Math.max(-1, Math.min(3, Math.round(v * 20) / 20));

export default function Projection3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const narrow = useNarrow();
  const [y, setY] = useState<Vec3>(Y_INIT);
  const [s, setS] = useState(S_INIT);

  const xs = xsOf(s);
  const ones: Vec3 = [1, 1, 1];
  // XᵀX y Xᵀy
  const Sx = xs[0] + xs[1] + xs[2];
  const Sxx = dot(xs, xs);
  const c: [number, number] = [y[0] + y[1] + y[2], dot(xs, y)];
  const e = symEig(3, Sx, Sxx);
  const collinear = e.l2 < 1e-9 * e.l1;
  // solución de norma mínima (pseudoinversa): solo las direcciones con autovalor no nulo
  const comp = (v: [number, number], l: number) => (v[0] * c[0] + v[1] * c[1]) / l;
  let beta: [number, number] = [comp(e.v1, e.l1) * e.v1[0], comp(e.v1, e.l1) * e.v1[1]];
  if (!collinear) beta = [beta[0] + comp(e.v2, e.l2) * e.v2[0], beta[1] + comp(e.v2, e.l2) * e.v2[1]];
  const yhat: Vec3 = [0, 1, 2].map((k) => beta[0] + beta[1] * xs[k]) as Vec3;
  const r = sub(y, yhat);
  const XtR: [number, number] = [r[0] + r[1] + r[2], dot(xs, r)];
  const kappa = collinear ? Infinity : e.l1 / e.l2;
  // dirección del núcleo de X (solo con colinealidad): β0 + 0.5 β1 constante
  const nullDir = e.v2;

  // geometría 3D
  const q1 = unit(ones);
  const xc = sub(xs, scale(ones, Sx / 3));
  const q2 = unit(xc);
  const R = r;
  const rHat = unit(R);
  const inPlane = unit(norm(yhat) > 0.3 ? yhat : q1);
  const a = 0.2;
  const corner = [add(yhat, scale(inPlane, a)), add(add(yhat, scale(inPlane, a)), scale(rHat, a)), add(yhat, scale(rHat, a))] as Vec3[];
  const tip = (v: Vec3, k = 0.3): Vec3 => (norm(v) < 1e-6 ? v : add(v, scale(v, k / norm(v))));

  const reset = () => {
    setY(Y_INIT);
    setS(S_INIT);
  };

  const status = collinear
    ? {
        tone: 'warn' as const,
        text: en ? 'The two columns are parallel: $\\vb{x} = 0.5\\cdot\\vb{1}$. The projection $\\hat{\\vb{y}}$ remains unique, but any line through $(0.5, \\bar y)$ produces it. The pseudoinverse chooses the minimum-norm coefficients.' : 'Las dos columnas son paralelas: $\\vb{x} = 0.5\\cdot\\vb{1}$. La proyección $\\hat{\\vb{y}}$ sigue siendo única, pero cualquier recta que pase por $(0.5, \\bar y)$ la produce. La pseudoinversa elige la de coeficientes de norma mínima.',
      }
    : kappa > 200
      ? { tone: 'warn' as const, text: en ? 'Nearly parallel columns: $\\mat{X}\\T\\mat{X}$ is ill-conditioned and a small change in $\\vb{y}$ changes the slope greatly.' : 'Columnas casi paralelas: $\\mat{X}\\T\\mat{X}$ está mal condicionada y una pequeña variación de $\\vb{y}$ cambia mucho la pendiente.' }
      : { tone: 'good' as const, text: en ? 'The residual is perpendicular to the plane: $\\mat{X}\\T\\vb{r} = \\vb{0}$ (the normal equations).' : 'El residuo es perpendicular al plano: $\\mat{X}\\T\\vb{r} = \\vb{0}$ (las ecuaciones normales).' };

  const plotH = narrow ? 230 : 270;

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Drag the tip of $\\vb{y}$ (or use the sliders) and rotate the scene by dragging the background; then move the spread of $x$ to 0.' : 'Arrastra la punta de $\\vb{y}$ (o usa los deslizadores) y gira la escena arrastrando el fondo; después lleva la dispersión de $x$ a 0.'}
      controls={
        <>
          <ControlGroup title={en ? 'Responses $\\vb{y}$' : 'Respuestas $\\vb{y}$'}>
            {[0, 1, 2].map((k) => (
              <Slider key={k} label={`$y_${k + 1}$`} value={y[k]} min={-1} max={3} step={0.05} color={ROLE.u} onChange={(v) => setY(y.map((cc, j) => (j === k ? v : cc)) as Vec3)} />
            ))}
          </ControlGroup>
          <Slider label={en ? 'Spread of $x$' : 'Dispersión de $x$'} value={s} min={0} max={1.2} step={0.01} color={ROLE.e2} onChange={setS} />
        </>
      }
      readouts={
        <>
          <Readout label="$\vb{x}$" value={`(${xs.map((v) => num(v, 2)).join(', ')})`} color={ROLE.e2} />
          <Readout label={collinear ? (en ? 'minimum-norm $\\hat{\\beta}$' : '$\\hat{\\beta}$ de norma mínima') : '$\\hat{\\beta} = (b, w)$'} value={`(${num(beta[0], 3)}, ${num(beta[1], 3)})`} emphasis />
          <Readout label="$\hat{\vb{y}}$" value={`(${yhat.map((v) => num(v, 2)).join(', ')})`} color={ROLE.w} />
          <Readout label="$\mat{X}\T\vb{r}$" value={`(${num(XtR[0], 4)}, ${num(XtR[1], 4)})`} />
          <Readout label="$\norm{\vb{r}}^2$" value={num(dot(r, r), 3)} />
          <Readout label="$\kappa(\mat{X}\T\mat{X})$" value={Number.isFinite(kappa) ? (kappa < 1e4 ? num(kappa, 1) : kappa.toExponential(1)) : '∞'} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: '$\\vb{y}$', color: ROLE.u, kind: 'arrow' },
            { label: '$\\hat{\\vb{y}} = \\mat{X}\\hat{\\beta}$', color: ROLE.w, kind: 'arrow' },
            { label: en ? 'residual $\\vb{r}$' : 'residuo $\\vb{r}$', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'column $\\vb{1}$' : 'columna $\\vb{1}$', color: ROLE.e1, kind: 'arrow' },
            { label: en ? 'column $\\vb{x}$' : 'columna $\\vb{x}$', color: ROLE.e2, kind: 'arrow' },
            { label: '$\\operatorname{col}(\\mat{X})$', color: 'var(--viz-4)', kind: 'area' },
          ]}
        />
      </div>
      <Scene3D height={narrow ? 340 : 400} extent={3} grid={false} axisLabels={false} camera={narrow ? [8.3, 0.7, 5.5] : [7.5, 0.6, 5.0]} ariaLabel={en ? 'Vector y, its projection onto the plane spanned by columns 1 and x, and the perpendicular residual' : 'El vector y, su proyección sobre el plano generado por las columnas 1 y x, y el residuo perpendicular'}>
        <WheelZoomWithModifier />
        <OrbitTarget target={[0.7, 0.9, 0.8]} />
        <Label3D at={[3.3, 0, 0]} text="obs. 1" color={t.ink2} />
        <Label3D at={[0, 3.3, 0]} text="obs. 2" color={t.ink2} />
        <Label3D at={[0, 0, 3.3]} text="obs. 3" color={t.ink2} />
        {collinear ? (
          <DreiLine points={[scale(q1, -3.4), scale(q1, 3.4)]} color={t.viz[3]} lineWidth={4} />
        ) : (
          <PlaneSpan u={q1} v={q2} color={t.viz[3]} extent={3} opacity={0.17} />
        )}
        <Arrow3D to={ones} color={t.viz[1]} width={0.035} />
        <Label3D at={tip(ones, 0.25)} tex="\vb{1}" color={t.viz[1]} />
        {norm(xs) > 1e-3 && <Arrow3D to={xs} color={t.viz[2]} width={0.035} />}
        <Label3D at={tip(xs, 0.3)} tex="\vb{x}" color={t.viz[2]} />
        <Arrow3D to={y} color={t.viz[0]} width={0.04} />
        <Label3D at={tip(y, 0.32)} tex="\vb{y}" color={t.viz[0]} />
        {norm(yhat) > 1e-3 && <Arrow3D to={yhat} color={t.viz[4]} width={0.042} />}
        {norm(yhat) > 0.25 && <Label3D at={tip(yhat, 0.4)} tex="\hat{\vb{y}}" color={t.viz[4]} />}
        {norm(R) > 1e-3 && <DreiLine points={[yhat, y]} color={t.ink2} lineWidth={2} dashed dashSize={0.09} gapSize={0.06} />}
        {norm(R) > 0.3 && <DreiLine points={corner} color={t.ink2} lineWidth={1.4} />}
        <TipHandle pos={y} color={t.viz[0]} onChange={(v) => setY(v.map(clampY) as Vec3)} />
      </Scene3D>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? 'The same three observations as points $(x_i, y_i)$ and the fitted line' : 'Las mismas tres observaciones como puntos $(x_i, y_i)$ y la recta ajustada'} />
      </div>
      <Plot x={[-1.4, 2.4]} y={[-1.2, 3.4]} equal={false} height={plotH} grid="major" xStep={0.5} yStep={1} ariaLabel={en ? 'The three points and least-squares line' : 'Los tres puntos y la recta de mínimos cuadrados'}>
        {collinear &&
          [-3, -2, -1, 1, 2, 3].map((k) => {
            const bb: [number, number] = [beta[0] + k * 0.7 * nullDir[0], beta[1] + k * 0.7 * nullDir[1]];
            return <FunctionGraph key={k} f={(x) => bb[0] + bb[1] * x} color={ROLE.w} width={1} opacity={0.3} />;
          })}
        <FunctionGraph f={(x) => beta[0] + beta[1] * x} color={ROLE.w} width={2.25} />
        {[0, 1, 2].map((k) => (
          <Segment key={`r${k}`} from={[xs[k], yhat[k]]} to={[xs[k], y[k]]} color="var(--ink-2)" width={1.5} dashed />
        ))}
        {[0, 1, 2].map((k) => (
          <g key={`p${k}`}>
            <PointMark at={[xs[k], y[k]]} color={ROLE.u} r={5} />
            <PlotText at={[xs[k], y[k]]} offset={[collinear ? 12 + 10 * k : 0, -14]}>
              {`${k + 1}`}
            </PlotText>
          </g>
        ))}
      </Plot>
    </Widget>
  );
}
