import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import * as THREE from 'three';
import { Widget, Slider, Readout, Callout, RichText, Legend, useThemeTokens } from '@/widgets/kit';
import { Scene3D } from '@/widgets/kit/Scene3D';
import { useNarrow, useWidth, makeRng, num, r2, Frame, SvgText, scaleOf, logScaleOf, linearTicks, panelTitle } from './lib';
import { makeRollBase, rollPoints, twonnLevel, radiusProfile, levinaBickelRadius, ROLL_N, ROLL_HEIGHT } from './core';

/*
  Interactivo 4 de m12-l01: la dimensión intrínseca depende de la escala.
  Pregunta: ¿qué dimensión «ve» un estimador cuando mira el Swiss roll a distintas escalas, y qué cambia con el ruido?
  Modelo explícito: 2000 puntos del Swiss roll de scikit-learn (x = t cos t, z = t sin t, t en [1.5 pi, 4.5 pi], altura uniforme
  en [0, 21]) más ruido gaussiano isótropo de desviación sigma. La separación radial entre dos vueltas es 2 pi, unas 6.3 unidades.
  Escala por submuestreo (TwoNN, Facco et al. 2017): se reparte la nube barajada en grupos de m puntos, se calcula mu = r2 / r1 en
  cada grupo y se ajusta la ley de Pareto con todos los mu juntos (descartando el 10 % mayor); la escala es la distancia media al
  segundo vecino. Escala por radio (Levina-Bickel con radio fijo R, promediando el inverso de la dimensión local de 200 puntos).
  Todo se recalcula en el navegador con core.ts.
*/

const LEVELS = [2000, 1000, 500, 250, 125, 62, 31, 15];
const R_GRID = [0.9, 1.3, 1.9, 2.7, 3.8, 5, 6.5, 8.5, 11, 14, 18];
const BASE = makeRollBase(makeRng(1204));
const SAMPLE = Array.from({ length: 200 }, (_, i) => i * 10);
// punto de la nube más cercano al centro del rollo (t = 3 pi, altura 10.5)
const FOCUS = (() => {
  let best = 0;
  let bv = Infinity;
  for (let i = 0; i < ROLL_N; i++) {
    const v = ((BASE.t[i] - 3 * Math.PI) / 3) ** 2 + ((BASE.y[i] - ROLL_HEIGHT / 2) / 4) ** 2;
    if (v < bv) (bv = v), (best = i);
  }
  return best;
})();

let SPRITE: THREE.CanvasTexture | null = null;
function sprite(): THREE.CanvasTexture {
  if (!SPRITE) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.beginPath();
    g.arc(32, 32, 30, 0, 2 * Math.PI);
    g.fillStyle = '#fff';
    g.fill();
    SPRITE = new THREE.CanvasTexture(c);
  }
  return SPRITE;
}

function PointCloud({ pos, color, size, opacity = 1 }: { pos: Float32Array; color: string; size: number; opacity?: number }) {
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [pos]);
  return (
    <points geometry={geom}>
      <pointsMaterial color={color} size={size} sizeAttenuation map={sprite()} alphaTest={0.4} transparent opacity={opacity} depthWrite={false} />
    </points>
  );
}

