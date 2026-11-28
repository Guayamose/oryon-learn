import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, InfiniteLine, PointMark, FunctionGraph, Region, Slider, Toggle, Readout, LiveTex, Legend, RichText, clamp, type Vec2 } from '@/widgets/kit';
import { PointCloud, PlotText, Region2, Path2, panelTitle, smallNote, cols, useNarrow, num, chol2, eigSym2, ellipsePoints, bmat2, normPdf, stdSample2, mapply, type M2 } from './lib';

/*
  Interactivo 1 de m04-l15: proyectar frente a cortar.
  Pregunta: ¿qué diferencia hay entre la marginal de X₂ (proyectar la nube sobre el eje) y la condicional
  X₂ | X₁ = a (cortar la densidad por la recta x₁ = a y renormalizar)?
  El lector mueve a (arrastrando la recta o con el deslizador) y la forma de Σ (σ₁, σ₂, ρ).
  Descubre: la media condicional recorre la recta de regresión E[X₂ | X₁] = βx₁, que pasa por los puntos de
  tangencia vertical de las elipses (no es el eje principal); la varianza condicional σ₂²(1 − ρ²) no depende de a
  y es siempre menor que la marginal; la rebanada sin normalizar tiene área p_{X₁}(a).
*/

const XL = 4.2;
const YL = 3.3;
const COND = 'var(--viz-1)';
const MARG = 'var(--ink-2)';
const SLICE = 'var(--viz-2)';
const OTHER = 'var(--viz-3)';

