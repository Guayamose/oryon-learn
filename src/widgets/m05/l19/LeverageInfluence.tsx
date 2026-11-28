import { useMemo, useRef, useState } from 'react';
import { Widget, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, invScaleOf, linearTicks, linePath, olsFit, f2, type Tick } from './lib';

/*
  Interactivo 2 de m05-l19: apalancamiento e influencia.
  Pregunta: ¿qué hace que un punto mande sobre la recta? Doce puntos fijos y uno que se arrastra (o se coloca con un clic).
  Se muestran en vivo la recta con el punto (continua) y sin él (discontinua), el apalancamiento h_ii, el residuo estudentizado
  interno y externo y la distancia de Cook. A la derecha, el gráfico residuo frente a apalancamiento de todos los puntos con
  los contornos D = 0.5 y D = 1. Se descubre que apalancamiento (distancia en x) y residuo (distancia a la recta) son ejes
  distintos y que la influencia necesita las dos cosas: D = r² h / (p (1 − h)).
*/

const XR: [number, number] = [0, 16];
const YR: [number, number] = [-4, 16];
const BASE_X = [1.2, 2.0, 2.7, 3.4, 4.0, 4.7, 5.3, 6.0, 6.7, 7.4, 8.1, 8.9];
const BASE_E = [0.6, -0.9, 0.3, 0.8, -0.5, -0.2, 0.9, -0.7, 0.1, -0.4, 0.5, -0.3];
const BASE = BASE_X.map((x, i) => ({ x, y: 1 + 0.7 * x + BASE_E[i] }));
const START = { x: 13, y: 1 + 0.7 * 13 + 0.3 };
const PRESETS: Record<string, { x: number; y: number; label: string }> = {
  aligned: { x: 13, y: 10.4, label: 'lejos y alineado' },
  off: { x: 13, y: 2.5, label: 'lejos y desalineado' },
  centre: { x: 4.8, y: 12.5, label: 'en el centro y desalineado' },
  inside: { x: 4.8, y: 4.3, label: 'dentro de la nube' },
};
const C_DATA = 'var(--viz-1)';
const C_FIT = 'var(--viz-2)';
const C_PT = 'var(--viz-8)';
const P = 2;

