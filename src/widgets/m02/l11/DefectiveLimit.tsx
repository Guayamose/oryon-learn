import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, LineChart, ROLE, type Mat2 } from '@/widgets/kit';
import { powM, opNorm, fmtG, texG, useMounted } from './lib';

/*
  Cerca de Jordan.
  Pregunta: ¿qué le pasa a la diagonalización cuando una matriz se acerca a una defectiva?
  A_ε = [[λ, 1], [ε, λ]] tiene autovalores λ ± √ε y autovectores (1, ±√ε). Una perturbación de tamaño ε mueve los
  autovalores √ε (mucho más), los autovectores se vuelven paralelos, κ(V) ≈ 1/√ε y calcular Aᵏ como VΛᵏV⁻¹ en
  doble precisión pierde cifras en la misma proporción. En ε = 0 queda el bloque de Jordan, cuyas potencias
  llevan el factor polinómico k λ^{k−1}.
*/

const K_ERR = 20;
const EPS_GRID = Array.from({ length: 53 }, (_, i) => -14 + i * 0.25); // log10 ε de −14 a −1
const U = 2 ** -53;

/** Aᵏ calculada como V Λᵏ V⁻¹ en doble precisión (como haría un código que diagonaliza). */
function powByEig(lam: number, eps: number, k: number): Mat2 {
  const s = Math.sqrt(eps);
  const a = (lam + s) ** k;
  const b = (lam - s) ** k;
  // V = [[1, 1], [s, −s]],  V⁻¹ = (1/(2s)) [[s, 1], [s, −1]]
  const V: Mat2 = [
    [1, 1],
    [s, -s],
  ];
  const inv = 1 / (2 * s);
  const Vi: Mat2 = [
    [s * inv, inv],
    [s * inv, -inv],
  ];
  const VL: Mat2 = [
    [V[0][0] * a, V[0][1] * b],
    [V[1][0] * a, V[1][1] * b],
  ];
  return [
    [VL[0][0] * Vi[0][0] + VL[0][1] * Vi[1][0], VL[0][0] * Vi[0][1] + VL[0][1] * Vi[1][1]],
    [VL[1][0] * Vi[0][0] + VL[1][1] * Vi[1][0], VL[1][0] * Vi[0][1] + VL[1][1] * Vi[1][1]],
  ];
}

const relErr = (X: Mat2, Y: Mat2) => {
  const d: Mat2 = [
    [X[0][0] - Y[0][0], X[0][1] - Y[0][1]],
    [X[1][0] - Y[1][0], X[1][1] - Y[1][1]],
  ];
  return opNorm(d) / opNorm(Y);
};

const condV = (eps: number) => {
  // V = [[1, 1], [s, −s]]: valores singulares √2 y √2·s
  const s = Math.sqrt(eps);
  return 1 / s;
};

/** Interactivo de m02-l11: sensibilidad √ε de los autovalores, κ(V) y el límite de Jordan. */
export default function DefectiveLimit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Limit locale={locale} /> : <div style={{ minHeight: 560 }} aria-busy="true" />;
}

