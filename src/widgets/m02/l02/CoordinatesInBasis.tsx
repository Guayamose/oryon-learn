import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Widget,
  Plot,
  Arrow,
  DraggableVector,
  InfiniteLine,
  Parametric,
  PointMark,
  Label,
  Slider,
  Toggle,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  det2,
  inv2,
  matVec2,
  svd2,
  fmt,
  usePlot,
  useTween,
  type Vec2,
  type Mat2,
} from '@/widgets/kit';
import { useElementWidth } from './lib';

/*
  Coordenadas en una base deformable.
  Pregunta: ¿qué son las coordenadas de v en una base {b1, b2} y por qué se disparan cuando la base se degenera?
  Izquierda: el plano con la cuadrícula de la base (rectas c1 = cte y c2 = cte en gris; span(b1) naranja y span(b2)
  aguamarina). Derecha: el espacio de coordenadas, donde esa cuadrícula es la canónica. Un disco de radio δ alrededor
  de v se convierte en una elipse de semiejes δ/σ: la amplificación del error que anticipa el condicionamiento.
  Ambas vistas se alejan cuando las coordenadas se disparan (la izquierda, solo al soltar lo que se arrastra).
*/

const B1: Vec2 = [2, 0.5];
const B2: Vec2 = [0.5, 1.5];
const V: Vec2 = [1.5, 2];
const PRESETS: { name: string; b1: Vec2; b2: Vec2 }[] = [
  { name: 'Canónica', b1: [1, 0], b2: [0, 1] },
  { name: 'Oblicua', b1: B1, b2: B2 },
  { name: 'Casi paralelas', b1: [2, 1], b2: [1.8, 1.1] },
];

const GRID = 'var(--ink-2)';
const GRID_OPACITY = 0.3;

/** Menor paso "redondo" (1, 2, 5, 10, 20...) mayor o igual que r. */
function niceStride(r: number): number {
  if (r <= 1) return 1;
  const pow = 10 ** Math.floor(Math.log10(r));
  for (const n of [1, 2, 5, 10]) if (n * pow >= r - 1e-9) return n * pow;
  return 10 * pow;
}

/** Separación mínima, en píxeles, entre dos rectas consecutivas de la cuadrícula de la base. */
const MIN_GRID_PX = 14;

/**
 * Paso de la cuadrícula de la base: se dibujan solo las rectas con c1 o c2 múltiplo de `stride`, de modo que
 * rectas vecinas queden al menos a MIN_GRID_PX píxeles (sin muaré cuando la base se degenera o la vista se aleja).
 * La separación entre las rectas c1 = k es |det B|/|b2|, y entre las c2 = k, |det B|/|b1|.
 */
function gridStride(b1: Vec2, b2: Vec2, pxPerUnit: number): number {
  const d = Math.abs(b1[0] * b2[1] - b1[1] * b2[0]);
  const n1 = Math.hypot(...b1);
  const n2 = Math.hypot(...b2);
  if (d < 1e-9 || n1 === 0 || n2 === 0 || !(pxPerUnit > 0)) return 1;
  const sep = Math.min(d / n2, d / n1) * pxPerUnit;
  return niceStride(MIN_GRID_PX / sep);
}

/**
 * Cuadrícula de la base: rectas {k b1 + t b2} (c1 = k, paralelas a b2) y {t b1 + k b2} (c2 = k, paralelas a b1),
 * en tinta neutra, con k múltiplo de `stride` y cubriendo toda la vista; las dos rectas por el origen,
 * span(b1) y span(b2), en el color de su vector.
 */
