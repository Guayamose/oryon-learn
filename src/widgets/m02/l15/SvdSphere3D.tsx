import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import {
  Widget,
  Plot,
  Arrow,
  Curve,
  Label,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  LiveTex,
  Callout,
  RichText,
  Legend,
  useThemeTokens,
  rng,
  type Vec2,
  type Vec3,
  type LegendItem,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, Curve3D, Label3D } from '@/widgets/kit/Scene3D';
import { randomRotation3, mat3Vec, scale3, col3, rot, tx, nf, useMounted, useElementWidth, type Mat } from './lib';

/*
  Esfera, elipsoide y aplastamiento.
  Pregunta: ¿qué hace una matriz 3x3 (o 3x2) con la esfera (o la circunferencia) unidad, y qué ocurre cuando un valor singular se anula?
  A = U diag(σ) Vᵀ con U, V rotaciones fijadas por una semilla y σ₁ ≥ σ₂ ≥ σ₃ ≥ 0 controlados por el lector. La imagen de la esfera es un
  elipsoide de semiejes σᵢuᵢ; al llevar σ₃ a cero se aplana en una elipse dentro de col(A) y aparecen el núcleo (recta de v₃) y el núcleo
  izquierdo (recta de u₃). En el modo 3x2 el dominio es R² (se dibuja aparte) y la imagen es siempre plana: u₃ no es imagen de nada.
*/

type Shape = '3x3' | '3x2';
const ZERO = 0.005;
const PAIR_IDX = [0, 4, 5]; // azul, magenta, verde
const PAIR_CSS = ['var(--viz-1)', 'var(--viz-5)', 'var(--viz-6)'];
const NULL_CSS = 'var(--viz-8)';

/** Rueda sin zoom salvo con Ctrl o Cmd (para no secuestrar el desplazamiento de la página). */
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

/** Superficie imagen: esfera (3x3) o disco (3x2) transformados por A (con σ mínimo para que la malla no degenere). */
function ImageMesh({ A, shape, color }: { A: Mat; shape: Shape; color: string }) {
  const geom = useMemo(() => {
    const g = shape === '3x3' ? new THREE.SphereGeometry(1, 48, 32) : new THREE.CircleGeometry(1, 72);
    const m = new THREE.Matrix4();
    m.set(A[0][0], A[0][1], A[0][2], 0, A[1][0], A[1][1], A[1][2], 0, A[2][0], A[2][1], A[2][2], 0, 0, 0, 0, 1);
    g.applyMatrix4(m);
    g.computeVertexNormals();
    return g;
  }, [A, shape]);
  return (
    <mesh geometry={geom}>
      <meshStandardMaterial color={color} transparent opacity={0.24} side={THREE.DoubleSide} depthWrite={false} roughness={0.7} />
    </mesh>
  );
}

const CIRCLE_PTS = 73;
const unitCircle3 = (a: Vec3, b: Vec3): Vec3[] =>
  Array.from({ length: CIRCLE_PTS }, (_, i) => {
    const t = (2 * Math.PI * i) / (CIRCLE_PTS - 1);
    return [a[0] * Math.cos(t) + b[0] * Math.sin(t), a[1] * Math.cos(t) + b[1] * Math.sin(t), a[2] * Math.cos(t) + b[2] * Math.sin(t)];
  });

/** Meridianos y paralelos de la esfera unidad (o círculos y radios del disco unidad del plano). */
function gridLines(shape: Shape): Vec3[][] {
  const out: Vec3[][] = [];
  if (shape === '3x3') {
    for (let k = 0; k < 6; k++) {
      const p = (k * Math.PI) / 6;
      out.push(unitCircle3([Math.cos(p), Math.sin(p), 0], [0, 0, 1]));
    }
    for (const z of [-0.75, -0.4, 0, 0.4, 0.75]) {
      const r = Math.sqrt(1 - z * z);
      out.push(Array.from({ length: CIRCLE_PTS }, (_, i) => {
        const t = (2 * Math.PI * i) / (CIRCLE_PTS - 1);
        return [r * Math.cos(t), r * Math.sin(t), z] as Vec3;
      }));
    }
  } else {
    for (const r of [1 / 3, 2 / 3, 1]) out.push(unitCircle3([r, 0, 0], [0, r, 0]));
    for (let k = 0; k < 6; k++) {
      const p = (k * Math.PI) / 6;
      out.push([[-Math.cos(p), -Math.sin(p), 0], [Math.cos(p), Math.sin(p), 0]]);
    }
  }
  return out;
}