function Limit({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logE, setLogE] = useState(-8);
  const [jordan, setJordan] = useState(false);
  const [lam, setLam] = useState(0.9);
  const eps = jordan ? 0 : 10 ** logE;
  const s = Math.sqrt(eps);

  const sweep = useMemo(() => {
    const err: [number, number][] = [];
    const gap: [number, number][] = [];
    const kap: [number, number][] = [];
    const pert: [number, number][] = [];
    for (const le of EPS_GRID) {
      const e = 10 ** le;
      const A: Mat2 = [
        [lam, 1],
        [e, lam],
      ];
      err.push([e, Math.max(relErr(powByEig(lam, e, K_ERR), powM(A, K_ERR)), 1e-17)]);
      gap.push([e, 2 * Math.sqrt(e)]);
      kap.push([e, condV(e)]);
      pert.push([e, e]);
    }
    return { err, gap, kap, pert };
  }, [lam]);

  const powers = useMemo(() => {
    const A: Mat2 = [
      [lam, 1],
      [eps, lam],
    ];
    const n: [number, number][] = [];
    const ref: [number, number][] = [];
    const poly: [number, number][] = [];
    // entrada (1, 2) de A_ε^k: ((λ+√ε)^k − (λ−√ε)^k)/(2√ε) → kλ^{k−1}, exacta en ε = 0
    for (let k = 0; k <= 60; k++) {
      n.push([k, powM(A, k)[0][1]]);
      ref.push([k, lam ** k]);
      poly.push([k, k * lam ** (k - 1)]);
    }
    return { n, ref, poly };
  }, [lam, eps]);

  const Acur: Mat2 = [
    [lam, 1],
    [eps, lam],
  ];
  const err = jordan ? NaN : relErr(powByEig(lam, eps, K_ERR), powM(Acur, K_ERR));
  const angle = (2 * Math.atan(s) * 180) / Math.PI;
  const peak = Math.max(...powers.n.map((p) => p[1]));

  return (
    <Widget
      locale={locale}
      hint={en ? "Lower $\\varepsilon$: eigenvalues separate like $2\\sqrt{\\varepsilon}$, $\\kappa(\\mat{V})$ grows like $1/\\sqrt{\\varepsilon}$, and diagonalization loses digits. Set $\\varepsilon = 0$ to see the Jordan block." : "Baja $\\varepsilon$: los autovalores se separan como $2\\sqrt{\\varepsilon}$, $\\kappa(\\mat{V})$ crece como $1/\\sqrt{\\varepsilon}$ y la diagonalización pierde cifras. Activa $\\varepsilon = 0$ para ver el bloque de Jordan."}
      onReset={() => {
        setLogE(-8);
        setJordan(false);
        setLam(0.9);
      }}
      controls={
        <>
          <Slider label={en ? "Perturbation $\\varepsilon$" : "Perturbación $\\varepsilon$"} value={logE} min={-14} max={-1} step={0.25} onChange={(v) => { setLogE(v); setJordan(false); }} format={(v) => `10${supN(v)}`} />
          <Toggle label={en ? "ε = 0 (Jordan block)" : "ε = 0 (bloque de Jordan)"} checked={jordan} onChange={setJordan} />
          <Slider label={en ? "Eigenvalue $\\lambda$" : "Autovalor $\\lambda$"} value={lam} min={0.5} max={0.98} step={0.01} onChange={setLam} format={(v) => v.toFixed(2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Eigenvalues $\\lambda \\pm \\sqrt{\\varepsilon}$" : "Autovalores $\\lambda \\pm \\sqrt{\\varepsilon}$"} value={jordan ? `${lam.toFixed(2)} (${en ? "double" : "doble"})` : `${lam.toFixed(2)} ± ${fmtG(s, 2)}`} />
          <Readout label={en ? "Angle between eigenvectors" : "Ángulo entre autovectores"} value={jordan ? (en ? '0° (only one exists)' : '0° (solo hay uno)') : `${fmtG(angle, 2)}°`} />
          <Readout label="$\kappa(\mat{V})$" value={jordan ? '∞' : fmtG(condV(eps), 2)} color={ROLE.e1} />
          <Readout label={`${en ? "Relative error of" : "Error relativo de"} $\\mat{V}\\mat{\\Lambda}^{${K_ERR}}\\mat{V}^{-1}$`} value={jordan ? (en ? 'V does not exist' : 'no existe V') : fmtG(err, 2)} color="var(--viz-5)" emphasis />
          <Readout label="$\max_k\, (\mat{A}^k)_{12}$" value={fmtG(peak, 3)} color={ROLE.u} />
          <Callout tone={jordan ? 'warn' : 'info'}>
            <RichText
              text={
                jordan
                  ? (en ? '$\\varepsilon = 0$: double eigenvalue with one eigenvector. $\\mat{A}$ is not diagonalizable and $(\\mat{A}^k)_{12} = k\\lambda^{k-1}$ exactly.' : '$\\varepsilon = 0$: autovalor doble con un solo autovector. $\\mat{A}$ no es diagonalizable y $(\\mat{A}^k)_{12} = k\\lambda^{k-1}$ exactamente.')
                  : (en ? `A perturbation of size $\\varepsilon = ${texG(eps, 2)}$ moved the eigenvalues by $\\sqrt{\\varepsilon} = ${texG(s, 2)}$: a factor $1/\\sqrt{\\varepsilon} = ${texG(1 / s, 2)}$ larger.` : `Una perturbación de tamaño $\\varepsilon = ${texG(eps, 2)}$ ha movido los autovalores $\\sqrt{\\varepsilon} = ${texG(s, 2)}$: un factor $1/\\sqrt{\\varepsilon} = ${texG(1 / s, 2)}$ más.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 6px 4px' }}>
        <RichText text={en ? "Sensitivity versus $\\varepsilon$ (log-log scale)" : "Sensibilidad frente a $\\varepsilon$ (escala log-log)"} />
      </div>
      <LineChart
        height={250}
        endDots={false}
        hover={false}
        marker={jordan ? undefined : eps}
        series={[
          { name: (en ? 'perturbation ε' : 'perturbación ε'), points: sweep.pert, color: 'var(--ink-3)', dashed: true },
          { name: (en ? 'separation 2√ε' : 'separación 2√ε'), points: sweep.gap, color: ROLE.u },
          { name: 'κ(V) = 1/√ε', points: sweep.kap, color: ROLE.e1 },
          { name: `${en ? "error of" : "error de"} VΛ${supN(K_ERR)}V⁻¹`, points: sweep.err, color: 'var(--viz-5)' },
          { name: 'u/√ε', points: sweep.pert.map(([e]) => [e, U / Math.sqrt(e)]), color: 'var(--ink-2)', dashed: true },
        ]}
        x={{ label: 'ε', log: true, domain: [1e-14, 1e-1], format: fmtPowX }}
        y={{ label: (en ? 'magnitude' : 'magnitud'), log: true, domain: [1e-17, 1e8], format: fmtPow }}
      />
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)', margin: '14px 0 6px 4px' }}>
        <RichText text={jordan ? (en ? 'Entry $(1, 2)$ of powers of the Jordan block: exactly $k\\lambda^{k-1}$' : 'Entrada $(1, 2)$ de las potencias del bloque de Jordan: exactamente $k\\lambda^{k-1}$') : (en ? 'Entry $(1, 2)$ of $\\mat{A}_\\varepsilon^k$ versus the Jordan value, $k\\lambda^{k-1}$' : 'Entrada $(1, 2)$ de $\\mat{A}_\\varepsilon^k$ frente a la de Jordan, $k\\lambda^{k-1}$')} />
      </div>
      <LineChart
        height={200}
        endDots={false}
        series={[
          { name: '(Aᵏ)₁₂', points: powers.n, color: ROLE.u },
          { name: 'kλᵏ⁻¹ (Jordan)', points: powers.poly, color: 'var(--viz-5)', dashed: true },
          { name: 'λᵏ (diagonal)', points: powers.ref, color: ROLE.truth, dashed: true },
        ]}
        x={{ label: (en ? 'step k' : 'paso k'), domain: [0, 60] }}
        y={{ label: (en ? 'value' : 'valor') }}
      />
    </Widget>
  );
}

const SUPS: Record<string, string> = { '-': '⁻', '.': '·', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
function supN(v: number) {
  const r = Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : v.toFixed(2).replace(/0+$/, '');
  return r.split('').map((c) => SUPS[c] ?? c).join('');
}
function fmtPowX(v: number) {
  const e = Math.round(Math.log10(v));
  if (Math.abs(Math.log10(v) - e) > 1e-6 || e % 2 !== 0) return '';
  return `10${supN(e)}`;
}
function fmtPow(v: number) {
  const e = Math.round(Math.log10(v));
  if (Math.abs(Math.log10(v) - e) > 1e-6) return '';
  if (e % 5 !== 0) return '';
  if (e === 0) return '1';
  return `10${supN(e)}`;
}
