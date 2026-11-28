import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import {
  Widget,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Callout,
  ControlGroup,
  RichText,
  Legend,
  useThemeTokens,
  ROLE,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, Label3D, PlaneSpan } from '@/widgets/kit/Scene3D';
import { num, useElementWidth, chipStyle } from './lib';

/*
  Interactivo 2 de m04-l12: la esperanza condicional es una proyección.
  Pregunta: ¿por qué E[Y | G] es la proyección ortogonal de Y sobre las variables G-medibles?
  Con Ω = {ω₁, ω₂, ω₃} y probabilidades p, una variable es un vector (Y(ω₁), Y(ω₂), Y(ω₃)) y el producto interior de
  L² es ⟨U, V⟩ = Σ pᵢ Uᵢ Vᵢ. Se dibuja cada variable con coordenadas √(3pᵢ)·Uᵢ, una isometría que convierte ese
  producto ponderado en el euclídeo de la pantalla (salvo el factor 3). Las variables σ(X)-medibles (constantes en
  cada bloque de X) forman un plano; E[Y | X] es el pie de la perpendicular desde Y, y el residuo es ortogonal a
  todo el plano. Sin los pesos (geometría «ingenua») la proyección euclídea da el promedio sin ponderar, que no es
  E[Y | X]. Con «torre», al proyectar E[Y | X] sobre la recta de las constantes se obtiene E[Y]·1.
*/

type GKey = 'x12' | 'x23' | 'trivial' | 'total';
const GOPTS: Record<GKey, { label: string; blocks: number[][] }> = {
  x12: { label: '$X$: $\\{\\omega_1,\\omega_2\\} \\mid \\{\\omega_3\\}$', blocks: [[0, 1], [2]] },
  x23: { label: '$X$: $\\{\\omega_1\\} \\mid \\{\\omega_2,\\omega_3\\}$', blocks: [[0], [1, 2]] },
  trivial: { label: 'trivial', blocks: [[0, 1, 2]] },
  total: { label: 'todo $\\mathcal{F}$', blocks: [[0], [1], [2]] },
};

const Y_INIT: Vec3 = [1.6, -0.6, 0.9];
const P_INIT: [number, number] = [0.5, 0.2];

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3) => Math.sqrt(dot(a, a));
const unit = (a: Vec3): Vec3 => {
  const n = norm(a);
  return n < 1e-12 ? [0, 0, 0] : scale(a, 1 / n);
};

/** Proyección de Y sobre las variables constantes en cada bloque, con pesos p (la esperanza condicional). */
function condExp(y: Vec3, p: Vec3, blocks: number[][]): Vec3 {
  const z: Vec3 = [0, 0, 0];
  for (const b of blocks) {
    const pb = b.reduce((s, i) => s + p[i], 0);
    const m = b.reduce((s, i) => s + p[i] * y[i], 0) / pb;
    for (const i of b) z[i] = m;
  }
  return z;
}

/** Asa en la punta de Y: se arrastra en el plano perpendicular a la visual. */
function TipHandle({ pos, color, onChange }: { pos: Vec3; color: string; onChange: (v: Vec3) => void }) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const [hover, setHover] = useState(false);
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (controls) controls.enabled = false;
    const normal = new THREE.Vector3();
    camera.getWorldDirection(normal);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(...pos));
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const move = (ev: PointerEvent) => {
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) onChange([hit.x, hit.y, hit.z]);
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
        <sphereGeometry args={[0.1, 20, 20]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.2, 20, 20]} />
        <meshBasicMaterial color={color} transparent opacity={hover ? 0.32 : 0.14} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Fija el punto al que mira (y alrededor del cual gira) la cámara. */
