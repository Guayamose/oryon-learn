import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Select, Toggle, Readout, Callout, RichText, Tex } from '@/widgets/kit';
import { type Mat, inv, transpose, nf, sci, useMounted, useElementWidth } from './lib';
import { LogLogChart, type LLSeries, type LLNote } from './parts';

/*
  La V de las diferencias finitas.
  Pregunta: ¿qué paso h hay que usar al comprobar un gradiente, y por qué no vale «cuanto más pequeño, mejor»?
  Se calcula de verdad, en el navegador, el error relativo de la diferencia centrada (o hacia delante) en una dirección
  fija, para cada h entre 10⁻¹⁴ y 1, en float64 y en float32 (emulado redondeando cada operación con Math.fround).
  Aparece la V: a la derecha domina el truncamiento (∝ h² o ∝ h), a la izquierda el redondeo (∝ ε/h). Con un gradiente
  analítico sutilmente erróneo, el suelo de la V sube hasta el tamaño del fallo: float64 lo delata, float32 lo esconde.
*/

type R = (x: number) => number;
type FnKey = 'logdet' | 'mlp' | 'quad';
const F64: R = (x) => x;
const F32: R = Math.fround;
const U64 = 2 ** -53;
const U32 = 2 ** -24;

const r32 = (A: Mat) => A.map((r) => r.map((x) => Math.fround(x)));

// Datos fijos (representables en float32, así ambas precisiones parten de las mismas entradas).
const X3 = r32([[2.0, 0.31, -0.4], [0.29, 1.5, 0.2], [-0.4, 0.21, 1.8]]);
const V3 = r32([[0.6, -1.1, 0.3], [0.9, 0.4, -0.7], [-0.2, 1.3, 0.8]]);
const XN = r32([[0.9, -0.4, 0.3], [0.2, 1.1, -0.7], [-0.8, 0.5, 0.6], [0.4, -0.9, -0.2], [1.0, 0.3, 0.8]]);
const W0 = r32([[0.5, -0.3], [0.8, 0.6], [-0.4, 0.9]]);
const VW = r32([[0.7, -0.2], [-1.0, 0.5], [0.3, 1.2]]);
const AV = [1.1, -0.7].map(Math.fround);
const YV = [0.3, -0.5, 0.8, 0.1, -0.2].map(Math.fround);
const LAM = Math.fround(1e-3);
const AQ = r32([[1.5, 0.42, -0.3], [0.38, 2.0, 0.5], [-0.3, 0.52, 1.2]]);
const XQ = r32([[0.8], [-1.2], [0.5]]);
const VQ = r32([[0.4], [0.9], [-1.1]]);

