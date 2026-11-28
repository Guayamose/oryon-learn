import { useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { Widget, Slider, Segmented, Readout, Callout, Legend, RichText, ControlGroup, LiveTex, useThemeTokens, num, useNarrow, type Vec3 } from '@/widgets/kit';
import { Scene3D, Label3D } from '@/widgets/kit/Scene3D';

/*
  Interactivo 4 de m06-l02: el cono semidefinido en 3D.
  Pregunta: ¿qué forma tiene el conjunto de matrices simétricas 2×2 semidefinidas positivas, y qué es su frontera?
  La matriz [[x, y], [y, z]] es un punto de R³. En las coordenadas isométricas p = (x - z)/√2, q = √2 y, r = (x + z)/√2
  (la norma de Frobenius es la euclídea) la condición xz - y² >= 0 se convierte en r >= √(p² + q²): un cono circular
  de 45°, el cono de segundo orden. Un punto fuera se proyecta sobre el cono truncando su autovalor negativo.
*/

const SQ2 = Math.SQRT2;
const R = 3; // altura del tramo de cono que se dibuja

/** Autovalores de [[x, y], [y, z]] (λ1 >= λ2). */
function eig(x: number, y: number, z: number) {
  const a = (x + z) / 2;
  const s = Math.hypot((x - z) / 2, y);
  return { l1: a + s, l2: a - s };
}
/** Proyección sobre S²₊ truncando el autovalor negativo. */
function projPsd(x: number, y: number, z: number): [number, number, number] {
  const { l1, l2 } = eig(x, y, z);
  if (l2 >= 0) return [x, y, z];
  if (l1 <= 0) return [0, 0, 0];
  const b = (x - z) / 2;
  const s = Math.hypot(b, y);
  const a2 = l1 / 2;
  const b2 = s < 1e-12 ? 0 : (l1 / 2) * (b / s);
  const y2 = s < 1e-12 ? 0 : (l1 / 2) * (y / s);
  return [a2 + b2, y2, a2 - b2];
}
const toScene = (x: number, y: number, z: number): Vec3 => [(x - z) / SQ2, SQ2 * y, (x + z) / SQ2];

type Preset = 'pd' | 'psd' | 'indef' | 'nd';
const PRESETS: Record<Preset, [number, number, number]> = {
  pd: [1.4, 0.5, 1.0],
  psd: [1, 1, 1],
  indef: [0.6, 1.2, 0.5],
  nd: [-1, 0.3, -1.2],
};

function WheelZoomWithModifier() {
  const controls = useThree((s) => s.controls) as unknown as { enableZoom: boolean } | null;
  useEffect(() => {
    if (!controls) return;
    controls.enableZoom = false;
    const onWheel = (e: WheelEvent) => {
      controls.enableZoom = e.ctrlKey || e.metaKey;
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') controls.enableZoom = true;
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    window.addEventListener('pointerdown', onPointer, { capture: true, passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('pointerdown', onPointer, { capture: true });
    };
  }, [controls]);
  return null;
}

function ConeMesh({ color }: { color: string }) {
  const rim = useMemo(() => Array.from({ length: 97 }, (_, i): Vec3 => [R * Math.cos((2 * Math.PI * i) / 96), R * Math.sin((2 * Math.PI * i) / 96), R]), []);
  const gens = useMemo(() => Array.from({ length: 16 }, (_, i): [Vec3, Vec3] => [[0, 0, 0], [R * Math.cos((2 * Math.PI * i) / 16), R * Math.sin((2 * Math.PI * i) / 16), R]]), []);
  return (
    <group>
      <group position={[0, 0, R / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[R, 0, R, 72, 1, true]} />
          <meshStandardMaterial color={color} transparent opacity={0.2} side={2} depthWrite={false} roughness={0.8} />
        </mesh>
      </group>
      <Line points={rim} color={color} lineWidth={1.5} transparent opacity={0.8} />
      {gens.map((g, i) => (
        <Line key={i} points={g} color={color} lineWidth={1} transparent opacity={0.28} />
      ))}
    </group>
  );
}

/** Regla de autovalores: dónde están λ1 y λ2 respecto a 0. */
function EigRuler({ l1, l2, en }: { l1: number; l2: number; en: boolean }) {
  const W = 300;
  const lim = 4;
  const X = (v: number) => Math.round(((Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim)) * (W - 24) * 100) / 100 + 12;
  return (
    <svg viewBox={`0 0 ${W} 54`} width="100%" role="img" aria-label={en ? 'Matrix eigenvalues on the real line' : 'Autovalores de la matriz sobre la recta real'} style={{ display: 'block' }}>
      <rect x={12} y={20} width={X(0) - 12} height={14} fill="var(--viz-8)" opacity={0.14} />
      <rect x={X(0)} y={20} width={W - 12 - X(0)} height={14} fill="var(--viz-3)" opacity={0.14} />
      <line x1={12} x2={W - 12} y1={27} y2={27} stroke="var(--viz-axis)" strokeWidth={1.25} />
      <line x1={X(0)} x2={X(0)} y1={14} y2={40} stroke="var(--ink)" strokeWidth={1.5} />
      <text x={X(0)} y={52} textAnchor="middle" style={{ fill: 'var(--ink-2)', fontSize: 11, fontFamily: 'var(--font-sans)' }}>0</text>
      {[l2, l1].map((l, i) => {
        // si los dos autovalores están cerca, las etiquetas se abren hacia fuera para no pisarse
        const close = X(l1) - X(l2) < 44;
        const anchor = !close ? 'middle' : i === 0 ? 'end' : 'start';
        const dx = !close ? 0 : i === 0 ? 3 : -3;
        return (
          <g key={i}>
            <circle cx={X(l)} cy={27} r={7} fill={l >= -1e-9 ? 'var(--viz-6)' : 'var(--viz-8)'} stroke="var(--viz-surface)" strokeWidth={2} />
            <text x={X(l) + dx} y={11} textAnchor={anchor} style={{ fill: 'var(--ink-2)', fontSize: 12, fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
              λ
              <tspan dy={3} style={{ fontSize: 9 }}>
                {i === 0 ? (en ? 'min' : 'mín') : (en ? 'max' : 'máx')}
              </tspan>
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function PsdCone3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [m, setM] = useState<[number, number, number]>(PRESETS.pd);
  const [t, setT] = useState(0);
  const [preset, setPreset] = useState<Preset | ''>('pd');
  const narrow = useNarrow();
  const tok = useThemeTokens();

  const [x0, y0, z0] = m;
  const x = x0 + t;
  const z = z0 + t;
  const y = y0;
  const { l1, l2 } = eig(x, y, z);
  const det = x * z - y * y;
  const tr = x + z;
  const inside = l2 > 1e-6;
  const onBoundary = Math.abs(l2) <= 1e-6 && l1 > -1e-6;
  const status = inside ? 'interior' : onBoundary ? 'frontera' : 'fuera';
  const [px, py, pz] = projPsd(x, y, z);
  // norma de Frobenius de X - Π(X): sqrt(dx² + 2 dy² + dz²)
  const distF = Math.sqrt((x - px) ** 2 + 2 * (y - py) ** 2 + (z - pz) ** 2);
  const P = toScene(x, y, z);
  const Q = toScene(px, py, pz);
  // verde (viz-6) dentro, ámbar (viz-4) en la frontera, rojo (viz-8) fuera, como dice la leyenda
  const color = inside ? tok.viz[5] : onBoundary ? tok.viz[3] : tok.viz[7];
  const rank = inside ? 2 : l1 > 1e-6 ? 1 : 0;

  const setEntry = (i: 0 | 1 | 2, v: number) => {
    setPreset('');
    setM((prev) => prev.map((e, j) => (j === i ? v : e)) as [number, number, number]);
  };
  const choose = (p: Preset) => {
    setPreset(p);
    setM(PRESETS[p]);
    setT(0);
  };

  const msg = (() => {
    if (en) {
      if (inside) return { tone: 'good' as const, text: `$\\lambda_{\\min} = ${num(l2, 2)} > 0$: **positive definite**, inside the cone (its interior), with $\\det > 0$.` };
      if (onBoundary) return { tone: 'info' as const, text: `$\\lambda_{\\min} = 0$ and $\\det = 0$: on the cone's **boundary**. The matrix is singular, with rank ${rank}, and the cone has a supporting plane there.` };
      return { tone: 'warn' as const, text: `$\\lambda_{\\min} = ${num(l2, 2)} < 0$: **outside** the cone. The nearest projection truncates this eigenvalue to $0$; the Frobenius distance is $\\lvert\\lambda_{\\min}\\rvert$ if the other is positive.` };
    }
    if (inside) return { tone: 'good' as const, text: `$\\lambda_{\\min} = ${num(l2, 2)} > 0$: **definida positiva**, dentro del cono (su interior), con $\\det > 0$.` };
    if (onBoundary) return { tone: 'info' as const, text: `$\\lambda_{\\min} = 0$ y $\\det = 0$: en la **frontera** del cono. La matriz es singular, de rango ${rank}, y ahí el cono tiene un plano de apoyo.` };
    return { tone: 'warn' as const, text: `$\\lambda_{\\min} = ${num(l2, 2)} < 0$: **fuera** del cono. La proyección más cercana trunca ese autovalor a $0$; la distancia de Frobenius es $\\lvert\\lambda_{\\min}\\rvert$ si el otro es positivo.` };
  })();

  return (
    <Widget
      onReset={() => choose('pd')}
      hint={en ? String.raw`Drag to rotate the scene; Ctrl and wheel to zoom. Adjust matrix entries or shift the whole diagonal with $t$ and observe when $\lambda_{\min}$ changes sign.` : String.raw`Gira la escena arrastrando; Ctrl y rueda para acercar. Mueve las entradas de la matriz o desplaza toda la diagonal con $t$ y mira cuándo $\lambda_{\min}$ cambia de signo.`}
      controls={
        <>
          <Segmented<Preset>
            label={en ? 'Examples' : 'Ejemplos'}
            value={(preset || 'pd') as Preset}
            options={[
              { value: 'pd', label: en ? 'Positive def.' : 'Def. positiva' },
              { value: 'psd', label: en ? 'Rank 1' : 'Rango 1' },
              { value: 'indef', label: en ? 'Indefinite' : 'Indefinida' },
              { value: 'nd', label: en ? 'Negative def.' : 'Def. negativa' },
            ]}
            onChange={choose}
          />
          {/* el título de ControlGroup va en mayúsculas: sin fórmulas (x, y, z se leerían X, Y, Z) */}
          <ControlGroup title={en ? 'Matrix entries' : 'Entradas de la matriz'}>
            <Slider label="$x$" value={x0} min={-2} max={2} step={0.05} onChange={(v) => setEntry(0, v)} />
            <Slider label="$y$" value={y0} min={-2} max={2} step={0.05} onChange={(v) => setEntry(1, v)} />
            <Slider label="$z$" value={z0} min={-2} max={2} step={0.05} onChange={(v) => setEntry(2, v)} />
            <Slider label={en ? String.raw`Shift $t$ ($\mat{X} + t\mat{I}$)` : String.raw`Desplazamiento $t$ ($\mat{X} + t\mat{I}$)`} value={t} min={-2} max={2} step={0.05} onChange={setT} color="var(--viz-5)" />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\mat{X} = \\begin{bmatrix} ${num(x, 2).replace('−', '-')} & ${num(y, 2).replace('−', '-')} \\\\ ${num(y, 2).replace('−', '-')} & ${num(z, 2).replace('−', '-')} \\end{bmatrix}`} />
          <EigRuler l1={l1} l2={l2} en={en} />
          <Readout label="$\lambda_{\max}$" value={num(l1, 3)} />
          <Readout label="$\lambda_{\min}$" value={num(l2, 3)} emphasis />
          <Readout label="$\det\mat{X} = xz - y^2$" value={num(det, 3)} />
          <Readout label="$\tr\mat{X}$" value={num(tr, 3)} />
          <Readout label={en ? 'Position' : 'Posición'} value={en ? (inside ? 'interior' : onBoundary ? 'boundary' : 'outside') : status} emphasis={inside} />
          {!inside && <Readout label={en ? 'Frobenius distance to the cone' : 'Distancia de Frobenius al cono'} value={num(distF, 3)} />}
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </>
      }
    >
      <Scene3D key={narrow ? 'estrecha' : 'ancha'} height={narrow ? 380 : 450} extent={3} camera={narrow ? [8.5, -10.5, 6.5] : [7, -9, 5.5]} axisLabels={false} ariaLabel={en ? 'Cone of positive semidefinite symmetric 2×2 matrices in R3 and a moving point' : 'El cono de las matrices simétricas 2×2 semidefinidas positivas en R3 y un punto que se mueve'}>
        <WheelZoomWithModifier />
        <ConeMesh color={tok.viz[0]} />
        <Label3D at={[3.6, 0, 0]} tex="p" color={tok.ink2} />
        <Label3D at={[0, 3.6, 0]} tex="q" color={tok.ink2} />
        <Label3D at={[0, 0, 3.6]} tex="r" color={tok.ink2} />
        {/* la matriz X, su proyección y el segmento que las une */}
        <mesh position={P}>
          <sphereGeometry args={[0.15, 24, 24]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>
        {!inside && !onBoundary && (
          <>
            <mesh position={Q}>
              <sphereGeometry args={[0.1, 20, 20]} />
              <meshStandardMaterial color={tok.viz[4]} roughness={0.4} />
            </mesh>
            <Line points={[P, Q]} color={tok.viz[4]} lineWidth={2.5} />
          </>
        )}
      </Scene3D>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? 'cone $\\mathbb{S}^2_+$: $r \\ge \\sqrt{p^2 + q^2}$' : 'cono $\\mathbb{S}^2_+$: $r \\ge \\sqrt{p^2 + q^2}$', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? '$\\mat{X}$ (green inside, amber on boundary, red outside)' : '$\\mat{X}$ (verde dentro, ámbar en la frontera, rojo fuera)', color: 'var(--viz-6)', kind: 'dot' },
            { label: en ? 'projection $\\Pi(\\mat{X})$ onto the cone' : 'proyección $\\Pi(\\mat{X})$ sobre el cono', color: 'var(--viz-5)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
