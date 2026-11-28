import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Toggle, Button, Readout, Callout, Legend, RichText, LineChart, useNarrow, rng } from '@/widgets/kit';
import { COL, makeQuadN, expectedQuadCD, ratePerUpdate, f, sci, panelTitle, type Order } from './lib';

/*
  Interactivo 2 de m06-l15: cíclico, aleatorio y la cota.
  Pregunta: ¿qué orden de coordenadas conviene y cuánto dicen las cotas de Nesterov?
  f(x) = ½ xᵀ A x con n = 10 variables, A = D^{1/2} C D^{1/2}, C equicorrelada (ρ) y D = diag(L_i) con escalas repartidas
  entre 1 y la dispersión elegida. Se compara el orden cíclico, las permutaciones aleatorias, el muestreo uniforme y el
  muestreo proporcional a L_i (media de 40 ejecuciones) con las dos cotas 1 − μ/(n L_max) y 1 − μ/ΣL_i.
  Descubrimiento: al cambiar las unidades de las variables (la dispersión), las curvas del cíclico y del uniforme no se
  mueven (el método con paso 1/L_i es invariante a la escala) pero la cota con L_max empeora mucho.
*/

const n = 10;
const K = 1000;
const RUNS = 40;
const THRESH = 1e-3;

const METHODS: { key: Order; name: string; color: string; dashed?: boolean }[] = [
  { key: 'cyc', name: 'Cíclico', color: COL.cd },
  { key: 'perm', name: 'Permutación aleatoria', color: COL.perm },
  { key: 'unif', name: 'Uniforme', color: COL.unif },
  { key: 'imp', name: 'Importancia $p_i \\propto L_i$', color: COL.imp },
];