/** Cada función se evalúa con todas sus operaciones redondeadas por R. */
const FUNCS: Record<FnKey, { label: string; tex: string; bugTex: string; X: Mat; V: Mat; f: (X: Mat, R: R) => number; grad: (X: Mat, bug: boolean) => Mat }> = {
  logdet: {
    label: 'log det X (3×3)',
    tex: String.raw`f(\mat{X}) = \log\det\mat{X}`,
    bugTex: String.raw`\mat{X}\inv \text{ en lugar de } \mat{X}^{-\top}`,
    X: X3,
    V: V3,
    f: (X, R) => {
      const m = (a: number, b: number) => R(a * b);
      const s = (a: number, b: number) => R(a - b);
      const c0 = s(m(X[1][1], X[2][2]), m(X[1][2], X[2][1]));
      const c1 = s(m(X[1][0], X[2][2]), m(X[1][2], X[2][0]));
      const c2 = s(m(X[1][0], X[2][1]), m(X[1][1], X[2][0]));
      const det = R(s(m(X[0][0], c0), m(X[0][1], c1)) + m(X[0][2], c2));
      return R(Math.log(det));
    },
    grad: (X, bug) => {
      const Xi = inv(X) as Mat;
      return bug ? Xi : transpose(Xi);
    },
  },
  mlp: {
    label: 'capa tanh + λ‖W‖²',
    tex: String.raw`f(\mat{W}) = \norm{\tanh(\mat{X}\mat{W})\vb{a} - \vb{y}}^2 + \lambda\norm{\mat{W}}_F^2`,
    bugTex: String.raw`\text{olvida el término } 2\lambda\mat{W}`,
    X: W0,
    V: VW,
    f: (W, R) => {
      let acc = 0;
      for (let i = 0; i < 5; i++) {
        let out = 0;
        for (let j = 0; j < 2; j++) {
          let z = 0;
          for (let k = 0; k < 3; k++) z = R(z + R(XN[i][k] * W[k][j]));
          out = R(out + R(R(Math.tanh(z)) * AV[j]));
        }
        const r = R(out - YV[i]);
        acc = R(acc + R(r * r));
      }
      let reg = 0;
      for (const row of W) for (const w of row) reg = R(reg + R(w * w));
      return R(acc + R(LAM * reg));
    },
    grad: (W, bug) => {
      const G = W.map((r) => r.map(() => 0));
      for (let i = 0; i < 5; i++) {
        const z = [0, 1].map((j) => XN[i][0] * W[0][j] + XN[i][1] * W[1][j] + XN[i][2] * W[2][j]);
        const h = z.map(Math.tanh);
        const d = 2 * (h[0] * AV[0] + h[1] * AV[1] - YV[i]);
        for (let k = 0; k < 3; k++) for (let j = 0; j < 2; j++) G[k][j] += XN[i][k] * d * AV[j] * (1 - h[j] * h[j]);
      }
      return bug ? G : G.map((r, k) => r.map((g, j) => g + 2 * LAM * W[k][j]));
    },
  },
  quad: {
    label: 'cuadrática xᵀAx',
    tex: String.raw`f(\vb{x}) = \vb{x}\T\mat{A}\vb{x}`,
    bugTex: String.raw`2\mat{A}\vb{x} \text{ con } \mat{A} \text{ casi simétrica}`,
    X: XQ,
    V: VQ,
    f: (x, R) => {
      let acc = 0;
      for (let i = 0; i < 3; i++) {
        let row = 0;
        for (let j = 0; j < 3; j++) row = R(row + R(AQ[i][j] * x[j][0]));
        acc = R(acc + R(x[i][0] * row));
      }
      return acc;
    },
    grad: (x, bug) =>
      [0, 1, 2].map((i) => [bug ? 2 * (AQ[i][0] * x[0][0] + AQ[i][1] * x[1][0] + AQ[i][2] * x[2][0]) : [0, 1, 2].reduce((s, j) => s + (AQ[i][j] + AQ[j][i]) * x[j][0], 0)]),
  },
};

const C64 = 'var(--viz-1)';
const C32 = 'var(--viz-2)';
const BUGC = 'var(--viz-8)';
const EXPS = Array.from({ length: 141 }, (_, i) => -14 + i * 0.1);

/** h en LaTeX: 3.2\cdot 10^{-5}, o 10^{-5} si la mantisa es 1. */
const texSci = (x: number) => {
  const e = Math.floor(Math.log10(x) + 1e-9);
  const m = x / 10 ** e;
  return `${Math.abs(m - 1) < 0.05 ? '' : `${m.toFixed(1)}\\cdot `}10^{${e}}`;
};

const shift = (X: Mat, V: Mat, h: number, R: R) => X.map((r, i) => r.map((x, j) => R(x + R(h * V[i][j]))));

