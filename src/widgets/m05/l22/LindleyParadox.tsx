import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Legend, RichText, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, areaPath, f2, sci, pow10, phi, Phi, grid } from './lib';

/*
  Interactivo 2 de m05-l22: la paradoja de Lindley.
  Pregunta: ¿por qué un valor p de 0.012 puede convivir con un factor de Bayes que favorece la nula?
  Modelo: X̄ ~ N(μ, σ²/n); H₀: μ = 0 frente a H₁: μ ~ N(0, τ²). El estadístico Z = √n X̄/σ se fija en z.
  Bajo H₀, Z ~ N(0, 1); bajo H₁, marginalmente Z ~ N(0, 1 + r) con r = nτ²/σ². El valor p es el área de las
  colas de la primera más allá de |z| (no depende de n ni de τ); el factor de Bayes BF₀₁ es el cociente de las
  ALTURAS de las dos predictivas en z. Al crecer r, la predictiva de H₁ se aplana (reparte su probabilidad entre
  datos cada vez más extremos) y su altura en z cae como 1/√r: BF₀₁ ≈ √r·e^{−z²/2} → ∞.
  Abajo, log₁₀ BF₀₁ frente a n con las franjas de Kass y Raftery y la cota de la mejor τ.
*/

const C_H0 = 'var(--viz-1)';
const C_H1 = 'var(--viz-2)';
const C_MIN = 'var(--ink-2)';
const N_LO = 0;
const N_HI = 7;
const Y_LO = -3;
const Y_HI = 4.5;

const bf01 = (z: number, r: number) => Math.sqrt(1 + r) * Math.exp((-0.5 * z * z * r) / (1 + r));
/** el menor BF₀₁ alcanzable variando τ (con un prior normal centrado en 0) */
const minBf01 = (z: number) => (Math.abs(z) > 1 ? Math.abs(z) * Math.exp(-(z * z - 1) / 2) : 1);

function kassRaftery(bf: number, en = false): string {
  const fav = bf >= 1 ? 'H₀' : 'H₁';
  const b = bf >= 1 ? bf : 1 / bf;
  if (b < 3) return en ? `barely worth mentioning (${fav})` : `apenas digna de mención (${fav})`;
  if (b < 20) return en ? `positive for ${fav}` : `positiva a favor de ${fav}`;
  if (b < 150) return en ? `strong for ${fav}` : `fuerte a favor de ${fav}`;
  return en ? `very strong for ${fav}` : `muy fuerte a favor de ${fav}`;
}

