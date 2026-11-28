import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, InfiniteLine, PointMark, Slider, Toggle, Button, Readout, Callout, RichText, Legend, ControlGroup, type Vec2 } from '@/widgets/kit';
import { makeRng, nf, useMounted } from './lib';

/*
  Residuos verticales frente a perpendiculares.
  Pregunta: ¿qué recta minimiza la suma de distancias perpendiculares al cuadrado, y en qué se diferencia de mínimos
  cuadrados ordinarios cuando también la x tiene ruido?
  Puntos generados sobre una recta verdadera con ruido en x (σₓ) y en y (σ_y), todos arrastrables. Se dibujan la recta
  de MCO (residuos verticales), la de mínimos cuadrados totales (residuos perpendiculares; su normal es el último vector
  singular de los datos centrados) y, opcionalmente, la regresión de x sobre y. Con ruido en x la pendiente de MCO se
  atenúa (dilución de la regresión); MCT la recupera cuando σₓ = σ_y y se pasa de largo cuando σₓ < σ_y.
*/

const NPTS = 16;
const SLOPE = 0.8;
const ICPT = 0.4;

/** Interactivo de m02-l17: mínimos cuadrados ordinarios frente a mínimos cuadrados totales en 2D. */
export default function TlsVsOls({ locale = 'es' }: { locale?: Locale }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

interface Fit {
  mean: Vec2;
  ols: number; // pendiente de y sobre x
  xony: number; // pendiente de la recta de x sobre y, expresada como dy/dx
  tlsDir: Vec2; // dirección unitaria de la recta de MCT
  sxx: number;
  syy: number;
  sxy: number;
  s2: number; // menor valor singular al cuadrado = suma de distancias perpendiculares al cuadrado
}

function fit(pts: Vec2[]): Fit {
  const n = pts.length;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n;
  const my = pts.reduce((a, p) => a + p[1], 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const [x, y] of pts) {
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
    sxy += (x - mx) * (y - my);
  }
  // autovectores de la matriz de dispersión 2×2 [[sxx, sxy], [sxy, syy]] = DᵀD (D: datos centrados)
  const tr = sxx + syy;
  const disc = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy);
  const lmax = tr / 2 + disc;
  const lmin = tr / 2 - disc;
  let dir: Vec2 = Math.abs(sxy) > 1e-12 ? [sxy, lmax - sxx] : sxx >= syy ? [1, 0] : [0, 1];
  const nd = Math.hypot(dir[0], dir[1]);
  dir = [dir[0] / nd, dir[1] / nd];
  if (dir[0] < 0) dir = [-dir[0], -dir[1]];
  return { mean: [mx, my], ols: sxx > 0 ? sxy / sxx : NaN, xony: Math.abs(sxy) > 1e-12 ? syy / sxy : NaN, tlsDir: dir, sxx, syy, sxy, s2: Math.max(0, lmin) };
}

