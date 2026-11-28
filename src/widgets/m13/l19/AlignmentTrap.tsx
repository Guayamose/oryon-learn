import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Polygon, Segment, Segmented, Slider, Readout, Callout, RichText, Legend, LineChart, num, pct, useNarrow, type Vec2 } from '@/widgets/kit';
import { normCdf, normPdf, invert } from './lib';

/*
  Interactivo 5 de m13-l19: alinear las representaciones no basta (Zhao et al. 2019).
  Modelo: x | y = 0 ~ N(-1, 0.8^2), x | y = 1 ~ N(1, 0.8^2); P_S(y = 1) = 0.5, P_T(y = 1) = q (cambio de etiquetas puro).
  Representación alineada: z = x en origen y z = F_S^{-1}(F_T(x)) en destino (transporte monótono), de modo que
  las marginales de z coinciden exactamente. Clasificador en z: umbral c (c = 0 es el de Bayes en origen).
  Errores exactos con la cdf normal. Cota de Zhao et al. (teorema 4.3): eps_S + eps_T >= (d_JS(Y_S, Y_T) - d_JS(Z_S, Z_T))^2 / 2,
  con d_JS la raíz de la divergencia de Jensen-Shannon en base 2; con z alineada, d_JS(Z_S, Z_T) = 0.
*/

const S = 0.8;
const P = 0.5;
const mix = (x: number, q: number) => (1 - q) * normPdf(x, -1, S) + q * normPdf(x, 1, S);
const cdf = (x: number, q: number) => (1 - q) * normCdf(x, -1, S) + q * normCdf(x, 1, S);
/** errores por clase de la regla «1 si x > t» */
const errAt = (t: number, q: number) => (1 - q) * (1 - normCdf(t, -1, S)) + q * normCdf(t, 1, S);
const kl2 = (a: number[], b: number[]) => a.reduce((s, v, i) => s + (v > 0 ? v * Math.log2(v / b[i]) : 0), 0);
const js2 = (p: number, q: number) => {
  const A = [1 - p, p];
  const B = [1 - q, q];
  const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  return 0.5 * kl2(A, M) + 0.5 * kl2(B, M);
};
/** umbral en x (destino) equivalente a «z > c» con la representación alineada */
const alignedT = (c: number, q: number) => invert((x) => cdf(x, q), cdf(c, P));
const QS = Array.from({ length: 49 }, (_, i) => 0.02 + i * 0.02);

