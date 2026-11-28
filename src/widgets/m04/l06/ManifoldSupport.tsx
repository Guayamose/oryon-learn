import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Widget, Slider, Segmented, Button, Readout, Legend, Callout, RichText, rng, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Curve3D } from '@/widgets/kit/Scene3D';
import { useNarrow, fx } from './lib';

/**
 * Interactivo 3 de m04-l06: distribuciones soportadas en variedades.
 * Un generador lleva un ruido de dimensión k (1 o 2) a una curva (un nudo trébol) o a una superficie ondulada de R³.
 * Q es una copia de P movida con un movimiento rígido (desplazamiento y giro). Las dos leyes viven en conjuntos de
 * volumen cero: ninguna tiene densidad de Lebesgue en R³, y como los soportes son disjuntos o se cortan en un conjunto
 * nulo para las dos, P y Q son mutuamente singulares y no hay cociente dP/dQ. Con ruido σ > 0 aparecen densidades.
 */

const NS = 280; // muestras por ley
const KNOT_N = 440;
const SURF_G = 22;
const P_COL = 'var(--viz-1)';
const Q_COL = 'var(--viz-8)';

type Dim = '1' | '2';

const knot = (t: number): Vec3 => [0.88 * (Math.sin(t) + 2 * Math.sin(2 * t)), 0.88 * (Math.cos(t) - 2 * Math.cos(2 * t)), -1.5 * Math.sin(3 * t)];
const sheet = (x: number, y: number): Vec3 => [x, y, 0.55 * Math.sin(1.3 * x) * Math.cos(1.3 * y)];
const SURF_H = 2.4;

const move = (p: Vec3, alpha: number, dx: number, dz: number): Vec3 => {
  const c = Math.cos(alpha);
  const s = Math.sin(alpha);
  return [c * p[0] - s * p[1] + dx, s * p[0] + c * p[1], p[2] + dz];
};

/** Nube de puntos de tamaño fijo en píxeles, con textura circular. */
function PointCloud({ points, color, size = 4.5, opacity = 0.9 }: { points: Vec3[]; color: string; size?: number; opacity?: number }) {
  const tex = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d')!;
    g.beginPath();
    g.arc(32, 32, 28, 0, 2 * Math.PI);
    g.fillStyle = '#ffffff';
    g.fill();
    const t = new THREE.CanvasTexture(cv);
    t.needsUpdate = true;
    return t;
  }, []);
  const geom = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => {
    const arr = new Float32Array(points.length * 3);
    points.forEach((p, i) => arr.set(p, i * 3));
    geom.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    geom.computeBoundingSphere();
  }, [geom, points]);
  useEffect(() => () => geom.dispose(), [geom]);
  return (
    <points geometry={geom}>
      <pointsMaterial color={color} size={size} sizeAttenuation={false} transparent opacity={opacity} depthWrite={false} map={tex ?? undefined} alphaTest={0.4} />
    </points>
  );
}

/** Distancia mínima entre dos nubes, y distancia dirigida de Hausdorff de B a A (qué tan cubierto está B por A). */
function distances(A: Vec3[], B: Vec3[]): { dmin: number; hausBA: number } {
  let dmin = Infinity;
  let haus = 0;
  for (const b of B) {
    let m = Infinity;
    for (const a of A) {
      const dx = a[0] - b[0];
      const dy = a[1] - b[1];
      const dz = a[2] - b[2];
      const d = dx * dx + dy * dy + dz * dz;
      if (d < m) m = d;
    }
    if (m < dmin) dmin = m;
    if (m > haus) haus = m;
  }
  return { dmin: Math.sqrt(dmin), hausBA: Math.sqrt(haus) };
}