function Inner({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [sx, setSx] = useState(0.9);
  const [sy, setSy] = useState(0.9);
  const [seed, setSeed] = useState(3);
  const [edits, setEdits] = useState<Record<number, Vec2>>({});
  const [showV, setShowV] = useState(true);
  const [showP, setShowP] = useState(true);
  const [showTrue, setShowTrue] = useState(true);
  const [showXY, setShowXY] = useState(false);

  const base = useMemo(() => {
    const rng = makeRng(seed);
    return Array.from({ length: NPTS }, (_, i) => {
      const xt = -3.4 + (6.8 * (i + 0.5)) / NPTS + 0.25 * rng.normal();
      return { xt, ex: rng.normal(), ey: rng.normal() };
    });
  }, [seed]);

  const pts: Vec2[] = base.map((b, i) => edits[i] ?? [b.xt + sx * b.ex, SLOPE * b.xt + ICPT + sy * b.ey]);
  const f = fit(pts);
  const tlsSlope = f.tlsDir[0] !== 0 ? f.tlsDir[1] / f.tlsDir[0] : Infinity;
  const normal: Vec2 = [-f.tlsDir[1], f.tlsDir[0]];

  // sumas de cuadrados
  let sseV = 0;
  let perpOls = 0;
  const olsDir: Vec2 = [1 / Math.hypot(1, f.ols), f.ols / Math.hypot(1, f.ols)];
  for (const [x, y] of pts) {
    const yhat = f.mean[1] + f.ols * (x - f.mean[0]);
    sseV += (y - yhat) ** 2;
    const dx = x - f.mean[0];
    const dy = y - f.mean[1];
    perpOls += (-olsDir[1] * dx + olsDir[0] * dy) ** 2;
  }
  const varXt = base.reduce((a, b) => a + b.xt * b.xt, 0) / NPTS - (base.reduce((a, b) => a + b.xt, 0) / NPTS) ** 2;
  const atten = varXt / (varXt + sx * sx);

  const setSxR = (v: number) => {
    setSx(v);
    setEdits({});
  };
  const setSyR = (v: number) => {
    setSy(v);
    setEdits({});
  };
  const reset = () => {
    setSx(0.9);
    setSy(0.9);
    setSeed(3);
    setEdits({});
    setShowV(true);
    setShowP(true);
    setShowTrue(true);
    setShowXY(false);
  };

  const proj = (p: Vec2): Vec2 => {
    const t = (p[0] - f.mean[0]) * f.tlsDir[0] + (p[1] - f.mean[1]) * f.tlsDir[1];
    return [f.mean[0] + t * f.tlsDir[0], f.mean[1] + t * f.tlsDir[1]];
  };

  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (Object.keys(edits).length > 0) note = { tone: 'info', text: (en ? "You moved points. Both lines still pass through the centroid. A distant point pulls on both fits. OLS measures its vertical deviation and TLS measures the shortest distance to the line." : 'Has movido puntos: ambas rectas pasan siempre por el centroide. Las dos minimizan sumas de cuadrados, así que un punto alejado de la nube tira de ambas; MCO solo mide su desvío vertical y MCT su distancia a la recta.') };
  else if (sx < 0.05) note = { tone: 'good', text: 'Sin ruido en $x$, MCO es el estimador adecuado: el modelo $y = ax + b + \\varepsilon$ se cumple exactamente.' };
  else if (Math.abs(sx - sy) < 0.051) note = { tone: 'good', text: (en ? "With $\\sigma_x = \\sigma_y$, the noise is isotropic and TLS is consistent, while the OLS slope shrinks toward zero." : 'Con $\\sigma_x = \\sigma_y$ el ruido es isótropo y MCT es consistente; MCO se atenúa hacia 0.') };
  else if (sx < sy) note = { tone: 'warn', text: (en ? "With $\\sigma_x < \\sigma_y$, TLS treats the noise as isotropic and overcorrects the slope. Rescale the axes by $\\sigma_y/\\sigma_x$ first." : 'Con $\\sigma_x < \\sigma_y$, MCT trata el ruido como isótropo y sobrecorrige: su pendiente se pasa. Habría que reescalar los ejes por $\\sigma_y/\\sigma_x$.') };
  else note = { tone: 'warn', text: (en ? "With substantial noise in $x$, the OLS slope shrinks by the factor $\\operatorname{Var}(x)/(\\operatorname{Var}(x) + \\sigma_x^2)$." : 'Con mucho ruido en $x$, la pendiente de MCO se encoge por el factor $\\operatorname{Var}(x)/(\\operatorname{Var}(x) + \\sigma_x^2)$.') };

  const legend = [
    { label: (en ? "data" : 'datos'), color: 'var(--viz-1)', kind: 'dot' as const },
    { label: (en ? "OLS (vertical residuals)" : 'MCO (residuos verticales)'), color: 'var(--viz-2)', kind: 'line' as const },
    { label: (en ? "TLS (perpendicular residuals)" : 'MCT (residuos perpendiculares)'), color: 'var(--viz-5)', kind: 'line' as const },
    ...(showTrue ? [{ label: (en ? "true line" : 'recta verdadera'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
    ...(showXY ? [{ label: (en ? "OLS of x on y" : 'MCO de x sobre y'), color: 'var(--viz-7)', kind: 'dash' as const }] : []),
  ];

  return (
    <Widget locale={locale}
      hint={en ? "Drag the points or adjust the noise. Compare both lines and their residuals." : "Arrastra los puntos o mueve el ruido. Compara las dos rectas y sus residuos."}
      onReset={reset}
      controls={
        <>
          <ControlGroup title={en ? "Noise" : "Ruido"}>
            <Slider label={en ? "Noise in $x$: $\\sigma_x$" : "Ruido en $x$: $\\sigma_x$"} value={sx} min={0} max={1.6} step={0.05} onChange={setSxR} format={(v) => v.toFixed(2)} />
            <Slider label={en ? "Noise in $y$: $\\sigma_y$" : "Ruido en $y$: $\\sigma_y$"} value={sy} min={0} max={1.6} step={0.05} onChange={setSyR} format={(v) => v.toFixed(2)} />
            <Button
              onClick={() => {
                setSeed(seed + 1);
                setEdits({});
              }}
            >
              {en ? 'New samples' : 'Nuevas muestras'}
            </Button>
          </ControlGroup>
          <ControlGroup title={en ? "Layers" : "Capas"}>
            <Toggle label={en ? "Vertical residuals (OLS)" : "Residuos verticales (MCO)"} checked={showV} onChange={setShowV} />
            <Toggle label={en ? "Perpendicular residuals (TLS)" : "Residuos perpendiculares (MCT)"} checked={showP} onChange={setShowP} />
            <Toggle label={en ? "True line" : "Recta verdadera"} checked={showTrue} onChange={setShowTrue} />
            <Toggle label={en ? "Regression of x on y" : "Regresión de x sobre y"} checked={showXY} onChange={setShowXY} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "true slope" : "pendiente verdadera"} value={nf(SLOPE, 3)} />
          <Readout label={en ? "OLS slope" : "pendiente MCO"} value={nf(f.ols, 3)} color="var(--viz-2)" emphasis />
          <Readout label={en ? "TLS slope" : "pendiente MCT"} value={Number.isFinite(tlsSlope) ? nf(tlsSlope, 3) : '∞'} color="var(--viz-5)" emphasis />
          {showXY && <Readout label={en ? "slope of x on y" : "pendiente de x sobre y"} value={nf(f.xony, 3)} color="var(--viz-7)" />}
          <Readout label={en ? "theoretical OLS attenuation" : "atenuación teórica de MCO"} value={`× ${nf(atten, 2)}`} />
          <Readout label={en ? "Σ squared perpendicular TLS distances, $\\sigma_2^2$" : "Σ distancias⊥² de MCT, $\\sigma_2^2$"} value={nf(f.s2, 2)} />
          <Readout label={en ? "Σ squared perpendicular OLS distances" : "Σ distancias⊥² de la recta MCO"} value={nf(perpOls, 2)} />
          <Readout label={en ? "Σ squared vertical OLS residuals" : "Σ residuos verticales² de MCO"} value={nf(sseV, 2)} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ marginBottom: 6 }}>
        <Legend items={legend} />
      </div>
      <Plot x={[-5, 5]} y={[-4.2, 4.2]} grid axes ariaLabel={en ? "Scatter plot with OLS and TLS lines" : "Nube de puntos con las rectas de MCO y MCT"}>
        {showTrue && <InfiniteLine point={[0, ICPT]} direction={[1, SLOPE]} color="var(--ink-2)" dashed width={1.5} />}
        {showXY && Number.isFinite(f.xony) && <InfiniteLine point={f.mean} direction={[1, f.xony]} color="var(--viz-7)" dashed width={1.5} />}
        {showV &&
          pts.map((p, i) => <Segment key={`v${i}`} from={p} to={[p[0], f.mean[1] + f.ols * (p[0] - f.mean[0])]} color="var(--viz-2)" width={1.5} opacity={0.75} />)}
        {showP && pts.map((p, i) => <Segment key={`p${i}`} from={p} to={proj(p)} color="var(--viz-5)" width={1.5} opacity={0.75} />)}
        <InfiniteLine point={f.mean} direction={[1, f.ols]} color="var(--viz-2)" width={2.25} />
        <InfiniteLine point={f.mean} direction={f.tlsDir} color="var(--viz-5)" width={2.25} />
        <PointMark at={f.mean} color="var(--ink-2)" r={3.5} hollow />
        <Segment from={f.mean} to={[f.mean[0] + 0.9 * normal[0], f.mean[1] + 0.9 * normal[1]]} color="var(--viz-5)" width={1.25} dashed />
        {pts.map((p, i) => (
          <Draggable key={i} value={p} onChange={(v) => setEdits({ ...edits, [i]: v })} color="var(--viz-1)" r={5.5} name={(en ? `point ${i + 1}` : `punto ${i + 1}`)} />
        ))}
      </Plot>
      <div style={{ fontSize: '0.74rem', color: 'var(--ink-3)', fontFamily: 'var(--font-sans)', marginTop: 4 }}>
        <RichText text={en ? "The dashed magenta segment is the TLS normal $\\vb{v}_2$, the last right singular vector of the centered data." : "El segmento discontinuo magenta es la normal $\\vb{v}_2$ de MCT: el último vector singular de los datos centrados."} />
      </div>
    </Widget>
  );
}
