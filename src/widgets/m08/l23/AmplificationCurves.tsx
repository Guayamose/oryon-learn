import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, ControlGroup, Readout, Callout, RichText, LineChart, type Series } from '@/widgets/kit';
import { binomTailGE, grp, sci, sciTex } from './lib';

/*
  Interactivo 4 de m08-l23: amplificar bien y amplificar mal.
  Pregunta: ¿qué regla de combinación reduce el error de k repeticiones independientes, y a qué velocidad?
  Error unilateral ε (un «sí» siempre es cierto): basta un sí, error ε^k; la mayoría puede no converger nunca.
  Error bilateral ε < 1/2: mayoría, error exacto P[Bin(k, ε) ≥ (k+1)/2] y la cota de Hoeffding e^{−2k(1/2−ε)²};
  «basta un sí» acumula falsos positivos. Con la misma semilla las k repeticiones son una sola: el error no baja.
*/

type Mode = 'one' | 'two';

/** menor k (impar para la mayoría) con f(k) ≤ δ, o null si no se alcanza antes de kmax */
const firstBelow = (f: (k: number) => number, delta: number, kmax: number, odd = false) => {
  // f es decreciente en k (en los impares, si odd): búsqueda binaria sobre el índice j, k = 2j + 1 o k = j + 1
  const kOf = (j: number) => (odd ? 2 * j + 1 : j + 1);
  let hi = odd ? Math.floor((kmax - 1) / 2) : kmax - 1;
  if (f(kOf(hi)) > delta) return null;
  let lo = 0;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (f(kOf(mid)) <= delta) hi = mid;
    else lo = mid + 1;
  }
  return kOf(lo);
};

