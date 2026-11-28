import { useEffect, useMemo, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import {
  Widget,
  Slider,
  Segmented,
  Button,
  Readout,
  Callout,
  ControlGroup,
  RichText,
  Legend,
  useThemeTokens,
  ROLE,
  fmt,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, PlaneSpan, Label3D } from '@/widgets/kit/Scene3D';
import { add3, sub3, scale3, dot3, cross3, norm3, det3, svdCols, numericalRank, normalizedVolume, fmtAuto, fmtE, texAuto, useElementWidth } from './lib';

/*
  Constructor de envolventes en R³.
  Pregunta: ¿cuántas direcciones nuevas aportan k vectores y cuán robusta es esa respuesta?
  El usuario arrastra hasta tres vectores; la envolvente se dibuja como recta, plano o todo el espacio,
  el paralelepípedo que generan se aplana cuando se acercan a la dependencia y una tira de valores singulares
  relativos muestra cómo decide el ordenador el rango con una tolerancia τ.
*/

const EXT = 3; // límite de las coordenadas
const COLORS_CSS = [ROLE.e1, ROLE.e2, ROLE.e3];
const VIZ_IDX = [1, 2, 6]; // índices en useThemeTokens().viz (naranja, aguamarina, violeta)
const NAMES = ['\\vb{v}_1', '\\vb{v}_2', '\\vb{v}_3'];

const V1: Vec3 = [2, -0.4, 0.4];
const V2: Vec3 = [0.4, 2, 0.6];
const V3: Vec3 = [-0.5, 0.6, 2.2];
const round = (x: number) => Math.round(x * 1000) / 1000;
const nHat = (() => {
  const n = cross3(V1, V2);
  return scale3(n, 1 / norm3(n));
})();
const NEAR: Vec3 = add3(add3(scale3(V1, 0.7), scale3(V2, 0.6)), scale3(nHat, 0.04)).map(round) as Vec3;
// tan cerca del plano como NEAR (σ3/σ1 ≈ 0.009), pero perpendicular a él: ν ≈ 1. El cociente depende de la escala.
const SHORT: Vec3 = scale3(nHat, 0.02).map(round) as Vec3;

type Preset = { name: string; k: 1 | 2 | 3; vs: [Vec3, Vec3, Vec3] };
const PRESETS: Preset[] = [
  { name: 'Independientes', k: 3, vs: [V1, V2, V3] },
  { name: 'Casi coplanarios', k: 3, vs: [V1, V2, NEAR] },
  { name: 'Coplanarios', k: 3, vs: [V1, V2, add3(V1, V2)] },
  { name: 'Colineales', k: 3, vs: [V1, scale3(V1, -0.6), scale3(V1, 1.3)] },
  { name: 'Corto pero perpendicular', k: 3, vs: [V1, V2, SHORT] },
];

/** Exponente mínimo del deslizador de τ y suelo de la tira (por debajo del redondeo de Coplanarios, ≈ 5·10⁻¹⁸). */
const TAU_MIN = -18;
const STRIP_LO = -19;

const DIM_LABEL = ['solo el origen', 'una recta', 'un plano', 'todo $\\R^3$'];

/** Asa arrastrable en la punta de un vector: se mueve en el plano perpendicular a la visual. */
function TipHandle({ pos, color, selected, onChange, onSelect }: { pos: Vec3; color: string; selected: boolean; onChange: (v: Vec3) => void; onSelect: () => void }) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const [hover, setHover] = useState(false);
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onSelect();
    if (controls) controls.enabled = false;
    const normal = new THREE.Vector3();
    camera.getWorldDirection(normal);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(...pos));
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const clampC = (x: number) => Math.max(-EXT, Math.min(EXT, Math.round(x * 100) / 100));
    const move = (ev: PointerEvent) => {
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) onChange([clampC(hit.x), clampC(hit.y), clampC(hit.z)]);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (controls) controls.enabled = true;
      document.body.style.cursor = '';
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  return (
    <group position={pos}>
      <mesh
        onPointerDown={onDown}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = 'grab';
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = '';
        }}
      >
        <sphereGeometry args={[0.13, 20, 20]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      {(hover || selected) && (
        <mesh>
          <sphereGeometry args={[0.26, 20, 20]} />
          <meshBasicMaterial color={color} transparent opacity={hover ? 0.3 : 0.18} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * La rueda del ratón desplaza la página; solo con Ctrl o Cmd (o pellizcando en un panel táctil, que el navegador
 * envía como rueda con Ctrl) acerca o aleja la escena. En pantallas táctiles el pellizco sigue haciendo zoom.
 */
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

/**
 * Encuadre: cámara y punto al que mira, elegidos para que la caja de "todo R³" (±3) quepa entera en pantalla ancha
 * (en móvil se recorta un poco por los lados a cambio de vectores más grandes).
 */
const CAM_WIDE: { position: Vec3; target: Vec3 } = { position: [10.42, -7.71, 4.6], target: [-0.6, -0.4, -0.7] };
const CAM_NARROW: { position: Vec3; target: Vec3 } = { position: [10.5, -6.67, 4.65], target: [0.2, 0.2, -0.3] };

/** Fija el punto al que mira (y alrededor del cual gira) la cámara. */
function OrbitTarget({ target }: { target: Vec3 }) {
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  useEffect(() => {
    if (!controls) return;
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
  }, [controls, target]);
  return null;
}

/** Paralelogramo o paralelepípedo generado por los vectores (sólido translúcido con aristas). */
function Parallelotope({ vs, color }: { vs: Vec3[]; color: string }) {
  const { geom, edges } = useMemo(() => {
    const O: Vec3 = [0, 0, 0];
    if (vs.length === 2) {
      const [a, b] = vs;
      const P = [O, a, add3(a, b), b];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]], 3));
      g.computeVertexNormals();
      return { geom: g, edges: [[P[0], P[1]], [P[1], P[2]], [P[2], P[3]], [P[3], P[0]]] as [Vec3, Vec3][] };
    }
    const [a, b, c] = vs;
    const v = (i: number, j: number, k: number): Vec3 => add3(add3(scale3(a, i), scale3(b, j)), scale3(c, k));
    const faces: Vec3[][] = [
      [v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0)],
      [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)],
      [v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)],
      [v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)],
      [v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1)],
      [v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)],
    ];
    const pos: number[] = [];
    for (const f of faces) pos.push(...f[0], ...f[1], ...f[2], ...f[0], ...f[2], ...f[3]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const E: [Vec3, Vec3][] = [];
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      E.push([v(i, j, 0), v(i, j, 1)], [v(i, 0, j), v(i, 1, j)], [v(0, i, j), v(1, i, j)]);
    }
    return { geom: g, edges: E };
  }, [vs]);
  return (
    <group>
      <mesh geometry={geom}>
        <meshStandardMaterial color={color} transparent opacity={0.26} side={THREE.DoubleSide} depthWrite={false} roughness={0.8} />
      </mesh>
      {edges.map(([p, q], i) => (
        <Line key={i} points={[p, q]} color={color} lineWidth={1.4} transparent opacity={0.85} />
      ))}
    </group>
  );
}

