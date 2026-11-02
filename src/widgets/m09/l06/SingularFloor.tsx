import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, Callout, RichText, useNarrow, rng, num } from '@/widgets/kit';
import { randomOrthogonal, matmul, transpose, svdJacobi, eigSymJacobi, digits, type Mat } from './lib';
import { useMounted } from './useMounted';

/*
  Interactivo 4 de m09-l06: el suelo de AᵀA.
  Pregunta: ¿por qué los valores singulares pequeños se pierden si se calculan como raíces de los autovalores de AᵀA?
  Modelo explícito: A = U diag(σ) Vᵀ ∈ R^{20×10} con U, V ortogonales aleatorias de semilla fija y σᵢ equiespaciados
  en escala logarítmica entre 1 y 10^{−p} (p lo elige el lector). Todo se calcula aquí en float64:
    - SVD de A por Jacobi de una cara (estable hacia atrás, como gesvd/gesdd);
    - √λᵢ de la matriz AᵀA ya formada en float64, con autovalores por Jacobi cíclico (exactos para esa matriz salvo u).
  El error de la segunda vía no es del solver: está en formar AᵀA, que redondea σᵢ² con un error absoluto ~ u σ₁².
*/

const M = 20;
const N = 10;
const U_EPS = 2 ** -53;

export default function SingularFloor() {
  const [p, setP] = useState(12);
  const narrow = useNarrow();
  const mounted = useMounted();

  const { U, V } = useMemo(() => {
    const g = rng(606);
    const Uf = randomOrthogonal(M, () => g.normal());
    const Vf = randomOrthogonal(N, () => g.normal());
    return { U: Uf.map((r) => r.slice(0, N)), V: Vf };
  }, []);

  const res = useMemo(() => {
    const sig = Array.from({ length: N }, (_, i) => 10 ** ((-p * i) / (N - 1)));
    const US: Mat = U.map((r) => r.map((u, j) => u * sig[j]));
    const A = matmul(US, transpose(V));
    const sSvd = svdJacobi(A);
    const G = matmul(transpose(A), A);
    const ev = eigSymJacobi(G);
    const sAta = ev.map((l) => (l > 0 ? Math.sqrt(l) : NaN));
    return { sig, sSvd, ev, sAta };
  }, [p, U, V]);

  const pts = (arr: number[]): [number, number][] => (mounted ? arr : []).map((v, i) => [i + 1, v] as [number, number]).filter((q) => Number.isFinite(q[1]) && q[1] > 0);
  const relSvd = res.sig.map((s, i) => Math.abs(res.sSvd[i] - s) / s);
  const relAta = res.sig.map((s, i) => (Number.isFinite(res.sAta[i]) ? Math.abs(res.sAta[i] - s) / s : Infinity));
  const lost = relAta.filter((r) => !(r < 0.5)).length;
  const negs = res.ev.filter((l) => l <= 0).length;
  const last = N - 1;
  const fmt = (v: number) => (Number.isFinite(v) ? v.toExponential(2).replace('-', '−').replace('e+', 'e') : 'λ ≤ 0');

  return (
    <Widget
      layout="bottom"
      onReset={() => setP(12)}
      hint="Sube $p$ (el número de condición es $10^p$) y mira en qué valor singular se separa la curva de $\sqrt{\lambda_i(\mat{A}\T\mat{A})}$ de la verdadera."
      controls={
        <>
          <Slider label="$p$: $\sigma_{\min} = 10^{-p}$" value={p} min={1} max={16} step={0.5} onChange={setP} format={(v) => num(v, 1)} />
        </>
      }
      readouts={!mounted ? <Readout label="Calculando" value="…" /> : 
        <>
          <Readout label="$\sigma_{\min}$ verdadero" value={fmt(res.sig[last])} />
          <Readout label="$\sigma_{\min}$ con la SVD de $\mat{A}$" value={`${fmt(res.sSvd[last])}  (${num(digits(relSvd[last]), 1)} cifras)`} color="var(--viz-1)" />
          <Readout label="$\sqrt{\lambda_{\min}(\mat{A}\T\mat{A})}$" value={`${fmt(res.sAta[last])}  (${num(digits(relAta[last]), 1)} cifras)`} color="var(--viz-8)" emphasis />
          <Readout label="Suelo previsto $\sqrt{u}\,\sigma_1$" value={fmt(Math.sqrt(U_EPS))} />
          <Readout label="Valores singulares perdidos por $\mat{A}\T\mat{A}$" value={`${lost} de ${N}${negs ? ` (${negs} con λ ≤ 0)` : ''}`} />
          {lost > 0 && (
            <Callout tone="warn">
              <RichText text="Por debajo de $\sqrt{u}\,\sigma_1 \approx 10^{-8}$, $\sigma_i^2$ queda por debajo del error de redondeo de $\mat{A}\T\mat{A}$ y no sobrevive ni una cifra." />
            </Callout>
          )}
        </>
      }
    >
      <LineChart
        height={narrow ? 260 : 320}
        series={[
          { name: 'σᵢ verdaderos', points: pts(res.sig), color: 'var(--ink-2)', dashed: true },
          { name: 'SVD de A', points: pts(res.sSvd), color: 'var(--viz-1)' },
          { name: '√λᵢ(AᵀA)', points: pts(res.sAta), color: 'var(--viz-8)' },
        ]}
        x={{ label: 'índice i', domain: [1, N] }}
        y={{ label: 'valor singular', log: true, domain: [1e-17, 2] }}
      />
    </Widget>
  );
}
