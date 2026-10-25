import { useEffect, useMemo, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Line } from '@react-three/drei';
import * as THREE from 'three';
import { renderTex } from '@/components/math/Tex';
import { useThemeTokens } from './theme';
import type { Vec3 } from './math';
import styles from './kit.module.css';

/*
  Escenas 3D con react-three-fiber. Convención matemática: el eje z apunta hacia arriba.
  Los colores se resuelven del tema (WebGL no entiende var()). Úsalo solo cuando el 3D enseñe algo
  que el 2D no puede (superficies, espacios de dimensión 3, rotaciones en el espacio).
*/

export interface Scene3DProps {
  children?: ReactNode;
  height?: number;
  /** posición inicial de la cámara */
  camera?: Vec3;
  /** extensión de ejes y rejilla */
  extent?: number;
  grid?: boolean;
  axes?: boolean;
  /** rótulos x, y, z en los extremos de los ejes */
  axisLabels?: boolean;
  /** rotación automática lenta */
  autoRotate?: boolean;
  ariaLabel?: string;
}

export function Scene3D({ children, height = 420, camera = [6, -8, 5], extent = 4, grid = true, axes = true, axisLabels = true, autoRotate = false, ariaLabel }: Scene3DProps) {
  const t = useThemeTokens();
  return (
    <div className={styles.scene3d} style={{ height }} role="img" aria-label={ariaLabel}>
      <Canvas
        camera={{ position: camera, up: [0, 0, 1], fov: 40, near: 0.1, far: 200 }}
        dpr={[1, 2]}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        onCreated={({ scene }) => {
          scene.background = null;
        }}
      >
        <ambientLight intensity={0.75} />
        <directionalLight position={[5, -4, 8]} intensity={0.9} />
        <directionalLight position={[-6, 5, 3]} intensity={0.3} />
        {grid && <GridXY extent={extent} color={t.grid} />}
        {axes && <Axes3D extent={extent} color={t.axis} labelColor={t.ink2} labels={axisLabels} />}
        <CameraSync position={camera} />
        {children}
        <OrbitControls makeDefault enableDamping dampingFactor={0.12} autoRotate={autoRotate} autoRotateSpeed={0.6} />
      </Canvas>
    </div>
  );
}

function GridXY({ extent, color }: { extent: number; color: string }) {
  const lines = useMemo(() => {
    const out: [Vec3, Vec3][] = [];
    for (let k = -extent; k <= extent; k++) {
      out.push([[k, -extent, 0], [k, extent, 0]]);
      out.push([[-extent, k, 0], [extent, k, 0]]);
    }
    return out;
  }, [extent]);
  return (
    <group>
      {lines.map(([a, b], i) => (
        <Line key={i} points={[a, b]} color={color} lineWidth={1} transparent opacity={0.8} />
      ))}
    </group>
  );
}