function BasisGrid({ b1, b2, stride }: { b1: Vec2; b2: Vec2; stride: number }) {
  const { xDomain, yDomain } = usePlot();
  const lines: ReactNode[] = [];
  const d = b1[0] * b2[1] - b1[1] * b2[0];
  if (Math.abs(d) > 1e-9) {
    // coordenadas c = B⁻¹x de las cuatro esquinas de la vista: acotan qué rectas c_i = k la atraviesan
    const coords = (x: number, y: number): Vec2 => [(b2[1] * x - b2[0] * y) / d, (-b1[1] * x + b1[0] * y) / d];
    const corners = [coords(xDomain[0], yDomain[0]), coords(xDomain[1], yDomain[0]), coords(xDomain[0], yDomain[1]), coords(xDomain[1], yDomain[1])];
    const opacity = stride > 1 ? 0.22 : GRID_OPACITY;
    for (const i of [0, 1] as const) {
      const lo = Math.ceil(Math.min(...corners.map((c) => c[i])) / stride);
      const hi = Math.floor(Math.max(...corners.map((c) => c[i])) / stride);
      if (hi - lo > 400) continue; // salvaguarda: nunca debería ocurrir con el paso elegido
      for (let j = lo; j <= hi; j++) {
        const k = j * stride;
        if (k === 0) continue;
        const [bi, other] = i === 0 ? [b1, b2] : [b2, b1];
        lines.push(<InfiniteLine key={`${i}:${k}`} point={[k * bi[0], k * bi[1]]} direction={other} color={GRID} width={1} opacity={opacity} />);
      }
    }
  }
  lines.push(
    <InfiniteLine key="s1" point={[0, 0]} direction={b1} color={ROLE.e1} width={1.6} opacity={0.7} />,
    <InfiniteLine key="s2" point={[0, 0]} direction={b2} color={ROLE.e2} width={1.6} opacity={0.7} />,
  );
  return <g>{lines}</g>;
}

/**
 * La misma cuadrícula en el espacio de coordenadas, donde es la canónica: span(e1) naranja y span(e2) aguamarina.
 * Cuando la vista se aleja, se dibuja una de cada `step` rectas para no saturar.
 */
function CoordGrid() {
  const { xDomain, yDomain, width } = usePlot();
  // mismo paso que las marcas de los ejes del kit (unos 60 px), pero nunca menor que 1: rectas de coordenada entera
  const raw = ((xDomain[1] - xDomain[0]) * 60) / width;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const r = raw / pow;
  const step = Math.max(1, (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * pow);
  const lines: ReactNode[] = [];
  for (let k = Math.ceil(xDomain[0] / step) * step; k <= xDomain[1]; k += step)
    if (k !== 0) lines.push(<InfiniteLine key={`x${k}`} point={[k, 0]} direction={[0, 1]} color={GRID} width={1} opacity={GRID_OPACITY} />);
  for (let k = Math.ceil(yDomain[0] / step) * step; k <= yDomain[1]; k += step)
    if (k !== 0) lines.push(<InfiniteLine key={`y${k}`} point={[0, k]} direction={[1, 0]} color={GRID} width={1} opacity={GRID_OPACITY} />);
  lines.push(
    <InfiniteLine key="s1" point={[0, 0]} direction={[1, 0]} color={ROLE.e1} width={1.6} opacity={0.7} />,
    <InfiniteLine key="s2" point={[0, 0]} direction={[0, 1]} color={ROLE.e2} width={1.6} opacity={0.7} />,
  );
  return <g>{lines}</g>;
}

/** Ventana base de ambos paneles y centro respecto al que se alejan las vistas. */
const BASE_X: [number, number] = [-3.5, 3.5];
const BASE_Y: [number, number] = [-2.5, 3];
const CENTER: Vec2 = [0, 0.25];
const MAX_ZOOM = 40;

/** Factor s ≥ 1 por el que hay que alejar la ventana base (desde CENTER) para que contenga todos los puntos con un 12 % de margen. */
function zoomToFit(points: Vec2[]): number {
  let s = 1;
  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const dx = x - CENTER[0];
    const dy = y - CENTER[1];
    const hx = dx >= 0 ? BASE_X[1] - CENTER[0] : CENTER[0] - BASE_X[0];
    const hy = dy >= 0 ? BASE_Y[1] - CENTER[1] : CENTER[1] - BASE_Y[0];
    s = Math.max(s, Math.abs(dx) / (0.88 * hx), Math.abs(dy) / (0.88 * hy));
  }
  return Math.min(MAX_ZOOM, s);
}
const scaled = (base: [number, number], c: number, s: number): [number, number] => [c + s * (base[0] - c), c + s * (base[1] - c)];

