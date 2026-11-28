import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, panelTitle, fitScalesFree, ramp, diverging, corr } from './lib';
import { diffusionFit, sqDists } from './core';
import { strip } from './data';

/*
  Interactivo 2 de m12-l16: armónicos de una tira.
  Pregunta: ¿qué funciones calculan los mapas propios del Laplaciano en una variedad alargada?
  Modelo explícito: unos 220 puntos en una rejilla perturbada del rectángulo [0, L] × [0, 1] (rng(5)); núcleo gaussiano
  con ε = (2h)², h el paso de la rejilla en x, y normalización α = 1 (operador de Laplace-Beltrami). Las autofunciones
  de Neumann del rectángulo son cos(πkx/L)·cos(πly) con autovalor π²(k²/L² + l²); se compara cada autovector calculado
  con las ocho primeras por correlación.
*/

const N = 220;
interface Mode {
  k: number;
  l: number;
  mu: number;
}

function modes(L: number): Mode[] {
  const out: Mode[] = [];
  for (let k = 0; k < 8; k++) for (let l = 0; l < 4; l++) if (k + l > 0) out.push({ k, l, mu: (k * k) / (L * L) + l * l });
  return out.sort((a, b) => a.mu - b.mu);
}

const modeTex = (m: Mode) => `(${m.k}, ${m.l})`;

