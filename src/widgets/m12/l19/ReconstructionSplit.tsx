import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, scaleOf, ellipsePath, SvgText, rng, clamp } from './lib';
import { meanCov, eigenCov, mahalaSq, fitMcd, chi2q2, type Pt } from './core';

/*
  Interactivo 5 de m12-l19: el error de reconstrucción y la distancia de Mahalanobis.
  Pregunta: ¿qué ve la reconstrucción de PCA que no ve Mahalanobis, y cómo se estropea con datos contaminados?
  Modelo explícito: 140 puntos normales con desviación 1.6 a lo largo de una dirección a 30° y 0.25 en la perpendicular
  (rng(51)), más m contaminantes N(c, 0.2² I) desplazados 3 unidades en la perpendicular (rng(52)). PCA de rango 1 sobre
  la media y la covarianza elegidas (clásicas o MCD con h/n = 0.7). Para x: y = Vᵀ(x − μ); T² = y₁²/λ₁; Q = y₂²;
  d² = T² + y₂²/λ₂. Umbrales gaussianos: d² > χ²_{2, 0.975} = 7.378 y Q > λ₂ χ²_{1, 0.975} = 5.024 λ₂.
*/

const TH = (30 * Math.PI) / 180;
const E1: Pt = [Math.cos(TH), Math.sin(TH)];
const E2: Pt = [-Math.sin(TH), Math.cos(TH)];
const NORMAL: Pt[] = (() => {
  const r = rng(51);
  return Array.from({ length: 140 }, () => {
    const a = r.normal(0, 1.6);
    const b = r.normal(0, 0.25);
    return [a * E1[0] + b * E2[0], a * E1[1] + b * E2[1]] as Pt;
  });
})();
const UNIT: Pt[] = (() => {
  const r = rng(52);
  return Array.from({ length: 40 }, () => [r.normal(), r.normal()] as Pt);
})();
const CONT_C: Pt = [-1.0 * E1[0] + 3 * E2[0], -1.0 * E1[1] + 3 * E2[1]];
const CUT2 = chi2q2(0.975);
const CUT1 = 5.023886;
const R = 6;

const PRESETS: Record<string, Pt> = {
  extremo: [5.2 * E1[0] + 0.1 * E2[0], 5.2 * E1[1] + 0.1 * E2[1]],
  fuera: [0.5 * E1[0] + 0.65 * E2[0], 0.5 * E1[1] + 0.65 * E2[1]],
};