export default function GaussianSliceProject({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [s1, setS1] = useState(1.3);
  const [s2, setS2] = useState(1.1);
  const [rho, setRho] = useState(0.72);
  const [a, setA] = useState(1.6);
  const [cloud, setCloud] = useState(false);
  const [other, setOther] = useState(false);

  const S: M2 = [s1 * s1, rho * s1 * s2, rho * s1 * s2, s2 * s2];
  const L = chol2(S);
  const beta = (rho * s2) / s1; // Σ21 / Σ11
  const gamma = (rho * s1) / s2; // Σ12 / Σ22
  const mc = beta * a;
  const sc = s2 * Math.sqrt(1 - rho * rho);
  const p1a = normPdf(a, 0, s1);
  const eig = eigSym2(S[0], S[1], S[3]);

  const z = useMemo(() => stdSample2(420, 5), []);
  const pts = useMemo(() => z.map((p) => mapply(L, p)), [z, s1, s2, rho]); // eslint-disable-line react-hooks/exhaustive-deps

  // escala común de las dos densidades dibujadas en el plano: el pico condicional mide 1.25 unidades
  const k = 1.25 / normPdf(0, 0, sc);
  const ys = useMemo(() => Array.from({ length: 121 }, (_, i) => -YL + (2 * YL * i) / 120), []);
  const condCurve: Vec2[] = ys.map((y) => [a + k * normPdf(y, mc, sc), y]);
  const margCurve: Vec2[] = ys.map((y) => [-XL + k * normPdf(y, 0, s2), y]);
  const k1 = 0.75 / normPdf(0, 0, s1);
  const xs = useMemo(() => Array.from({ length: 121 }, (_, i) => -XL + (2 * XL * i) / 120), []);
  const bottomCurve: Vec2[] = xs.map((x) => [x, -YL + k1 * normPdf(x, 0, s1)]);

  const peakC = normPdf(0, 0, sc);
  const ymax = 1.12 * peakC;
  const reset = () => {
    setS1(1.3);
    setS2(1.1);
    setRho(0.72);
    setA(1.6);
    setCloud(false);
    setOther(false);
  };

  const r2 = 2;
  const vt: Vec2[] = [
    [r2 * s1, r2 * rho * s2],
    [-r2 * s1, -r2 * rho * s2],
  ]; // tangencia vertical de la elipse de radio 2: está sobre y = βx
  const ht: Vec2[] = [
    [r2 * rho * s1, r2 * s2],
    [-r2 * rho * s1, -r2 * s2],
  ]; // tangencia horizontal: está sobre x = γy

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      hint={en ? "Drag the orange line (or use the $a$ slider) and change $\\rho$. Observe what moves and what does not in the right panel." : "Arrastra la recta naranja (o usa el deslizador $a$) y cambia $\\rho$. Observa qué se mueve y qué no en el panel derecho."}
      controls={
        <>
          <Slider label={en ? "$a$ (observed value of $X_1$)" : "$a$ (valor observado de $X_1$)"} value={a} min={-3} max={3} step={0.01} onChange={setA} format={(v) => num(v, 2)} color={SLICE} />
          <Slider label="$\rho$" value={rho} min={-0.95} max={0.95} step={0.01} onChange={setRho} format={(v) => num(v, 2)} />
          <Slider label="$\sigma_1$" value={s1} min={0.5} max={1.8} step={0.01} onChange={setS1} format={(v) => num(v, 2)} />
          <Slider label="$\sigma_2$" value={s2} min={0.5} max={1.5} step={0.01} onChange={setS2} format={(v) => num(v, 2)} />
          <Toggle label={en ? "Sample cloud" : "Nube de muestras"} checked={cloud} onChange={setCloud} />
          <Toggle label={en ? "Inverse line and principal axis" : "Recta inversa y eje principal"} checked={other} onChange={setOther} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={String.raw`\mat{\Sigma} = ${bmat2(S, 2)}`} />
          <Readout label="$\E[X_2 \given X_1 = a] = \beta a$" value={num(mc, 3)} color={COND} />
          <Readout label="$\Var(X_2 \given X_1 = a) = \sigma_2^2(1 - \rho^2)$" value={num(sc * sc, 3)} color={COND} emphasis />
          <Readout label="$\Var(X_2)$, marginal" value={num(s2 * s2, 3)} color={MARG} />
          <Readout label={en ? "Slope $\\beta = \\Sigma_{21}/\\Sigma_{11}$" : "Pendiente $\\beta = \\Sigma_{21}/\\Sigma_{11}$"} value={num(beta, 3)} />
          <Readout label={en ? "Slice area, $p_{X_1}(a)$" : "Área de la rebanada, $p_{X_1}(a)$"} value={num(p1a, 4)} color={SLICE} />
        </>
      }
    >
      <div style={cols(narrow, 'minmax(0, 1.35fr) minmax(0, 1fr)')}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Joint density: line $x_1 = a$ slices, the left edge projects" : "Densidad conjunta: la recta $x_1 = a$ corta, el borde izquierdo proyecta"} />
          </div>
          <Plot x={[-XL, XL]} y={[-YL, YL]} height={narrow ? 280 : 330} grid="major" xStep={1} yStep={1} ticks={false} ariaLabel={en ? "Ellipses of a two-dimensional Gaussian with vertical slice and marginal and conditional densities" : "Elipses de una gaussiana bidimensional con una recta vertical de corte y las densidades marginal y condicional"}>
            {[3, 2, 1].map((r) => (
              <Region2 key={r} points={ellipsePoints(L, r)} fill="var(--viz-1)" fillOpacity={0.05 + 0.04 * (3 - r)} stroke="var(--ink-3)" width={1} />
            ))}
            {cloud && <PointCloud points={pts} color="var(--ink-3)" opacity={0.45} r={1.8} />}
            {other && (
              <>
                <InfiniteLine point={[0, 0]} direction={[Math.cos(eig.phi), Math.sin(eig.phi)]} color="var(--ink-3)" width={1.25} dashed opacity={0.9} />
                <InfiniteLine point={[0, 0]} direction={[gamma, 1]} color={OTHER} width={1.75} dashed />
                {ht.map((p, i) => (
                  <PointMark key={i} at={p} color={OTHER} r={3.5} hollow />
                ))}
              </>
            )}
            <InfiniteLine point={[0, 0]} direction={[1, beta]} color={COND} width={1.75} dashed />
            {vt.map((p, i) => (
              <PointMark key={i} at={p} color={COND} r={3.5} hollow />
            ))}
            {/* marginal de X₁ abajo: su altura en a es la masa de la rebanada */}
            <Path2 points={bottomCurve} color="var(--ink-3)" width={1.25} />
            {/* marginal de X₂ proyectada en el borde izquierdo */}
            <Region2 points={[[-XL, -YL], ...margCurve, [-XL, YL]]} fill={MARG} fillOpacity={0.16} />
            <Path2 points={margCurve} color={MARG} width={1.75} />
            <Segment from={[-XL + 0.06, -2 * s2]} to={[-XL + 0.06, 2 * s2]} color={MARG} width={4} opacity={0.55} />
            {/* corte */}
            <Segment from={[a, -YL]} to={[a, YL]} color={SLICE} width={1.75} dashed />
            <Region2 points={[[a, -YL], ...condCurve, [a, YL]]} fill={COND} fillOpacity={0.2} />
            <Path2 points={condCurve} color={COND} width={2.25} />
            <Segment from={[a, mc - 2 * sc]} to={[a, mc + 2 * sc]} color={COND} width={4.5} opacity={0.6} />
            <PointMark at={[a, mc]} color={COND} r={4.5} />
            <PointMark at={[a, -YL + k1 * p1a]} color={SLICE} r={3.5} />
            <PlotText at={[-3.05, clamp(-3.05 * beta, -YL + 0.35, YL - 0.35)]} anchor="start" offset={[16, beta >= 0 ? 19 : -19]} style={{ fill: COND, fontSize: 11 }}>
              E[X₂ | X₁]
            </PlotText>
            {other && (
              <PlotText at={[clamp(gamma * (YL - 0.35), -XL + 0.5, XL - 0.5), YL - 0.35]} anchor="start" offset={[8, 0]} style={{ fill: OTHER, fontSize: 11 }}>
                E[X₁ | X₂]
              </PlotText>
            )}
            <Draggable value={[a, YL - 0.35]} onChange={(p) => setA(clamp(Math.round(p[0] * 100) / 100, -3, 3))} constrain={(p) => [p[0], YL - 0.35]} color={SLICE} r={6.5} name={en ? "slice line x₁ = a" : "recta de corte x₁ = a"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Densities of $X_2$: marginal versus conditional" : "Densidades de $X_2$: marginal frente a condicional"} />
          </div>
          <Plot x={[-YL, YL]} y={[0, ymax]} equal={false} height={narrow ? 210 : 300} grid="major" xStep={1} yStep={ymax > 1.2 ? 0.5 : 0.2} ticks margin={{ left: 34, bottom: 22 }} ariaLabel={en ? "Marginal density of X2, unnormalized slice and conditional density" : "Densidad marginal de X2, rebanada sin normalizar y densidad condicional"}>
            <Region f={(y) => normPdf(y, 0, s2)} a={-YL} b={YL} color={MARG} opacity={0.16} />
            <FunctionGraph f={(y) => normPdf(y, 0, s2)} color={MARG} width={1.75} />
            <Region f={(y) => normPdf(y, mc, sc)} a={-YL} b={YL} color={COND} opacity={0.2} />
            <FunctionGraph f={(y) => normPdf(y, mc, sc)} color={COND} width={2.5} />
            <FunctionGraph f={(y) => p1a * normPdf(y, mc, sc)} color={SLICE} width={1.75} dashed />
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: (en ? "marginal p(x₂): project" : 'marginal p(x₂): proyectar'), color: MARG },
                { label: (en ? "unnormalized slice p(a, x₂)" : 'rebanada p(a, x₂), sin normalizar'), color: SLICE, kind: 'dash' },
                { label: (en ? 'conditional p(x₂ | a): slice and renormalize' : 'condicional p(x₂ | a): cortar y renormalizar'), color: COND },
              ]}
            />
          </div>
          <div style={{ ...smallNote, marginTop: '0.35rem' }}>
            <RichText text={en ? `The slice has area $p_{X_1}(a) = ${num(p1a, 3)}$; dividing by it gives the conditional. Its width $\\sigma_2\\sqrt{1-\\rho^2} = ${num(sc, 3)}$ does not depend on $a$.` : `La rebanada tiene área $p_{X_1}(a) = ${num(p1a, 3)}$; dividir por ella da la condicional. Su anchura $\\sigma_2\\sqrt{1-\\rho^2} = ${num(sc, 3)}$ no depende de $a$.`} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
