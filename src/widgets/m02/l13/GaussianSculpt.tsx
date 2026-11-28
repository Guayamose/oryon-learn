import { useMemo, useRef, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Arrow,
  Curve,
  Segment,
  Segmented,
  Toggle,
  Button,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  usePlot,
  useTween,
  fmt,
  type Vec2,
  type Mat2,
} from '@/widgets/kit';
import { normalCloud, empiricalCov, apply2, sqrtSym2, chol2, tnc, texMat, useMounted, useElementWidth } from './lib';

/*
  Esculpir una gaussiana.
  Pregunta: si Σ = L Lᵀ = Σ^{1/2} Σ^{1/2}, ¿qué diferencia hay entre muestrear con L z y con Σ^{1/2} z?
  El lector dibuja la elipse de covarianza arrastrando sus dos semiejes. La misma nube z ~ N(0, I) se
  transforma con el factor de Cholesky L y con la raíz simétrica Σ^{1/2}. Las dos nubes tienen la misma
  distribución (la misma elipse), pero cada z va a parar a un sitio distinto: las dos raíces difieren en
  una rotación Q. Coloreando por z₁ se ve la huella de la triangularidad: x₁ = ℓ₁₁ z₁.
*/

const N = 180;
const COL_L = 'var(--viz-2)';
const COL_S = 'var(--viz-7)';
type Mode = 'z' | 'L' | 'S' | 'both';

const P1_0: Vec2 = [3.0 * Math.cos(0.45), 3.0 * Math.sin(0.45)];
const S2_0 = 0.8;
const PROBE_0: Vec2 = [Math.cos(-1.2), Math.sin(-1.2)];

/** Color divergente según z₁ (azul negativo, rojo positivo). */
function divColor(z1: number) {
  const u = Math.max(-1, Math.min(1, z1 / 2));
  const pct = Math.round(Math.pow(Math.abs(u), 0.75) * 100);
  return `color-mix(in oklab, ${u >= 0 ? 'var(--div-pos)' : 'var(--div-neg)'} ${pct}%, var(--div-mid))`;
}

function Cloud({ pts, color, z, byZ1, r = 3.2, opacity = 0.85 }: { pts: Vec2[]; color: string; z: Vec2[]; byZ1: boolean; r?: number; opacity?: number }) {
  const { sx, sy } = usePlot();
  return (
    <g>
      {pts.map((p, i) => (
        <circle
          key={i}
          cx={sx(p[0]).toFixed(2)}
          cy={sy(p[1]).toFixed(2)}
          r={r}
          fill={byZ1 ? divColor(z[i][0]) : color}
          fillOpacity={opacity}
          stroke={byZ1 ? 'var(--ink-3)' : 'var(--viz-surface)'}
          strokeWidth={byZ1 ? 0.5 : 0.8}
        />
      ))}
    </g>
  );
}

function Pairs({ a, b }: { a: Vec2[]; b: Vec2[] }) {
  const { sx, sy } = usePlot();
  let d = '';
  for (let i = 0; i < a.length; i++) d += `M${sx(a[i][0]).toFixed(1)},${sy(a[i][1]).toFixed(1)}L${sx(b[i][0]).toFixed(1)},${sy(b[i][1]).toFixed(1)}`;
  return <path d={d} stroke="var(--ink-3)" strokeWidth={0.8} opacity={0.45} fill="none" />;
}

/**
 * Interactivo de m02-l13: muestrear N(0, Σ) con el factor de Cholesky y con la raíz simétrica.
 */