/**
 * Etiqueta de un vector de la base colocada en la punta, desplazada en perpendicular hacia el lado contrario
 * al otro vector: así b1 y b2 no se pisan aunque sean casi paralelos.
 */
function BasisLabel({ at, other, tex }: { at: Vec2; other: Vec2; tex: string }) {
  const n = Math.hypot(at[0], at[1]);
  if (n < 1e-6) return null;
  const u: Vec2 = [at[0] / n, at[1] / n];
  let p: Vec2 = [-u[1], u[0]];
  if (p[0] * other[0] + p[1] * other[1] > 0) p = [-p[0], -p[1]];
  // desplazamiento en píxeles (el eje y de la pantalla apunta hacia abajo)
  return <Label at={at} tex={tex} offset={[14 * u[0] + 15 * p[0], -(14 * u[1] + 15 * p[1])]} />;
}

/** Marca en el borde de la vista cuando un punto queda fuera (las coordenadas se han disparado). */
function OffscreenMarker({ at, color, locale }: { at: Vec2; color: string; locale: 'es' | 'en' }) {
  const { xDomain, yDomain } = usePlot();
  const inside = at[0] >= xDomain[0] && at[0] <= xDomain[1] && at[1] >= yDomain[0] && at[1] <= yDomain[1];
  if (inside || !Number.isFinite(at[0]) || !Number.isFinite(at[1])) return null;
  const cx = (xDomain[0] + xDomain[1]) / 2;
  const cy = (yDomain[0] + yDomain[1]) / 2;
  const dx = at[0] - cx;
  const dy = at[1] - cy;
  const s = Math.min(Math.abs((xDomain[1] - cx - 0.35) / (dx || 1e-9)), Math.abs((yDomain[1] - cy - 0.35) / (dy || 1e-9)));
  const p: Vec2 = [cx + dx * s, cy + dy * s];
  const q: Vec2 = [cx + dx * s * 0.86, cy + dy * s * 0.86];
  return (
    <g>
      <Arrow from={q} to={p} color={color} width={2.5} headSize={11} />
      <Label at={q} text={locale === "en" ? "outside the view" : "fuera de la vista"} offset={[0, dy > 0 ? 16 : -16]} size={11} />
    </g>
  );
}

/**
 * Coordenadas de un vector en una base de R² que el usuario deforma arrastrando b1 y b2.
 * Muestra la descomposición v = c1 b1 + c2 b2, la cuadrícula de la base y, en el espacio de coordenadas,
 * cómo una incertidumbre de radio δ en v se amplifica cuando la base se acerca a ser dependiente.
 */