export default function LeverageInfluence({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [pt, setPt] = useState(START);
  const [refA, wA] = useWidth<HTMLDivElement>(520, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);
  const dragging = useRef(false);

  const st = useMemo(() => {
    const all = [...BASE, pt];
    const n = all.length;
    const fit = olsFit(all.map((q) => [1, q.x]), all.map((q) => q.y))!;
    const fit0 = olsFit(BASE.map((q) => [1, q.x]), BASE.map((q) => q.y))!;
    const s = Math.sqrt(fit.s2);
    const r = fit.e.map((e, i) => e / (s * Math.sqrt(Math.max(1e-9, 1 - fit.h[i]))));
    const tExt = r.map((ri) => ri * Math.sqrt((n - P - 1) / Math.max(1e-9, n - P - ri * ri)));
    const D = r.map((ri, i) => (ri * ri * fit.h[i]) / (P * Math.max(1e-9, 1 - fit.h[i])));
    return { n, fit, fit0, r, tExt, D, i: n - 1 };
  }, [pt]);

  const { fit, fit0, r, tExt, D, i: ip, n } = st;
  const hi = fit.h[ip];
  const hThr = (2 * P) / n;
  const flagH = hi > hThr;
  const flagT = Math.abs(tExt[ip]) > 2;
  const flagD = D[ip] > 0.5;
  let verdict: { tone: 'info' | 'good' | 'warn'; text: string };
  if (flagD) verdict = { tone: 'warn', text: `**Punto influyente.** Tiene apalancamiento ${flagH ? 'alto' : 'moderado'} y un residuo que la recta no puede absorber: su ausencia cambiaría la pendiente de ${f2(fit.beta[1], 2)} a ${f2(fit0.beta[1], 2)}. $D_i = ${f2(D[ip], 2)}$.` };
  else if (flagH && !flagT) verdict = { tone: 'good', text: `**Palanca alta, pero alineado.** Está lejos en $x$ y sobre la tendencia: la recta pasa casi por él, el residuo es pequeño y quitarlo apenas mueve la pendiente (${f2(fit0.beta[1], 2)} sin él, ${f2(fit.beta[1], 2)} con él). Sin embargo, estrecha la incertidumbre de la recta: es un punto muy informativo.` };
  else if (flagT) verdict = { tone: 'warn', text: `**Atípico sin palanca.** El residuo externo ($t = ${f2(tExt[ip], 2)}$) es grande, pero cerca del centro de las $x$ apenas puede girar la recta: la pendiente pasa de ${f2(fit0.beta[1], 2)} sin él a ${f2(fit.beta[1], 2)} con él, y la recta solo se desplaza un poco en bloque ($h_{ii} = ${f2(hi, 2)}$, $D_i = ${f2(D[ip], 2)}$). Lo que sí infla es $s$.` };
  else verdict = { tone: 'info', text: `**Punto ordinario.** Su apalancamiento (${f2(hi, 2)}) y su residuo ($t = ${f2(tExt[ip], 2)}$) no destacan; $D_i = ${f2(D[ip], 3)}$.` };
  if (en) {
    if (flagD) verdict = { tone: 'warn', text: `**Influential point.** It has ${flagH ? 'high' : 'moderate'} leverage and a residual that the line cannot absorb: removing it would change the slope from ${f2(fit.beta[1], 2)} to ${f2(fit0.beta[1], 2)}. $D_i = ${f2(D[ip], 2)}$.` };
    else if (flagH && !flagT) verdict = { tone: 'good', text: `**High leverage, but aligned.** It is far away in $x$ and on the trend: the line passes almost through it, the residual is small, and removing it barely changes the slope (${f2(fit0.beta[1], 2)} without it, ${f2(fit.beta[1], 2)} with it). However, it narrows uncertainty in the line: this point is highly informative.` };
    else if (flagT) verdict = { tone: 'warn', text: `**Outlier without leverage.** The external studentized residual ($t = ${f2(tExt[ip], 2)}$) is large, but near the center of the $x$ values it can hardly rotate the line: the slope changes from ${f2(fit0.beta[1], 2)} without it to ${f2(fit.beta[1], 2)} with it, and the line shifts only slightly as a whole ($h_{ii} = ${f2(hi, 2)}$, $D_i = ${f2(D[ip], 2)}$). It does inflate $s$.` };
    else verdict = { tone: 'info', text: `**Ordinary point.** Its leverage (${f2(hi, 2)}) and residual ($t = ${f2(tExt[ip], 2)}$) do not stand out; $D_i = ${f2(D[ip], 3)}$.` };
  }

  /* escalas */
  const mA = { l: 34, r: 10, t: 12, b: 36 };
  const hA = narrow ? 270 : 330;
  const sxA = scaleOf(XR[0], XR[1], mA.l, wA - mA.r);
  const syA = scaleOf(YR[0], YR[1], hA - mA.b, mA.t);
  const ixA = invScaleOf(XR[0], XR[1], mA.l, wA - mA.r);
  const iyA = invScaleOf(YR[0], YR[1], hA - mA.b, mA.t);
  const lineEnds = (b: number[]) => [syA(b[0] + b[1] * XR[0]), syA(b[0] + b[1] * XR[1])];
  const [yw0, yw1] = lineEnds(fit.beta);
  const [yo0, yo1] = lineEnds(fit0.beta);

  const place = (e: React.PointerEvent<SVGElement>) => {
    const svg = (e.currentTarget as SVGElement).ownerSVGElement!;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * wA) / rect.width;
    const py = ((e.clientY - rect.top) * hA) / rect.height;
    const x = Math.min(XR[1] - 0.2, Math.max(XR[0] + 0.2, ixA(px)));
    const y = Math.min(YR[1] - 0.3, Math.max(YR[0] + 0.3, iyA(py)));
    setPt({ x: Math.round(x * 20) / 20, y: Math.round(y * 20) / 20 });
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 1 : 0.25;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (!d[e.key]) return;
    e.preventDefault();
    setPt((q) => ({ x: Math.min(XR[1] - 0.2, Math.max(XR[0] + 0.2, q.x + d[e.key][0])), y: Math.min(YR[1] - 0.3, Math.max(YR[0] + 0.3, q.y + d[e.key][1])) }));
  };

  /* panel residuo - apalancamiento */
  const RL = 4;
  const mB = { l: 34, r: 12, t: 12, b: 36 };
  const hB = narrow ? 240 : 330;
  const sxB = scaleOf(0, 1, mB.l, wB - mB.r);
  const syB = scaleOf(-RL, RL, hB - mB.b, mB.t);
  const hs = Array.from({ length: 60 }, (_, k) => 0.02 + (0.97 * k) / 59);
  const contour = (Dv: number, sign: number) => hs.map((x) => sign * Math.sqrt((Dv * P * (1 - x)) / x));
  const xTicksB: Tick[] = [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: String(v) }));
  const clampR = (v: number) => Math.max(-RL + 0.15, Math.min(RL - 0.15, v));

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => setPt(START)}
      hint={en ? 'Drag the red point (or click anywhere in the plot; use arrow keys on the keyboard). Far away in $x$ and on the line: leverage without force. Far away and off the line: it pulls the whole line.' : 'Arrastra el punto rojo (o pulsa en cualquier lugar del plano; con el teclado, las flechas). Lejos en $x$ y sobre la recta: palanca sin fuerza. Lejos y fuera de la recta: arrastra la recta entera.'}
      controls={
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', gridColumn: '1 / -1', minWidth: 0 }}>
          {Object.entries(PRESETS).map(([k, v]) => (
            <Button key={k} onClick={() => setPt({ x: v.x, y: v.y })}>
              {en ? ({ aligned: 'far and aligned', off: 'far and off the line', centre: 'centered and off the line', inside: 'inside the cloud' } as Record<string, string>)[k] : v.label}
            </Button>
          ))}
        </div>
      }
      readouts={
        <>
          <Readout label={en ? `Leverage $h_{ii}$ (threshold $2p/n = ${f2(hThr, 2)}$)` : `Apalancamiento $h_{ii}$ (umbral $2p/n = ${f2(hThr, 2)}$)`} value={f2(hi, 3)} color={C_PT} emphasis={flagH} />
          <Readout label={en ? 'Residual $e_i$ | internally studentized $r_i$' : 'Residuo $e_i$ | estudentizado interno $r_i$'} value={`${f2(fit.e[ip], 2)} | ${f2(r[ip], 2)}`} />
          <Readout label={en ? 'Externally studentized residual $t_i$' : 'Residuo estudentizado externo $t_i$'} value={f2(tExt[ip], 2)} emphasis={flagT} />
          <Readout label={en ? "Cook's distance $D_i$" : 'Distancia de Cook $D_i$'} value={f2(D[ip], 3)} emphasis={flagD} />
          <Readout label={en ? 'Slope with the point | without it' : 'Pendiente con el punto | sin él'} value={`${f2(fit.beta[1], 3)} | ${f2(fit0.beta[1], 3)}`} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.5)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Thirteen points, one movable: the line with and without it' : 'Trece puntos, uno de ellos móvil: la recta con él y sin él'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame
              width={wA}
              height={hA}
              m={mA}
              sx={sxA}
              sy={syA}
              xTicks={linearTicks(XR[0], XR[1], narrow ? 4 : 8)}
              yTicks={linearTicks(YR[0], YR[1], 5)}
              xLabel="x"
              ariaLabel={en ? 'Scatter plot with a draggable point and fitted lines with and without it' : 'Nube de puntos con un punto arrastrable, la recta ajustada con y sin ese punto'}
              overlay={
                <>
                  <rect
                    x={mA.l}
                    y={mA.t}
                    width={Math.max(1, wA - mA.l - mA.r)}
                    height={hA - mA.t - mA.b}
                    fill="transparent"
                    style={{ cursor: 'crosshair', touchAction: 'none' }}
                    onPointerDown={(e) => {
                      dragging.current = true;
                      (e.currentTarget as Element).setPointerCapture(e.pointerId);
                      place(e);
                    }}
                    onPointerMove={(e) => {
                      if (dragging.current) place(e);
                    }}
                    onPointerUp={() => {
                      dragging.current = false;
                    }}
                    onPointerCancel={() => {
                      dragging.current = false;
                    }}
                  />
                  <circle cx={sxA(pt.x)} cy={syA(pt.y)} r={9} fill={C_PT} fillOpacity={0.9} stroke="var(--viz-surface)" strokeWidth={2} tabIndex={0} role="slider" aria-label={en ? 'Movable point: use arrow keys to move it' : 'Punto móvil: flechas para moverlo'} aria-valuetext={`x ${f2(pt.x, 2)}, y ${f2(pt.y, 2)}`} style={{ cursor: 'grab', touchAction: 'none', outlineOffset: 3 }} onKeyDown={onKey} pointerEvents="none" />
                </>
              }
            >
              <line x1={sxA(XR[0])} x2={sxA(XR[1])} y1={yo0} y2={yo1} stroke="var(--ink-3)" strokeWidth={1.6} strokeDasharray="6 4" />
              <line x1={sxA(XR[0])} x2={sxA(XR[1])} y1={yw0} y2={yw1} stroke={C_FIT} strokeWidth={2.4} />
              <line x1={sxA(pt.x)} x2={sxA(pt.x)} y1={syA(pt.y)} y2={syA(fit.beta[0] + fit.beta[1] * pt.x)} stroke={C_PT} strokeWidth={1.6} strokeDasharray="3 3" />
              {BASE.map((q, k) => (
                <circle key={k} cx={sxA(q.x)} cy={syA(q.y)} r={narrow ? 3.4 : 4} fill={C_DATA} fillOpacity={0.85} />
              ))}
              <SvgText x={sxA(XR[0]) + 6} y={mA.t + 12} color="var(--ink-2)" size={10.5}>
                {en ? `fixed points: x from ${BASE_X[0]} to ${BASE_X[BASE_X.length - 1]}` : `puntos fijos: x de ${BASE_X[0]} a ${BASE_X[BASE_X.length - 1]}`}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'movable point' : 'punto móvil', color: C_PT, kind: 'dot' },
                { label: en ? 'line with it' : 'recta con él', color: C_FIT, kind: 'line' },
                { label: en ? 'line without it' : 'recta sin él', color: 'var(--ink-3)', kind: 'dash' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Studentized residual versus leverage; curves $D_i = 0.5$ and $1$' : 'Residuo estudentizado frente a apalancamiento; curvas $D_i = 0.5$ y $1$'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={xTicksB} yTicks={linearTicks(-RL, RL, 4)} xLabel={en ? 'leverage h' : 'apalancamiento h'} yLabel="rᵢ" ariaLabel={en ? "Studentized residual versus leverage with Cook's distance contours" : 'Residuo estudentizado frente a apalancamiento con contornos de la distancia de Cook'}>
              <rect x={sxB(hThr)} y={mB.t} width={Math.max(0, sxB(1) - sxB(hThr))} height={hB - mB.t - mB.b} fill="var(--ink-3)" fillOpacity={0.07} />
              <line x1={mB.l} x2={wB - mB.r} y1={syB(0)} y2={syB(0)} stroke="var(--viz-axis)" />
              {[0.5, 1].map((Dv) => (
                <g key={Dv}>
                  <path d={linePath(hs, contour(Dv, 1), sxB, syB)} fill="none" stroke="var(--viz-8)" strokeWidth={1.2} strokeDasharray={Dv === 1 ? '0' : '4 3'} opacity={0.8} />
                  <path d={linePath(hs, contour(Dv, -1), sxB, syB)} fill="none" stroke="var(--viz-8)" strokeWidth={1.2} strokeDasharray={Dv === 1 ? '0' : '4 3'} opacity={0.8} />
                </g>
              ))}
              {BASE.map((_, k) => (
                <circle key={k} cx={sxB(fit.h[k])} cy={syB(clampR(r[k]))} r={3.4} fill={C_DATA} fillOpacity={0.85} />
              ))}
              <circle cx={sxB(hi)} cy={syB(clampR(r[ip]))} r={6} fill={C_PT} stroke="var(--viz-surface)" strokeWidth={1.5} />
              {[1, 0.5].map((Dv) => (
                <SvgText key={Dv} x={sxB(0.42) + 3} y={syB(Math.sqrt((Dv * P * 0.58) / 0.42)) - 4} color="var(--viz-8)" size={10}>
                  {`D = ${Dv}`}
                </SvgText>
              ))}
              <SvgText x={sxB(hThr) + 4} y={hB - mB.b - 6} color="var(--ink-3)" size={10}>
                {en ? 'large h' : 'h grande'}
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend items={[{ label: en ? 'movable point' : 'punto móvil', color: C_PT, kind: 'dot' }, { label: en ? 'fixed points' : 'puntos fijos', color: C_DATA, kind: 'dot' }, { label: en ? "Cook's contours" : 'contornos de Cook', color: 'var(--viz-8)', kind: 'dash' }]} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
