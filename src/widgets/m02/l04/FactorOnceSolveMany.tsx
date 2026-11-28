import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, ControlGroup, LineChart, RichText, rng } from '@/widgets/kit';
import { luFactor, luSolve, luInverse, matvecF, vnormF, randomOrthogonal, fromSVD, sci, sciTex, pow10Label, intU, fmtSig } from './lib';

/*
  Factorizar una vez, resolver muchas (y no invertir nunca).
  Pregunta: ¿qué estrategia conviene para resolver k sistemas con la misma matriz, y qué se pierde al usar la inversa?
  Panel de coste: flops exactos (términos dominantes) de eliminar de nuevo cada vez, factorizar una vez y reutilizar LU,
  y formar la inversa explícita, en función de n y k.
  Panel de precisión: experimento real en doble precisión con matrices 50×50 de número de condición prescrito:
  residuo relativo (error hacia atrás) y error relativo de LU y de A⁻¹b.
*/

const N_TEST = 50;
const U_ROUND = 2 ** -53;
const KAPPA_EXPS = Array.from({ length: 15 }, (_, i) => i);

function costs(n: number, k: number) {
  const lu = (2 * n ** 3) / 3;
  const tri = 2 * n * n;
  return { lu: lu + k * tri, inv: 2 * n ** 3 + k * tri, elim: k * (lu + tri) };
}

interface PrecRow {
  e: number;
  resLU: number;
  resInv: number;
  errLU: number;
  errInv: number;
}

/** Experimento de precisión: A = U diag(σ) Vᵀ con σ de 1 a 1/κ, b = A x; LU frente a A⁻¹ b. */
function precisionSweep(seed: number): PrecRow[] {
  const r = rng(seed);
  const n = N_TEST;
  const U = randomOrthogonal(n, () => r.normal());
  const V = randomOrthogonal(n, () => r.normal());
  const xt = new Float64Array(n);
  for (let i = 0; i < n; i++) xt[i] = r.normal();
  const nx = vnormF(xt);
  return KAPPA_EXPS.map((e) => {
    const s = Array.from({ length: n }, (_, i) => 10 ** ((-e * i) / (n - 1)));
    const A = fromSVD(U, s, V, n);
    const b = matvecF(A, xt, n);
    const f = luFactor(A, n);
    const xlu = luSolve(f, b);
    const X = luInverse(f);
    const xinv = matvecF(X, b, n);
    const res = (x: Float64Array) => {
      const Ax = matvecF(A, x, n);
      let s2 = 0;
      for (let i = 0; i < n; i++) s2 += (b[i] - Ax[i]) ** 2;
      return Math.sqrt(s2) / (1 * vnormF(x)); // ‖A‖₂ = σ₁ = 1
    };
    const err = (x: Float64Array) => {
      let s2 = 0;
      for (let i = 0; i < n; i++) s2 += (x[i] - xt[i]) ** 2;
      return Math.sqrt(s2) / nx;
    };
    return { e, resLU: res(xlu), resInv: res(xinv), errLU: err(xlu), errInv: err(xinv) };
  });
}

const FLOOR = 1e-18;
/** Cociente en LaTeX: \times 77.2, \times 7.8 \times 10^{7}. */
const ratio = (v: number) => `\\times\\, ${v >= 1e4 ? sciTex(v, 2) : v >= 100 ? intU(v).replace(/ /g, '\\,') : v.toFixed(v >= 10 ? 1 : 2)}`;

/**
 * Coste de resolver k sistemas con la misma matriz (eliminar cada vez, reutilizar LU, inversa explícita)
 * y precisión medida de LU frente a A⁻¹b en función del número de condición.
 */