export default function CoordinatesInBasis({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [b1, setB1] = useState<Vec2>(B1);
  const [b2, setB2] = useState<Vec2>(B2);
  const [v, setV] = useState<Vec2>(V);
  const [showNoise, setShowNoise] = useState(true);
  const [delta, setDelta] = useState(0.25);

  const B: Mat2 = [
    [b1[0], b2[0]],
    [b1[1], b2[1]],
  ];
  const d = det2(B);
  const Binv = Math.abs(d) > 1e-9 ? inv2(B) : null;
  const c: Vec2 | null = Binv ? matVec2(Binv, v) : null;
  const { s } = svd2(B);
  const amp = s[1] > 1e-12 ? 1 / s[1] : Infinity;
  const kappa = s[1] > 1e-12 ? s[0] / s[1] : Infinity;
  const n1 = Math.hypot(...b1);
  const n2 = Math.hypot(...b2);
  const ang = n1 > 0 && n2 > 0 ? (Math.acos(Math.max(-1, Math.min(1, (b1[0] * b2[0] + b1[1] * b2[1]) / (n1 * n2)))) * 180) / Math.PI : NaN;
  const p1: Vec2 | null = c ? [c[0] * b1[0], c[0] * b1[1]] : null;

  // la vista de coordenadas se aleja lo justo para contener [v]_B y su elipse de incertidumbre
  const fit: Vec2[] = [];
  if (c && Binv) {
    const rx = showNoise ? delta * Math.hypot(Binv[0][0], Binv[0][1]) : 0;
    const ry = showNoise ? delta * Math.hypot(Binv[1][0], Binv[1][1]) : 0;
    fit.push([c[0] - rx, c[1] - ry], [c[0] + rx, c[1] + ry]);
  }
  const zTarget = zoomToFit(fit);
  const zoom = useTween(zTarget < 1.02 ? 1 : Math.round(zTarget * 100) / 100, 380);
  const cx = scaled(BASE_X, CENTER[0], zoom);
  const cy = scaled(BASE_Y, CENTER[1], zoom);

  // el plano también se aleja para que quepa la descomposición c1 b1 + c2 b2, pero nunca mientras se arrastra
  // (cambiar la escala bajo el puntero haría saltar el vector): la vista se adapta al soltar.
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!dragging) return;
    const end = () => setDragging(false);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [dragging]);
  const fitL: Vec2[] = [b1, b2, v];
  if (p1) fitL.push(p1);
  if (showNoise) fitL.push([v[0] - delta, v[1] - delta], [v[0] + delta, v[1] + delta]);
  const zLLive = zoomToFit(fitL);
  const zLHeld = useRef(zLLive);
  if (!dragging) zLHeld.current = zLLive;
  const zL = useTween(zLHeld.current < 1.02 ? 1 : Math.round(zLHeld.current * 100) / 100, 380);
  const lx = scaled(BASE_X, CENTER[0], zL);
  const ly = scaled(BASE_Y, CENTER[1], zL);
  const [leftRef, leftW] = useElementWidth<HTMLDivElement>(440);
  const stride = gridStride(b1, b2, (leftW - 16) / (lx[1] - lx[0]));

  const reset = () => {
    setB1(B1);
    setB2(B2);
    setV(V);
    setShowNoise(true);
    setDelta(0.25);
  };

  const panelTitle = (text: string) => (
    <div style={{ fontSize: 'var(--text-xs)', fontWeight: 650, color: 'var(--ink-2)', margin: '0 0 4px 2px' }}>
      <RichText text={text} />
    </div>
  );
  const badge = (text: string) => (
    <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 'var(--r-sm)', padding: '1px 6px', whiteSpace: 'nowrap' }}>
      {text}
    </span>
  );

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Drag $\\vb{b}_1$, $\\vb{b}_2$ and $\\vb{v}$. Move $\\vb{b}_2$ toward the direction of $\\vb{b}_1$ and watch the right panel." : "Arrastra $\\vb{b}_1$, $\\vb{b}_2$ y $\\vb{v}$. Acerca $\\vb{b}_2$ a la dirección de $\\vb{b}_1$ y mira el panel derecho."}
      onReset={reset}
      controls={
        <>
          <Toggle label={en ? "Uncertainty in $\\vb{v}$ (disk of radius $\\delta$)" : "Incertidumbre en $\\vb{v}$ (disco de radio $\\delta$)"} checked={showNoise} onChange={setShowNoise} />
          <Slider label={en ? "Radius $\\delta$" : "Radio $\\delta$"} value={delta} min={0.05} max={0.5} step={0.05} onChange={setDelta} color={ROLE.u} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            {PRESETS.map((p) => (
              <Button
                key={en ? ({ 'Canónica': 'Standard', 'Oblicua': 'Oblique', 'Casi paralelas': 'Nearly parallel' } as Record<string, string>)[p.name] : p.name}
                onClick={() => {
                  setB1(p.b1);
                  setB2(p.b2);
                }}
              >
                {p.name}
              </Button>
            ))}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$[\vb{v}]_{\mathcal{B}} = (c_1, c_2)$" value={c ? `(${fmt(c[0], 2)}, ${fmt(c[1], 2)})` : (en ? 'does not exist' : 'no existe')} emphasis />
          <Readout label="$\det \mat{B}$" value={fmt(d, 3)} />
          <Readout label={en ? "Angle between $\\vb{b}_1$ and $\\vb{b}_2$" : "Ángulo entre $\\vb{b}_1$ y $\\vb{b}_2$"} value={Number.isFinite(ang) ? `${ang.toFixed(1)}°` : (en ? 'undefined' : 'no definido')} />
          <Readout label={en ? "Amplification $1/\\sigma_{\\min}(\\mat{B})$" : "Amplificación $1/\\sigma_{\\min}(\\mat{B})$"} value={Number.isFinite(amp) ? fmt(amp, 2) : '∞'} />
          <Readout label="$\kappa(\mat{B}) = \sigma_{\max}/\sigma_{\min}$" value={Number.isFinite(kappa) ? fmt(kappa, 1) : '∞'} />
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: (en ? '$\\vb{b}_1$ and $\\spn(\\vb{b}_1)$' : '$\\vb{b}_1$ y $\\spn(\\vb{b}_1)$'), color: ROLE.e1, kind: 'line' },
            { label: (en ? '$\\vb{b}_2$ and $\\spn(\\vb{b}_2)$' : '$\\vb{b}_2$ y $\\spn(\\vb{b}_2)$'), color: ROLE.e2, kind: 'line' },
            { label: (en ? 'basis grid ($c_1$ or $c_2$ integer)' : 'cuadrícula de la base ($c_1$ o $c_2$ entero)'), color: GRID, kind: 'line' },
            { label: (en ? '$\\vb{v}$ and its coordinates' : '$\\vb{v}$ y sus coordenadas'), color: ROLE.u, kind: 'line' },
            ...(showNoise ? [{ label: (en ? 'uncertainty' : 'incertidumbre'), color: ROLE.u, kind: 'area' as const }] : []),
          ]}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 'var(--s-4)' }}>
        <div ref={leftRef} onPointerDownCapture={() => setDragging(true)}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: '2px 8px' }}>
            {panelTitle((en ? 'Plane: $\\vb{v} = c_1\\vb{b}_1 + c_2\\vb{b}_2$' : 'Plano: $\\vb{v} = c_1\\vb{b}_1 + c_2\\vb{b}_2$'))}
            {(zL > 1.05 || stride > 1) && (
              <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {stride > 1 && badge((en ? `one in every ${stride} lines` : `una de cada ${stride} rectas`))}
                {zL > 1.05 && badge((en ? `zoomed out ×${zL.toFixed(1)}` : `vista alejada ×${zL.toFixed(1)}`))}
              </span>
            )}
          </div>
          <Plot x={lx} y={ly} grid={false} ariaLabel={en ? "Plane with the grid of basis B" : "Plano con la cuadrícula de la base B"}>
            <BasisGrid b1={b1} b2={b2} stride={stride} />
            {showNoise && <Parametric f={(t) => [v[0] + delta * Math.cos(t), v[1] + delta * Math.sin(t)]} color={ROLE.u} width={1.2} fill="color-mix(in srgb, var(--viz-1) 18%, transparent)" closed />}
            {c && p1 && (
              <>
                <Arrow to={p1} color={ROLE.e1} width={2} dashed opacity={0.95} />
                <Arrow from={p1} to={v} color={ROLE.e2} width={2} dashed opacity={0.95} />
              </>
            )}
            <DraggableVector value={b1} onChange={setB1} color={ROLE.e1} snap={0.1} name="b1" />
            <DraggableVector value={b2} onChange={setB2} color={ROLE.e2} snap={0.1} name="b2" />
            <DraggableVector value={v} onChange={setV} color={ROLE.u} label="\vb{v}" labelOffset={[-18, -12]} snap={0.1} name="v" />
            <BasisLabel at={b1} other={b2} tex="\vb{b}_1" />
            <BasisLabel at={b2} other={b1} tex="\vb{b}_2" />
            {p1 && <OffscreenMarker locale={locale} at={p1} color={ROLE.e1} />}
          </Plot>
        </div>
        <div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            {panelTitle((en ? 'Coordinates: $[\\vb{v}]_{\\mathcal{B}} = \\mat{B}^{-1}\\vb{v}$' : 'Coordenadas: $[\\vb{v}]_{\\mathcal{B}} = \\mat{B}^{-1}\\vb{v}$'))}
            {zoom > 1.05 && badge((en ? `zoomed out ×${zoom.toFixed(1)}` : `vista alejada ×${zoom.toFixed(1)}`))}
          </div>
          <Plot x={cx} y={cy} grid={false} ariaLabel={en ? "Coordinate space" : "Espacio de coordenadas"}>
            <CoordGrid />
            <Arrow to={[1, 0]} color={ROLE.e1} width={2.25} label={zoom < 2.2 ? '\\vb{e}_1' : undefined} labelOffset={[6, -13]} />
            <Arrow to={[0, 1]} color={ROLE.e2} width={2.25} label={zoom < 2.2 ? '\\vb{e}_2' : undefined} labelOffset={[13, 4]} />
            {c && Binv && (
              <>
                {showNoise && <Parametric f={(t) => matVec2(Binv, [v[0] + delta * Math.cos(t), v[1] + delta * Math.sin(t)])} color={ROLE.u} width={1.2} fill="color-mix(in srgb, var(--viz-1) 18%, transparent)" closed samples={160} />}
                <Arrow to={[c[0], 0]} color={ROLE.e1} width={2} dashed opacity={0.95} />
                <Arrow from={[c[0], 0]} to={c} color={ROLE.e2} width={2} dashed opacity={0.95} />
                <PointMark at={c} color={ROLE.u} r={6} label="[\vb{v}]_{\mathcal{B}}" labelOffset={[30, -14]} />
                <OffscreenMarker locale={locale} at={c} color={ROLE.u} />
              </>
            )}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: 'var(--s-3)' }}>
        {!c ? (
          <Callout tone="warn">
            <RichText text={en ? "$\\vb{b}_1$ and $\\vb{b}_2$ are dependent: they do not form a basis. A $\\vb{v}$ outside their line has no coordinates, and one on it has infinitely many." : "$\\vb{b}_1$ y $\\vb{b}_2$ son dependientes: no forman base. Un $\\vb{v}$ fuera de su recta no tiene coordenadas, y uno sobre ella tiene infinitas."} />
          </Callout>
        ) : amp > 4 ? (
          <Callout tone="warn">
            <RichText text={(en ? `Nearly degenerate basis: an error of size $\\delta$ in $\\vb{v}$ can move coordinates by up to $\\delta/\\sigma_{\\min} = ${fmt(amp * delta, 2)}$.` : `Base casi degenerada: un error de tamaño $\\delta$ en $\\vb{v}$ puede mover las coordenadas hasta $\\delta/\\sigma_{\\min} = ${fmt(amp * delta, 2)}$.`)} />
          </Callout>
        ) : (
          <Callout tone="info">
            <RichText text={(en ? `$\\mat{B}^{-1}$ maps the basis grid to the standard grid and the disk of radius $\\delta$ to an ellipse with semiaxes $\\delta/\\sigma_1 = ${fmt(delta / s[0], 2)}$ and $\\delta/\\sigma_2 = ${fmt(delta / s[1], 2)}$.` : `$\\mat{B}^{-1}$ lleva la cuadrícula de la base a la canónica y el disco de radio $\\delta$ a una elipse de semiejes $\\delta/\\sigma_1 = ${fmt(delta / s[0], 2)}$ y $\\delta/\\sigma_2 = ${fmt(delta / s[1], 2)}$.`)} />
          </Callout>
        )}
      </div>
    </Widget>
  );
}
