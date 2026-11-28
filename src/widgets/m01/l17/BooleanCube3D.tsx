import { useMemo, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { Widget, Segmented, Select, Slider, Button, Toggle, Readout, Callout, RichText, useThemeTokens, useAnimationFrame, useNarrow, type Vec3 } from '@/widgets/kit';
import { Scene3D, Label3D } from '@/widgets/kit/Scene3D';
import { type Cube, bitsOf, cubeDim, cubeKey, cubePieces, cubeTex, cubeVertices, essentialPrimes, kLayout, minimalCovers, primeImplicants, sameCube, sopTex } from './lib';

/*
  Interactivo 1 de m01-l17: funciones booleanas sobre el hipercubo.
  Pregunta: ¿qué son, geométricamente, una función booleana, un término producto y un mapa de Karnaugh?
  Los vértices de {0,1}^n son las entradas; pulsar un vértice cambia f en él. Los implicantes primos se dibujan como
  subcubos (aristas, caras, cubos) y el deslizador «Desplegar» lleva cada vértice a su celda del mapa de Karnaugh:
  las aristas que se estiran de lado a lado del mapa son las adyacencias que el mapa representa pegando los bordes.
  Con n = 4 se ve una proyección del teseracto: dos cubos (a = 0 y a = 1) unidos vértice a vértice.
*/

type N = 3 | 4;
type PresetKey = 'maj' | 'avbc' | 'ciclica' | 'paridad3' | 'texto' | 'ciclica4' | 'esquinas' | 'paridad4';

const PRESETS: Record<PresetKey, { n: N; label: string; ones: number[] }> = {
  maj: { n: 3, label: 'Mayoría de a, b, c', ones: [3, 5, 6, 7] },
  avbc: { n: 3, label: 'a ∨ b̄c', ones: [1, 4, 5, 6, 7] },
  ciclica: { n: 3, label: 'Núcleo cíclico', ones: [0, 1, 2, 5, 6, 7] },
  paridad3: { n: 3, label: 'Paridad a ⊕ b ⊕ c', ones: [1, 2, 4, 7] },
  texto: { n: 4, label: 'Ejemplo del texto', ones: [0, 1, 2, 5, 8, 9, 10] },
  ciclica4: { n: 4, label: 'Núcleo cíclico de 4 variables', ones: [1, 2, 4, 5, 6, 8, 9, 10] },
  esquinas: { n: 4, label: 'Esquinas y centro: b̄d̄ ∨ bd', ones: [0, 2, 8, 10, 5, 7, 13, 15] },
  paridad4: { n: 4, label: 'Paridad de 4 variables', ones: [1, 2, 4, 7, 8, 11, 13, 14] },
};
const DIM_WORD = ['vértice', 'arista', 'cara', 'cubo', 'teseracto'];
const PI_VIZ = [1, 2, 6, 4, 3, 5, 7, 0]; // índices de useThemeTokens().viz: naranja, aguamarina, violeta, magenta, amarillo, verde, rojo, azul
const PI_CSS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)', 'var(--viz-1)'];

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (t: number) => t * t * (3 - 2 * t);

const TWIN: Vec3 = [1.45, 0.55, 0.75];

/** Posición en el cubo (n = 3) o en la proyección del teseracto (n = 4). */
function cubePos(x: number, n: N): Vec3 {
  if (n === 3) {
    const a = (x >> 2) & 1;
    const b = (x >> 1) & 1;
    const c = x & 1;
    return [2 * b - 1, 2 * c - 1, 2 * a - 1];
  }
  // dos cubos de 3 variables (a = 0 y a = 1) desplazados en diagonal; las aristas de a unen cada vértice con su gemelo
  const a = (x >> 3) & 1;
  const b = (x >> 2) & 1;
  const c = (x >> 1) & 1;
  const d = x & 1;
  const sg = 2 * a - 1;
  return [(2 * c - 1) * 0.95 + sg * TWIN[0], (2 * d - 1) * 0.95 + sg * TWIN[1], (2 * b - 1) * 0.95 + sg * TWIN[2]];
}