export default function LindleyParadox({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [logN, setLogN] = useState(4);
  const [logTau, setLogTau] = useState(0);
  const [z, setZ] = useState(2.5);
  const [refA, wA] = useWidth<HTMLDivElement>(360, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(360, 240);

  const n = 10 ** logN;
  const tau = 10 ** logTau;
  const r = n * tau * tau;
  const bf = bf01(z, r);
  const pval = 2 * (1 - Phi(Math.abs(z)));
  const postH0 = bf / (1 + bf);
  const effect = z / Math.sqrt(n);

  /* panel A: predictivas de Z */
  const zs = useMemo(() => grid(-5.5, 5.5, 441), []);
  const f0 = useMemo(() => Float64Array.from(zs, (v) => phi(v)), [zs]);
  const s1 = Math.sqrt(1 + r);
  const f1 = Float64Array.from(zs, (v) => phi(v / s1) / s1);
  const tailR = Float64Array.from(zs, (v) => (v >= Math.abs(z) ? phi(v) : NaN));
  const tailL = Float64Array.from(zs, (v) => (v <= -Math.abs(z) ? phi(v) : NaN));
  const hA = narrow ? 220 : 250;
  const mA = { l: 36, r: 10, t: 12, b: 34 };
  const sxA = scaleOf(-5.5, 5.5, mA.l, wA - mA.r);
  const syA = scaleOf(0, 0.44, hA - mA.b, mA.t);
  const h0 = phi(z);
  const h1 = phi(z / s1) / s1;

  /* panel B: log10 BF01 frente a log10 n */
  const ls = useMemo(() => grid(N_LO, N_HI, 141), []);
  const curve = Float64Array.from(ls, (l) => Math.log10(bf01(z, 10 ** l * tau * tau)));
  const lmin = Math.log10(minBf01(z));
  const hB = narrow ? 220 : 250;
  const mB = { l: 36, r: 10, t: 12, b: 34 };
  const sxB = scaleOf(N_LO, N_HI, mB.l, wB - mB.r);
  const syB = scaleOf(Y_LO, Y_HI, hB - mB.b, mB.t);
  const cur = Math.log10(bf);
  const xTicksB = Array.from({ length: N_HI - N_LO + 1 }, (_, i) => ({ v: N_LO + i, label: narrow && i % 2 ? '' : pow10(N_LO + i) }));
  const yTicksB = [-3, -2, -1, 0, 1, 2, 3, 4].map((v) => ({ v, label: pow10(v) }));
  const bands = [Math.log10(3), Math.log10(20), Math.log10(150)];

  const rejects = pval < 0.05;
  const msg =
    bf > 1 && rejects
      ? `El test rechaza $H_0$ al 5 % ($p = ${f2(pval, 4)}$), pero los datos son ${f2(bf, 1)} veces más probables bajo $H_0$ que bajo $H_1$. El efecto estimado es $\\bar x/\\sigma = ${sci(effect, 2)}$: minúsculo frente a los efectos que el prior de $H_1$ consideraba plausibles (del orden de $\\tau/\\sigma = ${sci(tau, 2)}$).`
      : bf > 1
        ? `Aquí no hay conflicto: el test no rechaza ($p = ${f2(pval, 4)}$) y el factor de Bayes favorece a $H_0$ por ${f2(bf, 1)}. Sube $z$ por encima de 1.96 y después aumenta $n$ o $\\tau$.`
        : rejects
          ? `Aquí coinciden: $p = ${f2(pval, 4)}$ y $\\mathrm{BF}_{10} = ${f2(1 / bf, 2)}$ a favor de $H_1$. Sube $n$ o $\\tau$ sin tocar $z$ y observa la altura de la curva naranja en $z$.`
          : `El test no rechaza ($p = ${f2(pval, 4)}$), aunque el factor de Bayes favorece ligeramente a $H_1$ ($\\mathrm{BF}_{10} = ${f2(1 / bf, 2)}$). Sube $n$ o $\\tau$ sin tocar $z$ y observa la altura de la curva naranja en $z$.`;
  const msgEn = bf > 1 && rejects
    ? `The test rejects $H_0$ at 5% ($p = ${f2(pval, 4)}$), but the data are ${f2(bf, 1)} times more likely under $H_0$ than $H_1$. The estimated effect is $\\bar x/\\sigma = ${sci(effect, 2)}$: tiny compared with effects considered plausible by the $H_1$ prior (of order $\\tau/\\sigma = ${sci(tau, 2)}$).`
    : bf > 1 ? `There is no conflict here: the test does not reject ($p = ${f2(pval, 4)}$) and the Bayes factor favors $H_0$ by ${f2(bf, 1)}. Increase $z$ above 1.96 and then increase $n$ or $\\tau$.`
      : rejects ? `Here they agree: $p = ${f2(pval, 4)}$ and $\\mathrm{BF}_{10} = ${f2(1 / bf, 2)}$ in favor of $H_1$. Increase $n$ or $\\tau$ without changing $z$ and observe the height of the orange curve at $z$.`
        : `The test does not reject ($p = ${f2(pval, 4)}$), although the Bayes factor slightly favors $H_1$ ($\\mathrm{BF}_{10} = ${f2(1 / bf, 2)}$). Increase $n$ or $\\tau$ without changing $z$ and observe the height of the orange curve at $z$.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setLogN(4);
        setLogTau(0);
        setZ(2.5);
      }}
      hint={en ? 'Increase $n$ (or prior width $\\tau$ under $H_1$) without changing $z$: the shaded area, the p-value, stays put; the orange height at $z$ falls.' : 'Sube $n$ (o la anchura $\\tau$ del prior bajo $H_1$) sin cambiar $z$: el área sombreada, que es el valor p, no se mueve; la altura naranja en $z$ se hunde.'}
      controls={
        <>
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={logN} min={N_LO} max={N_HI} step={0.05} onChange={setLogN} format={(v) => sci(10 ** v, 0)} />
          <Slider label={en ? 'Prior width under $H_1$, $\\tau/\\sigma$' : 'Anchura del prior bajo $H_1$, $\\tau/\\sigma$'} value={logTau} min={-1} max={2} step={0.05} onChange={setLogTau} format={(v) => sci(10 ** v, 2)} />
          <Slider label={en ? 'Observed statistic $z$' : 'Estadístico observado $z$'} value={z} min={0} max={4} step={0.05} onChange={setZ} format={(v) => f2(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Two-sided p-value' : 'Valor p bilateral'} value={f2(pval, 4)} color={C_H0} />
          <Readout label="$r = n\tau^2/\sigma^2$" value={sci(r, 2)} />
          <Readout label={en ? '$\\mathrm{BF}_{01}$ (ratio of heights)' : '$\\mathrm{BF}_{01}$ (cociente de alturas)'} value={sci(bf, 2)} emphasis />
          <Readout label={en ? 'Evidence (Kass and Raftery)' : 'Evidencia (Kass y Raftery)'} value={kassRaftery(bf, en)} />
          <Readout label={en ? '$\\Pr(H_0 \\given \\text{data})$ with $\\Pr(H_0) = \\tfrac12$' : '$\\Pr(H_0 \\given \\text{datos})$ con $\\Pr(H_0) = \\tfrac12$'} value={f2(postH0, 3)} />
          <Readout label={en ? 'Smallest possible $\\mathrm{BF}_{01}$ with a normal prior' : 'Menor $\\mathrm{BF}_{01}$ posible con un prior normal'} value={sci(minBf01(z), 3)} color={C_MIN} />
          <Callout tone={bf > 1 && pval < 0.05 ? 'warn' : 'info'}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }} ref={refA}>
          <div style={panelTitle}>
            <RichText text={en ? 'Predictive distributions of $Z = \\sqrt{n}\\,\\bar X/\\sigma$: area = p-value, heights = Bayes factor' : 'Predictivas de $Z = \\sqrt{n}\\,\\bar X/\\sigma$: área = valor p, alturas = factor de Bayes'} />
          </div>
          <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(-5, 5, 5)} yTicks={linearTicks(0, 0.4, 4)} xLabel="z" ariaLabel={en ? 'Predictive densities of Z under the null and alternative' : 'Densidades predictivas de Z bajo la nula y bajo la alternativa'}>
            <path d={areaPath(zs, tailR, sxA, syA)} fill={C_H0} fillOpacity={0.3} />
            <path d={areaPath(zs, tailL, sxA, syA)} fill={C_H0} fillOpacity={0.3} />
            <path d={linePath(zs, f0, sxA, syA)} fill="none" stroke={C_H0} strokeWidth={2.4} />
            <path d={linePath(zs, f1, sxA, syA)} fill="none" stroke={C_H1} strokeWidth={2.4} />
            <line x1={sxA(z)} x2={sxA(z)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="4 3" />
            <line x1={sxA(z) + 5} x2={sxA(z) + 5} y1={syA(0)} y2={syA(h0)} stroke={C_H0} strokeWidth={4} strokeLinecap="round" />
            <line x1={sxA(z) + 11} x2={sxA(z) + 11} y1={syA(0)} y2={syA(h1)} stroke={C_H1} strokeWidth={4} strokeLinecap="round" />
            <circle cx={sxA(z)} cy={syA(h0)} r={4} fill={C_H0} />
            <circle cx={sxA(z)} cy={syA(h1)} r={4} fill={C_H1} />
            <SvgText x={sxA(z) - 6} y={mA.t + 12} anchor="end" size={10.5} color="var(--ink)">
              {`z = ${f2(z, 2)}`}
            </SvgText>
            {/* lupa: las dos alturas en z, reescaladas a la mayor */}
            {(() => {
              const bx = mA.l + 10;
              const by = mA.t + 8;
              const bh = 64;
              const hm = Math.max(h0, h1);
              const b0 = (bh * h0) / hm;
              const b1 = (bh * h1) / hm;
              return (
                <g>
                  <rect x={bx - 6} y={by - 4} width={104} height={bh + 30} rx={6} fill="var(--viz-surface)" stroke="var(--viz-grid)" />
                  <rect x={bx + 4} y={by + bh - b0} width={16} height={b0} fill={C_H0} rx={2} />
                  <rect x={bx + 28} y={by + bh - b1} width={16} height={b1} fill={C_H1} rx={2} />
                  <SvgText x={bx + 12} y={by + bh + 13} anchor="middle" size={10} color={C_H0}>
                    H₀
                  </SvgText>
                  <SvgText x={bx + 36} y={by + bh + 13} anchor="middle" size={10} color={C_H1}>
                    H₁
                  </SvgText>
                  <SvgText x={bx + 52} y={by + 14} size={10} color="var(--ink-2)">
                    {en ? 'heights' : 'alturas'}
                  </SvgText>
                  <SvgText x={bx + 52} y={by + 28} size={10} color="var(--ink-2)">
                    {en ? 'at z' : 'en z'}
                  </SvgText>
                  <SvgText x={bx + 52} y={by + 48} size={11} color="var(--ink)">
                    {`×${sci(h0 >= h1 ? h0 / h1 : h1 / h0, 2)}`}
                  </SvgText>
                </g>
              );
            })()}
          </Frame>
        </div>
        <div style={{ minWidth: 0 }} ref={refB}>
          <div style={panelTitle}>
            <RichText text={en ? '$\\mathrm{BF}_{01}$ versus $n$ with fixed $z$ (logarithmic scales)' : '$\\mathrm{BF}_{01}$ frente a $n$ con $z$ fijo (escalas logarítmicas)'} />
          </div>
          <Frame
            width={wB}
            height={hB}
            m={mB}
            sx={sxB}
            sy={syB}
            xTicks={xTicksB}
            yTicks={yTicksB}
            xLabel="n"
            ariaLabel={en ? 'Bayes factor in favor of the null versus sample size' : 'Factor de Bayes a favor de la nula en función del tamaño muestral'}
            overlay={
              <>
                <SvgText x={wB - mB.r - 4} y={syB(0) - 6} anchor="end" size={10} color={C_H0}>
                  {en ? 'in favor of H₀ ↑' : 'a favor de H₀ ↑'}
                </SvgText>
                <SvgText x={wB - mB.r - 4} y={syB(0) + 14} anchor="end" size={10} color={C_H1}>
                  {en ? 'in favor of H₁ ↓' : 'a favor de H₁ ↓'}
                </SvgText>
              </>
            }
          >
            <rect x={mB.l} y={syB(Y_HI)} width={Math.max(0, wB - mB.r - mB.l)} height={Math.max(0, syB(0) - syB(Y_HI))} fill={C_H0} fillOpacity={0.05} />
            {bands.flatMap((b) => [b, -b]).map((b) => (
              <line key={b} x1={mB.l} x2={wB - mB.r} y1={syB(b)} y2={syB(b)} stroke="var(--ink-3)" strokeWidth={0.8} strokeDasharray="2 4" />
            ))}
            <line x1={mB.l} x2={wB - mB.r} y1={syB(0)} y2={syB(0)} stroke="var(--ink-2)" strokeWidth={1.2} />
            <line x1={mB.l} x2={wB - mB.r} y1={syB(lmin)} y2={syB(lmin)} stroke={C_MIN} strokeWidth={1.4} strokeDasharray="6 4" />
            <path d={linePath(ls, curve, sxB, syB)} fill="none" stroke={C_H1} strokeWidth={2.6} />
            <line x1={sxB(logN)} x2={sxB(logN)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={sxB(logN)} cy={syB(Math.max(Y_LO, Math.min(Y_HI, cur)))} r={5.5} fill={C_H1} stroke="var(--viz-surface)" strokeWidth={1.5} />
          </Frame>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? '$H_0$: $Z \\sim \\Normal(0, 1)$; shading is the p-value' : '$H_0$: $Z \\sim \\Normal(0, 1)$; sombreado, el valor p', color: C_H0, kind: 'line' },
            { label: '$H_1$: $Z \\sim \\Normal(0, 1 + r)$', color: C_H1, kind: 'line' },
            { label: en ? 'best possible $\\tau$ (lower bound on $\\mathrm{BF}_{01}$)' : 'mejor $\\tau$ posible (cota inferior de $\\mathrm{BF}_{01}$)', color: C_MIN, kind: 'dash' },
            { label: en ? 'Kass and Raftery thresholds 3, 20 and 150' : 'umbrales 3, 20 y 150 de Kass y Raftery', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