/** Interactivo de m02-l21: la V del error de las diferencias finitas en float64 y float32. */
export default function FiniteDifferenceV({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
 const en = locale === 'en';
  const [fk, setFk] = useState<FnKey>('logdet');
  const [method, setMethod] = useState<'c' | 'f'>('c');
  const [logH, setLogH] = useState(-5);
  const [bug, setBug] = useState(false);
  const [theory, setTheory] = useState(false);
  const [ref, width] = useElementWidth<HTMLDivElement>(620);
  const narrow = width < 520;
  const F = FUNCS[fk];

  const data = useMemo(() => {
    const G = F.grad(F.X, bug);
    const Gt = F.grad(F.X, false);
    const d = G.reduce((s, r, i) => s + r.reduce((a, g, j) => a + g * F.V[i][j], 0), 0);
    const dTrue = Gt.reduce((s, r, i) => s + r.reduce((a, g, j) => a + g * F.V[i][j], 0), 0);
    const bugRel = Math.abs(d - dTrue) / Math.abs(dTrue);
    const fd = (h: number, R: R) => {
      const hh = R(h);
      const fp = F.f(shift(F.X, F.V, hh, R), R);
      if (method === 'c') {
        const fm = F.f(shift(F.X, F.V, -hh, R), R);
        return R(R(fp - fm) / R(2 * hh));
      }
      return R(R(fp - F.f(F.X, R)) / hh);
    };
    const curve = (R: R): [number, number][] => EXPS.map((e) => [10 ** e, Math.max(1e-17, Math.abs(fd(10 ** e, R) - d) / Math.abs(d))]);
    const c64 = curve(F64);
    const c32 = curve(F32);
    // ruido de referencia: el mismo cálculo con el gradiente correcto (para decidir si el fallo se distingue)
    const curveRef = (R: R): [number, number][] => EXPS.map((e) => [10 ** e, Math.max(1e-17, Math.abs(fd(10 ** e, R) - dTrue) / Math.abs(dTrue))]);
    const n64 = bug ? curveRef(F64) : c64;
    const n32 = bug ? curveRef(F32) : c32;
    // derivadas direccionales de orden 2 y 3 (en float64, con pasos grandes)
    const g = (t: number) => F.f(shift(F.X, F.V, t, F64), F64);
    const h2 = 1e-3;
    const f2 = (g(h2) - 2 * g(0) + g(-h2)) / (h2 * h2);
    const h3 = 2e-2;
    const f3 = (g(2 * h3) - 2 * g(h3) + 2 * g(-h3) - g(-2 * h3)) / (2 * h3 ** 3);
    const f0 = Math.abs(g(0));
    const f3c = Math.abs(f3) < 1e-6 ? 0 : Math.abs(f3);
    const trunc = (h: number) => (method === 'c' ? (f3c * h * h) / 6 : (Math.abs(f2) * h) / 2) / Math.abs(dTrue);
    const rnd = (u: number, h: number) => ((method === 'c' ? 1 : 2) * u * f0) / h / Math.abs(dTrue);
    const theo = (u: number): [number, number][] => EXPS.map((e) => [10 ** e, trunc(10 ** e) + rnd(u, 10 ** e)]);
    const hstar = (u: number) => (method === 'c' ? (f3c > 0 ? Math.cbrt((3 * u * f0) / f3c) : NaN) : 2 * Math.sqrt((u * f0) / Math.abs(f2)));
    const argmin = (c: [number, number][]) => c.reduce((b, p) => (p[1] < b[1] ? p : b), c[0]);
    return { d, bugRel, c64, c32, n64, n32, t64: theo(U64), t32: theo(U32), hs64: hstar(U64), hs32: hstar(U32), m64: argmin(c64), m32: argmin(c32) };
  }, [F, bug, method]);

  const h = 10 ** logH;
  const at = (c: [number, number][]) => c[Math.round((logH + 14) * 10)][1];
  const e64 = at(data.c64);
  const e32 = at(data.c32);

  const series: LLSeries[] = [];
  if (theory) {
    series.push({ name: 't64', points: data.t64, color: C64, dashPattern: '1 3', width: 1.5, opacity: 0.55 });
    series.push({ name: 't32', points: data.t32, color: C32, dashPattern: '7 3 1 3', width: 1.5, opacity: 0.55 });
  }
  if (bug) {
    // referencia tenue: la V que daría el gradiente correcto, para ver cuánto sobresale el fallo
    series.push({ name: 'ref32', points: data.n32, color: C32, dashed: true, width: 1.25, opacity: 0.3 });
    series.push({ name: 'ref64', points: data.n64, color: C64, width: 1.25, opacity: 0.3 });
    series.push({ name: 'bug', points: [[1e-14, data.bugRel], [1, data.bugRel]], color: BUGC, dashPattern: '10 3 1 3 1 3', width: 1.5 });
  }
  series.push({ name: 'f32', points: data.c32, color: C32, dashed: true });
  series.push({ name: 'f64', points: data.c64, color: C64 });

  const notes: LLNote[] = [];
  const val64 = (e: number) => data.c64[Math.round((e + 14) * 10)][1];
  if (!bug) {
    notes.push({ at: [1e-13, Math.min(10, val64(-13) * 4)], text: (en ? "roundoff ∝ 1/h" : 'redondeo ∝ 1/h'), dy: -4, anchor: 'start' });
    // en móvil el rótulo junto a la curva pisa la rama de float32: se sube a la franja libre de arriba
    if (fk !== 'quad' || method === 'f')
      notes.push({ at: [10 ** -0.4, narrow ? 10 ** 0.3 : Math.max(1e-15, val64(-0.4))], text: method === 'c' ? (en ? "truncation ∝ h²" : 'truncamiento ∝ h²') : (en ? "truncation ∝ h" : 'truncamiento ∝ h'), anchor: 'end', dx: -8, dy: narrow ? 0 : -8 });
  } else notes.push({ at: [1e-13, data.bugRel], text: (en ? "bug magnitude" : 'tamaño del fallo'), dy: -7, anchor: 'start' });

  const legend: { label: string; color: string; dash?: string }[] = [
    { label: 'float64', color: C64 },
    { label: 'float32', color: C32, dash: '5 4' },
    ...(theory ? [
      { label: en ? 'theory float64' : 'teoría float64', color: C64, dash: '1 3' },
      { label: en ? 'theory float32' : 'teoría float32', color: C32, dash: '7 3 1 3' },
    ] : []),
    ...(bug ? [{ label: en ? 'bug magnitude' : 'tamaño del fallo', color: BUGC, dash: '10 3 1 3 1 3' }] : []),
  ];

  let callout: { tone: 'info' | 'good' | 'warn'; text: string };
  if (bug) {
    // nivel de ruido con el gradiente correcto en este mismo h: el fallo solo se ve si lo supera con holgura
    const noise64 = at(data.n64);
    const noise32 = at(data.n32);
    const hTex = texSci(h);
    const p64 =
      noise64 < data.bugRel / 10
        ? (en ? "In float64 the bottom of the V is far below, making the bug obvious." : 'En float64 el suelo de la V queda muy por debajo y el fallo salta a la vista.')
        : (en ? `In float64, with $h = ${hTex}$ you are on a branch of the V where a correct gradient already gives ${sci(noise64, 1)}: even float64 cannot distinguish it. Return to $h \\approx 10^{-5}$.` : `En float64, con $h = ${hTex}$ estás en una rama de la V donde un gradiente correcto ya da ${sci(noise64, 1)}: ni siquiera float64 lo distingue. Vuelve a $h \\approx 10^{-5}$.`);
    const p32 =
      noise32 > data.bugRel / 10
        ? (en ? `In float32, with $h = ${hTex}$, a correct gradient already gives error ${sci(noise32, 1)}: the bug cannot be distinguished from noise.` : `En float32, con $h = ${hTex}$, un gradiente correcto ya da un error de ${sci(noise32, 1)}: el fallo no se distingue del ruido.`)
        : (en ? `In float32, with $h = ${hTex}$ (near the bottom of its V), a correct gradient would give ${sci(noise32, 1)} and the bug appears, but only in a narrow window of $h$ that is not known in advance. That is why we check in float64.` : `En float32, con $h = ${hTex}$ (cerca del fondo de su V), un gradiente correcto daría ${sci(noise32, 1)} y el fallo asoma, pero solo en una ventana estrecha de $h$ que no conoces de antemano. Por eso se comprueba en float64.`);
    callout = { tone: 'warn', text: (en ? `The analytic gradient has a bug of relative size ${sci(data.bugRel, 1)}. ${p64} ${p32}` : `El gradiente analítico tiene un fallo de tamaño relativo ${sci(data.bugRel, 1)}. ${p64} ${p32}`) };
  }
  else if (fk === 'quad' && method === 'c')
    callout = { tone: 'info', text: (en ? "For a quadratic the third derivative is zero: the centered difference has no truncation error, so the right branch of the V disappears. Only roundoff remains." : 'Para una cuadrática la tercera derivada es nula: la diferencia centrada no tiene error de truncamiento y la rama derecha de la V desaparece. Solo queda el redondeo.') };
  else if (h < data.m64[0] / 30)
    callout = { tone: 'info', text: (en ? "Roundoff region: $f(\\vb{x} + h\\vb{v})$ and $f(\\vb{x} - h\\vb{v})$ agree in nearly all digits, which subtraction cancels. Reducing $h$ worsens the result." : 'Zona de redondeo: $f(\\vb{x} + h\\vb{v})$ y $f(\\vb{x} - h\\vb{v})$ coinciden en casi todas sus cifras y la resta las cancela. Bajar $h$ empeora el resultado.') };
  else if (h > data.m64[0] * 30)
    callout = { tone: 'info', text: (en ? `Truncation region: the error is the neglected Taylor term, ${method === 'c' ? (en ? "which falls as $h^2$ (one decade in $h$, two in error)" : 'que cae como $h^2$ (una década de $h$, dos de error)') : (en ? "which falls as $h$" : 'que cae como $h$')}.` : `Zona de truncamiento: el error es el término de Taylor despreciado, ${method === 'c' ? (en ? "which falls as $h^2$ (one decade in $h$, two in error)" : 'que cae como $h^2$ (una década de $h$, dos de error)') : (en ? "which falls as $h$" : 'que cae como $h$')}.`) };
  else callout = { tone: 'good', text: (en ? "Near the bottom of the float64 V: truncation and roundoff are balanced." : 'Cerca del fondo de la V en float64: el truncamiento y el redondeo están equilibrados.') };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? "Move $h$ using the slider or by clicking the chart. Change the function and formula, and enable the faulty gradient." : "Mueve $h$ con el deslizador o pulsando sobre el gráfico. Cambia de función, de fórmula y activa el gradiente defectuoso."}
      onReset={() => {
        setFk('logdet');
        setMethod('c');
        setLogH(-5);
        setBug(false);
        setTheory(false);
      }}
      controls={
        <>
          <Select label={en ? "Function" : "Función"} value={fk} onChange={setFk} options={(Object.keys(FUNCS) as FnKey[]).map((k) => ({ value: k, label: en ? ({ logdet: "log det X (3×3)", mlp: "tanh layer + λ‖W‖²", quad: "quadratic xᵀAx" } as Record<FnKey,string>)[k] : FUNCS[k].label }))} />
          <Segmented
            label={en ? "Difference" : "Diferencia"}
            value={method}
            onChange={setMethod}
            options={[
              { value: 'c', label: (en ? "Centered" : 'Centrada') },
              { value: 'f', label: (en ? "Forward" : 'Hacia delante') },
            ]}
          />
          <Slider label={en ? "Step $h$" : "Paso $h$"} value={logH} min={-14} max={0} step={0.1} onChange={setLogH} format={() => `h = ${sci(h, 1)}`} />
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '6px 24px' }}>
            <Toggle label={en ? "Theoretical model" : "Modelo teórico"} checked={theory} onChange={setTheory} />
            <Toggle label={en ? "Gradient with a subtle bug" : "Gradiente con un fallo sutil"} checked={bug} onChange={setBug} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "float64 relative error" : "error relativo float64"} value={sci(e64, 1)} color={C64} emphasis />
          <Readout label={en ? "float32 relative error" : "error relativo float32"} value={sci(e32, 1)} color={C32} emphasis />
          <Readout label={en ? "best observed $h$ (64 / 32)" : "mejor $h$ observado (64 / 32)"} value={`${sci(data.m64[0], 0)} / ${sci(data.m32[0], 0)}`} />
          <Readout label={en ? "theoretical $h^\\star$ (64 / 32)" : "$h^\\star$ teórico (64 / 32)"} value={Number.isFinite(data.hs64) ? `${sci(data.hs64, 0)} / ${sci(data.hs32, 0)}` : (en ? "no truncation" : 'sin truncamiento')} />
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gap: 8, minWidth: 0 }}>
        <div style={{ textAlign: 'center', fontSize: narrow ? '0.85rem' : '0.95rem', overflowX: 'auto' }}>
          <span style={{ display: narrow ? 'block' : 'inline' }}>
            <Tex>{F.tex}</Tex>
          </span>
          {!narrow && <span style={{ color: 'var(--ink-3)', margin: '0 8px' }}>·</span>}
          <Tex>{method === 'c' ? String.raw`\dfrac{f(\mat{X} + h\mat{V}) - f(\mat{X} - h\mat{V})}{2h} \approx \inner{\grad f}{\mat{V}}` : String.raw`\dfrac{f(\mat{X} + h\mat{V}) - f(\mat{X})}{h} \approx \inner{\grad f}{\mat{V}}`}</Tex>
          {bug && (
            <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', marginTop: 4 }}>
              {en ? "Bug: " : "Fallo: "}<Tex>{en ? F.bugTex.replace(' en lugar de ', ' instead of ').replace('olvida el término ', 'omits the term ').replace(' con ', ' with ').replace(' casi simétrica', ' nearly symmetric') : F.bugTex}</Tex>
            </div>
          )}
        </div>
        <LogLogChart
          xDec={[-14, 0]}
          yDec={[-17, 1]}
          yStep={narrow ? 4 : 2}
          xStep={narrow ? 4 : 2}
          height={narrow ? 280 : 330}
          series={series}
          vline={{ x: h }}
          dots={[
            { at: [h, e32], color: C32 },
            { at: [h, e64], color: C64 },
          ]}
          notes={notes}
          onPickX={(x) => setLogH(Math.round(Math.log10(x) * 10) / 10)}
          xLabel={en ? "step h" : "paso h"}
          yLabel={en ? "relative error" : "error relativo"}
          ariaLabel={en ? "Finite-difference relative error versus step h" : "Error relativo de la diferencia finita frente al paso h"}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem' }}>
          {legend.map(({ label, color, dash }) => <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}><svg aria-hidden="true" width="36" height="12"><line x1="0" x2="36" y1="6" y2="6" stroke={color} strokeWidth="2" strokeDasharray={dash} strokeLinecap="round" /></svg>{label}</span>)}
          {bug && <span>{en ? 'Faint curves: correct gradient' : 'Curvas tenues: gradiente correcto'}</span>}
        </div>
        <Callout tone={callout.tone}>
          <RichText text={callout.text} />
        </Callout>
        <div style={{ fontSize: '0.78rem', color: 'var(--ink-3)' }}>
          {en ? "Actual calculation in your browser for " : "Cálculo real en tu navegador para "}{nf(EXPS.length, 0)} {en ? "values of " : "valores de "}<Tex>h</Tex>{en ? ": native float64 and float32 emulated by rounding each operation with " : ": float64 nativo y float32 emulado redondeando cada operación con "}<code>Math.fround</code>.
        </div>
      </div>
    </Widget>
  );
}
