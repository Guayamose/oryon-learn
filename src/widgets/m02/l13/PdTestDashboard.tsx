import { useMemo, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { Check, X, Minus } from 'lucide-react';
import { Widget, Slider, Select, LiveTex, Callout, RichText, Legend, Tex, useThemeTokens, fmt, type Vec3 } from '@/widgets/kit';
import { Scene3D, Label3D } from '@/widgets/kit/Scene3D';
import { eigSym2, chol2, tnc, useElementWidth, useMounted } from './lib';

/*
  Cinco pruebas, un mismo veredicto.
  Pregunta: ¿por qué cinco criterios tan distintos (signo de la forma, autovalores, pivotes,
  menores principales líderes y Cholesky) dicen siempre lo mismo?
  El lector mueve las tres entradas de una simétrica 2x2 y ve la superficie z = xᵀAx coloreada
  por signo junto a los cinco indicadores. Intenta que discrepen y no lo consigue.
*/

const R = 1.5; // radio del disco donde se dibuja la forma
const H = 0.78; // altura máxima normalizada por unidad de radio²
const TOL = 1e-9;

type Verdict = 'pass' | 'zero' | 'fail';
const sgn = (x: number): Verdict => (x > TOL ? 'pass' : x >= -TOL ? 'zero' : 'fail');
const worst = (...vs: Verdict[]): Verdict => (vs.includes('fail') ? 'fail' : vs.includes('zero') ? 'zero' : 'pass');

const PRESETS: { name: string; abc: [number, number, number] }[] = [
  { name: 'Definida positiva', abc: [2, 1, 1.5] },
  { name: 'Entradas positivas, indefinida', abc: [1, 2, 1] },
  { name: 'Semidefinida (rango 1)', abc: [1, 1, 1] },
  { name: 'Diagonal: un autovalor nulo', abc: [0, 0, 1] },
  { name: 'Definida negativa', abc: [-1.5, 0.5, -1] },
  { name: 'Casi singular', abc: [1, 0.95, 1] },
];
const CUSTOM = 'Personalizada';

/** Superficie z = xᵀAx sobre un disco, con color divergente según el signo. */
function FormSurface({ a, b, c, rho, colors }: { a: number; b: number; c: number; rho: number; colors: [string, string, string] }) {
  const geom = useMemo(() => {
    const nr = 30;
    const ns = 112;
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const neg = new THREE.Color(colors[0]);
    const mid = new THREE.Color(colors[1]);
    const posC = new THREE.Color(colors[2]);
    const qmax = Math.max(Math.abs(a), Math.abs(c), rho) * R * R;
    // vértice central y anillos
    for (let i = 0; i <= nr; i++) {
      const r = (R * i) / nr;
      const nn = i === 0 ? 1 : ns;
      for (let j = 0; j < nn; j++) {
        const t = (2 * Math.PI * j) / ns;
        const x = r * Math.cos(t);
        const y = r * Math.sin(t);
        const q = a * x * x + 2 * b * x * y + c * y * y;
        pos.push(x, y, (H * q) / rho);
        const u = Math.max(-1, Math.min(1, q / qmax));
        const k = Math.pow(Math.abs(u), 0.6);
        const cc = mid.clone().lerp(u >= 0 ? posC : neg, k);
        col.push(cc.r, cc.g, cc.b);
      }
    }
    // centro con el primer anillo
    for (let j = 0; j < ns; j++) idx.push(0, 1 + j, 1 + ((j + 1) % ns));
    for (let i = 1; i < nr; i++) {
      const o0 = 1 + (i - 1) * ns;
      const o1 = 1 + i * ns;
      for (let j = 0; j < ns; j++) {
        const j1 = (j + 1) % ns;
        idx.push(o0 + j, o1 + j, o1 + j1, o0 + j, o1 + j1, o0 + j1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [a, b, c, rho, colors[0], colors[1], colors[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <mesh geometry={geom}>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.7} metalness={0} transparent opacity={0.93} />
    </mesh>
  );
}

function Lamp({ v, locale }: { v: Verdict; locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const col = v === 'pass' ? 'var(--status-good)' : v === 'zero' ? 'var(--status-warning)' : 'var(--status-critical)';
  const Icon = v === 'pass' ? Check : v === 'zero' ? Minus : X;
  const label = v === 'pass' ? (en ? 'passes' : 'pasa') : v === 'zero' ? (en ? 'at boundary' : 'en la frontera') : (en ? 'fails' : 'falla');
  return (
    <span
      aria-label={label}
      title={label}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 22, height: 22, borderRadius: '50%', background: col, color: 'var(--surface)', flex: '0 0 auto' }}
    >
      <Icon size={14} strokeWidth={3} aria-hidden="true" />
    </span>
  );
}

function TestCard({ n, title, v, children, locale }: { locale: 'es' | 'en'; n: number; title: string; v: Verdict; children: ReactNode }) {
  return (
    <div
      style={{
        border: '1px solid var(--line)',
        borderRadius: 'var(--r-md)',
        padding: 'var(--s-2) var(--s-3)',
        background: v === 'pass' ? 'var(--surface)' : 'var(--surface-2)',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', letterSpacing: '0.01em' }}>
          {n}. {title}
        </span>
        <Lamp v={v} locale={locale} />
      </div>
      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)', overflowX: 'auto', overflowY: 'hidden' }}>{children}</div>
    </div>
  );
}

/**
 * Interactivo de m02-l13: las cinco caracterizaciones de la definitud positiva sobre una simétrica 2x2,
 * con la superficie de la forma cuadrática coloreada por signo.
 */
export default function PdTestDashboard({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Dashboard locale={locale} /> : <div style={{ minHeight: 720 }} aria-busy="true" />;
}

function Dashboard({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const t = useThemeTokens();
  const [sceneRef, sceneW] = useElementWidth<HTMLDivElement>();
  const narrow = sceneW < 520;
  const [abc, setAbc] = useState<[number, number, number]>(PRESETS[0].abc);
  const [preset, setPreset] = useState(PRESETS[0].name);
  const [a, b, c] = abc;
  const set = (i: number, v: number) => {
    setPreset(CUSTOM);
    setAbc((cur) => cur.map((x, j) => (j === i ? v : x)) as [number, number, number]);
  };

  const e = useMemo(() => eigSym2(a, b, c), [a, b, c]);
  const rho = Math.max(Math.abs(e.l1), Math.abs(e.l2), 0.3);
  const L = a > TOL && c - (b * b) / a > TOL ? chol2(a, b, c) : null;
  const d2 = c - (b * b) / a;
  const D2 = a * c - b * b;
  const lmin = e.l2;

  // las cinco pruebas
  const vForm = sgn(lmin);
  const vEig = worst(sgn(e.l1), sgn(e.l2));
  // con a = 0: si b ≠ 0 la eliminación sin intercambios no puede seguir (y A es indefinida, det = −b²);
  // si b = 0, la primera columna es nula y el segundo pivote es c
  const vZeroA: Verdict = Math.abs(b) > TOL ? 'fail' : worst('zero', sgn(c));
  const vPiv: Verdict = Math.abs(a) <= TOL ? vZeroA : worst(sgn(a), sgn(d2));
  const vMin = worst(sgn(a), sgn(D2));
  const vChol: Verdict = L ? 'pass' : Math.abs(a) <= TOL ? vZeroA : a < 0 ? 'fail' : sgn(d2) === 'fail' ? 'fail' : 'zero';
  const verdicts = [vForm, vEig, vPiv, vMin, vChol];
  const allPass = verdicts.every((v) => v === 'pass');
  const agree = verdicts.every((v) => (v === 'pass') === allPass);

  const kind = (() => {
    if (e.l2 > TOL) return (en ? 'positive definite' : 'definida positiva');
    if (e.l1 < -TOL) return (en ? 'negative definite' : 'definida negativa');
    if (e.l2 >= -TOL) return (en ? 'positive semidefinite (singular)' : 'semidefinida positiva (singular)');
    if (e.l1 <= TOL) return (en ? 'negative semidefinite (singular)' : 'semidefinida negativa (singular)');
    return (en ? 'indefinite' : 'indefinida');
  })();

  // testigo: dirección donde la forma es <= 0
  const wit = e.v2;
  const qOf = (x: number, y: number) => a * x * x + 2 * b * x * y + c * y * y;
  const zOf = (x: number, y: number) => (H * qOf(x, y)) / rho;
  const ring = useMemo(() => {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 160; i++) {
      const th = (2 * Math.PI * i) / 160;
      const x = Math.cos(th);
      const y = Math.sin(th);
      pts.push([x, y, zOf(x, y) + 0.01]);
    }
    return pts;
  }, [a, b, c, rho]); // eslint-disable-line react-hooks/exhaustive-deps
  const floorRing = useMemo(() => {
    const pts: Vec3[] = [];
    for (let i = 0; i <= 96; i++) {
      const th = (2 * Math.PI * i) / 96;
      pts.push([Math.cos(th), Math.sin(th), 0]);
    }
    return pts;
  }, []);
  // rectas donde la forma se anula (solo si es indefinida)
  const nullDirs = useMemo(() => {
    if (!(e.l1 > TOL && e.l2 < -TOL)) return [];
    // x = cos φ v1 + sin φ v2 con l1 cos² + l2 sin² = 0
    const phi = Math.atan(Math.sqrt(e.l1 / -e.l2));
    return [phi, -phi].map((p) => {
      const d: [number, number] = [Math.cos(p) * e.v1[0] + Math.sin(p) * e.v2[0], Math.cos(p) * e.v1[1] + Math.sin(p) * e.v2[1]];
      return [
        [-R * d[0], -R * d[1], 0.012],
        [R * d[0], R * d[1], 0.012],
      ] as [Vec3, Vec3];
    });
  }, [e.l1, e.l2, e.v1[0], e.v1[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const status = allPass
    ? { tone: 'good' as const, text: (en ? `All five tests agree: $\\mat{A}$ is **positive definite**. The surface is a bowl that touches the plane only at the origin.` : `Las cinco pruebas coinciden: $\\mat{A}$ es **definida positiva**. La superficie es un cuenco que solo toca el plano en el origen.`) }
    : {
        tone: 'warn' as const,
        text: (en ? `All five tests agree: $\\mat{A}$ is **not** positive definite (it is ${kind}). Witness: $\\vb{x} = (${tnc(wit[0], 2)}, ${tnc(wit[1], 2)})$ gives $\\vb{x}\\T\\mat{A}\\vb{x} = ${tnc(lmin, 2)} \\le 0$.` : `Las cinco pruebas coinciden: $\\mat{A}$ **no** es definida positiva (es ${kind}). Testigo: $\\vb{x} = (${tnc(wit[0], 2)}, ${tnc(wit[1], 2)})$ da $\\vb{x}\\T\\mat{A}\\vb{x} = ${tnc(lmin, 2)} \\le 0$.`),
      };

  const cam: Vec3 = narrow ? [4.9, -5.9, 3.7] : [4.3, -5.1, 3.2];
  const legend = [
    { label: '$\\vb{x}\\T\\mat{A}\\vb{x} > 0$', color: 'var(--div-pos)', kind: 'area' as const },
    { label: '$\\vb{x}\\T\\mat{A}\\vb{x} < 0$', color: 'var(--div-neg)', kind: 'area' as const },
    { label: (en ? 'form on $\\norm{\\vb{x}} = 1$' : 'forma sobre $\\norm{\\vb{x}} = 1$'), color: 'var(--ink)', kind: 'line' as const },
    ...(nullDirs.length ? [{ label: (en ? 'lines with $\\vb{x}\\T\\mat{A}\\vb{x} = 0$' : 'rectas con $\\vb{x}\\T\\mat{A}\\vb{x} = 0$'), color: 'var(--ink-2)', kind: 'dash' as const }] : []),
  ];

  const pivTex =
    Math.abs(a) <= TOL
      ? `d_1 = ${tnc(a)}: \\text{${en ? "no pivot" : "sin pivote"}}`
      : `d_1 = ${tnc(a)},\\; d_2 = c - \\tfrac{b^2}{a} = ${tnc(d2)}`;
  const cholTex = L
    ? `\\mat{L} = \\begin{bmatrix} ${tnc(L[0][0])} & 0 \\\\ ${tnc(L[1][0])} & ${tnc(L[1][1])} \\end{bmatrix}`
    : !(a > TOL)
      ? `\\ell_{11} = \\sqrt{${tnc(a)}}\\;\\text{${en ? "invalid" : "no vale"}}`
      : `\\ell_{22} = \\sqrt{${tnc(c - (b * b) / a)}}\\;\\text{${en ? "invalid" : "no vale"}}`;

  return (
    <Widget
      locale={locale}
      hint={en ? "Move $a$, $b$, and $c$ (or choose an example) and try to make the five indicators disagree. Drag to rotate the scene; height is normalized by the largest $\\abs{\\lambda}$." : "Mueve $a$, $b$ y $c$ (o elige un ejemplo) e intenta que los cinco indicadores discrepen. Arrastra la escena para girarla; la altura está normalizada por el mayor $\\abs{\\lambda}$."}
      onReset={() => {
        setAbc(PRESETS[0].abc);
        setPreset(PRESETS[0].name);
      }}
      controls={
        <>
          <Select
            label={en ? "Examples" : "Ejemplos"}
            value={preset}
            onChange={(v) => {
              setPreset(v);
              const p = PRESETS.find((pp) => pp.name === v);
              if (p) setAbc(p.abc);
            }}
            options={[...PRESETS.map((p, i) => ({ value: p.name, label: en ? ['Positive definite', 'Positive entries, indefinite', 'Semidefinite (rank 1)', 'Diagonal: one zero eigenvalue', 'Negative definite', 'Nearly singular'][i] : p.name })), ...(preset === CUSTOM ? [{ value: CUSTOM, label: en ? "Custom" : CUSTOM }] : [])]}
          />
          <LiveTex tex={`\\mat{A} = \\begin{bmatrix} a & b \\\\ b & c \\end{bmatrix} = \\begin{bmatrix} ${tnc(a)} & ${tnc(b)} \\\\ ${tnc(b)} & ${tnc(c)} \\end{bmatrix}`} />
          <Slider label="$a = a_{11}$" value={a} min={-2.5} max={2.5} step={0.05} format={(x) => fmt(x, 2)} onChange={(v) => set(0, v)} />
          <Slider label="$b = a_{12} = a_{21}$" value={b} min={-2.5} max={2.5} step={0.05} format={(x) => fmt(x, 2)} onChange={(v) => set(1, v)} />
          <Slider label="$c = a_{22}$" value={c} min={-2.5} max={2.5} step={0.05} format={(x) => fmt(x, 2)} onChange={(v) => set(2, v)} />
        </>
      }
      readouts={
        <Callout tone={status.tone}>
          <RichText text={status.text} />
          {!agree && <RichText text={en ? " (Rounding discrepancy at the boundary.)" : " (Discrepancia por redondeo en la frontera.)"} />}
        </Callout>
      }
    >
      <div style={{ padding: '0 2px 6px' }}>
        <Legend items={legend} />
      </div>
      <div ref={sceneRef}>
        <Scene3D key={narrow ? 'n' : 'w'} height={narrow ? 320 : 380} extent={2} camera={cam} axisLabels={false} ariaLabel={en ? "Quadratic form surface xᵀAx colored by sign" : "Superficie de la forma cuadrática xᵀAx coloreada por signo"}>
          <FormSurface a={a} b={b} c={c} rho={rho} colors={[t.divNeg, t.divMid, t.divPos]} />
          <Line points={floorRing} color={t.ink3} lineWidth={1} dashed dashSize={0.06} gapSize={0.05} />
          <Line points={ring} color={t.ink} lineWidth={2.5} />
          {nullDirs.map((seg, i) => (
            <Line key={i} points={seg} color={t.ink2} lineWidth={1.6} dashed dashSize={0.08} gapSize={0.06} />
          ))}
          {!allPass && (
            <group>
              <mesh position={[wit[0], wit[1], zOf(wit[0], wit[1])]}>
                <sphereGeometry args={[0.075, 20, 20]} />
                <meshStandardMaterial color={t.ink} />
              </mesh>
              <Line points={[[wit[0], wit[1], 0], [wit[0], wit[1], zOf(wit[0], wit[1])]]} color={t.ink} lineWidth={1.2} dashed dashSize={0.05} gapSize={0.04} />
              <Label3D at={[wit[0] * 1.25, wit[1] * 1.25, zOf(wit[0], wit[1]) - 0.25]} tex="\vb{x}" />
            </group>
          )}
          <Label3D at={[2.75, 0, 0]} tex="x_1" color={t.ink2} />
          <Label3D at={[0, 2.75, 0]} tex="x_2" color={t.ink2} />
          <Label3D at={[0.35, 0, 2.2]} tex="\vb{x}\T\mat{A}\vb{x}" color={t.ink2} />
        </Scene3D>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(11.5rem, 1fr))',
          gap: 'var(--s-2)',
          marginTop: 'var(--s-3)',
        }}
      >
        <TestCard locale={locale} n={1} title={en ? "Sign of the form" : "Signo de la forma"} v={vForm}>
          <Tex>{`\\min_{\\norm{\\vb{x}}=1} \\vb{x}\\T\\mat{A}\\vb{x} = ${tnc(lmin)}`}</Tex>
        </TestCard>
        <TestCard locale={locale} n={2} title={en ? "Eigenvalues" : "Autovalores"} v={vEig}>
          <Tex>{`\\lambda_1 = ${tnc(e.l1)},\\; \\lambda_2 = ${tnc(e.l2)}`}</Tex>
        </TestCard>
        <TestCard locale={locale} n={3} title={en ? "Pivots (no swaps)" : "Pivotes (sin intercambios)"} v={vPiv}>
          <Tex>{pivTex}</Tex>
        </TestCard>
        <TestCard locale={locale} n={4} title={en ? "Leading principal minors" : "Menores principales líderes"} v={vMin}>
          <Tex>{`\\Delta_1 = ${tnc(a)},\\; \\Delta_2 = ${tnc(D2)}`}</Tex>
        </TestCard>
        <TestCard locale={locale} n={5} title="Cholesky" v={vChol}>
          <Tex>{cholTex}</Tex>
        </TestCard>
      </div>
    </Widget>
  );
}