export default function TwoNNScale({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const tok = useThemeTokens();
  const [sigma, setSigma] = useState(0.5);
  const [li, setLi] = useState(0);
  const [ri, setRi] = useState(3);

  const X = useMemo(() => rollPoints(BASE, sigma), [sigma]);
  const levels = useMemo(() => LEVELS.map((m) => twonnLevel(X, 3, BASE.perm, m)), [X]);
  const prof = useMemo(() => radiusProfile(X, ROLL_N, 3, SAMPLE), [X]);
  const lbCurve = useMemo(
    () =>
      R_GRID.map((R) => {
        const r = levinaBickelRadius(prof, R);
        return { R, dim: r.used >= 100 && r.meanCount >= 8 ? r.dim : NaN, count: r.meanCount };
      }),
    [prof],
  );
  const lv = levels[li];
  const R = R_GRID[ri];
  const lbNow = lbCurve[ri];

  // nubes 3D: eje del rollo vertical (z), centrado
  const clouds = useMemo(() => {
    const keep = new Set<number>();
    const m = LEVELS[li];
    // el primer grupo del reparto barajado es el que se dibuja
    for (let a = 0; a < m; a++) keep.add(BASE.perm[a]);
    const ball: number[] = [];
    const kept: number[] = [];
    const rest: number[] = [];
    const f = FOCUS * 3;
    for (let i = 0; i < ROLL_N; i++) {
      const p = [X[i * 3] - 1.5, X[i * 3 + 1] - ROLL_HEIGHT / 2, X[i * 3 + 2]];
      const dx = X[i * 3] - X[f];
      const dy = X[i * 3 + 1] - X[f + 1];
      const dz = X[i * 3 + 2] - X[f + 2];
      if (i !== FOCUS && dx * dx + dy * dy + dz * dz < R * R) ball.push(...p);
      else if (keep.has(i)) kept.push(...p);
      else rest.push(...p);
    }
    return { ball: new Float32Array(ball), kept: new Float32Array(kept), rest: new Float32Array(rest), focus: new Float32Array([X[f] - 1.5, X[f + 1] - ROLL_HEIGHT / 2, X[f + 2]]) };
  }, [X, li, R]);

  const W = Math.max(240, w);
  // panel de ajuste: -log(1 - F) frente a log mu
  const H1 = narrow ? 200 : 220;
  const mg = { l: 40, r: 12, t: 12, b: 32 };
  const fit = lv;
  const stride = Math.max(1, Math.floor(fit.x.length / 250));
  const xm = Math.max(1.2, fit.x[fit.x.length - 1] * 1.05);
  const ym = Math.max(2, fit.y[fit.y.length - 1] * 1.05);
  const sx = scaleOf(0, xm, mg.l, W - mg.r);
  const sy = scaleOf(0, ym, H1 - mg.b, mg.t);

  // panel de dimensión frente a la escala
  const H2 = narrow ? 210 : 240;
  const mg2 = { l: 40, r: 14, t: 14, b: 34 };
  const sx2 = logScaleOf(0.6, 20, mg2.l, W - mg2.r);
  const sy2 = scaleOf(1, 3.6, H2 - mg2.b, mg2.t);
  const clampY = (v: number) => Math.min(3.55, Math.max(1.02, v));
  const lbPath = lbCurve.reduce((s, p, i) => (Number.isFinite(p.dim) ? s + `${s && Number.isFinite(lbCurve[i - 1]?.dim) ? 'L' : 'M'}${sx2(p.R)},${sy2(clampY(p.dim))}` : s), '');
  const twPath = levels.map((l, i) => `${i ? 'L' : 'M'}${sx2(l.meanR2)},${sy2(clampY(l.dim))}`).join('');

  const reset = () => {
    setSigma(0.5);
    setLi(0);
    setRi(3);
  };

  const msg =
    fit.dim > 2.5
      ? (en ? `At this scale the nearest neighbor lies closer than the noise thickness ($\\sigma = ${num(sigma, 2)}$), so the cloud looks like a volume and TwoNN gives ${num(fit.dim, 2)}.` : `A esta escala el vecino más próximo está más cerca que el espesor del ruido ($\\sigma = ${num(sigma, 2)}$): la nube parece un volumen y TwoNN da ${num(fit.dim, 2)}.`)
      : fit.meanR2 > 6.3
        ? (en ? `The second-neighbor distance ${num(fit.meanR2, 1)} exceeds the gap between turns ($2\\pi \\approx 6.3$). The cloud no longer resembles a sheet at this scale, and the estimate departs from 2.` : `El segundo vecino está a ${num(fit.meanR2, 1)}, más que la separación entre vueltas ($2\\pi \\approx 6.3$): ya no se ve una lámina, y la estimación se desvía de 2.`)
        : (en ? `At this scale the cloud looks like a curved sheet. TwoNN gives ${num(fit.dim, 2)}, close to 2.` : `A esta escala la nube se ve como una lámina curvada: TwoNN da ${num(fit.dim, 2)}, cerca de 2.`);

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "With noise enabled, start with many points at a fine scale and retain progressively fewer. Then increase $R$ beyond the gap between turns." : "Con ruido, mira primero los muchos puntos (escala fina) y ve reduciendo el submuestreo. Después sube el radio $R$ hasta pasar la separación entre vueltas."}
      controls={
        <>
          <Slider label={en ? "Noise $\\sigma$" : "Ruido $\\sigma$"} value={sigma} min={0} max={1.5} step={0.05} onChange={setSigma} format={(v) => num(v, 2)} />
          <Slider label={en ? "Retained points (TwoNN)" : "Puntos que se conservan (TwoNN)"} value={li} min={0} max={LEVELS.length - 1} step={1} onChange={setLi} format={(i) => String(LEVELS[i])} color="var(--viz-1)" />
          <Slider label={en ? "Neighborhood radius $R$ (Levina–Bickel)" : "Radio de vecindad $R$ (Levina-Bickel)"} value={ri} min={0} max={R_GRID.length - 1} step={1} onChange={setRi} format={(i) => String(R_GRID[i])} color="var(--viz-8)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "TwoNN scale: mean distance to second neighbor" : "Escala TwoNN: distancia media al 2.º vecino"} value={num(fit.meanR2, 2)} />
          <Readout label={en ? "TwoNN dimension (regression)" : "Dimensión TwoNN (regresión)"} value={num(fit.dim, 2)} emphasis color="var(--viz-1)" />
          <Readout label={en ? "TwoNN dimension (maximum likelihood)" : "Dimensión TwoNN (máx. verosimilitud)"} value={num(fit.mle, 2)} />
          <Readout label={en ? "Levina–Bickel with radius $R$" : "Levina-Bickel con radio $R$"} value={Number.isFinite(lbNow.dim) ? num(lbNow.dim, 2) : (en ? "too few neighbors" : 'pocos vecinos')} emphasis color="var(--viz-8)" />
          <Readout label={en ? "Mean neighbors within $R$" : "Vecinos medios dentro de $R$"} value={num(lbNow.count, 0)} />
          <Callout tone={fit.dim > 2.5 ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Noisy Swiss roll. Drag to rotate. Blue marks points retained by TwoNN. Red marks neighbors of the selected point within radius $R$." : "Swiss roll con ruido (gira la escena arrastrando). Azul: puntos que conserva TwoNN. Rojo: vecinos del punto marcado dentro del radio $R$"} />
      </div>
      <Scene3D height={narrow ? 280 : 340} camera={narrow ? [17, -56, 17] : [15, -46, 15]} extent={14} grid={false} axes={false} ariaLabel={en ? "Swiss roll point cloud" : "Nube de puntos del Swiss roll"}>
        <PointCloud pos={clouds.rest} color={tok.ink3} size={0.4} opacity={0.4} />
        <PointCloud pos={clouds.kept} color={tok.viz[0]} size={LEVELS[li] > 600 ? 0.55 : LEVELS[li] > 100 ? 0.8 : 1.1} />
        <PointCloud pos={clouds.ball} color={tok.viz[7]} size={0.9} />
        <PointCloud pos={clouds.focus} color={tok.ink} size={1.5} />
      </Scene3D>
      <Legend
        items={[
          { label: (en ? "retained points" : 'puntos conservados'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? "neighbors within $R$" : 'vecinos dentro de $R$'), color: 'var(--viz-8)', kind: 'dot' },
          { label: (en ? "discarded points" : 'puntos descartados'), color: 'var(--ink-3)', kind: 'dot' },
        ]}
      />
      <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
        <RichText text={(en ? `TwoNN fit with ${LEVELS[li]} points: $-\\log(1 - F)$ versus $\\log\\mu$, with $\\mu = r_2/r_1$` : `Ajuste de TwoNN con ${LEVELS[li]} puntos: $-\\log(1 - F)$ frente a $\\log\\mu$, con $\\mu = r_2/r_1$`)} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={W} height={H1} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, xm, 5)} yTicks={linearTicks(0, ym, 4)} xLabel="log μ" ariaLabel={en ? "Pareto fit for TwoNN" : "Ajuste de la ley de Pareto de TwoNN"}>
          {[2, 3].map((d0) => (
            <g key={d0}>
              <line x1={sx(0)} y1={sy(0)} x2={sx(Math.min(xm, ym / d0))} y2={sy(d0 * Math.min(xm, ym / d0))} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="3 3" />
              {/* rótulo en el extremo de la recta: a su derecha si queda sitio, si no debajo */}
              <SvgText
                x={Math.min(xm, ym / d0) < 0.85 * xm ? sx(Math.min(xm, ym / d0)) + 6 : sx(0.8 * Math.min(xm, ym / d0)) - 4}
                y={Math.min(xm, ym / d0) < 0.85 * xm ? sy(d0 * Math.min(xm, ym / d0)) + 10 : sy(0.8 * d0 * Math.min(xm, ym / d0)) + 16}
                anchor={Math.min(xm, ym / d0) < 0.85 * xm ? 'start' : 'end'}
                size={10.5}
                color="var(--ink-3)"
              >
                {(en ? `slope ${d0}` : `pendiente ${d0}`)}
              </SvgText>
            </g>
          ))}
          {Array.from({ length: Math.ceil(fit.x.length / stride) }, (_, a) => a * stride).map((i) => (
            <circle key={i} cx={sx(fit.x[i])} cy={sy(fit.y[i])} r={2.2} fill="var(--viz-1)" opacity={0.55} />
          ))}
          <line x1={sx(0)} y1={sy(0)} x2={sx(Math.min(xm, ym / fit.dim))} y2={sy(fit.dim * Math.min(xm, ym / fit.dim))} stroke="var(--viz-5)" strokeWidth={2.2} />
          <SvgText x={mg.l + 8} y={mg.t + 14} color="var(--viz-5)">
            {(en ? `fitted slope = ${num(fit.dim, 2)}` : `pendiente ajustada = ${num(fit.dim, 2)}`)}
          </SvgText>
        </Frame>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
        <RichText text={en ? "Estimated dimension versus scale on a logarithmic axis in the point cloud’s units" : "Dimensión estimada frente a la escala (escala logarítmica, en las unidades de la nube)"} />
      </div>
      <Frame width={W} height={H2} m={mg2} sx={sx2} sy={sy2} xTicks={[1, 2, 5, 10, 20].map((v) => ({ v, label: String(v) }))} yTicks={[1, 1.5, 2, 2.5, 3, 3.5].map((v) => ({ v, label: String(v) }))} xLabel={narrow ? (en ? "scale (point cloud units)" : 'escala (unidades de la nube)') : (en ? "scale: second-neighbor distance (TwoNN) or radius R (Levina–Bickel)" : 'escala: distancia al 2.º vecino (TwoNN) o radio R (Levina-Bickel)')} ariaLabel={en ? "Estimated intrinsic dimension versus scale" : "Dimensión intrínseca estimada frente a la escala"}>
        <line x1={mg2.l} x2={W - mg2.r} y1={sy2(2)} y2={sy2(2)} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="4 3" />
        <line x1={sx2(2 * Math.PI)} x2={sx2(2 * Math.PI)} y1={mg2.t} y2={H2 - mg2.b} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
        <SvgText x={sx2(2 * Math.PI) - 4} y={mg2.t + 11} anchor="end" size={10.5} color="var(--ink-2)">
          {narrow ? (en ? "turns" : 'vueltas') : (en ? "gap between turns" : 'separación entre vueltas')}
        </SvgText>
        <path d={lbPath} fill="none" stroke="var(--viz-8)" strokeWidth={2.2} strokeDasharray="5 3" />
        <path d={twPath} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
        {levels.map((l, i) => (
          <circle key={`t${i}`} cx={sx2(l.meanR2)} cy={sy2(clampY(l.dim))} r={i === li ? 6 : 3} fill="var(--viz-1)" stroke={i === li ? 'var(--viz-surface)' : 'none'} strokeWidth={2} />
        ))}
        {lbCurve.map((p, i) => Number.isFinite(p.dim) && <circle key={`l${i}`} cx={sx2(p.R)} cy={sy2(clampY(p.dim))} r={i === ri ? 6 : 3} fill="var(--viz-8)" stroke={i === ri ? 'var(--viz-surface)' : 'none'} strokeWidth={2} />)}
      </Frame>
      <Legend
        items={[
          { label: (en ? "TwoNN (subsampling)" : 'TwoNN (submuestreo)'), color: 'var(--viz-1)', kind: 'line' },
          { label: (en ? "Levina–Bickel (radius)" : 'Levina-Bickel (radio)'), color: 'var(--viz-8)', kind: 'dash' },
          { label: (en ? "sheet dimension 2" : 'dimensión 2 de la lámina'), color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