export default function GaussianSculpt({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  // solo en el cliente: las funciones trigonométricas pueden diferir en el último bit entre servidor y navegador
  const mounted = useMounted();
  return mounted ? <Sculpt locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Sculpt({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [wrapRef, wrapW] = useElementWidth<HTMLDivElement>();
  const narrow = wrapW < 520;
  const [p1, setP1] = useState<Vec2>(P1_0);
  const [s2len, setS2len] = useState(S2_0); // longitud del segundo semieje (2σ₂)
  const [mode, setMode] = useState<Mode>('L');
  const [seed, setSeed] = useState(7);
  const [byZ1, setByZ1] = useState(false);
  const [onCircle, setOnCircle] = useState(true);
  const [probe, setProbe] = useState<Vec2>(PROBE_0);

  // geometría de la elipse (2σ)
  const len1 = Math.max(0.25, Math.hypot(p1[0], p1[1]));
  const u1: Vec2 = [p1[0] / len1, p1[1] / len1];
  const u2: Vec2 = [-u1[1], u1[0]];
  const sig1 = len1 / 2;
  const sig2 = s2len / 2;
  const p2: Vec2 = [u2[0] * s2len, u2[1] * s2len];

  const Sigma: Mat2 = useMemo(() => {
    const a = sig1 * sig1 * u1[0] * u1[0] + sig2 * sig2 * u2[0] * u2[0];
    const b = sig1 * sig1 * u1[0] * u1[1] + sig2 * sig2 * u2[0] * u2[1];
    const c = sig1 * sig1 * u1[1] * u1[1] + sig2 * sig2 * u2[1] * u2[1];
    return [
      [a, b],
      [b, c],
    ];
  }, [sig1, sig2, u1[0], u1[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const [a, b, c] = [Sigma[0][0], Sigma[0][1], Sigma[1][1]];
  const L = chol2(a, b, c) as Mat2;
  const S = sqrtSym2(a, b, c);
  // Q = S⁻¹ L es una rotación: L = S Q
  const detS = S[0][0] * S[1][1] - S[0][1] * S[1][0];
  const Sinv: Mat2 = [
    [S[1][1] / detS, -S[0][1] / detS],
    [-S[1][0] / detS, S[0][0] / detS],
  ];
  const Q: Mat2 = [
    [Sinv[0][0] * L[0][0] + Sinv[0][1] * L[1][0], Sinv[0][0] * L[0][1] + Sinv[0][1] * L[1][1]],
    [Sinv[1][0] * L[0][0] + Sinv[1][1] * L[1][0], Sinv[1][0] * L[0][1] + Sinv[1][1] * L[1][1]],
  ];
  const phi = (Math.atan2(Q[1][0], Q[0][0]) * 180) / Math.PI;

  const z = useMemo(() => normalCloud(N, seed), [seed]);
  const zL = useMemo(() => z.map((v) => apply2(L, v)), [z, L[0][0], L[1][0], L[1][1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const zS = useMemo(() => z.map((v) => apply2(S, v)), [z, S[0][0], S[0][1], S[1][1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const covL = empiricalCov(zL);
  const covS = empiricalCov(zS);

  // transición animada entre modos: interpolamos desde lo que se veía
  const target = (m: Mode) => (m === 'S' ? zS : m === 'z' ? z : zL);
  const [gen, setGen] = useState(0);
  const fromRef = useRef<Vec2[] | null>(null);
  const tw = useTween(gen, 650);
  const prog = Math.max(0, Math.min(1, 1 - (gen - tw)));
  const shownMain = target(mode);
  const shown = fromRef.current && prog < 1 ? shownMain.map((p, i) => [fromRef.current![i][0] + (p[0] - fromRef.current![i][0]) * prog, fromRef.current![i][1] + (p[1] - fromRef.current![i][1]) * prog] as Vec2) : shownMain;
  const changeMode = (m: Mode) => {
    fromRef.current = mode === 'both' ? zL : shown;
    setMode(m);
    setGen((g) => g + 1);
  };

  const ell = (k: number) => {
    const out: Vec2[] = [];
    for (let i = 0; i <= 160; i++) {
      const t = (2 * Math.PI * i) / 160;
      const v = apply2(S, [Math.cos(t), Math.sin(t)]);
      out.push([k * v[0], k * v[1]]);
    }
    return out;
  };
  const unitCircle = useMemo(() => {
    const out: Vec2[] = [];
    for (let i = 0; i <= 120; i++) out.push([Math.cos((2 * Math.PI * i) / 120), Math.sin((2 * Math.PI * i) / 120)]);
    return out;
  }, []);

  const pL = apply2(L, probe);
  const pS = apply2(S, probe);
  const showL = mode === 'L' || mode === 'both';
  const showS = mode === 'S' || mode === 'both';

  const legend = [
    ...(mode === 'z' ? [{ label: '$\\vb{z} \\sim \\Normal(\\vb{0}, \\mat{I})$', color: 'var(--ink-3)', kind: 'dot' as const }] : []),
    ...(showL ? [{ label: '$\\mat{L}\\vb{z}$ (Cholesky)', color: COL_L, kind: 'dot' as const }] : []),
    ...(showS ? [{ label: (en ? '$\\mat{\\Sigma}^{1/2}\\vb{z}$ (symmetric square root)' : '$\\mat{\\Sigma}^{1/2}\\vb{z}$ (raíz simétrica)'), color: COL_S, kind: 'dot' as const }] : []),
    { label: (en ? '$1\\sigma$ and $2\\sigma$ ellipses of $\\mat{\\Sigma}$' : 'elipses $1\\sigma$ y $2\\sigma$ de $\\mat{\\Sigma}$'), color: 'var(--ink-2)', kind: 'line' as const },
    { label: (en ? 'unit circle (point $\\vb{z}$ and its images)' : 'círculo unidad (el punto $\\vb{z}$ y sus imágenes)'), color: 'var(--ink-3)', kind: 'dash' as const },
  ];

  const msg = (() => {
    if (byZ1 && mode === 'L')
      return (en ? `With lower-triangular $\\mat{L}$, $x_1 = \\ell_{11} z_1$ depends only on $z_1$: the colors form **vertical bands**. This is the signature of triangularity.` : `Con $\\mat{L}$ triangular inferior, $x_1 = \\ell_{11} z_1$ solo depende de $z_1$: los colores forman **franjas verticales**. Es la huella de la triangularidad.`);
    if (byZ1 && mode === 'S') return (en ? 'With $\\mat{\\Sigma}^{1/2}$ the color bands tilt: each coordinate of $\\vb{x}$ mixes $z_1$ and $z_2$.' : 'Con $\\mat{\\Sigma}^{1/2}$ las franjas de color se inclinan: cada coordenada de $\\vb{x}$ mezcla $z_1$ y $z_2$.');
    if (mode === 'both')
      return (en ? `The two clouds fill the same ellipse, but each $\\vb{z}$ (gray segment) ends up in a different place: $\\mat{L} = \\mat{\\Sigma}^{1/2}\\mat{Q}$ with $\\mat{Q}$ a rotation of ${fmt(Math.abs(phi), 1)}° ${phi >= 0 ? 'counterclockwise' : 'clockwise'}.` : `Las dos nubes llenan la misma elipse, pero cada $\\vb{z}$ (segmento gris) acaba en un sitio distinto: $\\mat{L} = \\mat{\\Sigma}^{1/2}\\mat{Q}$ con $\\mat{Q}$ un giro de ${fmt(Math.abs(phi), 1)}° ${phi >= 0 ? 'antihorario' : 'horario'}.`);
    if (mode === 'z') return (en ? 'White noise: covariance $\\mat{I}$, round cloud. Choose $\\mat{L}\\vb{z}$ or $\\mat{\\Sigma}^{1/2}\\vb{z}$ to sculpt it.' : 'Ruido blanco: covarianza $\\mat{I}$, nube redonda. Elige $\\mat{L}\\vb{z}$ o $\\mat{\\Sigma}^{1/2}\\vb{z}$ para esculpirla.');
    return (en ? 'Drag the semiaxes of the ellipse: the cloud follows it because $\\Cov(\\mat{F}\\vb{z}) = \\mat{F}\\mat{F}\\T = \\mat{\\Sigma}$.' : 'Arrastra los semiejes de la elipse: la nube la sigue porque $\\Cov(\\mat{F}\\vb{z}) = \\mat{F}\\mat{F}\\T = \\mat{\\Sigma}$.');
  })();

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the two semiaxes of the ellipse and the point $\\vb{z}$. Switch transformations to see how each point moves." : "Arrastra los dos semiejes de la elipse y el punto $\\vb{z}$. Cambia de transformación para ver cómo se mueve cada punto."}
      onReset={() => {
        setP1(P1_0);
        setS2len(S2_0);
        setMode('L');
        setSeed(7);
        setByZ1(false);
        setOnCircle(true);
        setProbe(PROBE_0);
        fromRef.current = null;
      }}
      controls={
        <>
          <Segmented
            label={en ? "Cloud displayed" : "Nube que se dibuja"}
            value={mode}
            onChange={changeMode}
            options={[
              { value: 'z', label: '$\\vb{z}$' },
              { value: 'L', label: '$\\mat{L}\\vb{z}$' },
              { value: 'S', label: '$\\mat{\\Sigma}^{1/2}\\vb{z}$' },
              { value: 'both', label: (en ? 'Both' : 'Ambas') },
            ]}
          />
          <Toggle label={en ? "Color by $z_1$" : "Colorear por $z_1$"} checked={byZ1} onChange={setByZ1} />
          <Toggle label={en ? "$\\vb{z}$ on the unit circle" : "$\\vb{z}$ sobre el círculo unidad"} checked={onCircle} onChange={(v) => { setOnCircle(v); if (v) { const n = Math.hypot(probe[0], probe[1]) || 1; setProbe([probe[0] / n, probe[1] / n]); } }} />
          <Button onClick={() => { fromRef.current = null; setSeed((s) => s + 1); }}>{en ? "New samples" : "Nuevas muestras"}</Button>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{\\Sigma} = ${texMat(Sigma, 2)}`} />
          <LiveTex tex={`\\mat{L} = ${texMat(L, 2)}`} />
          <LiveTex tex={`\\mat{\\Sigma}^{1/2} = ${texMat(S, 2)}`} />
          <Readout label={en ? "Rotation $\\mat{Q} = \\mat{\\Sigma}^{-1/2}\\mat{L}$" : "Giro $\\mat{Q} = \\mat{\\Sigma}^{-1/2}\\mat{L}$"} value={`${fmt(phi, 1)}°`} />
          <Readout label={en ? "$\\hat{\\mat{C}}(\\mat{L}\\vb{z})_{12}$ versus $\\Sigma_{12}$" : "$\\hat{\\mat{C}}(\\mat{L}\\vb{z})_{12}$ frente a $\\Sigma_{12}$"} value={`${fmt(covL[0][1], 2)} / ${fmt(b, 2)}`} />
          <Readout label="$\hat{\mat{C}}(\mat{\Sigma}^{1/2}\vb{z})_{12}$" value={fmt(covS[0][1], 2)} />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend items={legend} />
      </div>
      <div ref={wrapRef}>
      <Plot x={narrow ? [-3.1, 3.1] : [-4.2, 4.2]} y={narrow ? [-2.6, 2.6] : [-3.1, 3.1]} height={430} ariaLabel={en ? "Gaussian cloud transformed by L and by the symmetric square root" : "Nube gaussiana transformada por L y por la raíz simétrica"}>
        {mode === 'both' && <Pairs a={zL} b={zS} />}
        {mode === 'both' ? (
          <>
            <Cloud pts={zS} color={COL_S} z={z} byZ1={byZ1} r={2.8} opacity={0.75} />
            <Cloud pts={zL} color={COL_L} z={z} byZ1={byZ1} r={2.8} opacity={0.75} />
          </>
        ) : (
          <Cloud pts={shown} color={mode === 'z' ? 'var(--ink-3)' : mode === 'L' ? COL_L : COL_S} z={z} byZ1={byZ1} />
        )}
        <Curve points={ell(1)} color="var(--ink-2)" width={1.5} dashed />
        <Curve points={ell(2)} color="var(--ink-2)" width={2} />
        <Curve points={unitCircle} color="var(--ink-3)" width={1} dashed opacity={0.8} />
        <Segment from={[-p1[0], -p1[1]]} to={p1} color="var(--ink-2)" width={1} dashed />
        <Segment from={[-p2[0], -p2[1]]} to={p2} color="var(--ink-2)" width={1} dashed />
        {/* el punto sonda y sus dos imágenes */}
        {(showL || mode === 'z') && <Arrow from={probe} to={pL} color={COL_L} width={2} opacity={mode === 'z' ? 0.35 : 1} label={mode === 'z' ? undefined : '\\mat{L}\\vb{z}'} />}
        {(showS || mode === 'z') && <Arrow from={probe} to={pS} color={COL_S} width={2} opacity={mode === 'z' ? 0.35 : 1} label={mode === 'z' ? undefined : '\\mat{\\Sigma}^{1/2}\\vb{z}'} labelOffset={[-46, -4]} />}
        <Draggable
          value={probe}
          onChange={setProbe}
          color="var(--ink)"
          r={6}
          label="\vb{z}"
          labelOffset={[10, 16]}
          name={en ? "point z" : "punto z"}
          constrain={onCircle ? (v) => { const n = Math.hypot(v[0], v[1]) || 1; return [v[0] / n, v[1] / n]; } : (v) => [Math.max(-3, Math.min(3, v[0])), Math.max(-3, Math.min(3, v[1]))]}
        />
        <Draggable value={p1} onChange={(v) => setP1(v)} color="var(--ink-2)" r={7} label="2\sigma_1" name={en ? "first semiaxis" : "primer semieje"} constrain={(v) => { const n = Math.hypot(v[0], v[1]); const k = n < 0.4 ? 0.4 / (n || 1) : n > 3.6 ? 3.6 / n : 1; return [v[0] * k, v[1] * k]; }} />
        <Draggable
          value={p2}
          onChange={(v) => setS2len(Math.max(0.3, Math.min(3.6, v[0] * u2[0] + v[1] * u2[1])))}
          color="var(--ink-2)"
          r={7}
          label="2\sigma_2"
          labelOffset={[-30, -12]}
          name={en ? "second semiaxis" : "segundo semieje"}
          constrain={(v) => { const t = Math.max(0.3, Math.min(3.6, v[0] * u2[0] + v[1] * u2[1])); return [u2[0] * t, u2[1] * t]; }}
        />
      </Plot>
      </div>
    </Widget>
  );
}