export default function FactorOnceSolveMany({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [sn, setSn] = useState(3);
  const [sk, setSk] = useState(2);
  const [ke, setKe] = useState(10);
  const [seed, setSeed] = useState(1);
  const n = Math.round(10 ** sn);
  const k = Math.round(10 ** sk);
  const c = costs(n, k);

  const costSeries = useMemo(() => {
    const ks: number[] = [];
    for (let t = 0; t <= 5.0001; t += 0.05) ks.push(10 ** t);
    return [
      { name: (en ? 'LU once + k substitutions' : 'LU una vez + k sustituciones'), points: ks.map((kk) => [kk, costs(n, kk).lu] as [number, number]), color: 'var(--viz-1)' },
      { name: (en ? 'inverse + k products A⁻¹b' : 'inversa + k productos A⁻¹b'), points: ks.map((kk) => [kk, costs(n, kk).inv] as [number, number]), color: 'var(--viz-2)' },
      { name: (en ? 'eliminate again each time' : 'eliminar de nuevo cada vez'), points: ks.map((kk) => [kk, costs(n, kk).elim] as [number, number]), color: 'var(--viz-3)' },
    ];
  }, [n, en]);

  // el experimento se ejecuta solo en el navegador, tras montar: no bloquea la hidratación ni depende del redondeo del servidor
  const [prec, setPrec] = useState<PrecRow[]>([]);
  useEffect(() => {
    setPrec(precisionSweep(seed));
  }, [seed]);
  const precSeries = useMemo(() => {
    const pt = (f: (r: PrecRow) => number) => prec.map((r) => [10 ** r.e, Math.max(FLOOR, f(r))] as [number, number]);
    return [
      { name: (en ? 'LU: relative residual' : 'LU: residuo relativo'), points: pt((r) => r.resLU), color: 'var(--viz-1)' },
      { name: (en ? 'inverse: relative residual' : 'inversa: residuo relativo'), points: pt((r) => r.resInv), color: 'var(--viz-2)' },
      { name: (en ? 'LU: relative error' : 'LU: error relativo'), points: pt((r) => r.errLU), color: 'var(--viz-1)', dashed: true },
      { name: (en ? 'inverse: relative error' : 'inversa: error relativo'), points: pt((r) => r.errInv), color: 'var(--viz-2)', dashed: true },
      { name: (en ? 'reference κ(A)·u' : 'referencia κ(A)·u'), points: prec.map((r) => [10 ** r.e, 10 ** r.e * U_ROUND] as [number, number]), color: 'var(--ink-3)', dashed: true },
    ];
  }, [prec, en]);
  const row: PrecRow | undefined = prec[ke];
  const subhead = (text: string) => (
    <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-3)', marginTop: 4 }}>
      <RichText text={text} />
    </div>
  );

  const head = (text: string) => (
    <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--ink)', margin: '2px 0 6px' }}>
      <RichText text={text} />
    </div>
  );

  return (
    <Widget
      locale={locale}
      hint={en ? "Move $n$ and $k$ to see where costs cross; move $\\kappa(\\mat{A})$ and compare residuals." : "Mueve $n$ y $k$ para ver dónde se cruzan los costes; mueve $\\kappa(\\mat{A})$ y compara los residuos."}
      onReset={() => {
        setSn(3);
        setSk(2);
        setKe(10);
        setSeed(1);
      }}
      controls={
        <>
          <ControlGroup title={en ? "Cost" : "Coste"}>
            <Slider label={en ? "Size $n$" : "Tamaño $n$"} value={sn} min={1} max={4.5} step={0.05} onChange={setSn} format={() => intU(n)} />
            <Slider label={en ? "Number of systems $k$" : "Número de sistemas $k$"} value={sk} min={0} max={5} step={0.05} onChange={setSk} format={() => intU(k)} />
          </ControlGroup>
          <ControlGroup title={en ? "Accuracy" : "Precisión"}>
            <Slider label={en ? "Condition number $\\kappa(\\mat{A})$" : "Condición $\\kappa(\\mat{A})$"} value={ke} min={0} max={14} step={1} onChange={setKe} format={(v) => pow10Label(10 ** v)} />
            <div>
              <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New matrices' : 'Nuevas matrices'}</Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          {subhead((en ? 'Flops for these $n$ and $k$' : 'Flops con estos $n$ y $k$'))}
          <Readout label={en ? "LU route" : "Ruta LU"} tex value={sciTex(c.lu, 2)} color="var(--viz-1)" />
          <Readout label={en ? "Inverse route" : "Ruta inversa"} tex value={sciTex(c.inv, 2)} color="var(--viz-2)" />
          <Readout label={en ? "Eliminate each time" : "Eliminar cada vez"} tex value={sciTex(c.elim, 2)} color="var(--viz-3)" />
          <Readout label={en ? "Eliminate / LU" : "Eliminar / LU"} tex value={ratio(c.elim / c.lu)} emphasis />
          <Readout label={en ? "Inverse / LU" : "Inversa / LU"} tex value={ratio(c.inv / c.lu)} />
          {subhead((en ? `Relative residual with $\\kappa(\\mat{A}) = 10^{${ke}}$` : `Residuo relativo con $\\kappa(\\mat{A}) = 10^{${ke}}$`))}
          <Readout label={en ? "With LU" : "Con LU"} tex value={row ? sciTex(row.resLU, 1) : '\\ldots'} color="var(--viz-1)" />
          <Readout label={en ? "With $\\mat{A}\\inv\\vb{b}$" : "Con $\\mat{A}\\inv\\vb{b}$"} tex value={row ? sciTex(row.resInv, 1) : '\\ldots'} color="var(--viz-2)" />
          <Readout label={en ? "Inverse / LU" : "Inversa / LU"} tex value={row ? ratio(row.resInv / row.resLU) : '\\ldots'} emphasis />
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          {head((en ? `Cost in flops to solve $k$ systems with the same matrix $${intU(n).replace(/ /g, '\\,')} \\times ${intU(n).replace(/ /g, '\\,')}$` : `Coste en flops para resolver $k$ sistemas con la misma matriz $${intU(n).replace(/ /g, '\\,')} \\times ${intU(n).replace(/ /g, '\\,')}$`))}
          <LineChart
            height={230}
            marker={k}
            endDots={false}
            series={costSeries}
            x={{ label: (en ? 'number of systems k' : 'número de sistemas k'), log: true, domain: [1, 1e5], ticks: 5, format: pow10Label }}
            y={{ label: 'flops', log: true, ticks: 5, format: pow10Label }}
          />
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: 6, lineHeight: 1.5 }}>
            <RichText
              text={(en ? `Each new system costs $2n^2$ with LU and $2n^3/3 + 2n^2$ when eliminating again: about $n/3$ times more. With these values, factorization is ${fmtSig((100 * (2 * n ** 3) / 3) / c.lu, 3)}% of the LU route's total cost.` : `Cada sistema nuevo cuesta $2n^2$ con LU y $2n^3/3 + 2n^2$ si se elimina de nuevo: unas $n/3$ veces más. Con estos valores, la factorización es el ${fmtSig((100 * (2 * n ** 3) / 3) / c.lu, 3)} % del coste total de la ruta LU.`)}
            />
          </div>
        </div>
        <div>
          {head((en ? 'Accuracy measured in double precision: $50 \\times 50$ matrices with prescribed $\\kappa(\\mat{A})$' : 'Precisión medida en doble precisión: matrices $50 \\times 50$ con $\\kappa(\\mat{A})$ prescrito'))}
          <LineChart
            height={250}
            marker={10 ** ke}
            endDots={false}
            series={precSeries}
            x={{ label: (en ? 'condition number κ(A)' : 'número de condición κ(A)'), log: true, domain: [1, 1e14], ticks: 7, format: pow10Label }}
            y={{ label: (en ? 'relative' : 'relativo'), log: true, domain: [1e-18, 1], ticks: 6, format: pow10Label }}
          />
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: 6, lineHeight: 1.5 }}>
            <RichText text={en ? "Relative residual $\\norm{\\vb{b} - \\mat{A}\\hat{\\vb{x}}} / (\\norm{\\mat{A}}\\norm{\\hat{\\vb{x}}})$: the backward error. Re-eliminating each time performs exactly the same operations as reusing LU, so its accuracy is LU's." : "Residuo relativo $\\norm{\\vb{b} - \\mat{A}\\hat{\\vb{x}}} / (\\norm{\\mat{A}}\\norm{\\hat{\\vb{x}}})$: el error hacia atrás. Eliminar de nuevo cada vez hace exactamente las mismas operaciones que reutilizar LU, así que su precisión es la de LU."} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
