import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import {
  Widget,
  Slider,
  Segmented,
  Button,
  Readout,
  LiveTex,
  Callout,
  Select,
  RichText,
  Legend,
  Player,
  useStepper,
  useThemeTokens,
  ROLE,
  fmt,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, PlaneSpan, Label3D } from '@/widgets/kit/Scene3D';
import { gramSchmidt3, makeArith, orthLoss3, angleDeg3, add3, sub3, scale3, norm3, fmtSci, useElementWidth, useMounted, type GSVariant } from './lib';

/*
  Gram-Schmidt paso a paso en R³.
  Pregunta: ¿qué hace Gram-Schmidt geométricamente y por qué falla cuando los vectores son casi dependientes?
  Tres vectores arrastrables; la animación normaliza a₁, resta a a₂ su sombra sobre q₁, normaliza el resto,
  resta a a₃ su sombra sobre el plano de q₁ y q₂ y normaliza. Las lecturas llenan R entrada a entrada y muestran
  qué fracción de cada vector sobrevive a la resta. Con la aritmética de 3 cifras, los vectores casi paralelos
  hacen visible la cancelación: el q₃ calculado se separa del exacto, mucho más en el clásico que en el modificado.
*/

const EXT = 2.6;
const NAMES_A = ['\\vb{a}_1', '\\vb{a}_2', '\\vb{a}_3'];
const NAMES_Q = ['\\vb{q}_1', '\\vb{q}_2', '\\vb{q}_3'];
const VIZ_IDX = [1, 2, 6]; // naranja, aguamarina, violeta (e1, e2, e3)
const COLORS_CSS = [ROLE.e1, ROLE.e2, ROLE.e3];

type Preset = { name: string; vs: [Vec3, Vec3, Vec3] };
const PRESETS: Preset[] = [
  { name: 'Bien separados', vs: [[2, 0.5, 0.3], [0.9, 1.8, 0.2], [0.6, 0.6, 1.9]] },
  { name: 'Casi coplanarios', vs: [[2, 0.5, 0.3], [0.9, 1.8, 0.2], [1.85, 1.6, 0.38]] },
  { name: 'Casi paralelos', vs: [[2, 0.15, 0], [2, 0, 0.15], [2, -0.15, 0.15]] },
];

const CUSTOM = 'Personalizados';

const STEP_NOTES = [
  String.raw`Las columnas de $\mat{A}$. $\mat{R}$ se irá llenando columna a columna.`,
  String.raw`$r_{11} = \norm{\vb{a}_1}$: la primera columna solo se normaliza.`,
  String.raw`$r_{12} = \vb{q}_1\T\vb{a}_2$ es la longitud (con signo) de la sombra de $\vb{a}_2$ sobre la recta de $\vb{q}_1$.`,
  String.raw`Lo que queda es perpendicular a $\vb{q}_1$. Su longitud $r_{22}$ es la distancia de $\vb{a}_2$ a esa recta.`,
  String.raw`Normalizar el resto da el segundo vector de la base.`,
  String.raw`$r_{13} = \vb{q}_1\T\vb{a}_3$ y $r_{23} = \vb{q}_2\T\vb{a}_3$: la sombra de $\vb{a}_3$ sobre el plano es $r_{13}\vb{q}_1 + r_{23}\vb{q}_2$ (flecha gris).`,
  String.raw`$r_{33} = \norm{\vb{v}_3}$ es la altura de $\vb{a}_3$ sobre el plano de $\vb{a}_1, \vb{a}_2$.`,
  String.raw`Base ortonormal completa: $\mat{A} = \mat{Q}\mat{R}$.`,
];

const STEP_LABELS = [
  'Vectores de partida',
  '$\\vb{q}_1 = \\vb{a}_1 / r_{11}$',
  'Sombra de $\\vb{a}_2$ sobre $\\vb{q}_1$',
  'Resto $\\vb{v}_2 = \\vb{a}_2 - r_{12}\\vb{q}_1$',
  '$\\vb{q}_2 = \\vb{v}_2 / r_{22}$',
  'Sombra de $\\vb{a}_3$ sobre el plano de $\\vb{q}_1, \\vb{q}_2$',
  'Resto $\\vb{v}_3 = \\vb{a}_3 - r_{13}\\vb{q}_1 - r_{23}\\vb{q}_2$',
  '$\\vb{q}_3 = \\vb{v}_3 / r_{33}$',
];

