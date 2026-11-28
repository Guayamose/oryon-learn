import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import {
  Widget,
  Segmented,
  Button,
  MatrixInput,
  Readout,
  Callout,
  ControlGroup,
  Legend,
  RichText,
  useThemeTokens,
  type Vec3,
} from '@/widgets/kit';
import { Scene3D, Arrow3D, PlaneSpan, Label3D } from '@/widgets/kit/Scene3D';
import { C, fixU, dot3, add3, sub3, scale3, norm3, orthonormalSpan, completeBasis, useElementWidth, type V3 } from './lib';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

/*
  Complemento ortogonal en R³ y los cuatro subespacios.
  Pregunta: ¿cómo se reparte R³ entre un subespacio W y su complemento W⊥?
  W es el espacio fila de una matriz A de 1 o 2 filas; W⊥ es su núcleo N(A). Cada vector v se parte de forma
  única en v = w + w⊥ con w ∈ W y w⊥ ∈ W⊥, las dos piezas son perpendiculares (Pitágoras) y las dimensiones
  suman 3. Si las filas son dependientes, W baja de dimensión y W⊥ sube a la vez.
*/

const EXT = 3;
// con una fila se conserva la primera de las dos: el plano W pasa a ser su recta
const ROWS1: number[][] = [[1, 0, 1]];
const ROWS2: number[][] = [
  [1, 0, 1],
  [0, 1, 1],
];
const V_PRESETS: V3[] = [
  [0.5, -1.5, 2.5],
  [2, 1.5, -0.5],
  [-1.5, 0.5, 2],
  [1, -2, -1],
];

/** La rueda solo hace zoom con Ctrl o Cmd (o pellizcando): sin modificador, la página se desplaza. */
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

/** Asa arrastrable en la punta de v: se mueve en el plano perpendicular a la visual que pasa por ella. */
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
    const clampC = (x: number) => Math.max(-EXT, Math.min(EXT, Math.round(x * 10) / 10));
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
        <sphereGeometry args={[0.14, 20, 20]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.27, 20, 20]} />
        <meshBasicMaterial color={color} transparent opacity={hover ? 0.32 : 0.16} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Subespacio de dimensión 1 (recta) o 2 (plano) dado por una base ortonormal; dimensión 0 o 3 no se dibuja. */
function Subspace({ basis, color, extent = 2.7 }: { basis: V3[]; color: string; extent?: number }) {
  if (basis.length === 1) {
    const q = basis[0];
    return <Line points={[scale3(q, -extent), scale3(q, extent)]} color={color} lineWidth={3.5} transparent opacity={0.85} />;
  }
  if (basis.length === 2) {
    const [a, b] = basis;
    const e = extent;
    const corners: V3[] = [add3(scale3(a, e), scale3(b, e)), add3(scale3(a, e), scale3(b, -e)), add3(scale3(a, -e), scale3(b, -e)), add3(scale3(a, -e), scale3(b, e))];
    return (
      <group>
        <PlaneSpan u={a} v={b} color={color} extent={e} opacity={0.16} />
        <Line points={[...corners, corners[0]]} color={color} lineWidth={1.2} transparent opacity={0.55} />
      </group>
    );
  }
  return null;
}