export default function StripHarmonics({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [L, setL] = useState(3);

  const fit = useMemo(() => {
    const X = strip(L, N);
    const nx = Math.max(2, Math.round(L / Math.sqrt(L / N)));
    const h = L / nx;
    const M = diffusionFit(X, (2 * h) ** 2, 1, 7, sqDists(X));
    const pred = modes(L);
    const match = [1, 2, 3, 4].map((c) => {
      const v = M.psi.map((r) => r[c]);
      let best = { m: pred[0], r: 0 };
      for (const m of pred.slice(0, 8)) {
        const ref = X.map((p) => Math.cos((Math.PI * m.k * p[0]) / L) * Math.cos(Math.PI * m.l * p[1]));
        const r = Math.abs(corr(v, ref));
        if (r > best.r) best = { m, r };
      }
      return best;
    });
    return { X, M, pred, match };
  }, [L]);

  const { X, M, pred, match } = fit;
  const firstHeightPred = pred.findIndex((m) => m.l > 0) + 1;
  const firstHeightObs = match.findIndex((m) => m.m.l > 0) + 1;

  const W = Math.max(260, w);
  const gap = 10;
  const colsTop = narrow ? 1 : 3;
  const Wt = narrow ? W : Math.floor((W - 2 * gap) / 3);
  const Ht = Math.max(38, Math.min(narrow ? 80 : 120, Math.round((Wt - 12) / L) + 12));
  const He = narrow ? 230 : 250;

  const panels = [1, 2, 3].map((c) => {
    const v = M.psi.map((r) => r[c]);
    const sc = Math.max(...v.map(Math.abs));
    const ux = Math.min((Wt - 12) / L, Ht - 12);
    const x0 = (Wt - ux * L) / 2;
    const y0 = (Ht - ux) / 2;
    return (
      <div key={c} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={`$\\psi_${c}$ ≈ ${en ? "mode" : "modo"} ${modeTex(match[c - 1].m)}, $|\\rho| = ${num(match[c - 1].r, 3)}$`} />
        </div>
        <svg viewBox={`0 0 ${Wt} ${Ht}`} width={Wt} height={Ht} role="img" aria-label={`${en ? "Eigenvector" : "Autovector"} ${c} ${en ? "on the strip" : "sobre la tira"}`} style={{ display: 'block', maxWidth: '100%' }}>
          <rect x={x0} y={y0} width={Math.round(ux * L * 100) / 100} height={Math.round(ux * 100) / 100} fill="none" stroke="var(--viz-axis)" />
          {X.map((p, i) => (
            <circle key={i} cx={Math.round((x0 + ux * p[0]) * 100) / 100} cy={Math.round((y0 + ux * (1 - p[1])) * 100) / 100} r={narrow ? 2.4 : 2.8} fill={diverging(v[i], sc)} />
          ))}
        </svg>
      </div>
    );
  });

  const E = X.map((_, i) => [M.psi[i][1], M.psi[i][2]] as [number, number]);
  const { sx, sy } = fitScalesFree(E, W, He, 16);

  const msg =
    L > 2.02
      ? (en ? `With $L/H = ${num(L, 2)} > 2$, the second eigenvector is $\\cos(2\\pi x/L)$, a function of $\\psi_1 = \\cos(\\pi x/L)$: embedding $(\\psi_1, \\psi_2)$ is a horseshoe (the parabola $\\psi_2 \\propto 2\\psi_1^2 - 1$) and height does not appear until coordinate ${firstHeightPred}.` : `Con $L/H = ${num(L, 2)} > 2$, el segundo autovector es $\\cos(2\\pi x/L)$, una función de $\\psi_1 = \\cos(\\pi x/L)$: la incrustación $(\\psi_1, \\psi_2)$ es una herradura (la parábola $\\psi_2 \\propto 2\\psi_1^2 - 1$) y la altura no aparece hasta la coordenada ${firstHeightPred}.`)
      : L < 1.98
        ? (en ? `With $L/H = ${num(L, 2)} < 2$, the second mode is already height, $\\cos(\\pi y)$, and $(\\psi_1, \\psi_2)$ unfolds the rectangle. Stretch it beyond 2.` : `Con $L/H = ${num(L, 2)} < 2$, el segundo modo ya es la altura, $\\cos(\\pi y)$, y $(\\psi_1, \\psi_2)$ despliega el rectángulo. Alárgalo por encima de 2.`)
        : (en ? `Near $L/H = 2$ modes $(2, 0)$ and $(0, 1)$ have nearly the same eigenvalue: computed eigenvectors are arbitrary mixtures of both.` : `Cerca de $L/H = 2$ los modos $(2, 0)$ y $(0, 1)$ tienen casi el mismo autovalor: los autovectores calculados son mezclas arbitrarias de los dos.`);

  return (
    <Widget
      onReset={() => setL(3)}
      hint={en ? "Stretch the strip and see when height disappears from the first two coordinates." : "Estira la tira y mira cuándo deja de verse la altura en las dos primeras coordenadas."}
      controls={<Slider label={en ? "Ratio $L / H$" : "Proporción $L / H$"} value={L} min={1} max={4.5} step={0.05} onChange={setL} format={(v) => num(v, 2)} color="var(--viz-2)" />}
      readouts={
        <>
          <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.8rem', color: 'var(--ink-2)' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontVariantNumeric: 'tabular-nums' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', fontWeight: 600, padding: '0 0.3rem' }}>coord.</th>
                  <th style={{ textAlign: 'right', fontWeight: 600, padding: '0 0.3rem' }}>predicho</th>
                  <th style={{ textAlign: 'right', fontWeight: 600, padding: '0 0.3rem' }}>calculado</th>
                </tr>
              </thead>
              <tbody>
                {match.map((m, c) => (
                  <tr key={c}>
                    <td style={{ padding: '0 0.3rem' }}>{`ψ${c + 1}`}</td>
                    <td style={{ textAlign: 'right', padding: '0 0.3rem' }}>{modeTex(pred[c])}</td>
                    <td style={{ textAlign: 'right', padding: '0 0.3rem', color: m.m === pred[c] ? 'var(--viz-6)' : 'var(--viz-8)' }}>{`${modeTex(m.m)} · ${num(m.r, 2)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Readout label={en ? "First coordinate containing height (predicted / calculated)" : "Primera coordenada con la altura (predicha / calculada)"} value={`${firstHeightPred} / ${firstHeightObs > 0 ? firstHeightObs : '> 4'}`} />
          <Readout label={en ? "$\\lambda_1, \\lambda_2, \\lambda_3$ of $\\mat{P}$" : "$\\lambda_1, \\lambda_2, \\lambda_3$ de $\\mat{P}$"} value={M.lam.slice(1, 4).map((v) => num(v, 3)).join(' · ')} />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${colsTop}, minmax(0, 1fr))`, gap }}>{panels}</div>
        <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
          <RichText text={en ? "Embedding $(\\psi_1, \\psi_2)$, colored by position $x$ along the strip" : "Incrustación $(\\psi_1, \\psi_2)$, coloreada por la posición $x$ a lo largo de la tira"} />
        </div>
        <svg viewBox={`0 0 ${W} ${He}`} width={W} height={He} role="img" aria-label={en ? "Embedding with first two coordinates" : "Incrustación con las dos primeras coordenadas"} style={{ display: 'block', maxWidth: '100%' }}>
          <rect x={0.5} y={0.5} width={W - 1} height={He - 1} fill="none" stroke="var(--viz-grid)" />
          {E.map((p, i) => (
            <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={3} fill={ramp(X[i][0] / L)} opacity={0.85} />
          ))}
        </svg>
      </div>
      <Legend
        items={[
          { label: (en ? 'positive eigenvector' : 'autovector positivo'), color: 'var(--div-pos)', kind: 'dot' },
          { label: (en ? 'negative' : 'negativo'), color: 'var(--div-neg)', kind: 'dot' },
          { label: (en ? 'embedding: $x = 0$' : 'incrustación: $x = 0$'), color: 'var(--viz-7)', kind: 'dot' },
          { label: '$x = L/2$', color: 'var(--viz-3)', kind: 'dot' },
          { label: '$x = L$', color: 'var(--viz-4)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