/** Asa arrastrable en la punta de un vector: se mueve en el plano perpendicular a la visual. */
function TipHandle({ pos, color, onChange, onSelect }: { pos: Vec3; color: string; onChange: (v: Vec3) => void; onSelect: () => void }) {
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
        <sphereGeometry args={[0.09, 18, 18]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      {hover && (
        <mesh>
          <sphereGeometry args={[0.2, 18, 18]} />
          <meshBasicMaterial color={color} transparent opacity={0.25} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/** La rueda desplaza la página; Ctrl o Cmd + rueda (o pellizcar) acerca la escena. */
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

/** Mezcla un color resuelto con el fondo (para los vectores originales, en segundo plano). */
function fade(c: string, bg: string, k: number) {
  try {
    return '#' + new THREE.Color(c).lerp(new THREE.Color(bg), k).getHexString();
  } catch {
    return c;
  }
}

/** Flecha discontinua fina (sombras, restos trasladados, q exacto de referencia). */
function DashedArrow({ from, to, color, width = 1.5 }: { from: Vec3; to: Vec3; color: string; width?: number }) {
  if (norm3(sub3(to, from)) < 1e-6) return null;
  return <Line points={[from, to]} color={color} lineWidth={width} dashed dashSize={0.08} gapSize={0.06} />;
}

/** Cámaras: ancha y estrecha (en móvil la escena se acerca). */
const CAM_WIDE: { position: Vec3; target: Vec3 } = { position: [5.0, -3.9, 3.0], target: [0.8, 0.45, 0.45] };
const CAM_NARROW: { position: Vec3; target: Vec3 } = { position: [5.9, -4.6, 3.5], target: [0.85, 0.45, 0.45] };

/**
 * Interactivo de m02-l09: Gram-Schmidt clásico y modificado, paso a paso, sobre tres vectores arrastrables de R³,
 * en doble precisión o con una aritmética de 3 cifras que hace visible la pérdida de ortogonalidad.
 */
export default function GramSchmidt3D() {
  const mounted = useMounted();
  return mounted ? <GS /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function GS() {
  const t = useThemeTokens();
  const [sceneRef, sceneW] = useElementWidth<HTMLDivElement>();
  const narrow = sceneW < 520;
  const [vs, setVs] = useState<[Vec3, Vec3, Vec3]>(PRESETS[0].vs);
  const [sel, setSel] = useState(0);
  const [variant, setVariant] = useState<GSVariant>('cgs');
  const [prec, setPrec] = useState<'d' | '3'>('d');
  const stepper = useStepper(8, { interval: 1300, startAtEnd: false });
  const step = stepper.step;

  const ar = useMemo(() => makeArith(prec === 'd' ? null : 3), [prec]);
  const gs = useMemo(() => gramSchmidt3(vs, variant, ar), [vs, variant, ar]);
  const exact = useMemo(() => gramSchmidt3(vs, 'mgs', makeArith(null)), [vs]);
  const [preset, setPreset] = useState(PRESETS[0].name);
  const setV = (i: number, v: Vec3) => {
    setPreset(CUSTOM);
    setVs((cur) => cur.map((x, j) => (j === i ? v : x)) as [Vec3, Vec3, Vec3]);
  };

  const a = gs.a;
  const q = gs.q;
  const R = gs.R;
  const bd = gs.breakdown;
  // cuántas columnas de Q existen en este paso
  const qShown = step >= 7 ? 3 : step >= 4 ? 2 : step >= 1 ? 1 : 0;
  const okQ = (k: number) => k < qShown && q[k] !== null;
  const colA = (i: number) => t.viz[VIZ_IDX[i]];
  const bg = t.surface;

  // entradas de R conocidas en cada paso
  const known = (i: number, j: number) => {
    if (i > j) return true;
    if (j === 0) return step >= 1;
    if (j === 1) return i === 0 ? step >= 2 : step >= 4;
    return i <= 1 ? step >= 5 : step >= 7;
  };
  const rTex = (i: number, j: number) => {
    if (i > j) return '0';
    if (!known(i, j)) return '\\cdot';
    const v = R[i][j];
    if (!Number.isFinite(v)) return '\\cdot';
    return prec === '3' ? String(Number(v.toPrecision(3))) : v.toFixed(3);
  };
  const Rtex = `\\mat{R} = \\begin{bmatrix} ${[0, 1, 2].map((i) => [0, 1, 2].map((j) => rTex(i, j)).join(' & ')).join(' \\\\ ')} \\end{bmatrix}`;

  const survive = (k: number) => (Number.isFinite(R[k][k]) ? R[k][k] / Math.max(norm3(a[k]), 1e-300) : NaN);
  const loss = orthLoss3(q.slice(0, qShown));
  const q3dev = q[2] && exact.q[2] ? angleDeg3(q[2], exact.q[2]) : NaN;
  const q2dev = q[1] && exact.q[1] ? angleDeg3(q[1], exact.q[1]) : NaN;
  const showGhost = prec === '3' && step >= 7 && Number.isFinite(q3dev) && q3dev > 5;

  // elementos de la escena según el paso
  const a1 = a[0];
  const a2 = a[1];
  const a3 = a[2];
  const foot2 = q[0] && Number.isFinite(R[0][1]) ? scale3(q[0], R[0][1]) : null;
  const path3 = gs.path[2];
  const proj3 = path3.length === 3 ? sub3(a3, path3[2]) : null; // r13 q1 + r23 q2 (lo restado)

  const status = (() => {
    if (bd !== null && step >= [1, 4, 7][bd])
      return { tone: 'warn' as const, text: `El resto $\\vb{v}_${bd + 1}$ es exactamente cero en esta aritmética: $\\vb{a}_${bd + 1}$ es (numéricamente) combinación de los anteriores y no hay $\\vb{q}_${bd + 1}$.` };
    if (step >= 7 && prec === '3' && loss > 0.05)
      return {
        tone: 'warn' as const,
        text: `Con 3 cifras, el $\\vb{q}_3$ calculado se desvía ${q3dev.toFixed(1)}° del exacto y $\\max_{i \\neq j}\\abs{\\vb{q}_i\\T\\vb{q}_j} = ${loss.toFixed(3)}$. ${variant === 'cgs' ? 'Cambia a «Modificado» y compara.' : 'El modificado conserva bastante mejor la ortogonalidad.'}`,
      };
    const s3 = survive(2);
    const s2 = survive(1);
    if (step >= 6 && Number.isFinite(s3) && s3 < 0.15)
      return { tone: 'warn' as const, text: `Solo sobrevive el ${(100 * s3).toFixed(1)} % de $\\vb{a}_3$: $\\vb{v}_3$ es la diferencia de dos vectores casi iguales y hereda los errores de ambos (cancelación).` };
    if (step >= 3 && Number.isFinite(s2) && s2 < 0.15)
      return { tone: 'warn' as const, text: `Solo sobrevive el ${(100 * s2).toFixed(1)} % de $\\vb{a}_2$: la resta cancela casi todas las cifras.` };
    if (step >= 7) return { tone: 'good' as const, text: 'Base ortonormal: $\\vb{q}_1, \\vb{q}_2, \\vb{q}_3$ son unitarios y perpendiculares, y $\\spn\\{\\vb{q}_1, \\dots, \\vb{q}_k\\} = \\spn\\{\\vb{a}_1, \\dots, \\vb{a}_k\\}$ para cada $k$.' };
    return { tone: 'info' as const, text: 'Cada paso resta a $\\vb{a}_k$ su sombra sobre lo ya construido y normaliza lo que queda.' };
  })();

  const legend = [
    { label: '$\\vb{a}_k$ (finos)', color: 'var(--ink-3)', kind: 'arrow' as const },
    { label: '$\\vb{q}_k$ (gruesos, unitarios)', color: 'var(--ink)', kind: 'arrow' as const },
    { label: 'sombra que se resta', color: 'var(--ink-2)', kind: 'dash' as const },
    ...(step >= 5 && step <= 6 ? [{ label: 'plano de $\\vb{q}_1, \\vb{q}_2$', color: 'var(--viz-1)', kind: 'area' as const }] : []),
    ...(showGhost ? [{ label: '$\\vb{q}_3$ exacto', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
  ];

  const svOrNaN = (k: number) => (step >= [1, 3, 6][k] && Number.isFinite(survive(k)) ? `${(100 * survive(k)).toFixed(prec === '3' ? 1 : 2)} %` : '·');

  return (
    <Widget
      hint="Pulsa reproducir o avanza paso a paso. Arrastra las puntas de los vectores; Ctrl + rueda acerca la escena."
      onReset={() => {
        setVs(PRESETS[0].vs);
        setPreset(PRESETS[0].name);
        setVariant('cgs');
        setPrec('d');
        stepper.reset();
      }}
      controls={
        <>
          <Player stepper={stepper} label={(s) => `paso ${s}/7`} />
          <Segmented label="Variante" value={variant} onChange={setVariant} options={[{ value: 'cgs', label: 'Clásico' }, { value: 'mgs', label: 'Modificado' }]} />
          <Segmented label="Aritmética" value={prec} onChange={setPrec} options={[{ value: 'd', label: 'Doble' }, { value: '3', label: '3 cifras' }]} />
          <Select
            label="Vectores de ejemplo"
            value={preset}
            onChange={(v) => {
              setPreset(v);
              const p = PRESETS.find((pp) => pp.name === v);
              if (p) setVs(p.vs);
            }}
            options={[...PRESETS.map((p) => ({ value: p.name, label: p.name })), ...(preset === CUSTOM ? [{ value: CUSTOM, label: CUSTOM }] : [])]}
          />
          <details className="l09-coords" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Editar coordenadas (también con el teclado)</summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--s-3)', marginTop: 'var(--s-3)' }}>
              <Segmented
                label="Vector que editas"
                value={String(sel)}
                onChange={(v) => setSel(Number(v))}
                options={NAMES_A.map((n, i) => ({ value: String(i), label: `$\\textcolor{${t.viz[VIZ_IDX[i]]}}{${n}}$` }))}
              />
              {(['x', 'y', 'z'] as const).map((ax, j) => (
                <Slider key={ax} label={`$${ax}$`} value={vs[sel][j]} min={-EXT} max={EXT} step={0.01} color={COLORS_CSS[sel]} format={(x) => fmt(x, 2)} onChange={(val) => setV(sel, vs[sel].map((c, jj) => (jj === j ? val : c)) as Vec3)} />
              ))}
            </div>
          </details>
        </>
      }
      readouts={
        <>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600 }}>Lo que sobrevive a la resta</div>
          <Readout label="$r_{22}/\norm{\vb{a}_2}$" value={svOrNaN(1)} emphasis={step >= 3 && survive(1) < 0.15} />
          <Readout label="$r_{33}/\norm{\vb{a}_3}$" value={svOrNaN(2)} emphasis={step >= 6 && survive(2) < 0.15} />
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', fontWeight: 600 }}>Ortogonalidad de lo calculado</div>
          <Readout label="$\max_{i \neq j}\abs{\vb{q}_i\T\vb{q}_j}$" value={qShown >= 2 ? fmtSci(loss, 1, [1e-3, 10]) : '·'} emphasis={loss > 0.01} />
          {prec === '3' && step >= 4 && Number.isFinite(q2dev) && (
            <Readout label="Desvío de $\vb{q}_2$, $\vb{q}_3$" value={`${q2dev.toFixed(1)}°, ${step >= 7 && Number.isFinite(q3dev) ? `${q3dev.toFixed(1)}°` : '·'}`} />
          )}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend items={legend} />
      </div>
      <div ref={sceneRef}>
        <Scene3D key={narrow ? 'n' : 'w'} height={narrow ? 360 : 460} extent={2} camera={narrow ? CAM_NARROW.position : CAM_WIDE.position} ariaLabel="Gram-Schmidt en R3: vectores, sombras y base ortonormal">
          <WheelZoomWithModifier />
          <OrbitTarget target={narrow ? CAM_NARROW.target : CAM_WIDE.target} />
          {/* vectores de partida: llenos hasta que se usan, atenuados después */}
          {[a1, a2, a3].map((v, i) => {
            const used = (i === 0 && step >= 1) || (i === 1 && step >= 3) || (i === 2 && step >= 6);
            return (
              <group key={`a${i}`}>
                <Arrow3D to={v} color={used ? fade(colA(i), bg, 0.55) : colA(i)} width={0.03} />
                {!used && norm3(v) > 1e-6 && <Label3D at={add3(v, scale3(v, 0.28 / norm3(v)))} tex={NAMES_A[i]} />}
                <TipHandle pos={v} color={colA(i)} onSelect={() => setSel(i)} onChange={(nv) => setV(i, nv)} />
              </group>
            );
          })}
          {/* paso 2-3: sombra de a2 sobre q1 */}
          {step >= 2 && step <= 4 && foot2 && (
            <group>
              <Arrow3D to={foot2} color={t.ink2} width={0.022} />
              <DashedArrow from={a2} to={foot2} color={t.ink2} />
              {step >= 3 && gs.v[1] && <DashedArrow from={foot2} to={a2} color={colA(1)} width={2} />}
            </group>
          )}
          {step === 3 && gs.v[1] && <Arrow3D to={gs.v[1]} color={colA(1)} width={0.03} label="\vb{v}_2" />}
          {/* paso 5-6: sombra de a3 sobre el plano de q1, q2 */}
          {step >= 5 && step <= 6 && q[0] && q[1] && (
            <group>
              <PlaneSpan u={q[0]} v={q[1]} color={t.viz[0]} extent={1.9} opacity={0.1} />
              {proj3 && <Arrow3D to={proj3} color={t.ink2} width={0.022} />}
              {proj3 && <DashedArrow from={a3} to={proj3} color={t.ink2} />}
              {step === 6 && proj3 && <DashedArrow from={proj3} to={a3} color={colA(2)} width={2} />}
            </group>
          )}
          {step === 6 && gs.v[2] && <Arrow3D to={gs.v[2]} color={colA(2)} width={0.03} label="\vb{v}_3" />}
          {/* columnas de Q */}
          {[0, 1, 2].map((k) =>
            okQ(k) ? (
              <group key={`q${k}`}>
                <Arrow3D to={q[k] as Vec3} color={colA(k)} width={0.05} />
                <Label3D at={scale3(q[k] as Vec3, 1.28)} tex={NAMES_Q[k]} />
              </group>
            ) : null,
          )}
          {showGhost && exact.q[2] && (
            <group>
              <DashedArrow from={[0, 0, 0]} to={exact.q[2]} color={t.ink2} width={2} />
              <Label3D at={scale3(exact.q[2], 1.55)} tex="\vb{q}_3^{\text{exacto}}" color={t.ink2} />
            </group>
          )}
        </Scene3D>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--s-2) var(--s-4)', padding: 'var(--s-2) var(--s-2) 0', borderTop: '1px solid var(--line)', marginTop: 'var(--s-2)' }}>
        <div style={{ flex: '1 1 14rem', fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--ink)' }}>
          <RichText text={`Paso ${step}. ${STEP_LABELS[step]}`} />
          <div style={{ fontWeight: 400, color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: 4 }}>
            <RichText text={STEP_NOTES[step]} />
          </div>
        </div>
        <div style={{ flex: '0 1 auto' }}>
          <LiveTex tex={Rtex} />
        </div>
      </div>
    </Widget>
  );
}