export default function SamplingRates({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const methodName = (key: Order) => ({ cyc: 'Cyclic', perm: 'Random permutation', unif: 'Uniform', imp: 'Importance p ∝ L' } as Record<Order, string>)[key];
  const [rho, setRho] = useState(0.8);
  const [logSpread, setLogSpread] = useState(0);
  const [seed, setSeed] = useState(1);
  const [bounds, setBounds] = useState(true);
  const narrow = useNarrow();

  const spread = Math.pow(10, logSpread);
  const q = useMemo(() => makeQuadN(n, rho, spread), [rho, spread]);
  const y0 = useMemo(() => {
    const R = rng(seed + 99);
    return Array.from({ length: n }, () => Math.round(R.normal() * 1e6) / 1e6);
  }, [seed]);

  const runs = useMemo(() => {
    const out = {} as Record<Order, Float64Array>;
    for (const m of METHODS) out[m.key] = expectedQuadCD(q, y0, m.key, K, RUNS, seed);
    return out;
  }, [q, y0, seed]);

  const bUnif = 1 - q.mu / (n * q.Lmax);
  const bImp = 1 - q.mu / q.S;
  // cota insensible a las unidades: μ_L = λmín(D^{-1/2} A D^{-1/2}) = λmín(C) = 1 − ρ (C equicorrelada, ρ ≥ 0)
  const bInv = 1 - Math.min(1 - rho, 1 + (n - 1) * rho) / n;

  const rates = useMemo(() => {
    const out = {} as Record<Order, number>;
    for (const m of METHODS) {
      const h = runs[m.key];
      // ventana: del 20 % de K hasta el último punto en que f/f₀ sigue por encima del ruido numérico
      let k1 = K;
      while (k1 > 60 && h[k1] < 1e-11 * h[0]) k1--;
      out[m.key] = ratePerUpdate(h, Math.floor(k1 * 0.2), k1);
    }
    return out;
  }, [runs]);

  const reach = (key: Order) => {
    const h = runs[key];
    for (let k = 0; k <= K; k++) if (h[k] <= THRESH * h[0]) return String(k);
    return `> ${K}`;
  };

  const step = 4;
  const curve = (h: Float64Array) => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= K; k += step) {
      const v = h[k] / h[0];
      if (v > 1e-10) pts.push([k, v]);
    }
    return pts;
  };
  const boundCurve = (b: number) => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= K; k += step) {
      const v = Math.pow(b, k);
      if (v > 1e-12) pts.push([k, v]);
    }
    return pts;
  };

  const series = [
    ...METHODS.map((m) => ({ name: en ? methodName(m.key) : m.name.replace('$p_i \\propto L_i$', 'p ∝ L'), color: m.color, points: curve(runs[m.key]) })),
    ...(bounds
      ? [
          { name: en ? 'Uniform bound' : 'Cota uniforme', color: COL.unif, dashed: true, points: boundCurve(bUnif) },
          { name: en ? 'Importance bound' : 'Cota importancia', color: COL.imp, dashed: true, points: boundCurve(bImp) },
          { name: en ? 'Invariant bound' : 'Cota invariante', color: COL.bound, dashed: true, points: boundCurve(bInv) },
        ]
      : []),
  ].filter((s) => s.points.length > 1);

  const slow = (r: number) => -Math.log(r);
  // veces que el cíclico es más lento: cociente de los exponentes de decaimiento (barajado / cíclico)
  const cycVsPerm = slow(rates.perm) / Math.max(slow(rates.cyc), 1e-12);
  const boundGap = (n * q.Lmax) / q.S;

  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (spread > 5) {
    note = {
      tone: 'warn',
      text: en ? `You changed variable units: cyclic, shuffled and uniform curves are unchanged, but the uniform bound worsens to $1 - \\mu/(nL_{\\max}) = ${f(bUnif, 5)}$, while the invariant bound remains $${f(bInv, 4)}$. Importance sampling now visits larger-scale variables more often and is usually **slower** than uniform.` : `Has cambiado las unidades de las variables: las curvas del cíclico, del barajado y del uniforme son las mismas de antes, pero la cota uniforme ha empeorado a $1 - \\mu/(nL_{\\max}) = ${f(bUnif, 5)}$, mientras que la cota invariante sigue en $${f(bInv, 4)}$. Y el muestreo por importancia, que ahora visita sobre todo las variables de mayor escala, suele ir **más lento** que el uniforme.`,
    };
  } else if (cycVsPerm > 1.8 && rho > 0.3) {
    note = {
      tone: 'warn',
      text: en ? `With highly correlated variables, a fixed order is about $${f(cycVsPerm, 1)}$ times slower per update than reshuffling each sweep. Nesterov’s bounds cover random sampling only.` : `Con variables muy correlacionadas, recorrer siempre en el mismo orden es unas $${f(cycVsPerm, 1)}$ veces más lento por actualización que barajar el orden en cada pasada. Las cotas de Nesterov solo cubren el muestreo aleatorio.`,
    };
  } else if (rho < 0.05) {
    note = { tone: 'good', text: en ? 'Without coupling (diagonal $\\mat{A}$), each coordinate is solved on its first visit: cyclic and permuted orders finish in 10 updates, while sampling with replacement takes longer because some coordinates go unvisited.' : 'Sin acoplamiento ($\\mat{A}$ diagonal) cada coordenada queda resuelta al visitarla una vez: el cíclico y las permutaciones terminan en 10 actualizaciones, y el muestreo con reemplazo tarda más porque se deja coordenadas sin visitar.' };
  } else {
    note = {
      tone: 'info',
      text: en ? `Random curves average 40 runs and the bounds are straight on the logarithmic scale. Actual curves fall well below the bounds: these are worst-case guarantees, not predictions.${spread < 1.05 ? ' With all $L_i$ equal, importance sampling **is** uniform: their curves and all three bounds coincide.' : ''}` : `Las curvas aleatorias son medias de 40 ejecuciones y las cotas, rectas en escala logarítmica. Las curvas reales caen bastante por debajo de las cotas: son garantías de peor caso, no predicciones.${spread < 1.05 ? ' Con todas las $L_i$ iguales, el muestreo por importancia **es** el uniforme: sus curvas y las tres cotas coinciden.' : ''}`,
    };
  }

  const h = narrow ? 300 : 360;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setRho(0.8);
        setLogSpread(0);
        setSeed(1);
        setBounds(true);
      }}
      hint={en ? "Increase coupling and compare cyclic order with permutations. Then increase scale spread: which curves move and which do not?" : "Sube el acoplamiento y compara el orden cíclico con las permutaciones. Después sube la dispersión de escalas: ¿qué curvas se mueven y cuál no?"}
      controls={
        <>
          <Slider label={en ? "Variable coupling $\\rho$" : "Acoplamiento entre variables $\\rho$"} value={rho} min={0} max={0.95} step={0.01} onChange={setRho} format={(v) => f(v)} color={COL.cd} />
          <Slider label={en ? "Scale spread $L_{\\max}/L_{\\min}$" : "Dispersión de escalas $L_{\\max}/L_{\\min}$"} value={logSpread} min={0} max={3} step={0.05} onChange={setLogSpread} format={(v) => f(Math.pow(10, v), 0)} color={COL.imp} />
          <Toggle label={en ? "Show theoretical bounds" : "Mostrar las cotas teóricas"} checked={bounds} onChange={setBounds} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otro sorteo'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label="$\mu = \lambda_{\min}(\mat{A})$" value={sci(q.mu)} />
          <Readout label={en ? "Uniform bound $1 - \\mu/(nL_{\\max})$" : "Cota uniforme $1 - \\mu/(nL_{\\max})$"} value={f(bUnif, 5)} color={COL.unif} />
          <Readout label={en ? "Importance bound $1 - \\mu/\\sum L_i$" : "Cota importancia $1 - \\mu/\\sum L_i$"} value={f(bImp, 5)} color={COL.imp} />
          <Readout label={en ? "Invariant bound $1 - \\mu_L/n$" : "Cota invariante $1 - \\mu_L/n$"} value={f(bInv, 5)} color={COL.bound} />
          {METHODS.map((m) => (
            <Readout key={m.key} label={`${en ? 'Factor per update' : 'Factor por actualización'}, ${en ? methodName(m.key).toLowerCase() : m.key === 'imp' ? 'importancia' : m.name.toLowerCase()}`} value={f(rates[m.key], 4)} color={m.color} />
          ))}
          <Readout label={en ? "Updates to $f/f_0 \\le 10^{-3}$ (cyclic / shuffled)" : "Actualizaciones hasta $f/f_0 \\le 10^{-3}$ (cíclico / barajado)"} value={`${reach('cyc')} / ${reach('perm')}`} />
          <Readout label={en ? "Updates to $f/f_0 \\le 10^{-3}$ (uniform / importance)" : "Actualizaciones hasta $f/f_0 \\le 10^{-3}$ (uniforme / importancia)"} value={`${reach('unif')} / ${reach('imp')}`} />
          <Readout label={en ? "Bound ratio $nL_{\\max}/\\sum L_i$" : "Cociente de las cotas $nL_{\\max}/\\sum L_i$"} value={f(boundGap, 2)} />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "$\\E[f(\\vb{x}_k)]/f(\\vb{x}_0)$ by coordinate updates (logarithmic scale)" : "$\\E[f(\\vb{x}_k)]/f(\\vb{x}_0)$ según las actualizaciones de coordenada (escala logarítmica)"} />
      </div>
      <LineChart height={h} series={series} x={{ label: en ? 'coordinate updates k' : 'actualizaciones de coordenada k', domain: [0, K] }} y={{ label: 'f / f₀', log: true, domain: [1e-10, 1.5] }} />
      <Legend
        items={[
          { label: en ? 'cyclic' : 'cíclico', color: COL.cd },
          { label: en ? 'random permutation' : 'permutación aleatoria', color: COL.perm },
          { label: en ? 'uniform' : 'uniforme', color: COL.unif },
          { label: en ? 'importance $p_i \\propto L_i$' : 'importancia $p_i \\propto L_i$', color: COL.imp },
          ...(bounds ? [{ label: en ? 'bounds (dashed; grey is unit-invariant)' : 'cotas (discontinuas; la gris no depende de las unidades)', color: COL.bound, kind: 'dash' as const }] : []),
        ]}
      />
    </Widget>
  );
}