/** Aplica la prop camera también después de montar (por ejemplo, otra cámara en móvil). */
function CameraSync({ position }: { position: Vec3 }) {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(position[0], position[1], position[2]);
    camera.lookAt(0, 0, 0);
  }, [camera, position[0], position[1], position[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function Axes3D({ extent, color, labelColor, labels = true }: { extent: number; color: string; labelColor: string; labels?: boolean }) {
  const e = extent + 0.6;
  return (
    <group>
      <Line points={[[-e, 0, 0], [e, 0, 0]]} color={color} lineWidth={1.5} />
      <Line points={[[0, -e, 0], [0, e, 0]]} color={color} lineWidth={1.5} />
      <Line points={[[0, 0, -e], [0, 0, e]]} color={color} lineWidth={1.5} />
      {labels && (
        <>
          <Label3D at={[e + 0.3, 0, 0]} tex="x" color={labelColor} />
          <Label3D at={[0, e + 0.3, 0]} tex="y" color={labelColor} />
          <Label3D at={[0, 0, e + 0.3]} tex="z" color={labelColor} />
        </>
      )}
    </group>
  );
}

/**
 * Etiqueta KaTeX anclada a un punto 3D. Se proyecta en cada fotograma sobre un elemento HTML superpuesto
 * (sin raíces React adicionales, que con React 19 dan condiciones de carrera al desmontar).
 */
export function Label3D({ at, tex, text, color }: { at: Vec3; tex?: string; text?: string; color?: string }) {
  const { gl, camera, size } = useThree();
  const el = useMemo(() => (typeof document === 'undefined' ? null : document.createElement('div')), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    const parent = gl.domElement.parentElement;
    if (!el || !parent) return;
    el.className = styles.label3d;
    parent.appendChild(el);
    return () => el.remove();
  }, [gl, el]);
  useEffect(() => {
    if (!el) return;
    el.innerHTML = tex ? renderTex(tex) : '';
    if (!tex) el.textContent = text ?? '';
    el.style.color = color ?? 'var(--ink)';
  }, [el, tex, text, color]);
  useFrame(() => {
    if (!el) return;
    v.set(at[0], at[1], at[2]).project(camera);
    const x = ((v.x + 1) / 2) * size.width;
    const y = ((1 - v.y) / 2) * size.height;
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    el.style.visibility = v.z > 1 ? 'hidden' : 'visible';
  });
  return null;
}

/** Flecha 3D desde `from` hasta `to`. color: hex resuelto (usa useThemeTokens().viz[i]). */
export function Arrow3D({ from = [0, 0, 0], to, color, width = 0.045, label }: { from?: Vec3; to: Vec3; color: string; width?: number; label?: string }) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return { position: a, quaternion: q, length: len };
  }, [from[0], from[1], from[2], to[0], to[1], to[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (length < 1e-6) return null;
  const head = Math.min(0.32, length * 0.35);
  return (
    <group position={position} quaternion={quaternion}>
      <mesh position={[0, (length - head) / 2, 0]}>
        <cylinderGeometry args={[width, width, length - head, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.55} roughness={0.6} />
      </mesh>
      <mesh position={[0, length - head / 2, 0]}>
        <coneGeometry args={[width * 2.8, head, 24]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.55} roughness={0.6} />
      </mesh>
      {label && <Label3D at={[0, length + 0.25, 0]} tex={label} />}
    </group>
  );
}

/** Superficie z = f(x, y) coloreada por altura con una rampa (por defecto la secuencial del tema). */
export function Surface({ f, x = [-3, 3], y = [-3, 3], resolution = 60, colors, opacity = 1, wireframe = false }: { f: (x: number, y: number) => number; x?: [number, number]; y?: [number, number]; resolution?: number; colors?: string[]; opacity?: number; wireframe?: boolean }) {
  const t = useThemeTokens();
  // rampa secuencial sin los extremos: el más claro se confunde con el fondo y el más oscuro apaga el sombreado
  const ramp = colors ?? t.seq.slice(1, 6);
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(x[1] - x[0], y[1] - y[0], resolution, resolution);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const zs: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i) + (x[0] + x[1]) / 2;
      const py = pos.getY(i) + (y[0] + y[1]) / 2;
      const z = f(px, py);
      pos.setXYZ(i, px, py, Number.isFinite(z) ? z : 0);
      zs.push(z);
    }
    const zmin = Math.min(...zs.filter(Number.isFinite));
    const zmax = Math.max(...zs.filter(Number.isFinite));
    const cols = new Float32Array(pos.count * 3);
    const cs = ramp.map((c) => new THREE.Color(c));
    for (let i = 0; i < pos.count; i++) {
      const u = zmax > zmin ? (zs[i] - zmin) / (zmax - zmin) : 0.5;
      const k = Math.min(cs.length - 2, Math.floor(u * (cs.length - 1)));
      const c = cs[k].clone().lerp(cs[k + 1], u * (cs.length - 1) - k);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.computeVertexNormals();
    return g;
  }, [f, x[0], x[1], y[0], y[1], resolution, ramp.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh geometry={geom}>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} transparent={opacity < 1} opacity={opacity} roughness={0.65} wireframe={wireframe} />
    </mesh>
  );
}

/** Nube de puntos 3D. */
export function Points3D({ points, color, size = 0.06 }: { points: Vec3[]; color: string; size?: number }) {
  return (
    <group>
      {points.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[size, 12, 12]} />
          <meshStandardMaterial color={color} />
        </mesh>
      ))}
    </group>
  );
}

/** Curva 3D (trayectorias, curvas paramétricas). */
export function Curve3D({ points, color, width = 2 }: { points: Vec3[]; color: string; width?: number }) {
  return <Line points={points} color={color} lineWidth={width} />;
}

/** Plano que pasa por el origen generado por dos vectores (o con normal dada), semitransparente. */
export function PlaneSpan({ u, v, color, extent = 3, opacity = 0.18 }: { u: Vec3; v: Vec3; color: string; extent?: number; opacity?: number }) {
  const geom = useMemo(() => {
    const a = new THREE.Vector3(...u).multiplyScalar(extent);
    const b = new THREE.Vector3(...v).multiplyScalar(extent);
    const pts = [a.clone().add(b), a.clone().sub(b), a.clone().negate().sub(b), a.clone().negate().add(b)];
    const g = new THREE.BufferGeometry().setFromPoints([pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]]);
    g.computeVertexNormals();
    return g;
  }, [u.join(), v.join(), extent]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh geometry={geom}>
      <meshStandardMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}