/** La envolvente: recta, plano o todo el espacio (caja translúcida), según el rango numérico. */
function SpanShape({ rank, u, color }: { rank: number; u: number[][]; color: string }) {
  const L = 4.2;
  if (rank === 1) {
    const d = u[0] as Vec3;
    return <Line points={[scale3(d, -L), scale3(d, L)]} color={color} lineWidth={3} transparent opacity={0.75} />;
  }
  if (rank === 2) {
    const a = u[0] as Vec3;
    const b = u[1] as Vec3;
    const E = 3.4;
    const c = (i: number, j: number) => add3(scale3(a, i * E), scale3(b, j * E));
    return (
      <group>
        <PlaneSpan u={a} v={b} color={color} extent={E} opacity={0.17} />
        <Line points={[c(1, 1), c(1, -1), c(-1, -1), c(-1, 1), c(1, 1)]} color={color} lineWidth={1.2} transparent opacity={0.6} />
      </group>
    );
  }
  if (rank === 3) {
    const e = EXT;
    const corners: Vec3[] = [];
    for (const x of [-e, e]) for (const y of [-e, e]) for (const z of [-e, e]) corners.push([x, y, z]);
    const edges: [Vec3, Vec3][] = [];
    for (let i = 0; i < 8; i++)
      for (let j = i + 1; j < 8; j++) {
        const diff = corners[i].filter((v, k) => v !== corners[j][k]).length;
        if (diff === 1) edges.push([corners[i], corners[j]]);
      }
    return (
      <group>
        <mesh>
          <boxGeometry args={[2 * e, 2 * e, 2 * e]} />
          <meshBasicMaterial color={color} transparent opacity={0.035} depthWrite={false} side={THREE.BackSide} />
        </mesh>
        {edges.map(([p, q], i) => (
          <Line key={i} points={[p, q]} color={color} lineWidth={1} transparent opacity={0.4} dashed dashSize={0.18} gapSize={0.12} />
        ))}
      </group>
    );
  }
  return null;
}