const fmtS = (x: number) => x.toFixed(2);

/** Base ortonormal positiva (columnas u₁, u₂, u₃) con u₁ ∥ a y u₃ en el plano de a y c; u₂ = u₃ × u₁. */
function frame(a: Vec3, c: Vec3): Mat {
  const n = (v: Vec3): Vec3 => {
    const k = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / k, v[1] / k, v[2] / k];
  };
  const u1 = n(a);
  const d = c[0] * u1[0] + c[1] * u1[1] + c[2] * u1[2];
  const u3 = n([c[0] - d * u1[0], c[1] - d * u1[1], c[2] - d * u1[2]]);
  const u2: Vec3 = [u3[1] * u1[2] - u3[2] * u1[1], u3[2] * u1[0] - u3[0] * u1[2], u3[0] * u1[1] - u3[1] * u1[0]];
  return [0, 1, 2].map((i) => [u1[i], u2[i], u3[i]]);
}

/** Interactivo de m02-l15: la esfera unidad y su elipsoide imagen; un valor singular nulo aplana el elipsoide y revela núcleo e imagen. */
export default function SvdSphere3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const tk = useThemeTokens();
  const [shape, setShape] = useState<Shape>('3x3');
  const [s, setS] = useState<[number, number, number]>([1.8, 1.1, 0.6]);
  const [seed, setSeed] = useState(0);
  const [showSphere, setShowSphere] = useState(true);
  const [showSub, setShowSub] = useState(true);
  const [ref, width] = useElementWidth<HTMLDivElement>(640);
  const narrow = width < 520;

  const { U, V3, V2angle } = useMemo(() => {
    if (seed === 0) {
      // pose inicial elegida para la cámara: σ₁u₁ cruza la pantalla y u₃ es casi vertical, así que al anular σ₃ el elipsoide se aplasta a la vista
      return { U: frame([0.661, 0.697, 0.278], [-0.743, 0.557, 0.371]), V3: frame([-0.2, -0.75, 0.6], [0.9, 0.2, -0.1]), V2angle: 2.1 };
    }
    const r = rng(seed * 7919 + 13);
    const U0 = randomRotation3(() => r.normal());
    const V0 = randomRotation3(() => r.normal());
    return { U: U0, V3: V0, V2angle: r.uniform() * Math.PI };
  }, [seed]);

  const sig: number[] = shape === '3x3' ? s : [s[0], s[1]];
  const rank = sig.filter((x) => x > ZERO).length;
  const n = shape === '3x3' ? 3 : 2;
  const V: Mat = shape === '3x3' ? V3 : rot(V2angle).map((r) => [...r]);
  const vcols: number[][] = Array.from({ length: n }, (_, j) => V.map((r) => r[j]));
  const ucols: Vec3[] = [0, 1, 2].map((j) => col3(U, j));

  // A = Σ σᵢ uᵢ vᵢᵀ (3×n); A_eff con σ mínimo para dibujar la malla
  const build = (floor: number): Mat => {
    const M: Mat = [0, 1, 2].map(() => [0, 0, 0]);
    sig.forEach((si, i) => {
      const ss = Math.max(si, floor);
      for (let r = 0; r < 3; r++) for (let c = 0; c < n; c++) M[r][c] += ss * ucols[i][r] * vcols[i][c];
    });
    return M;
  };
  const A = build(0);
  const Aeff = useMemo(() => build(0.012), [shape, s[0], s[1], s[2], seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const lines = useMemo(() => gridLines(shape), [shape]);
  const imgLines = useMemo(() => lines.map((l) => l.map((p) => mat3Vec(A, p))), [lines, shape, s[0], s[1], s[2], seed]); // eslint-disable-line react-hooks/exhaustive-deps

  const setSigma = (i: number, v: number) => {
    const next: [number, number, number] = [...s];
    next[i] = v;
    if (next[1] > next[0]) next[1] = next[0];
    if (next[2] > next[1]) next[2] = next[1];
    setS(next);
  };

  const nullDim = n - rank;
  const leftNullDim = 3 - rank;
  const det = shape === '3x3' ? s[0] * s[1] * s[2] : null;

  let callout: { tone: 'info' | 'good' | 'warn'; text: string };
  if (rank === 0) callout = { tone: 'warn', text: (en ? 'All singular values are zero: $\\mat{A} = \\mat{0}$.' : 'Todos los valores singulares son nulos: $\\mat{A} = \\mat{0}$.') };
  else if (shape === '3x3' && rank === 3)
    callout = { tone: 'good', text: (en ? `Rank 3: a full ellipsoid. Its volume is $\\sigma_1\\sigma_2\\sigma_3 = ${fmtS(det!)}$ times that of the sphere. Set $\\sigma_3$ to zero.` : `Rango 3: un elipsoide de verdad. Su volumen es $\\sigma_1\\sigma_2\\sigma_3 = ${fmtS(det!)}$ veces el de la esfera. Lleva $\\sigma_3$ a cero.`) };
  else if (shape === '3x3' && rank === 2)
    callout = { tone: 'warn', text: (en ? 'Rank 2: the ellipsoid flattens into an ellipse in the plane $\\col(\\mat{A}) = \\spn\\{\\vb{u}_1, \\vb{u}_2\\}$. The line of $\\vb{v}_3$ is the kernel: everything pointing in that direction maps to $\\vb{0}$.' : 'Rango 2: el elipsoide se aplasta en una elipse dentro del plano $\\col(\\mat{A}) = \\spn\\{\\vb{u}_1, \\vb{u}_2\\}$. La recta de $\\vb{v}_3$ es el núcleo: todo lo que apunta en esa dirección va a $\\vb{0}$.') };
  else if (rank === 1)
    callout = { tone: 'warn', text: (en ? 'Rank 1: everything lands on the line of $\\vb{u}_1$. $\\mat{A} = \\sigma_1\\vb{u}_1\\vb{v}_1\\T$, an outer product.' : 'Rango 1: todo cae sobre la recta de $\\vb{u}_1$. $\\mat{A} = \\sigma_1\\vb{u}_1\\vb{v}_1\\T$, un producto exterior.') };
  else
    callout = { tone: 'info', text: (en ? '$3\\times 2$ matrix: the circle in $\\R^2$ maps to a planar ellipse in $\\R^3$. No matter how you change the $\\sigma_i$, the image never fills $\\R^3$: $\\vb{u}_3$ spans the left nullspace.' : 'Matriz $3\\times 2$: la circunferencia de $\\R^2$ va a una elipse plana de $\\R^3$. Por mucho que muevas los $\\sigma_i$, la imagen nunca llena $\\R^3$: $\\vb{u}_3$ genera el núcleo izquierdo.') };

  const legend: LegendItem[] = [
    { label: shape === '3x3' ? (en ? "unit sphere" : "esfera unidad") : (en ? "unit disk (in inset)" : "disco unidad (en el inserto)"), color: 'var(--ink-3)', kind: 'line' },
    { label: (en ? "image" : "imagen"), color: 'var(--seq-400)', kind: 'area' },
    ...sig.map((_, i) => ({ label: `$\\sigma_${i + 1}\\vb{u}_${i + 1}$${shape === '3x3' ? `, $\\vb{v}_${i + 1}$` : ''}`, color: PAIR_CSS[i], kind: 'arrow' as const })),
    ...(showSub && nullDim > 0 ? [{ label: (en ? "kernel" : "núcleo"), color: NULL_CSS, kind: 'line' as const }] : []),
    ...(showSub && leftNullDim > 0 ? [{ label: (en ? "left nullspace" : "núcleo izquierdo"), color: 'var(--ink-2)', kind: 'line' as const }] : []),
    ...(showSub && rank === 2 ? [{ label: (en ? "image plane" : "plano imagen"), color: PAIR_CSS[0], kind: 'line' as const }] : []),
  ];

  const texA = `\\mat{A} = \\begin{bmatrix} ${A.map((r) => r.slice(0, n).map((x) => tx(x)).join(' & ')).join(' \\\\ ')} \\end{bmatrix}`;
  const L = 2.5;

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag to rotate the scene (Ctrl + wheel to zoom). Set the last singular value to 0 and watch the image flatten." : "Gira la escena arrastrando (Ctrl + rueda para acercar). Lleva el último valor singular a 0 y mira cómo se aplasta la imagen."}
      onReset={() => {
        setShape('3x3');
        setS([1.8, 1.1, 0.6]);
        setSeed(0);
        setShowSphere(true);
        setShowSub(true);
      }}
      controls={
        <>
          <Segmented label={en ? "Shape of $\\mat{A}$" : "Forma de $\\mat{A}$"} value={shape} onChange={setShape} options={[{ value: '3x3', label: '$3\\times 3$' }, { value: '3x2', label: '$3\\times 2$' }]} />
          <Slider label="$\sigma_1$" value={s[0]} min={0.3} max={2.2} step={0.01} onChange={(v) => setSigma(0, v)} color={PAIR_CSS[0]} />
          <Slider label="$\sigma_2$" value={s[1]} min={0} max={2.2} step={0.01} onChange={(v) => setSigma(1, v)} color={PAIR_CSS[1]} />
          {shape === '3x3' && <Slider label="$\sigma_3$" value={s[2]} min={0} max={2.2} step={0.01} onChange={(v) => setSigma(2, v)} color={PAIR_CSS[2]} />}
          {shape === '3x3' && <Toggle label={en ? "Input sphere and $\\vb{v}_i$" : "Esfera de entrada y $\\vb{v}_i$"} checked={showSphere} onChange={setShowSphere} />}
          <Toggle label={en ? "Kernel and image" : "Núcleo e imagen"} checked={showSub} onChange={setShowSub} />
          <div>
            <Button onClick={() => setSeed((k) => k + 1)}>
              <RichText text={en ? "Different $\\mat{U}$ and $\\mat{V}$" : "Otras $\\mat{U}$ y $\\mat{V}$"} />
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <LiveTex tex={texA} />
          {shape === '3x2' && (
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginBottom: 2 }}>
                <RichText text={en ? "Domain $\\R^2$: circle and $\\vb{v}_1, \\vb{v}_2$" : "Dominio $\\R^2$: circunferencia y $\\vb{v}_1, \\vb{v}_2$"} />
              </div>
              <Plot x={[-1.5, 1.5]} y={[-1.3, 1.3]} height={150} ticks={false} grid={false} ariaLabel={en ? "Domain R2 with v1 and v2" : "Dominio R2 con v1 y v2"}>
                <Curve points={Array.from({ length: 73 }, (_, i) => [Math.cos((i * Math.PI) / 36), Math.sin((i * Math.PI) / 36)] as Vec2)} color="var(--ink-3)" width={1.2} />
                <Arrow to={[vcols[0][0], vcols[0][1]]} color={PAIR_CSS[0]} width={2} label="\vb{v}_1" />
                <Arrow to={[vcols[1][0], vcols[1][1]]} color={PAIR_CSS[1]} width={2} label="\vb{v}_2" />
              </Plot>
            </div>
          )}
          <Readout label={en ? "Rank (number of $\\sigma_i > 0$)" : "Rango (n.º de $\\sigma_i > 0$)"} value={String(rank)} emphasis />
          <Readout label="$\dim \col(\mat{A})$, $\dim\nullsp(\mat{A}\T)$" value={`${rank}, ${leftNullDim}`} />
          <Readout label="$\dim \row(\mat{A})$, $\dim\nullsp(\mat{A})$" value={`${rank}, ${nullDim}`} />
          {det !== null && <Readout label="$\abs{\det\mat{A}} = \sigma_1\sigma_2\sigma_3$" value={nf(det, 3)} />}
          <Callout tone={callout.tone}>
            <RichText text={callout.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref}>
        <div style={{ padding: '0 2px 6px' }}>
          <Legend items={legend} />
        </div>
        <Scene3D key={narrow ? 'n' : 'w'} height={narrow ? 340 : 440} extent={2} camera={narrow ? [4.6, -5.8, 3.6] : [3.8, -4.8, 3.0]} ariaLabel={en ? "Unit sphere and its image under A" : "Esfera unidad y su imagen por A"}>
          <WheelZoomWithModifier />
          {shape === '3x3' && showSphere && lines.map((l, i) => <Curve3D key={`s${i}`} points={l} color={tk.ink3} width={0.8} />)}
          <ImageMesh A={Aeff} shape={shape} color={tk.seq[2]} />
          {imgLines.map((l, i) => (
            <Curve3D key={`i${i}`} points={l} color={tk.seq[4]} width={1} />
          ))}
          {/* principales: σᵢ uᵢ y, en 3x3, vᵢ en la esfera */}
          {sig.map((si, i) =>
            si > ZERO ? (
              <group key={`u${i}`}>
                <Arrow3D to={scale3(ucols[i], si)} color={tk.viz[PAIR_IDX[i]]} width={0.04} />
                <Label3D at={scale3(ucols[i], si + 0.3)} tex={`\\sigma_${i + 1}\\vb{u}_${i + 1}`} />
              </group>
            ) : null,
          )}
          {shape === '3x3' &&
            showSphere &&
            vcols.map((v, i) => (
              <group key={`v${i}`}>
                <Curve3D points={[[0, 0, 0], [v[0], v[1], v[2]]]} color={tk.viz[PAIR_IDX[i]]} width={2.4} />
                <Label3D at={[v[0] * 1.15, v[1] * 1.15, v[2] * 1.15]} tex={`\\vb{v}_${i + 1}`} color={tk.ink2} />
              </group>
            ))}
          {showSub && (
            <>
              {/* núcleo: vᵢ con σᵢ = 0 */}
              {vcols.map((v, i) =>
                sig[i] <= ZERO && n === 3 ? (
                  <group key={`n${i}`}>
                    <Curve3D points={[[-L * v[0], -L * v[1], -L * v[2]], [L * v[0], L * v[1], L * v[2]]]} color={tk.viz[7]} width={2.5} />
                    {i === n - 1 && <Label3D at={[L * v[0] * 1.05, L * v[1] * 1.05, L * v[2] * 1.05]} tex="\nullsp(\mat{A})" color={tk.viz[7]} />}
                  </group>
                ) : null,
              )}
              {/* núcleo izquierdo: uᵢ que no son imagen */}
              {ucols.map((u, i) =>
                i >= rank ? (
                  <group key={`ln${i}`}>
                    <Curve3D points={[[-L * u[0], -L * u[1], -L * u[2]], [L * u[0], L * u[1], L * u[2]]]} color={tk.ink2} width={1.6} />
                    {i === 2 && <Label3D at={[L * u[0] * 1.05, L * u[1] * 1.05, L * u[2] * 1.05]} tex="\nullsp(\mat{A}\T)" color={tk.ink2} />}
                  </group>
                ) : null,
              )}
              {rank === 2 && <Curve3D points={unitCircle3(scale3(ucols[0], 2.3), scale3(ucols[1], 2.3))} color={tk.viz[0]} width={1.2} />}
              {rank === 2 && <Label3D at={scale3(ucols[1], 2.55)} tex="\col(\mat{A})" color={tk.viz[0]} />}
            </>
          )}
        </Scene3D>
      </div>
    </Widget>
  );
}