export default function AmplificationCurves() {
  const [mode, setMode] = useState<Mode>('one');
  const [eps1, setEps1] = useState(0.75);
  const [eps2, setEps2] = useState(1 / 3);
  const [logDelta, setLogDelta] = useState(-9);
  const [sameSeed, setSameSeed] = useState(false);
  // redondeado a centésimas, como el deslizador: así ε = 1/2 se reconoce exactamente
  const eps = mode === 'one' ? Math.round(eps1 * 100) / 100 : eps2;
  const delta = 10 ** logDelta;

  // error de cada regla con k repeticiones
  const anyYes1 = (k: number) => eps ** k; // unilateral, basta un sí
  const major1 = (k: number) => 1 - binomTailGE(k, 1 - eps, Math.floor(k / 2) + 1); // unilateral, mayoría: falla si no hay mayoría de síes
  const major2 = (k: number) => binomTailGE(k, eps, Math.floor(k / 2) + 1); // bilateral, mayoría (k impar)
  const hoeff = (k: number) => Math.exp(-2 * k * (0.5 - eps) ** 2);
  const anyYes2 = (k: number) => 1 - (1 - eps) ** k; // bilateral, basta un sí: falsos positivos

  const need = useMemo(() => {
    if (mode === 'one') return { good: firstBelow(anyYes1, delta, 100000), bad: eps >= 0.5 ? null : firstBelow(major1, delta, 4001, true) };
    return { good: firstBelow(major2, delta, 20001, true), bound: Math.ceil(Math.log(1 / delta) / (2 * (0.5 - eps) ** 2)), bad: null as number | null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, eps, delta]);

  const kGood = need.good ?? 60;
  const K = Math.max(15, Math.min(6000, Math.ceil(1.25 * (mode === 'two' ? (need.bound ?? kGood) : kGood))));
  const ks = useMemo(() => {
    const out: number[] = [];
    const stride = Math.max(1, Math.round(K / 120));
    for (let k = 1; k <= K; k += stride) out.push(k);
    return out;
  }, [K]);
  const oddKs = ks.map((k) => (k % 2 ? k : k + 1)).filter((k, i, a) => k <= K && a.indexOf(k) === i);
  const lo = 10 ** Math.max(-15, logDelta - 3);
  const clampY = (v: number) => Math.max(lo, Math.min(1, v));

  const series: Series[] =
    mode === 'one'
      ? [
          { name: 'basta un sí: εᵏ', color: 'var(--viz-1)', points: ks.map((k) => [k, clampY(sameSeed ? eps : anyYes1(k))] as [number, number]) },
          { name: 'mayoría (regla equivocada)', color: 'var(--viz-8)', dashed: true, points: oddKs.map((k) => [k, clampY(sameSeed ? eps : major1(k))] as [number, number]) },
        ]
      : [
          { name: 'mayoría, error exacto', color: 'var(--viz-1)', points: oddKs.map((k) => [k, clampY(sameSeed ? eps : major2(k))] as [number, number]) },
          { name: 'cota de Hoeffding', color: 'var(--ink-2)', dashed: true, points: ks.map((k) => [k, clampY(sameSeed ? eps : hoeff(k))] as [number, number]) },
          { name: 'basta un sí (regla equivocada)', color: 'var(--viz-8)', dashed: true, points: ks.map((k) => [k, clampY(sameSeed ? eps : anyYes2(k))] as [number, number]) },
        ];
  series.push({ name: `objetivo δ = ${sci(delta, 1)}`, color: 'var(--viz-2)', dashed: true, points: [[1, delta], [K, delta]] });

  const fmtK = (k: number | null | undefined) => (k == null ? 'nunca' : grp(k));
  const supr = (v: number) => {
    const e = Math.round(Math.log10(v));
    const map: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
    return Math.abs(Math.log10(v) - e) < 0.01 ? `10${String(e).split('').map((c) => map[c] ?? c).join('')}` : '';
  };

  const status = (() => {
    if (sameSeed) return { tone: 'warn' as const, text: 'Con la misma semilla las $k$ ejecuciones son la misma ejecución copiada: el error se queda en $\\varepsilon$ por muchas veces que repitas.' };
    if (mode === 'one' && eps > 0.5) return { tone: 'warn' as const, text: 'Con error unilateral $\\varepsilon > 1/2$, cada ejecución dice «sí» con probabilidad menor que $1/2$ y la mayoría de «sí» es cada vez más rara: la regla equivocada empeora al repetir. Basta un único «sí».' };
    if (mode === 'one' && eps === 0.5) return { tone: 'warn' as const, text: 'Con $\\varepsilon = 1/2$ exacto, la mayoría de un número impar de ejecuciones acierta con probabilidad $1/2$ por mucho que repitas: no converge. Basta un único «sí».' };
    if (mode === 'one') return { tone: 'info' as const, text: 'Aquí la mayoría también converge, pero mucho más despacio que «basta un sí», que tira la información de los «no».' };
    return { tone: 'info' as const, text: 'Con error bilateral un «sí» puede ser falso: hay que votar. La mayoría cae exponencialmente en $k$, con exponente $2(1/2 - \\varepsilon)^2$ en la cota.' };
  })();

  return (
    <Widget
      onReset={() => {
        setMode('one');
        setEps1(0.75);
        setEps2(1 / 3);
        setLogDelta(-9);
        setSameSeed(false);
      }}
      hint="Compara la regla correcta y la equivocada en cada tipo de error. Activa «misma semilla» para ver qué pasa si las repeticiones no son independientes."
      controls={
        <>
          <Segmented
            label="Tipo de error"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'one', label: 'Unilateral' },
              { value: 'two', label: 'Bilateral' },
            ]}
          />
          <ControlGroup title="Parámetros">
            {mode === 'one' ? (
              <Slider label="$\varepsilon$, error de una ejecución" value={eps1} min={0.05} max={0.99} step={0.01} onChange={setEps1} format={(v) => v.toFixed(2)} />
            ) : (
              <Slider label="$\varepsilon$, error de una ejecución" value={eps2} min={0.05} max={0.45} step={0.01} onChange={setEps2} format={(v) => v.toFixed(2)} />
            )}
            <Slider label={`Objetivo $\\delta = 10^{${logDelta}}$`} value={logDelta} min={-12} max={-1} step={1} onChange={setLogDelta} format={() => ''} />
            <Toggle label="Misma semilla en todas" checked={sameSeed} onChange={setSameSeed} color="var(--viz-8)" />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          {mode === 'one' ? (
            <>
              <Readout label="$k$ con «basta un sí»" value={sameSeed ? 'nunca' : fmtK(need.good)} emphasis />
              <Readout label="$k$ con la mayoría" value={sameSeed || eps >= 0.5 ? 'nunca' : need.bad == null ? 'más de 4 000' : fmtK(need.bad)} />
            </>
          ) : (
            <>
              <Readout label="$k$ con la mayoría (exacto)" value={sameSeed ? 'nunca' : fmtK(need.good)} emphasis />
              <Readout label="$k$ según Hoeffding" value={sameSeed ? 'nunca' : fmtK(need.bound)} />
              <Readout label="Error de «basta un sí» con ese $k$" value={sameSeed ? '' : sciTex(anyYes2(need.good ?? 1), 2)} tex />
            </>
          )}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <LineChart
        height={330}
        endDots={false}
        x={{ label: 'repeticiones k', domain: [1, K], ticks: 6, format: (v) => String(Math.round(v)) }}
        y={{ label: 'probabilidad de error', domain: [lo, 1], log: true, format: supr }}
        series={series}
      />
    </Widget>
  );
}