export default function ReconstructionSplit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [m, setM] = useState(0);
  const [robust, setRobust] = useState(false);
  const [q, setQ] = useState<Pt>(PRESETS.extremo);
  const dragging = useRef(false);

  const est = useMemo(() => {
    const ctm: Pt[] = UNIT.slice(0, m).map((u) => [CONT_C[0] + 0.2 * u[0], CONT_C[1] + 0.2 * u[1]]);
    const X = NORMAL.concat(ctm);
    const cl = meanCov(X);
    const mcd = robust ? fitMcd(X, 0.7, rng(53)) : null;
    const mu = mcd ? mcd.mu : cl.mu;
    const S = mcd ? mcd.S : cl.S;
    const e = eigenCov(S);
    const dir = (x: Pt) => {
      const dx = x[0] - mu[0];
      const dy = x[1] - mu[1];
      const y1 = dx * e.v1[0] + dy * e.v1[1];
      const y2 = dx * e.v2[0] + dy * e.v2[1];
      return { y1, y2, T2: (y1 * y1) / e.l1, Q: y2 * y2, d2: (y1 * y1) / e.l1 + (y2 * y2) / Math.max(e.l2, 1e-12) };
    };
    const flags = X.map((x) => {
      const t = dir(x);
      return { d: t.d2 > CUT2, q: t.Q > CUT1 * e.l2 };
    });
    const cont = flags.slice(NORMAL.length);
    const normal = flags.slice(0, NORMAL.length);
    let ang = (Math.atan2(e.v1[1], e.v1[0]) * 180) / Math.PI;
    ang = ((ang % 180) + 180) % 180; // 0..180
    return {
      X,
      mu,
      S,
      e,
      dir,
      ang,
      contD: cont.filter((f) => f.d).length,
      contQ: cont.filter((f) => f.q).length,
      normD: normal.filter((f) => f.d).length,
      normQ: normal.filter((f) => f.q).length,
    };
  }, [m, robust]);

  const W = Math.max(260, w);
  const H = Math.round(W * (narrow ? 0.8 : 0.66));
  const ysz = (R * H) / W;
  const sx = scaleOf(-R, R, 6, W - 6);
  const sy = scaleOf(-ysz, ysz, H - 6, 6);

  const t = est.dir(q);
  const half = Math.sqrt(CUT1 * est.e.l2);
  const along = (s: number, v: number): [number, number] => [est.mu[0] + s * est.e.v1[0] + v * est.e.v2[0], est.mu[1] + s * est.e.v1[1] + v * est.e.v2[1]];
  const L = 12;
  const strip = [along(-L, -half), along(L, -half), along(L, half), along(-L, half)].map((p, i) => `${i ? 'L' : 'M'}${sx(p[0])},${sy(p[1])}`).join('') + 'Z';
  const proj = along(t.y1, 0);
  const axis1 = along(-L, 0);
  const axis2 = along(L, 0);

  const toData = (e: PointerEvent<SVGSVGElement>): Pt => {
    const b = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - b.left) / b.width) * W;
    const py = ((e.clientY - b.top) / b.height) * H;
    return [clamp(-R + ((px - 6) / (W - 12)) * 2 * R, -R + 0.1, R - 0.1), clamp(ysz - ((py - 6) / (H - 12)) * 2 * ysz, -ysz + 0.1, ysz - 0.1)];
  };

  const flagD = t.d2 > CUT2;
  const flagQ = t.Q > CUT1 * est.e.l2;
  const msg = flagD && !flagQ ? 'Mahalanobis lo marca y la reconstrucción no: el punto está sobre el subespacio principal, solo que lejos a lo largo de él ($T^2$ grande, $Q$ pequeño).' : flagQ && !flagD ? 'La banda lo marca y la elipse no: la banda es un contraste de 1 grado de libertad (solo mira el residuo) y la elipse de 2, así que un residuo algo grande con $T^2$ pequeño sale de la banda sin salir de la elipse.' : flagD && flagQ ? 'Los dos lo marcan: se sale del subespacio y, además, es poco probable bajo la gaussiana.' : 'Ninguno lo marca: cae dentro de la elipse y dentro de la banda.';
  const contam = m > 0 ? (robust ? `Con MCD, la dirección principal se queda en ${num(est.ang, 0)}° (la verdadera es 30°) y la reconstrucción marca ${est.contQ} de ${m} contaminantes.` : `Con PCA clásica, los contaminantes giran la dirección principal a ${num(est.ang, 0)}° (la verdadera es 30°) e inflan $\\lambda_2$: la reconstrucción marca ${est.contQ} de ${m} y la elipse ${est.contD}.`) : '';

  const msgEn = flagD && !flagQ ? 'Mahalanobis flags it but reconstruction does not: the point is on the principal subspace but far along it (large T², small Q).' : flagQ && !flagD ? 'The band flags it but the ellipse does not: the band tests one degree of freedom (residual only), while the ellipse tests two, so a moderately large residual with small T² can leave the band but remain inside the ellipse.' : flagD && flagQ ? 'Both flag it: it leaves the subspace and is also unlikely under the Gaussian.' : 'Neither flags it: it lies inside the ellipse and band.';
  const contamEn = m > 0 ? (robust ? 'With MCD, the principal direction remains at ' + num(est.ang, 0) + '° (true: 30°) and reconstruction flags ' + est.contQ + ' of ' + m + ' contaminants.' : 'With classical PCA, contaminants rotate the principal direction to ' + num(est.ang, 0) + '° (true: 30°) and inflate λ₂: reconstruction flags ' + est.contQ + ' of ' + m + ', the ellipse ' + est.contD + '.') : '';

  return (
    <Widget
      onReset={() => {
        setM(0);
        setRobust(false);
        setQ(PRESETS.extremo);
      }}
      hint={en ? "Drag the magenta point; add contaminants and switch to robust PCA." : "Arrastra el punto magenta; añade contaminantes y pasa a PCA robusta."}
      controls={
        <>
          <Slider label={en ? "Contaminants $m$ (along minor direction)" : "Contaminantes $m$ (en la dirección menor)"} value={m} min={0} max={40} step={1} onChange={setM} format={(v) => String(v)} color="var(--viz-8)" />
          <Toggle label={en ? "Robust estimate (MCD)" : "Estimación robusta (MCD)"} checked={robust} onChange={setRobust} color="var(--viz-2)" />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button onClick={() => setQ(PRESETS.extremo)}>{en ? "Extreme on the line" : "Extremo sobre la recta"}</Button>
            <Button onClick={() => setQ(PRESETS.fuera)}>{en ? "Near center, off the line" : "Cerca del centro, fuera de la recta"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$T^2 = y_1^2/\\lambda_1$ (along the axis)" : "$T^2 = y_1^2/\\lambda_1$ (a lo largo)"} value={num(t.T2, 2)} color="var(--viz-2)" />
          <Readout label={en ? "$Q = y_2^2$ (reconstruction error)" : "$Q = y_2^2$ (error de reconstrucción)"} value={num(t.Q, 2)} color="var(--viz-5)" emphasis />
          <Readout label={`$d^2 = T^2 + y_2^2/\\lambda_2$ (${en ? "threshold" : "umbral"} ${num(CUT2, 2)})`} value={num(t.d2, 1)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Flagged normal points: ellipse · band" : "Normales marcados: elipse · banda"} value={`${est.normD} · ${est.normQ} ${en ? "of" : "de"} 140`} />
          <Callout tone="info">
            <RichText text={`${en ? msgEn : msg} ${en ? contamEn : contam}`} />
          </Callout>
        </>
      }
    >
      <div ref={ref}>
        <div style={panelTitle}>
          <RichText text={en ? "Principal line, reconstruction band (97.5%) and Mahalanobis ellipse (97.5%)" : "Recta principal, banda de reconstrucción (97.5 %) y elipse de Mahalanobis (97.5 %)"} />
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          role="img"
          aria-label={en ? "Data, principal line, reconstruction band and Mahalanobis ellipse with draggable point" : "Datos, recta principal, banda de reconstrucción y elipse de Mahalanobis con un punto que se puede arrastrar"}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'none', cursor: 'crosshair', overflow: 'hidden' }}
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            setQ(toData(e));
          }}
          onPointerMove={(e) => dragging.current && setQ(toData(e))}
          onPointerUp={() => (dragging.current = false)}
        >
          <rect x={0} y={0} width={W} height={H} fill="var(--viz-surface)" stroke="var(--viz-grid)" />
          <path d={strip} fill="var(--viz-5)" fillOpacity={0.12} stroke="var(--viz-5)" strokeOpacity={0.6} strokeWidth={1} />
          <path d={ellipsePath(est.mu, est.S, CUT2, sx, sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} strokeDasharray="7 4" />
          <line x1={sx(axis1[0])} y1={sy(axis1[1])} x2={sx(axis2[0])} y2={sy(axis2[1])} stroke="var(--viz-2)" strokeWidth={1.6} />
          {est.X.map((p, i) => (
            <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={i < NORMAL.length ? 2.6 : 3.4} fill={i < NORMAL.length ? 'var(--ink-3)' : 'var(--viz-8)'} fillOpacity={i < NORMAL.length ? 0.75 : 1} />
          ))}
          <line x1={sx(q[0])} y1={sy(q[1])} x2={sx(proj[0])} y2={sy(proj[1])} stroke="var(--viz-5)" strokeWidth={2.4} />
          <circle cx={sx(proj[0])} cy={sy(proj[1])} r={3.6} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1} />
          <circle cx={sx(q[0])} cy={sy(q[1])} r={6.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.6} />
          <SvgText x={sx(q[0]) + 10} y={sy(q[1]) - 8} color="var(--viz-5)">{`Q = ${num(t.Q, 2)}`}</SvgText>
        </svg>
        <Legend
          items={[
            { label: (en ? 'first component' : 'primer componente'), color: 'var(--viz-2)', kind: 'line' },
            { label: (en ? 'band $Q \\le \\lambda_2\\chi^2_{1,0.975}$' : 'banda $Q \\le \\lambda_2\\chi^2_{1,0.975}$'), color: 'var(--viz-5)', kind: 'area' },
            { label: (en ? 'ellipse $d^2 \\le \\chi^2_{2,0.975}$' : 'elipse $d^2 \\le \\chi^2_{2,0.975}$'), color: 'var(--viz-1)', kind: 'dash' },
            { label: (en ? 'normal points' : 'normales'), color: 'var(--ink-3)', kind: 'dot' },
            { label: (en ? 'contaminants' : 'contaminantes'), color: 'var(--viz-8)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