export default function ComplementR3({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const t = useThemeTokens();
  const [k, setK] = useState<'1' | '2'>('2');
  const [rows, setRows] = useState<number[][]>(ROWS2);
  const [v, setV] = useState<Vec3>(V_PRESETS[0]);
  const [vi, setVi] = useState(0);
  const [sceneRef, sceneW] = useElementWidth<HTMLDivElement>(640);
  const narrow = sceneW < 520;

  const qW = useMemo(() => orthonormalSpan(rows.map((r) => [r[0], r[1], r[2]] as V3)), [rows]);
  const r = qW.length;
  const qPerp = useMemo(() => completeBasis(qW).slice(r), [qW, r]);
  const vv = v as V3;
  const w = qW.reduce<V3>((acc, q) => add3(acc, scale3(q, dot3(vv, q))), [0, 0, 0]);
  const wp = sub3(vv, w);
  const Av = rows.map((row) => row[0] * wp[0] + row[1] * wp[1] + row[2] * wp[2]);

  const changeK = (val: '1' | '2') => {
    setK(val);
    setRows(val === '1' ? ROWS1 : ROWS2);
  };
  const reset = () => {
    setK('2');
    setRows(ROWS2);
    setV(V_PRESETS[0]);
    setVi(0);
  };
  const nextV = () => {
    const i = (vi + 1) % V_PRESETS.length;
    setVi(i);
    setV(V_PRESETS[i]);
  };
  const makeDependent = () => {
    if (rows.length < 2) return;
    setRows([rows[0], rows[0].map((c) => Math.round(-2 * c * 10) / 10)]);
  };

  const cW = t.viz[0];
  const cP = t.viz[7];
  const cV = t.viz[4];
  const rowColors = [t.viz[1], t.viz[1]];
  const dimLabel = (d: number) => ['$\\{\\vb{0}\\}$', english ? 'a line' : 'una recta', english ? 'a plane' : 'un plano', english ? 'all of $\\R^3$' : 'todo $\\R^3$'][d];
  const dimensions = english ? ['point', 'line', 'plane', 'space'] : ['punto', 'recta', 'plano', 'espacio'];
  const off = (p: V3, s = 0.32): V3 => (norm3(p) > 1e-6 ? add3(p, scale3(p, s / norm3(p))) : p);
  // cámara a unos 55° de la normal del plano por defecto: se ven a la vez el plano W y la recta W⊥
  const cam: Vec3 = narrow ? [4.2, -11.8, 6.4] : [3.4, -9.6, 5.1];

  return (
    <Widget
      locale={locale}
      hint={english ? 'Drag the background to rotate the scene; drag the tip of $\\vb{v}$ or click “Another $\\vb{v}$”. Edit the rows of $\\mat{A}$.' : 'Gira la escena arrastrando el fondo; arrastra la punta de $\\vb{v}$ o pulsa «Otro $\\vb{v}$». Edita las filas de $\\mat{A}$.'}
      onReset={reset}
      controls={
        <>
          <Segmented
            label={english ? 'Rows of $\\mat{A}$' : 'Filas de $\\mat{A}$'}
            value={k}
            onChange={changeK}
            options={[
              { value: '1', label: english ? 'One row' : 'Una fila' },
              { value: '2', label: english ? 'Two rows' : 'Dos filas' },
            ]}
          />
          <MatrixInput value={rows} onChange={setRows} step={0.1} digits={1} name="A" />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Button onClick={nextV}>
              <RichText text={english ? 'Another $\\vb{v}$' : 'Otro $\\vb{v}$'} />
            </Button>
            {k === '2' && <Button onClick={makeDependent}>{english ? 'Dependent rows' : 'Filas dependientes'}</Button>}
          </div>
        </>
      }
      readouts={
        <>
          <ControlGroup title={english ? 'Dimensions' : 'Dimensiones'}>
            <Readout label="$\dim W = \rank \mat{A}$" value={`${r} (${dimensions[r]})`} color={C.x} />
            <Readout label="$\dim W^\perp$" value={`${3 - r} (${dimensions[3 - r]})`} color={C.y} />
          </ControlGroup>
          <ControlGroup title={english ? 'Decomposition' : 'Descomposición'}>
            <Readout label="$\inner{\vb{w}}{\vb{w}^\perp}$" value={fixU(dot3(w, wp), 3)} emphasis />
            <Readout label="$\norm{\vb{v}}^2$" value={fixU(dot3(vv, vv), 3)} color={C.result} />
            <Readout label="$\norm{\vb{w}}^2 + \norm{\vb{w}^\perp}^2$" value={fixU(dot3(w, w) + dot3(wp, wp), 3)} />
            <Readout label="$\mat{A}\vb{w}^\perp$" value={`(${Av.map((c) => fixU(c, 2)).join(', ')})`} />
          </ControlGroup>
          <Callout tone={r < rows.length ? 'warn' : 'info'}>
            <RichText
              text={
                r < rows.length
                  ? (english ? `Dependent rows: $W$ is only ${dimLabel(r)} and $W^\\perp = \\nullsp(\\mat{A})$ grows to ${dimLabel(3 - r)}.` : `Filas dependientes: $W$ es solo ${dimLabel(r)} y $W^\\perp = \\nullsp(\\mat{A})$ crece hasta ${dimLabel(3 - r)}.`)
                  : (english ? 'Every row of $\\mat{A}$ is perpendicular to $W^\\perp$: therefore $\\mat{A}\\vb{w}^\\perp = \\vb{0}$ and $\\nullsp(\\mat{A}) = \\col(\\mat{A}\\T)^\\perp$.' : 'Cada fila de $\\mat{A}$ es perpendicular a $W^\\perp$: por eso $\\mat{A}\\vb{w}^\\perp = \\vb{0}$ y $\\nullsp(\\mat{A}) = \\col(\\mat{A}\\T)^\\perp$.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 2px 8px' }}>
        <Legend
          items={[
            { label: english ? '$W = \\col(\\mat{A}\\T)$, row space' : '$W = \\col(\\mat{A}\\T)$, espacio fila', color: C.x, kind: 'area' },
            { label: '$W^\\perp = \\nullsp(\\mat{A})$', color: C.y, kind: 'area' },
            { label: english ? 'rows of $\\mat{A}$' : 'filas de $\\mat{A}$', color: C.b1, kind: 'arrow' },
            { label: '$\\vb{v} = \\vb{w} + \\vb{w}^\\perp$', color: C.result, kind: 'arrow' },
          ]}
        />
      </div>
      <div ref={sceneRef}>
        <Scene3D key={narrow ? 'n' : 'w'} height={narrow ? 380 : 440} extent={EXT} camera={cam} ariaLabel={english ? 'A subspace of R3, its orthogonal complement, and the decomposition of a vector' : 'Un subespacio de R3, su complemento ortogonal y la descomposición de un vector'}>
          <WheelZoomWithModifier />
          <Subspace basis={qW} color={cW} />
          <Subspace basis={qPerp} color={cP} />
          {rows.map((row, i) =>
            norm3(row as V3) > 1e-6 ? (
              <group key={i}>
                <Arrow3D to={row as Vec3} color={rowColors[i]} width={0.032} />
                <Label3D at={off(row as V3)} tex={`\\tilde{\\vb{a}}_{${i + 1}}`} />
              </group>
            ) : null,
          )}
          {norm3(w) > 0.05 && (
            <>
              <Arrow3D to={w as Vec3} color={cW} width={0.04} />
              <Label3D at={off(w)} tex="\vb{w}" />
            </>
          )}
          {norm3(wp) > 0.05 && (
            <>
              <Arrow3D to={wp as Vec3} color={cP} width={0.04} />
              <Label3D at={off(wp)} tex="\vb{w}^\perp" />
            </>
          )}
          {norm3(w) > 0.05 && norm3(wp) > 0.05 && (
            <>
              <Line points={[w, vv]} color={t.ink3} lineWidth={1.4} dashed dashSize={0.1} gapSize={0.07} />
              <Line points={[wp, vv]} color={t.ink3} lineWidth={1.4} dashed dashSize={0.1} gapSize={0.07} />
            </>
          )}
          <Arrow3D to={v} color={cV} width={0.05} />
          <Label3D at={off(vv, 0.45)} tex="\vb{v}" />
          <TipHandle pos={v} color={cV} onChange={setV} />
        </Scene3D>
      </div>
    </Widget>
  );
}