export default function AlignmentTrap({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [q, setQ] = useState(0.15);
  const [c, setC] = useState(0);
  const [rep, setRep] = useState<'raw' | 'aligned'>('aligned');

  const eS = errAt(c, P);
  const tAl = alignedT(c, q);
  const eTal = errAt(tAl, q);
  const eTraw = errAt(c, q);
  const tB = ((S * S) / 2) * Math.log((1 - q) / q);
  const eB = errAt(tB, q);
  const lb = 0.5 * js2(P, q);
  const eT = rep === 'aligned' ? eTal : eTraw;

  // densidades por clase en el espacio de z (destino), por cambio de variable
  const comps = useMemo(() => {
    const xs = Array.from({ length: 241 }, (_, i) => -4.5 + i * 0.0375);
    const mk = (dom: 'S' | 'T', y: 0 | 1): Vec2[] => {
      const pri = dom === 'S' ? P : q;
      const wy = y === 1 ? pri : 1 - pri;
      return xs.map((x) => {
        const f = wy * normPdf(x, y === 1 ? 1 : -1, S);
        if (dom === 'S' || rep === 'raw') return [x, f];
        const z = invert((u) => cdf(u, P), cdf(x, q));
        const jac = mix(x, q) / mix(z, P); // dz/dx
        return [z, f / jac];
      });
    };
    return { s0: mk('S', 0), s1: mk('S', 1), t0: mk('T', 0), t1: mk('T', 1) };
  }, [q, rep]);

  const curves = useMemo(() => {
    const eSc = errAt(c, P);
    const al = QS.map((qq) => [qq, eSc + errAt(alignedT(c, qq), qq)] as [number, number]);
    const raw = QS.map((qq) => [qq, eSc + errAt(c, qq)] as [number, number]);
    const lb = QS.map((qq) => [qq, 0.5 * js2(P, qq)] as [number, number]);
    return { al, raw, lb };
  }, [c]);

  const yMax = 0.42;
  const panel = (a: Vec2[], b: Vec2[], title: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.9rem 0 0 0.25rem' }}>
        <RichText text={title} />
      </div>
      <Plot x={[-4, 4]} y={[0, yMax]} equal={false} height={narrow ? 120 : 140} grid={false} ticks xStep={1} yStep={0.2} ariaLabel={title}>
        <Polygon points={[[a[0][0], 0], ...a, [a[a.length - 1][0], 0]]} fill="var(--viz-3)" fillOpacity={0.28} stroke="var(--viz-3)" width={1.75} />
        <Polygon points={[[b[0][0], 0], ...b, [b[b.length - 1][0], 0]]} fill="var(--viz-5)" fillOpacity={0.28} stroke="var(--viz-5)" width={1.75} />
        <Segment from={[c, 0]} to={[c, yMax]} color="var(--ink)" width={2} />
      </Plot>
    </div>
  );

  return (
    <Widget locale={locale}
      onReset={() => {
        setQ(0.15);
        setC(0);
        setRep('aligned');
      }}
      hint={en ? "Compare the representations. With alignment on, move the threshold and compare source and target errors." : "Compara las dos representaciones. Con la alineada, mueve el umbral: lo que ganas en origen lo pierdes en destino."}
      controls={
        <>
          <Segmented
            label={en ? "Target representation" : "Representación en destino"}
            value={rep}
            options={[
              { value: 'raw', label: '$z = x$' },
              { value: 'aligned', label: (en ? "Aligned" : 'Alineada') },
            ]}
            onChange={(v) => setRep(v as 'raw' | 'aligned')}
          />
          <Slider label="$P_T(y = 1) = q$" value={q} min={0.02} max={0.98} step={0.01} onChange={setQ} format={(v) => num(v, 2)} />
          <Slider label={en ? "Classifier threshold in $z$" : "Umbral del clasificador en $z$"} value={c} min={-2} max={2} step={0.01} onChange={setC} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\epsilon_S$ (source)" : "$\\epsilon_S$ (origen)"} value={pct(eS)} />
          <Readout label={en ? "$\\epsilon_T$ (target)" : "$\\epsilon_T$ (destino)"} value={pct(eT)} emphasis />
          <Readout label="$\epsilon_S + \epsilon_T$" value={pct(eS + eT)} />
          <Readout label={en ? "Zhao et al.’s lower bound (aligned z)" : "Cota inferior de Zhao et al. (z alineada)"} value={pct(lb)} />
          <Readout label={en ? "Target Bayes error" : "Error de Bayes en destino"} value={pct(eB)} />
          <Callout tone={rep === 'aligned' && eTal > eTraw + 0.02 ? 'warn' : 'info'}>
            <RichText
              text={
                rep === 'aligned'
                  ? (en ? `The $z$ marginals match. Positives are ${pct(q, 0)} of the target and ${pct(P, 0)} of the source. Alignment can shift class mass across the threshold. Without alignment, target error would be ${pct(eTraw)}.` : `Las marginales de $z$ coinciden, pero en destino hay ${pct(q, 0)} de positivos frente a ${pct(P, 0)} en origen: la alineación empuja negativos al otro lado del umbral. Sin alinear, el destino tendría ${pct(eTraw)} de error.`)
                  : (en ? "Without alignment, each class stays in place. Class-conditional error remains the same, while the class mix changes." : 'Sin alinear, cada clase conserva su posición: el error por clase de la regla no cambia, solo su mezcla.')
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.25rem' }}>
        {panel(comps.s0, comps.s1, (en ? "Source: $p_y\\, p(z \\mid y)$ by class" : 'Origen: $p_y\\, p(z \\mid y)$ por clase'))}
        {panel(comps.t0, comps.t1, rep === 'aligned' ? (en ? "Target, aligned representation" : 'Destino, representación alineada') : (en ? "Target, $z = x$" : 'Destino, $z = x$'))}
        <Legend
          items={[
            { label: (en ? "class $y = 0$" : 'clase $y = 0$'), color: 'var(--viz-3)', kind: 'area' },
            { label: (en ? "class $y = 1$" : 'clase $y = 1$'), color: 'var(--viz-5)', kind: 'area' },
            { label: (en ? "threshold $c$" : 'umbral $c$'), color: 'var(--ink)', kind: 'line' },
          ]}
        />
        <LineChart
          height={narrow ? 200 : 220}
          endDots={false}
          marker={q}
          series={[
            { name: (en ? "ε_S + ε_T, aligned" : 'ε_S + ε_T alineada'), points: curves.al, color: 'var(--viz-8)' },
            { name: (en ? "ε_S + ε_T with z = x" : 'ε_S + ε_T con z = x'), points: curves.raw, color: 'var(--viz-1)' },
            { name: (en ? "Zhao et al.’s bound (aligned)" : 'cota de Zhao et al. (alineada)'), points: curves.lb, color: 'var(--viz-7)', dashed: true },
          ]}
          x={{ label: 'q = P_T(y = 1)', domain: [0, 1] }}
          y={{ label: 'ε_S + ε_T', domain: [0, 0.8] }}
        />
      </div>
    </Widget>
  );
}