function OrbitTarget({ target }: { target: Vec3 }) {
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  useEffect(() => {
    if (!controls) return;
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
  }, [controls, target[0], target[1], target[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** La rueda solo acerca la escena con Ctrl o Cmd (si no, desplaza la página). */
function WheelZoomWithModifier() {
  const controls = useThree((s) => s.controls) as unknown as { enableZoom: boolean } | null;
  useEffect(() => {
    if (!controls) return;
    controls.enableZoom = false;
    const onWheel = (e: WheelEvent) => {
      controls.enableZoom = e.ctrlKey || e.metaKey;
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    return () => window.removeEventListener('wheel', onWheel, { capture: true });
  }, [controls]);
  return null;
}

export default function L2Projection3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const t = useThemeTokens();
  const [y, setY] = useState<Vec3>(Y_INIT);
  const [pp, setPp] = useState<[number, number]>(P_INIT);
  const [g, setG] = useState<GKey>('x12');
  const [weighted, setWeighted] = useState(true);
  const [tower, setTower] = useState(false);
  const [sceneRef, sceneW] = useElementWidth<HTMLDivElement>();
  const narrow = sceneW < 520;

  const p: Vec3 = [pp[0], pp[1], Math.max(0, 1 - pp[0] - pp[1])];
  const blocks = GOPTS[g].blocks;
  const z = condExp(y, p, blocks);
  const ey = dot(p, y);
  const r = sub(y, z);

  // incrustación: con pesos, coordenadas √(3 pᵢ)·Uᵢ (isometría salvo el factor 3); sin pesos, las coordenadas tal cual
  const w: Vec3 = weighted ? (p.map((pi) => Math.sqrt(3 * pi)) as Vec3) : [1, 1, 1];
  const emb = (u: Vec3): Vec3 => [u[0] * w[0], u[1] * w[1], u[2] * w[2]];
  const unemb = (v: Vec3): Vec3 => [v[0] / w[0], v[1] / w[1], v[2] / w[2]];
  const Y = emb(y);
  const Z = emb(z);
  const ones = emb([1, 1, 1]);
  const EY = emb([ey, ey, ey]);

  // en la vista ingenua: la proyección euclídea (promedio sin ponderar), que no es E[Y | X]
  const naive = condExp(y, [1, 1, 1], blocks);
  const naiveDiffers = !weighted && norm(sub(naive, z)) > 1e-3;

  // base del subespacio (en la incrustación) para dibujar el plano o la recta
  const basis = blocks.map((b) => unit(emb([0, 1, 2].map((i) => (b.includes(i) ? 1 : 0)) as Vec3)));
  const inner = (u: Vec3, v: Vec3) => p[0] * u[0] * v[0] + p[1] * u[1] * v[1] + p[2] * u[2] * v[2];
  const blockDots = blocks.map((b) => inner(r, [0, 1, 2].map((i) => (b.includes(i) ? 1 : 0)) as Vec3));
  const ey2 = inner(y, y);
  const ez2 = inner(z, z);
  const er2 = inner(r, r);

  // marca de ángulo recto en Z, con lados a lo largo del residuo y de una dirección del subespacio
  const R = sub(Y, Z);
  const rHat = unit(R);
  const inPlane = unit(norm(Z) > 0.2 ? Z : basis[0]);
  const a = 0.22;
  // la marca de ángulo recto solo tiene sentido con la geometría de L² (en la ingenua el ángulo no es recto)
  const showRight = weighted && norm(R) > 0.3 && blocks.length < 3;
  const corner = [add(Z, scale(inPlane, a)), add(add(Z, scale(inPlane, a)), scale(rHat, a)), add(Z, scale(rHat, a))] as Vec3[];

  const setP = (i: 0 | 1, v: number) => {
    const other = pp[1 - i];
    const val = Math.min(v, 0.95 - other);
    setPp(i === 0 ? [val, other] : [other, val]);
  };
  const reset = () => {
    setY(Y_INIT);
    setPp(P_INIT);
    setG('x12');
    setWeighted(true);
    setTower(false);
  };

  const tip = (v: Vec3, k = 0.3): Vec3 => (norm(v) < 1e-6 ? v : add(v, scale(v, k / norm(v))));
  const zLabel = g === 'trivial' ? '\\E[Y]' : g === 'total' ? 'Y' : '\\E[Y \\given X]';

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={tr("Arrastra la punta de $Y$ o usa los deslizadores; gira la escena arrastrando el fondo (Ctrl + rueda acerca).", "Drag the tip of $Y$ or use the sliders; rotate the scene by dragging the background (Ctrl + wheel zooms).")}
      controls={
        <>
          <Segmented label={tr("Información $\\mathcal{G}$", "Information $\\mathcal{G}$")} value={g} onChange={setG} options={(Object.keys(GOPTS) as GKey[]).map((k) => ({ value: k, label: k === 'total' ? tr(GOPTS[k].label, 'all $\\mathcal{F}$') : GOPTS[k].label }))} />
          <ControlGroup title={tr("Probabilidades", "Probabilities")}>
            <Slider label="$p_1$" value={pp[0]} min={0.05} max={0.9} step={0.01} onChange={(v) => setP(0, v)} color={ROLE.e1} />
            <Slider label="$p_2$" value={pp[1]} min={0.05} max={0.9} step={0.01} onChange={(v) => setP(1, v)} color={ROLE.e2} />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ font: '500 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>
                <RichText text={`$p_3 = ${num(p[2], 2)}$`} />
              </span>
              <button type="button" style={chipStyle} onClick={() => setPp([1 / 3, 1 / 3])}>
                {tr("Uniforme", "Uniform")}</button>
            </div>
          </ControlGroup>
          <ControlGroup title="Variable $Y$">
            {[0, 1, 2].map((i) => (
              <Slider key={i} label={`$Y(\\omega_${i + 1})$`} value={y[i]} min={-2} max={2} step={0.05} color={ROLE.u} onChange={(v) => setY(y.map((c, j) => (j === i ? v : c)) as Vec3)} />
            ))}
          </ControlGroup>
          <Toggle label={tr("Geometría de $L^2$", "$L^2$ geometry")} checked={weighted} onChange={setWeighted} />
          <Toggle label={tr("Torre: proyectar después sobre las constantes", "Tower: then project onto constants")} checked={tower} onChange={setTower} color={ROLE.e3} />
        </>
      }
      readouts={
        <>
          <Readout label="$Z$" value={`(${z.map((c) => num(c, 2)).join(', ')})`} color={ROLE.w} emphasis />
          {blocks.length < 3 && <Readout label={tr("$\\E[(Y - Z)\\,\\ind_B]$ por bloque", "$\\E[(Y - Z)\\,\\ind_B]$ per block")} value={blockDots.map((d) => num(d, 4)).join(',  ')} />}
          <Readout label="$\E[Y^2]$" value={num(ey2, 3)} />
          <Readout label="$\E[Z^2] + \E[(Y - Z)^2]$" value={`${num(ez2, 3)} + ${num(er2, 3)}`} />
          <Readout label={tr("$\\E[Z]$ y $\\E[Y]$", "$\\E[Z]$ and $\\E[Y]$")} value={(locale === 'en' ? `${num(dot(p, z), 3)} and ${num(ey, 3)}` : `${num(dot(p, z), 3)} y ${num(ey, 3)}`)} />
          {naiveDiffers && (
            <Callout tone="warn">
              <RichText text={(locale === 'en' ? `Without weights the residual does not look perpendicular to the plane: the Euclidean perpendicular lands at $(${naive.map((c) => num(c, 2)).join(', ')})$, the unweighted mean, which is not $\\E[Y \\given X]$.` : `Sin los pesos, el residuo no se ve perpendicular al plano: la perpendicular euclídea cae en $(${naive.map((c) => num(c, 2)).join(', ')})$, el promedio sin ponderar, que no es $\\E[Y \\given X]$.`)} />
            </Callout>
          )}
          {!naiveDiffers && tower && (
            <Callout tone="good">
              <RichText text={tr("Proyectar $Y$ sobre el plano y después sobre la recta de las constantes da $\\E[Y]\\,\\mathbf{1}$, lo mismo que proyectar $Y$ directamente: es la torre, $\\E[\\E[Y \\given X]] = \\E[Y]$.", "Projecting $Y$ onto the plane and then onto the line of constants gives $\\E[Y]\\,\\mathbf{1}$, the same as projecting $Y$ directly: the tower property, $\\E[\\E[Y \\given X]] = \\E[Y]$.")} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend
          items={[
            { label: '$Y$', color: ROLE.u, kind: 'arrow' },
            { label: `$${zLabel}$`, color: ROLE.w, kind: 'arrow' },
            { label: tr("residuo $Y - Z$", "residual $Y - Z$"), color: 'var(--ink-2)', kind: 'dash' },
            { label: tr("variables $\\mathcal{G}$-medibles", "$\\mathcal{G}$-measurable variables"), color: 'var(--viz-4)', kind: 'area' },
            ...(tower ? [{ label: '$\\E[Y]\\,\\mathbf{1}$', color: ROLE.e3, kind: 'arrow' as const }] : []),
          ]}
        />
      </div>
      <div ref={sceneRef}>
        <Scene3D key={narrow ? 'n' : 'w'} height={narrow ? 380 : 580} extent={2} grid={false} axisLabels={false} camera={narrow ? [0.55, -5.8, 3.2] : [0.45, -5.0, 2.8]} ariaLabel={tr("Y, su proyección sobre el subespacio de variables G-medibles y el residuo perpendicular", "Y, its projection onto the G-measurable subspace, and perpendicular residual")}>
          <WheelZoomWithModifier />
          <OrbitTarget target={[0.5, 0.2, 0.45]} />
          <Label3D at={[2.85, 0, 0]} tex="\omega_1" color={t.ink2} />
          <Label3D at={[0, 2.85, 0]} tex="\omega_2" color={t.ink2} />
          <Label3D at={[0.3, 0, 2.35]} tex="\omega_3" color={t.ink2} />
          {/* recta de las constantes */}
          <Line points={[scale(unit(ones), -3.2), scale(unit(ones), 3.2)]} color={t.ink3} lineWidth={1.2} dashed dashSize={0.08} gapSize={0.06} />
          {blocks.length === 2 && <PlaneSpan u={basis[0]} v={basis[1]} color={t.viz[3]} extent={1.9} opacity={0.17} />}
          {blocks.length === 1 && <Line points={[scale(basis[0], -3.2), scale(basis[0], 3.2)]} color={t.viz[3]} lineWidth={3} />}
          <Arrow3D to={Y} color={t.viz[0]} width={0.04} />
          <Label3D at={tip(Y)} tex="Y" color={t.viz[0]} />
          {norm(Z) > 1e-3 && <Arrow3D to={Z} color={t.viz[4]} width={0.042} />}
          {norm(Z) > 0.25 && <Label3D at={tip(Z, 0.42)} tex={zLabel} color={t.viz[4]} />}
          {norm(R) > 1e-3 && <Line points={[Z, Y]} color={t.ink2} lineWidth={2} dashed dashSize={0.09} gapSize={0.06} />}
          {showRight && <Line points={corner} color={t.ink2} lineWidth={1.4} />}
          {naiveDiffers && (
            <group>
              <Line points={[emb(naive), Y]} color={t.viz[7]} lineWidth={1.4} dashed dashSize={0.05} gapSize={0.05} />
              <mesh position={emb(naive)}>
                <sphereGeometry args={[0.07, 16, 16]} />
                <meshStandardMaterial color={t.viz[7]} />
              </mesh>
            </group>
          )}
          {tower && (
            <group>
              <Arrow3D to={EY} color={t.viz[6]} width={0.035} />
              <Line points={[Z, EY]} color={t.viz[6]} lineWidth={1.4} dashed dashSize={0.06} gapSize={0.05} />
            </group>
          )}
          <TipHandle
            pos={Y}
            color={t.viz[0]}
            onChange={(v) => {
              const u = unemb(v).map((c) => Math.max(-2, Math.min(2, Math.round(c * 20) / 20))) as Vec3;
              setY(u);
            }}
          />
        </Scene3D>
      </div>
    </Widget>
  );
}