export default function ManifoldSupport({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [dim, setDim] = useState<Dim>('1');
  const [dx, setDx] = useState(1.6);
  const [dz, setDz] = useState(1.0);
  const [alpha, setAlpha] = useState(25);
  const [sigma, setSigma] = useState(0);
  const [seed, setSeed] = useState(3);
  const narrow = useNarrow();
  const tok = useThemeTokens();
  const cP = tok.viz[0];
  const cQ = tok.viz[7];

  const k = dim === '1' ? 1 : 2;
  const al = (alpha * Math.PI) / 180;

  // soportes de P y Q (malla fina para dibujar y para medir distancias)
  const geo = useMemo(() => {
    let P: Vec3[] = [];
    let lines: Vec3[][] = [];
    if (k === 1) {
      P = Array.from({ length: KNOT_N }, (_, i) => knot((2 * Math.PI * i) / KNOT_N));
      lines = [[...P, P[0]]];
    } else {
      const g = (i: number) => -SURF_H + (2 * SURF_H * i) / (SURF_G - 1);
      for (let i = 0; i < SURF_G; i++) for (let j = 0; j < SURF_G; j++) P.push(sheet(g(i), g(j)));
      const nLines = 11;
      for (let a = 0; a < nLines; a++) {
        const c = -SURF_H + (2 * SURF_H * a) / (nLines - 1);
        lines.push(Array.from({ length: 41 }, (_, i) => sheet(-SURF_H + (2 * SURF_H * i) / 40, c)));
        lines.push(Array.from({ length: 41 }, (_, i) => sheet(c, -SURF_H + (2 * SURF_H * i) / 40)));
      }
    }
    return { P, lines };
  }, [k]);

  const Q = useMemo(() => geo.P.map((p) => move(p, al, dx, dz)), [geo, al, dx, dz]);
  const qLines = useMemo(() => geo.lines.map((l) => l.map((p) => move(p, al, dx, dz))), [geo, al, dx, dz]);
  const { dmin, hausBA } = useMemo(() => distances(geo.P, Q), [geo, Q]);

  // las dos superficies son gráficas z = f(x, y) (un giro alrededor de z y una traslación lo conservan): se cortan
  // a lo largo de una curva exactamente cuando la diferencia de alturas cambia de signo en el dominio común
  const surfacesCut = useMemo(() => {
    if (k !== 2) return false;
    let lo = Infinity;
    let hi = -Infinity;
    for (const q of Q) {
      if (Math.abs(q[0]) > SURF_H || Math.abs(q[1]) > SURF_H) continue;
      const d = q[2] - sheet(q[0], q[1])[2];
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
    return lo < 0 && hi > 0;
  }, [k, Q]);

  const spacing = k === 1 ? 0.07 : 0.3;
  const same = hausBA < spacing * 1.2;
  const touch = !same && (k === 1 ? dmin < spacing : surfacesCut);
  // con superficies que se cortan la distancia es 0; si no, la malla da una aproximación por exceso
  const dShown = k === 2 && surfacesCut ? 0 : dmin;

  // muestras de cada ley (más ruido gaussiano de tamaño σ)
  const clouds = useMemo(() => {
    const r = rng(seed * 97 + k);
    const draw = (): Vec3 => (k === 1 ? knot(2 * Math.PI * r.uniform()) : sheet(-SURF_H + 2 * SURF_H * r.uniform(), -SURF_H + 2 * SURF_H * r.uniform()));
    const P0: Vec3[] = Array.from({ length: NS }, draw);
    const Q0: Vec3[] = Array.from({ length: NS }, draw);
    const noise: Vec3[] = Array.from({ length: 2 * NS }, () => [r.normal(), r.normal(), r.normal()]);
    return { P0, Q0, noise };
  }, [seed, k]);
  const Ps = useMemo(() => clouds.P0.map((p, i): Vec3 => [p[0] + sigma * clouds.noise[i][0], p[1] + sigma * clouds.noise[i][1], p[2] + sigma * clouds.noise[i][2]]), [clouds, sigma]);
  const Qs = useMemo(
    () =>
      clouds.Q0.map((p, i): Vec3 => {
        const m = move(p, al, dx, dz);
        const n = clouds.noise[NS + i];
        return [m[0] + sigma * n[0], m[1] + sigma * n[1], m[2] + sigma * n[2]];
      }),
    [clouds, al, dx, dz, sigma],
  );

  // cada dimensión arranca con un movimiento que enseña algo distinto: curvas disjuntas, superficies que se cortan
  const pickDim = (d: Dim) => {
    setDim(d);
    setDx(d === '1' ? 1.6 : 0.6);
    setDz(d === '1' ? 1.0 : 0.3);
    setAlpha(25);
  };

  const reset = () => {
    setDim('1');
    setDx(1.6);
    setDz(1.0);
    setAlpha(25);
    setSigma(0);
    setSeed(3);
  };

  const relation = same ? 'Q = P' : touch ? (k === 2 ? (en ? "intersect along a curve" : 'se cortan en una curva') : (en ? "almost touch" : 'casi se tocan')) : (en ? 'disjoint supports' : 'soportes disjuntos');
  const ratio = same ? 'dP/dQ = 1' : sigma > 0 ? (en ? "exists and is finite (with noise)" : 'existe y es finito (con ruido)') : (en ? "does not exist (P ⊥ Q)" : 'no existe (P ⊥ Q)');
  const kl = same ? '0' : sigma > 0 ? (en ? 'finite (≤ W₂² / 2σ²)' : 'finita (≤ W₂² / 2σ²)') : '∞';

  const verdict = same ? (
    <Callout tone="info">
      <RichText text={en ? "$Q$ coincides with $P$ (no movement, or a rotation of $\\pm 120^\\circ$ mapping the trefoil knot to itself): they are the same law and the ratio is $1$. Any other movement, however small, makes them mutually singular." : "$Q$ coincide con $P$ (sin movimiento, o con un giro de $\\pm 120^\\circ$, que lleva el nudo trébol a sí mismo): son la misma ley y el cociente vale $1$. Cualquier otro movimiento, por pequeño que sea, las vuelve mutuamente singulares."} />
    </Callout>
  ) : sigma > 0 ? (
    <Callout tone="good">
      <RichText text={(en ? `With noise $\\sigma = ${fx(sigma, 2)}$ the two laws are $P * \\Normal(\\vb{0}, \\sigma^2\\mat{I})$ and $Q * \\Normal(\\vb{0}, \\sigma^2\\mat{I})$: they have strictly positive density throughout $\\R^3$ and a well-defined likelihood ratio. ${touch ? (k === 2 ? 'Since the supports intersect, the clouds overlap at least along that curve.' : 'The supports almost touch, so the clouds overlap when $\\sigma$ is comparable to that distance.') : dmin / sigma > 2 ? `But the clouds barely touch: the distance between supports is ${fx(dmin, 2)}, ${fx(dmin / sigma, 1)} times $\\sigma$, and the ratio takes enormous values.` : `The clouds overlap: the distance between supports (${fx(dmin, 2)}) is only ${fx(dmin / sigma, 1)} times $\\sigma$, and the ratio is moderate.`}` : `Con ruido $\\sigma = ${fx(sigma, 2)}$ las dos leyes son $P * \\Normal(\\vb{0}, \\sigma^2\\mat{I})$ y $Q * \\Normal(\\vb{0}, \\sigma^2\\mat{I})$: tienen densidad estrictamente positiva en todo $\\R^3$ y un cociente de verosimilitud bien definido. ${touch ? (k === 2 ? 'Como los soportes se cortan, las nubes se solapan al menos a lo largo de esa curva.' : 'Los soportes casi se tocan, así que las nubes se solapan en cuanto $\\sigma$ es comparable a esa distancia.') : dmin / sigma > 2 ? `Pero las nubes apenas se tocan: la distancia entre soportes es ${fx(dmin, 2)}, ${fx(dmin / sigma, 1)} veces $\\sigma$, y el cociente toma valores gigantescos.` : `Las nubes se solapan: la distancia entre soportes (${fx(dmin, 2)}) es solo ${fx(dmin / sigma, 1)} veces $\\sigma$, y el cociente es moderado.`}`)} />
    </Callout>
  ) : (
    <Callout tone="warn">
      <RichText
        text={
          k === 1
            ? (en ? `$P$ and $Q$ live on curves in $\\R^3$: zero volume, no Lebesgue density. The curves ${touch ? 'almost touch, but two general curves' : 'do not intersect, and two curves'} in $\\R^3$ share no mass: $P \\perp Q$, the ratio does not exist and $\\mathrm{KL}(P \\,\\|\\, Q) = \\infty$ however small the movement.` : `$P$ y $Q$ viven en curvas de $\\R^3$: volumen $0$, sin densidad de Lebesgue. Las curvas ${touch ? 'casi se tocan, pero dos curvas generales' : 'no se cortan, y dos curvas'} de $\\R^3$ no comparten masa: $P \\perp Q$, el cociente no existe y $\\mathrm{KL}(P \\,\\|\\, Q) = \\infty$ por pequeño que sea el movimiento.`)
            : (en ? `$P$ and $Q$ live on surfaces in $\\R^3$: zero volume, no density. ${touch ? 'The surfaces intersect along a curve of area $0$ for both' : 'The supports are disjoint'}: $P \\perp Q$, the ratio does not exist and $\\mathrm{KL}(P \\,\\|\\, Q) = \\infty$.` : `$P$ y $Q$ viven en superficies de $\\R^3$: volumen $0$, sin densidad. ${touch ? 'Las superficies se cortan a lo largo de una curva, que tiene área $0$ para las dos' : 'Los soportes son disjuntos'}: $P \\perp Q$, el cociente no existe y $\\mathrm{KL}(P \\,\\|\\, Q) = \\infty$.`)
        }
      />
    </Callout>
  );

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={reset}
      expandable
      hint={en ? "Drag to rotate the scene. Move and rotate $Q$ and observe the distance between supports. Increase $\\sigma$ to see noise create densities and overlap the clouds." : "Gira la escena arrastrando. Mueve y gira $Q$ y observa la distancia entre soportes. Sube $\\sigma$ para ver el ruido que crea densidades y solapa las nubes."}
      controls={
        <>
          <Segmented<Dim> label={en ? "Noise dimension $k$" : "Dimensión del ruido $k$"} value={dim} onChange={pickDim} options={[{ value: '1', label: en ? '1: curve' : '1: curva' }, { value: '2', label: en ? '2: surface' : '2: superficie' }]} />
          <Slider label={en ? "Lateral displacement of $Q$" : "Desplazamiento lateral de $Q$"} value={dx} min={-3} max={3} step={0.05} onChange={setDx} color={Q_COL} />
          <Slider label={en ? "Vertical displacement of $Q$" : "Desplazamiento vertical de $Q$"} value={dz} min={-3} max={3} step={0.05} onChange={setDz} color={Q_COL} />
          <Slider label={en ? "Rotation of $Q$ around $z$" : "Giro de $Q$ alrededor de $z$"} value={alpha} min={-180} max={180} step={1} onChange={setAlpha} color={Q_COL} format={(v) => `${v}°`} />
          <Slider label={en ? "Noise $\\sigma$" : "Ruido $\\sigma$"} value={sigma} min={0} max={1} step={0.01} onChange={setSigma} />
          <Button onClick={() => setSeed((v) => v + 1)}>{en ? "New samples" : "Nuevas muestras"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Support / ambient dimension" : "Dimensión del soporte / del ambiente"} value={`${k} / 3`} />
          <Readout label={en ? "Support volume in $\\R^3$" : "Volumen del soporte en $\\R^3$"} value={en ? "0  (no Lebesgue density)" : "0  (sin densidad de Lebesgue)"} />
          <Readout label={en ? "Minimum distance between supports" : "Distancia mínima entre soportes"} value={dShown === 0 ? '0' : `≈ ${fx(dShown, 2)}`} emphasis />
          <Readout label={en ? "Relationship between supports" : "Relación de los soportes"} value={relation} />
          <Readout label={en ? "Ratio $\\dd P / \\dd Q$" : "Cociente $\\dd P / \\dd Q$"} value={ratio} tex={false} />
          <Readout label="$\mathrm{KL}(P \,\|\, Q)$" value={kl} />
        </>
      }
    >
      <Scene3D height={narrow ? 340 : 430} camera={narrow ? [6.6, -8.4, 5.4] : [5.4, -7, 4.8]} extent={4} ariaLabel={en ? "Two distributions supported on curves or surfaces in R3" : "Dos distribuciones soportadas en curvas o superficies de R3"}>
        {geo.lines.map((l, i) => (
          <Curve3D key={`p${i}`} points={l} color={cP} width={k === 1 ? 2.5 : 1} />
        ))}
        {qLines.map((l, i) => (
          <Curve3D key={`q${i}`} points={l} color={cQ} width={k === 1 ? 2.5 : 1} />
        ))}
        <PointCloud points={Ps} color={cP} size={sigma > 0 ? 5 : 4.5} opacity={sigma > 0 ? 0.75 : 0.95} />
        <PointCloud points={Qs} color={cQ} size={sigma > 0 ? 5 : 4.5} opacity={sigma > 0 ? 0.75 : 0.95} />
      </Scene3D>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "law $P$ and its support" : 'ley $P$ y su soporte'), color: P_COL, kind: 'dot' },
            { label: (en ? "law $Q$ and its support" : 'ley $Q$ y su soporte'), color: Q_COL, kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.4rem' }}>{verdict}</div>
    </Widget>
  );
}