/** 10 elevado a un entero dentro de un <text> SVG, con el exponente como superíndice real. */
function Pow10({ e }: { e: number }) {
  return (
    <>
      10
      <tspan dy="-0.45em" fontSize="0.74em">
        {String(Math.round(e)).replace('-', '−')}
      </tspan>
    </>
  );
}

/** Tira de valores singulares relativos en escala logarítmica con la línea de tolerancia. */
function SigmaStrip({ s, tau, locale }: { s: number[]; tau: number; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const LO = STRIP_LO;
  const left = 34;
  const right = 90;
  const W = Math.max(200, width);
  const xOf = (r: number) => left + ((Math.max(LO, Math.log10(Math.max(r, 1e-300))) - LO) / -LO) * (W - left - right);
  const rowH = 20;
  const top = 20;
  const barsBottom = top + s.length * rowH;
  const H = barsBottom + 22;
  const rel = s.map((x) => (s[0] > 0 ? x / s[0] : 0));
  const ticks = [-16, -12, -8, -4, 0];
  const tx = xOf(tau);
  return (
    <div ref={ref} style={{ width: '100%', marginTop: 'var(--s-2)' }}>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginBottom: 2 }}>
        <RichText text={en ? "Relative singular values $\\sigma_i/\\sigma_1$ (log scale): numerical rank counts bars above $\\tau$." : "Valores singulares relativos $\\sigma_i/\\sigma_1$ (escala logarítmica): el rango numérico cuenta las barras que superan $\\tau$."} />
      </div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={en ? "Relative singular values and tolerance" : "Valores singulares relativos y tolerancia"}>
        {/* zona por debajo de la tolerancia: lo que el ordenador trata como cero */}
        <rect x={left} y={top - 2} width={Math.max(0, tx - left)} height={barsBottom - top + 2} fill="var(--ink-muted)" opacity={0.18} />
        {tx - left > 110 && (
          <text x={left + 4} y={top - 9} fontSize={10.5} fill="var(--ink-3)" fontFamily="var(--font-sans)">
            {en ? 'numerical zero' : 'cero numérico'}
          </text>
        )}
        {ticks.map((e) => (
          <g key={e}>
            <line x1={xOf(10 ** e)} x2={xOf(10 ** e)} y1={top - 2} y2={top + s.length * rowH} stroke="var(--viz-grid)" />
            <text x={xOf(10 ** e)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--viz-text)" fontFamily="var(--font-sans)">
              <Pow10 e={e} />
            </text>
          </g>
        ))}
        {rel.map((r, i) => {
          const counted = r > tau;
          const y = top + i * rowH + 3;
          const x1 = xOf(r);
          return (
            <g key={i}>
              <text x={left - 8} y={y + 11} textAnchor="end" fontSize={12} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                {`σ${['₁', '₂', '₃'][i]}`}
              </text>
              <rect x={left} y={y} width={Math.max(2, x1 - left)} height={rowH - 8} rx={3} fill={counted ? 'var(--viz-1)' : 'var(--ink-muted)'} opacity={counted ? 0.85 : 0.55} />
              <text x={W - right + 8} y={y + 11} fontSize={11.5} fill="var(--ink)" fontFamily="var(--font-mono)">
                {r === 0 ? '0' : r < 10 ** LO ? `< 1e${String(LO).replace('-', '−')}` : fmtAuto(r, 2)}
              </text>
            </g>
          );
        })}
        <line x1={tx} x2={tx} y1={top - 6} y2={barsBottom + 2} stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="4 3" />
        <text x={Math.min(Math.max(tx, left + 30), W - 36)} y={top - 9} textAnchor="middle" fontSize={11.5} fontWeight={650} fill="var(--ink)" fontFamily="var(--font-sans)">
          {`τ = ${fmtE(tau)}`}
        </text>
      </svg>
    </div>
  );
}

/**
 * Constructor de envolventes en R³: hasta tres vectores arrastrables, su envolvente (recta, plano o espacio),
 * el paralelepípedo que generan y el rango numérico decidido con una tolerancia relativa τ.
 */