const CELL = { 3: 1.15, 4: 1.0 } as const;

/** Centro de la celda del mapa de Karnaugh, en el plano z = 0. */
function mapPos(x: number, n: N): Vec3 {
  const L = kLayout(n);
  const [r, c] = L.cell(x);
  const s = CELL[n];
  return [(c - (L.cols - 1) / 2) * s, ((L.rows - 1) / 2 - r) * s, 0];
}

function quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.computeVertexNormals();
  return g;
}

function Face({ pts, color, opacity }: { pts: [Vec3, Vec3, Vec3, Vec3]; color: string; opacity: number }) {
  const geom = useMemo(() => quad(...pts), [pts.flat().join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  if (opacity < 0.01) return null;
  return (
    <mesh geometry={geom}>
      <meshBasicMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

export default function BooleanCube3D({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const tk = useThemeTokens();
  const narrow = useNarrow();
  const [n, setN] = useState<N>(3);
  const [preset, setPreset] = useState<PresetKey | 'custom'>('maj');
  const [ones, setOnes] = useState<number[]>(PRESETS.maj.ones);
  const [t, setT] = useState(0);
  const [anim, setAnim] = useState<0 | 1 | null>(null);
  const [showPI, setShowPI] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const downAt = useRef<[number, number] | null>(null);

  useAnimationFrame(
    (_now, dt) => {
      if (anim === null) return;
      const step = Math.min(dt, 0.05) / 1.6;
      const next = anim === 1 ? Math.min(1, t + step) : Math.max(0, t - step);
      setT(next);
      if (next === anim) setAnim(null);
    },
    anim !== null,
  );

  const primes = useMemo(() => primeImplicants(n, ones), [n, ones]);
  const mins = useMemo(() => minimalCovers(n, ones, primes), [n, ones, primes]);
  const ess = useMemo(() => essentialPrimes(ones, primes), [ones, primes]);
  const L = kLayout(n);
  const N2 = 1 << n;
  const st = smooth(t);
  const P = (x: number): Vec3 => lerp3(cubePos(x, n), mapPos(x, n), st);

  const isMapAdj = (x: number, y: number) => {
    const [r1, c1] = L.cell(x);
    const [r2_, c2] = L.cell(y);
    return Math.abs(r1 - r2_) + Math.abs(c1 - c2) === 1;
  };
  const edges = useMemo(() => {
    const out: [number, number][] = [];
    for (let x = 0; x < N2; x++) for (let k = 0; k < n; k++) if (!((x >> k) & 1)) out.push([x, x | (1 << k)]);
    return out;
  }, [n, N2]);

  const loadPreset = (k: PresetKey) => {
    setPreset(k);
    setN(PRESETS[k].n);
    setOnes(PRESETS[k].ones);
    setHover(null);
  };
  const toggle = (x: number) => {
    setOnes((o) => (o.includes(x) ? o.filter((y) => y !== x) : [...o, x].sort((a, b) => a - b)));
    setPreset('custom');
  };

  // cámara: en perspectiva para el cubo, casi cenital para el mapa
  // la cámara no mira por la diagonal (1, −1, 1): así 110 no tapa a 001
  const camCube: Vec3 = n === 3 ? (narrow ? [2.9, -6.6, 3.1] : [2.4, -5.5, 2.6]) : narrow ? [3.4, -9.8, 4.6] : [3.0, -8.6, 3.5];
  const camMap: Vec3 = n === 3 ? (narrow ? [0, -1.4, 9.6] : [0, -1.1, 7.6]) : narrow ? [0, -1.2, 8.6] : [0, -1.3, 8.6];
  const cam = lerp3(camCube, camMap, st).map((v) => Math.round(v * 100) / 100) as Vec3;

  const hexPI = (i: number) => tk.viz[PI_VIZ[i % PI_VIZ.length]];
  const vr = n === 3 ? 0.13 : 0.1;
  const s = CELL[n];

  // contorno de los trozos de un implicante en el mapa (con prolongación más allá del borde si da la vuelta)
  const pieceLoops = (c: Cube, inset: number): Vec3[][] =>
    cubePieces(c, n, L).map((p) => {
      const ext = 0.22 * s;
      const x0 = (p.c0 - L.cols / 2) * s + inset - (p.wrapL ? ext + inset : 0);
      const x1 = (p.c1 + 1 - L.cols / 2) * s - inset + (p.wrapR ? ext + inset : 0);
      const y1 = (L.rows / 2 - p.r0) * s - inset + (p.wrapT ? ext + inset : 0);
      const y0 = (L.rows / 2 - p.r1 - 1) * s + inset - (p.wrapB ? ext + inset : 0);
      const z = 0.02;
      return [
        [x0, y0, z],
        [x1, y0, z],
        [x1, y1, z],
        [x0, y1, z],
        [x0, y0, z],
      ];
    });

  // caras de dimensión 2 de un subcubo
  const facesOf = (c: Cube): [number, number, number, number][] => {
    const free: number[] = [];
    for (let k = 0; k < n; k++) if ((c.m >> k) & 1) free.push(1 << k);
    const out: [number, number, number, number][] = [];
    for (let i = 0; i < free.length; i++)
      for (let j = i + 1; j < free.length; j++) {
        const others = free.filter((_, k) => k !== i && k !== j);
        for (let mask = 0; mask < 1 << others.length; mask++) {
          let base = c.v;
          others.forEach((b, k) => {
            if ((mask >> k) & 1) base |= b;
          });
          out.push([base, base | free[i], base | free[i] | free[j], base | free[j]]);
        }
      }
    return out;
  };

  const varLabels: { at: Vec3; tex: string }[] =
    n === 3
      ? [
          { at: [-1.35, -1.35, 0], tex: 'a' },
          { at: [0, -1.4, -1.35], tex: 'b' },
          { at: [-1.4, 0, -1.35], tex: 'c' },
        ]
      : [
          { at: [-1.25 - TWIN[0], -1.25 - TWIN[1], -TWIN[2]], tex: 'b' },
          { at: [-TWIN[0], -1.3 - TWIN[1], -1.25 - TWIN[2]], tex: 'c' },
          { at: [-1.3 - TWIN[0], -TWIN[1], -1.25 - TWIN[2]], tex: 'd' },
          { at: [-0.95, -1.2, -1.2], tex: 'a' },
        ];

  const dimCounts = primes.reduce<Record<number, number>>((acc, c) => ({ ...acc, [cubeDim(c)]: (acc[cubeDim(c)] ?? 0) + 1 }), {});

  return (
    <Widget
      onReset={() => {
        loadPreset('maj');
        setT(0);
        setAnim(null);
        setShowPI(true);
      }}
      locale={locale}
      hint={en ? 'Select a vertex to change $f$ at that input. Drag to rotate. Unfold to see the Karnaugh map.' : 'Pulsa un vértice para cambiar $f$ en esa entrada. Arrastra para girar. Despliega para ver el mapa de Karnaugh.'}
      controls={
        <>
          <Segmented
            label="Variables"
            value={String(n)}
            onChange={(v) => loadPreset(v === '3' ? 'maj' : 'texto')}
            options={[
              { value: '3', label: '$n = 3$' },
              { value: '4', label: '$n = 4$' },
            ]}
          />
          <Select
            label={en ? 'Function' : 'Función'}
            value={preset}
            options={[
              ...(preset === 'custom' ? [{ value: 'custom' as const, label: en ? 'Custom' : 'Personalizada' }] : []),
              ...(Object.keys(PRESETS) as PresetKey[]).filter((k) => PRESETS[k].n === n).map((k) => ({ value: k, label: en ? PRESETS[k].label.replace('Mayoría de', 'Majority of').replace('Núcleo cíclico de 4 variables', 'Four-variable cyclic core').replace('Núcleo cíclico', 'Cyclic core').replace('Paridad de 4 variables', 'Four-variable parity').replace('Paridad', 'Parity').replace('Ejemplo del texto', 'Text example').replace('Esquinas y centro', 'Corners and center') : PRESETS[k].label })),
            ]}
            onChange={(k) => k !== 'custom' && loadPreset(k)}
          />
          <Button variant="primary" onClick={() => setAnim(t < 0.5 ? 1 : 0)} disabled={anim !== null}>
            {t < 0.5 ? (en ? 'Unfold into map' : 'Desplegar en el mapa') : en ? 'Fold into cube' : 'Plegar en el cubo'}
          </Button>
          <Slider label={en ? 'Unfolding' : 'Desplegado'} value={t} min={0} max={1} step={0.01} onChange={(v) => { setAnim(null); setT(v); }} format={(v) => `${Math.round(v * 100)} %`} />
          <Toggle label={en ? 'Show prime implicants' : 'Mostrar implicantes primos'} checked={showPI} onChange={setShowPI} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Ones of $f$' : 'Unos de $f$'} value={`${ones.length} ${en ? 'of' : 'de'} ${N2}`} />
          <Readout label={en ? 'Prime implicants' : 'Implicantes primos'} value={primes.length ? Object.keys(dimCounts).sort().map((d) => `${dimCounts[Number(d)]} ${en ? (dimCounts[Number(d)] > 1 ? ['vertices', 'edges', 'faces', 'cubes', 'tesseracts'][Number(d)] : ['vertex', 'edge', 'face', 'cube', 'tesseract'][Number(d)]) : `${DIM_WORD[Number(d)]}${dimCounts[Number(d)] > 1 ? 's' : ''}`}`).join(', ') : en ? 'none' : 'ninguno'} />
          <Readout label={en ? 'Essential' : 'Esenciales'} value={`${ess.length} ${en ? 'of' : 'de'} ${primes.length}`} />
          {hover !== null && <Readout label={`${en ? 'Vertex' : 'Vértice'} ${bitsOf(hover, n)} (m = ${hover})`} value={`f = ${ones.includes(hover) ? 1 : 0}`} />}
          {showPI && primes.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem 0.8rem', fontSize: 'var(--text-sm)' }}>
              {primes.map((c, i) => (
                <span key={cubeKey(c)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <span aria-hidden="true" style={{ width: 11, height: 11, borderRadius: 3, background: PI_CSS[i % PI_CSS.length] }} />
                  <RichText text={`$${cubeTex(c, n)}$${ess.some((e) => sameCube(e, c)) ? '' : en ? ' (not essential)' : ' (no esencial)'}`} />
                </span>
              ))}
            </div>
          )}
          {primes.length > 0 && ess.length === 0 && (
            <Callout tone="warn">
              <RichText text={en ? `No prime is essential: every 1 of $f$ belongs to at least two primes. A choice is needed${mins.length > 1 ? `, with ${mins.length} minimal choices` : ''}.` : `Ningún primo es esencial: cada 1 de $f$ está en al menos dos primos. Hay que elegir${mins.length > 1 ? `, y hay ${mins.length} elecciones mínimas` : ''}.`} />
            </Callout>
          )}
          {ones.length > 0 && primes.every((c) => cubeDim(c) === 0) && (
            <Callout tone="info">
              <RichText text={en ? 'No pair of ones is adjacent: no term can be enlarged and the minimum sum is the sum of minterms.' : 'Ningún par de unos es adyacente: ningún término se puede agrandar y la suma mínima es la de mintérminos.'} />
            </Callout>
          )}
        </>
      }
    >
      <Scene3D height={narrow ? (n === 4 ? 330 : 360) : 460} camera={cam} grid={false} axes={false} ariaLabel={en ? 'Boolean hypercube with the function colored at vertices' : 'Hipercubo booleano con la función coloreada en los vértices'}>
        {/* aristas del hipercubo; las que el mapa corta se resaltan al desplegar */}
        {edges.map(([x, y]) => {
          const wrap = !isMapAdj(x, y);
          return (
            <Line
              key={`e${x}-${y}`}
              points={[P(x), P(y)]}
              color={wrap && st > 0.02 ? tk.accent : tk.ink3}
              lineWidth={wrap && st > 0.02 ? 1.6 : 1.2}
              transparent
              opacity={wrap ? 0.55 - 0.25 * st : 0.6}
              dashed={wrap && st > 0.02}
              dashSize={0.12}
              gapSize={0.09}
            />
          );
        })}
        {/* rejilla del mapa */}
        {st > 0.05 &&
          [
            ...Array.from({ length: L.cols + 1 }, (_, c) => [
              [(c - L.cols / 2) * s, (-L.rows / 2) * s, -0.01],
              [(c - L.cols / 2) * s, (L.rows / 2) * s, -0.01],
            ]),
            ...Array.from({ length: L.rows + 1 }, (_, r) => [
              [(-L.cols / 2) * s, (r - L.rows / 2) * s, -0.01],
              [(L.cols / 2) * s, (r - L.rows / 2) * s, -0.01],
            ]),
          ].map((pts, i) => <Line key={`g${i}`} points={pts as Vec3[]} color={tk.ink2} lineWidth={1} transparent opacity={0.7 * st} />)}
        {/* implicantes primos */}
        {showPI &&
          primes.map((c, i) => {
            const col = hexPI(i);
            const verts = cubeVertices(c, n);
            const inset = 0.07 + (i % 4) * 0.05;
            return (
              <group key={cubeKey(c)}>
                {cubeDim(c) === 0 && (
                  <mesh position={P(c.v)}>
                    <sphereGeometry args={[vr * 2.1, 20, 20]} />
                    <meshBasicMaterial color={col} transparent opacity={0.35 * (1 - st)} depthWrite={false} />
                  </mesh>
                )}
                {edges
                  .filter(([x, y]) => verts.includes(x) && verts.includes(y))
                  .map(([x, y]) => {
                    const wrap = !isMapAdj(x, y);
                    const op = wrap ? 0.95 * (1 - st) : 0.95 * (1 - 0.6 * st);
                    return op > 0.02 ? <Line key={`pe${x}-${y}`} points={[P(x), P(y)]} color={col} lineWidth={4} transparent opacity={op} /> : null;
                  })}
                {facesOf(c).map((q) => {
                  const wrapFace = !(isMapAdj(q[0], q[1]) && isMapAdj(q[1], q[2]) && isMapAdj(q[2], q[3]) && isMapAdj(q[3], q[0]));
                  const op = 0.2 * (wrapFace ? 1 - st : 1 - 0.5 * st);
                  return <Face key={`f${q.join('-')}`} pts={[P(q[0]), P(q[1]), P(q[2]), P(q[3])]} color={col} opacity={op} />;
                })}
                {st > 0.7 && pieceLoops(c, inset).map((loop, k) => <Line key={`pl${k}`} points={loop} color={col} lineWidth={3} transparent opacity={(st - 0.7) / 0.3} />)}
              </group>
            );
          })}
        {/* vértices */}
        {Array.from({ length: N2 }, (_, x) => {
          const on = ones.includes(x);
          const p = P(x);
          return (
            <mesh
              key={`v${x}`}
              position={p}
              onPointerDown={(e: ThreeEvent<PointerEvent>) => {
                downAt.current = [e.clientX, e.clientY];
              }}
              onClick={(e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                const d = downAt.current;
                if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 6) return; // era un giro de cámara
                toggle(x);
              }}
              onPointerOver={(e: ThreeEvent<PointerEvent>) => {
                e.stopPropagation();
                setHover(x);
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                setHover((h) => (h === x ? null : h));
                document.body.style.cursor = '';
              }}
            >
              <sphereGeometry args={[on ? vr : vr * 0.75, 24, 24]} />
              <meshStandardMaterial color={on ? tk.viz[0] : tk.ink3} emissive={on ? tk.viz[0] : tk.ink3} emissiveIntensity={on ? 0.3 : 0.2} roughness={0.5} />
            </mesh>
          );
        })}
        {/* etiquetas de los vértices */}
        {Array.from({ length: N2 }, (_, x) => {
          // desplazamiento hacia fuera, sin la componente en la dirección de la cámara (si no, la etiqueta de un
          // vértice que apunta a la cámara cae encima de su esfera); si queda casi nulo, arriba o abajo
          // posición respecto del centro de su propio cubo (con n = 4 hay dos)
          const p0 = cubePos(x, n);
          const sa = n === 4 ? 2 * ((x >> 3) & 1) - 1 : 0;
          const c: Vec3 = [p0[0] - sa * TWIN[0], p0[1] - sa * TWIN[1], p0[2] - sa * TWIN[2]];
          const nrm = Math.hypot(...c) || 1;
          const vn = Math.hypot(...camCube);
          const v: Vec3 = [camCube[0] / vn, camCube[1] / vn, camCube[2] / vn];
          const proj = (w: Vec3): Vec3 => {
            const d = w[0] * v[0] + w[1] * v[1] + w[2] * v[2];
            return [w[0] - d * v[0], w[1] - d * v[1], w[2] - d * v[2]];
          };
          let dir = proj([c[0] / nrm, c[1] / nrm, c[2] / nrm]);
          if (Math.hypot(...dir) < 0.5) dir = proj([0, 0, c[2] >= 0 ? 1 : -1]);
          const dl = Math.hypot(...dir) || 1;
          const r = n === 4 ? 0.3 : 0.36;
          const out: Vec3 = [(dir[0] / dl) * r, (dir[1] / dl) * r, (dir[2] / dl) * r];
          const off = lerp3(out, [0, 0.3 * s, 0], st);
          const p = P(x);
          return <Label3D key={`l${x}`} at={[p[0] + off[0], p[1] + off[1], p[2] + off[2]]} text={bitsOf(x, n)} color={ones.includes(x) ? tk.ink : tk.ink3} />;
        })}
        {/* variables del cubo y rótulos del mapa */}
        {st < 0.25 && varLabels.map((v) => <Label3D key={v.tex} at={v.at} tex={v.tex} color={tk.accent} />)}
        {st > 0.8 && (
          <>
            {Array.from({ length: L.cols }, (_, c) => (
              <Label3D key={`ch${c}`} at={[(c - (L.cols - 1) / 2) * s, (L.rows / 2) * s + 0.32, 0]} text={L.colLabel(c)} color={tk.ink2} />
            ))}
            {Array.from({ length: L.rows }, (_, r) => (
              <Label3D key={`rh${r}`} at={[(-L.cols / 2) * s - 0.38, ((L.rows - 1) / 2 - r) * s, 0]} text={L.rowLabel(r)} color={tk.ink2} />
            ))}
            <Label3D at={[(-L.cols / 2) * s - 0.5, (L.rows / 2) * s + 0.62, 0]} text={n === 3 ? 'a \\ bc' : 'ab \\ cd'} color={tk.ink3} />
          </>
        )}
      </Scene3D>
      <div style={{ textAlign: 'center', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginTop: '0.35rem', lineHeight: 1.6 }}>
        <RichText text={`$f = \\Sigma m(${ones.join(', ') || '\\,'})$, ${en ? 'with minimum sum' : 'con suma mínima'} $f = ${sopTex(mins[0], n)}$`} />
        {n === 4 && st < 0.5 && (
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
            <RichText text={en ? 'Tesseract projection: the left cube is $a = 0$ and the right is $a = 1$; each vertex connects to its twin, differing only in $a$.' : 'Proyección del teseracto: el cubo de la izquierda es $a = 0$ y el de la derecha $a = 1$; cada vértice se une con su gemelo, que solo difiere en $a$.'} />
          </div>
        )}
      </div>
    </Widget>
  );
}