export default function SpanBuilder3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  // en pantallas estrechas la cámara se aleja (y la escena se remonta: Scene3D solo fija la cámara al crearse)
  const [sceneRef, sceneW] = useElementWidth<HTMLDivElement>();
  const narrow = sceneW < 520;
  // se empieza con dos vectores (un plano y un paralelogramo claros); el tercero se añade con k = 3
  const [k, setK] = useState<1 | 2 | 3>(2);
  const [vs, setVs] = useState<[Vec3, Vec3, Vec3]>([V1, V2, V3]);
  const [sel, setSel] = useState(1);
  const [logTau, setLogTau] = useState(-10);
  const tau = 10 ** logTau;
  const active = vs.slice(0, k) as Vec3[];
  const setV = (i: number, v: Vec3) => setVs((cur) => cur.map((x, j) => (j === i ? v : x)) as [Vec3, Vec3, Vec3]);

  const { s, u } = useMemo(() => svdCols(active), [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const rank = numericalRank(s, tau);
  const nu = normalizedVolume(active);
  const measure = k === 1 ? norm3(vs[0]) : k === 2 ? norm3(cross3(vs[0], vs[1])) : Math.abs(det3(vs[0], vs[1], vs[2]));

  // altura de v3 sobre el plano de v1, v2
  const nrm = cross3(vs[0], vs[1]);
  const nn = norm3(nrm);
  const h = k === 3 && nn > 1e-12 ? Math.abs(dot3(vs[2], nrm)) / nn : NaN;
  const foot = k === 3 && nn > 1e-12 ? sub3(vs[2], scale3(nrm, dot3(vs[2], nrm) / (nn * nn))) : null;

  const sv = sel < k ? sel : k - 1;
  const selColor = COLORS_CSS[sv];
  const reset = () => {
    setK(2);
    setVs([V1, V2, V3]);
    setSel(1);
    setLogTau(-10);
  };

  let status: ReactNode = null;
  const rel = (i: number) => (s[0] > 0 ? s[i] / s[0] : 0);
  const relLast = rel(k - 1);
  // primer valor singular descartado por la tolerancia (si lo hay)
  const relDisc = rank < k ? rel(rank) : 0;
  const ROUND = 1e-13; // por debajo, un valor singular relativo es resto del redondeo
  // σ_k/σ_1 pequeño, pero los vectores no están cerca de la dependencia: uno de ellos es corto
  const shortButFar = k >= 2 && relLast < 0.05 && relLast > ROUND && nu > 0.5;
  const sig = (i: number) => `\\sigma_${i}`;
  const disc = Array.from({ length: Math.max(0, k - rank) }, (_, i) => sig(rank + 1 + i));
  const discarded = disc.length === 1 ? `$${disc[0]}$ no es` : `$${disc.slice(0, -1).join(', ')}$ y $${disc[disc.length - 1]}$ no son`;
  if (k >= 2 && rank < k && relDisc > ROUND)
    status = (
      <Callout tone="warn">
        <RichText
          text={
            relLast > ROUND
              ? `Con $\\tau = ${texAuto(tau, 2)}$ el ordenador declara dependencia, aunque en aritmética exacta estos vectores son independientes ($${sig(k)}/\\sigma_1 = ${texAuto(relLast)}$).` +
                (shortButFar ? ` Ni siquiera están cerca de serlo: $\\nu = ${texAuto(nu, 3)}$. El cociente es pequeño porque un vector es corto.` : '')
              : `Con $\\tau = ${texAuto(tau, 2)}$ el ordenador descarta $${sig(rank + 1)}/\\sigma_1 = ${texAuto(relDisc)}$, que está muy por encima del redondeo: es una dirección genuina.`
          }
        />
      </Callout>
    );
  else if (k >= 2 && rank === k && relLast < ROUND)
    status = (
      <Callout tone="warn">
        <RichText text={`$\\tau$ es tan pequeña que el error de redondeo ($${sig(k)}/\\sigma_1 = ${texAuto(relLast)}$) cuenta como una dirección nueva.`} />
      </Callout>
    );
  else if (k >= 2 && rank === k && nu < 0.05)
    status = (
      <Callout tone="warn">
        <RichText text={`Independientes para esta $\\tau$, pero casi dependientes: $\\nu = ${texAuto(nu, 3)}$. Sube $\\tau$ y verás cambiar la dimensión.`} />
      </Callout>
    );
  else if (shortButFar && rank === k)
    status = (
      <Callout tone="info">
        <RichText text={`$${sig(k)}/\\sigma_1 = ${texAuto(relLast)}$ es pequeño, pero $\\nu = ${texAuto(nu, 3)}$: los vectores están lejos de la dependencia y uno de ellos es corto. El cociente depende de la escala de cada vector; $\\nu$, no.`} />
      </Callout>
    );
  else if (k >= 2 && rank < k)
    status = (
      <Callout tone="info">
        <RichText text={`Dependientes: la envolvente tiene dimensión ${rank} < ${k}. Observa que ${discarded} exactamente 0: son restos del redondeo, menores que $10^{-13}\\sigma_1$.`} />
      </Callout>
    );
  else if (k >= 2)
    status = (
      <Callout tone="good">
        <RichText text="Independientes: cada vector aporta una dirección nueva." />
      </Callout>
    );


  if (en) {
    const discardedEn = disc.length === 1 ? `$${disc[0]}$ is not` : `$${disc.slice(0, -1).join(', ')}$ and $${disc[disc.length - 1]}$ are not`;
    if (k >= 2 && rank < k && relDisc > ROUND)
      status = <Callout tone="warn"><RichText text={relLast > ROUND
        ? `With $\\tau = ${texAuto(tau, 2)}$ the computer declares dependence, although in exact arithmetic these vectors are independent ($${sig(k)}/\\sigma_1 = ${texAuto(relLast)}$).` + (shortButFar ? ` They are not even close to dependence: $\\nu = ${texAuto(nu, 3)}$. The ratio is small because one vector is short.` : '')
        : `With $\\tau = ${texAuto(tau, 2)}$ the computer discards $${sig(rank + 1)}/\\sigma_1 = ${texAuto(relDisc)}$, well above roundoff: it is a genuine direction.`} /></Callout>;
    else if (k >= 2 && rank === k && relLast < ROUND)
      status = <Callout tone="warn"><RichText text={`$\\tau$ is so small that roundoff error ($${sig(k)}/\\sigma_1 = ${texAuto(relLast)}$) counts as a new direction.`} /></Callout>;
    else if (k >= 2 && rank === k && nu < 0.05)
      status = <Callout tone="warn"><RichText text={`Independent at this $\\tau$, but nearly dependent: $\\nu = ${texAuto(nu, 3)}$. Increase $\\tau$ to see the dimension change.`} /></Callout>;
    else if (shortButFar && rank === k)
      status = <Callout tone="info"><RichText text={`$${sig(k)}/\\sigma_1 = ${texAuto(relLast)}$ is small, but $\\nu = ${texAuto(nu, 3)}$: the vectors are far from dependence and one is short. The ratio depends on each vector's scale; $\\nu$ does not.`} /></Callout>;
    else if (k >= 2 && rank < k)
      status = <Callout tone="info"><RichText text={`Dependent: the span has dimension ${rank} < ${k}. Notice that ${discardedEn} exactly 0: these are roundoff remnants below $10^{-13}\\sigma_1$.`} /></Callout>;
    else if (k >= 2)
      status = <Callout tone="good"><RichText text="Independent: each vector adds a new direction." /></Callout>;
  }

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag a vector tip (or use the sliders). Rotate the scene by dragging the background; Ctrl + wheel zooms." : "Arrastra la punta de un vector (o usa los deslizadores). Gira la escena arrastrando el fondo; Ctrl + rueda la acerca."}
      onReset={reset}
      controls={
        <>
          <Segmented
            label={en ? "Number of vectors $k$" : "Número de vectores $k$"}
            value={String(k)}
            onChange={(v) => setK(Number(v) as 1 | 2 | 3)}
            options={[
              { value: '1', label: '1' },
              { value: '2', label: '2' },
              { value: '3', label: '3' },
            ]}
          />
          <ControlGroup>
            <Segmented
              label={en ? "Selected vector" : "Vector seleccionado"}
              value={String(sv)}
              onChange={(v) => setSel(Number(v))}
              options={NAMES.slice(0, k).map((n, i) => ({ value: String(i), label: `$\\textcolor{${t.viz[VIZ_IDX[i]]}}{${n}}$` }))}
            />
            {(['x', 'y', 'z'] as const).map((ax, j) => (
              <Slider
                key={ax}
                label={`$${ax}$`}
                value={vs[sv][j]}
                min={-EXT}
                max={EXT}
                step={0.05}
                color={selColor}
                format={(x) => fmt(x, 2)}
                onChange={(val) => setV(sv, vs[sv].map((c, jj) => (jj === j ? val : c)) as Vec3)}
              />
            ))}
          </ControlGroup>
          <Slider label={en ? "Relative tolerance $\\tau$" : "Tolerancia relativa $\\tau$"} value={logTau} min={TAU_MIN} max={0} step={0.25} onChange={setLogTau} format={(v) => fmtE(10 ** v)} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {PRESETS.map((p) => (
              <Button
                key={en ? ({ 'Independientes': 'Independent', 'Casi coplanarios': 'Nearly coplanar', 'Coplanarios': 'Coplanar', 'Colineales': 'Collinear', 'Corto pero perpendicular': 'Short but perpendicular' } as Record<string, string>)[p.name] : p.name}
                onClick={() => {
                  setK(p.k);
                  setVs(p.vs);
                  setSel(2);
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
          <Readout label={en ? "$\\dim \\spn$ (numerical rank)" : "$\\dim \\spn$ (rango numérico)"} value={`${rank}`} emphasis />
          <div style={{ marginTop: -4, textAlign: 'right', fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
            <RichText text={en ? ['origin only', 'a line', 'a plane', 'all of $\\R^3$'][rank] : DIM_LABEL[rank]} />
          </div>
          <Readout label={k === 1 ? (en ? 'Length $\\norm{\\vb{v}_1}$' : 'Longitud $\\norm{\\vb{v}_1}$') : k === 2 ? (en ? 'Area of the parallelogram' : 'Área del paralelogramo') : (en ? 'Volume $\\abs{\\det}$' : 'Volumen $\\abs{\\det}$')} value={fmtAuto(measure, 3)} />
          {/* por debajo de 1e−15 la cifra es puro redondeo y no significa nada */}
          {k >= 2 && <Readout label={en ? "Normalized volume $\\nu$" : "Volumen normalizado $\\nu$"} value={nu < 1e-15 ? '≈ 0' : fmtAuto(nu, 3)} />}
          {k === 3 && <Readout label={en ? "Distance of $\\vb{v}_3$ to the plane" : "Distancia de $\\vb{v}_3$ al plano"} value={!Number.isFinite(h) ? (en ? 'no plane' : 'no hay plano') : h < 1e-15 ? '≈ 0' : fmtAuto(h, 3)} />}
          {status}
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: (en ? 'span' : 'envolvente'), color: 'var(--viz-1)', kind: 'area' },
            ...(k >= 2 ? [{ label: k === 2 ? (en ? 'generated parallelogram' : 'paralelogramo generado') : (en ? 'generated parallelepiped' : 'paralelepípedo generado'), color: 'var(--viz-4)', kind: 'area' as const }] : []),
            ...(k === 3 ? [{ label: (en ? 'height $h$ of $\\vb{v}_3$ above the plane' : 'altura $h$ de $\\vb{v}_3$ sobre el plano'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
          ]}
        />
      </div>
      <div ref={sceneRef}>
      <Scene3D key={narrow ? 'estrecha' : 'ancha'} height={narrow ? 400 : 430} extent={3} camera={narrow ? CAM_NARROW.position : CAM_WIDE.position} ariaLabel={en ? "Vectors in R3, their span and the parallelepiped they generate" : "Vectores en R3, su envolvente y el paralelepípedo que generan"}>
        <WheelZoomWithModifier />
        <OrbitTarget target={narrow ? CAM_NARROW.target : CAM_WIDE.target} />
        <SpanShape rank={rank} u={u} color={t.viz[0]} />
        {k >= 2 && <Parallelotope vs={active} color={t.viz[3]} />}
        {active.map((v, i) => (
          <group key={i}>
            <Arrow3D to={v} color={t.viz[VIZ_IDX[i]]} />
            {norm3(v) > 1e-6 && <Label3D at={add3(v, scale3(v, 0.38 / norm3(v)))} tex={NAMES[i]} />}
            <TipHandle pos={v} color={t.viz[VIZ_IDX[i]]} selected={i === sv} onSelect={() => setSel(i)} onChange={(nv) => setV(i, nv)} />
          </group>
        ))}
        {k === 3 && foot && h > 0.02 && (
          <group>
            <Line points={[vs[2], foot]} color={t.ink2} lineWidth={1.6} dashed dashSize={0.1} gapSize={0.07} />
            {h > 0.45 && <Label3D at={scale3(add3(vs[2], foot), 0.5).map((c, i) => c + [0.18, 0.18, 0][i]) as Vec3} tex="h" />}
          </group>
        )}
      </Scene3D>
      </div>
      <SigmaStrip s={s} tau={tau} locale={locale} />
    </Widget>
  );
}
