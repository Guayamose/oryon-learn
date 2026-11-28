import type { Locale } from '@/lib/i18n';
import { useMemo, useRef, useState } from 'react';
import { Widget, Plot, Segment, Polygon, Curve, PointMark, Select, Button, Readout, Callout, RichText, Legend, useAnimationFrame, useNarrow, rng, num } from '@/widgets/kit';
import { lawFromDensity, cdfAt, quantile, normPdf, type PiecewiseLaw } from './lib';

/*
  Interactivo 2 de m09-l17: la máquina de la transformada inversa.
  Pregunta: ¿por qué X = F⁻¹(U) tiene la ley que quieres, también cuando F tiene saltos o tramos planos?
  Arriba, la CDF F; cada uniforme U se marca en el eje vertical, viaja en horizontal hasta la curva y baja al eje x:
  ese punto es F⁻¹(U) = inf{x : F(x) ≥ U}. Abajo, la densidad objetivo y el histograma de las muestras, que converge
  a ella; la distancia de Kolmogorov-Smirnov D_n = sup |F_n − F| se compara con 1.36/√n (valor crítico al 95 %).
  Las leyes son modelos explícitos (lib.ts: CDF lineal a trozos en una rejilla de 240 celdas, exacta para las
  densidades constantes a trozos). Los uniformes salen de rng(semilla) del kit.
*/

type Key = 'bimodal' | 'exp' | 'gap' | 'mixed' | 'draw';
const LO = 0;
const HI = 6;
const BARS = 24;
const HBINS = 30;
const INIT_DRAW = [0.1, 0.25, 0.5, 0.8, 0.9, 0.7, 0.4, 0.2, 0.1, 0.05, 0.05, 0.1, 0.3, 0.6, 0.6, 0.3, 0.1, 0.05, 0.02, 0.0, 0.0, 0.15, 0.35, 0.15];

const DISTS: Record<Exclude<Key, 'draw'>, { label: string; f: (x: number) => number; atom?: { x: number; mass: number }; desc: string }> = {
  bimodal: { label: 'Bimodal', f: (x) => 0.6 * normPdf(x, 1.6, 0.45) + 0.4 * normPdf(x, 4.2, 0.35), desc: '$0.6\\,\\Normal(1.6, 0.45^2) + 0.4\\,\\Normal(4.2, 0.35^2)$' },
  exp: { label: 'Exponencial truncada', f: (x) => Math.exp(-x), desc: '$f(x) \\propto e^{-x}$ en $[0, 6]$' },
  gap: { label: 'Con un hueco', f: (x) => ((x >= 0.5 && x < 2) || (x >= 4 && x < 5.5) ? 1 : 0), desc: 'uniforme en $[0.5, 2] \\cup [4, 5.5]$: $F$ es plana en medio' },
  mixed: { label: 'Mixta (con un átomo)', f: (x) => (x < 1.5 ? x / 1.5 : (6 - x) / 4.5), atom: { x: 3, mass: 0.3 }, desc: 'átomo de masa $0.3$ en $x = 3$ más una triangular de masa $0.7$: $F$ salta' },
};

export default function InverseTransformMachine({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const distLabel = (k: Exclude<Key, 'draw'>) => locale === 'en' ? ({ bimodal: 'Bimodal', exp: 'Truncated exponential', gap: 'With a gap', mixed: 'Mixed (with an atom)' })[k] : DISTS[k].label;
  const distDesc = (k: Exclude<Key, 'draw'>) => locale === 'en' ? ({ bimodal: DISTS.bimodal.desc, exp: '$f(x) \\propto e^{-x}$ on $[0, 6]$', gap: 'uniform on $[0.5, 2] \\cup [4, 5.5]$: $F$ is flat in between', mixed: 'atom of mass $0.3$ at $x = 3$ plus a triangular distribution of mass $0.7$: $F$ jumps' })[k] : DISTS[k].desc;
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('bimodal');
  const [bars, setBars] = useState<number[]>(INIT_DRAW);
  const [seed, setSeed] = useState(7);
  const [count, setCount] = useState(200);
  const [running, setRunning] = useState(false);
  const pressed = useRef(false);

  const law: PiecewiseLaw = useMemo(() => {
    if (key === 'draw') {
      const h = (HI - LO) / BARS;
      return lawFromDensity((x) => bars[Math.min(BARS - 1, Math.floor((x - LO) / h))], LO, HI, BARS);
    }
    const d = DISTS[key];
    return lawFromDensity(d.f, LO, HI, 240, d.atom);
  }, [key, bars]);

  // densidad continua (parte absolutamente continua, ya multiplicada por su masa) para dibujarla
  const density = useMemo(() => {
    // escalones para las densidades constantes a trozos; puntos medios (curva suave) para las demás
    const steps = key === 'gap' || key === 'draw';
    const pts: [number, number][] = [];
    const { xs, Fs } = law;
    for (let j = 1; j < xs.length; j++) {
      const dx = xs[j] - xs[j - 1];
      if (dx <= 0) continue;
      const v = (Fs[j] - Fs[j - 1]) / dx;
      if (steps) pts.push([xs[j - 1], v], [xs[j], v]);
      else if (dx > 1e-3) pts.push([(xs[j - 1] + xs[j]) / 2, v]);
    }
    return pts;
  }, [law, key]);
  const ymax = Math.max(0.3, ...density.map((p) => p[1])) * 1.3;

  // muestras: todas deterministas a partir de la semilla
  const samples = useMemo(() => {
    const R = rng(seed);
    const us: number[] = [];
    const xs: number[] = [];
    for (let i = 0; i < count; i++) {
      const u = R.uniform();
      us.push(u);
      xs.push(quantile(law, u));
    }
    return { us, xs };
  }, [seed, count, law]);

  useAnimationFrame(() => {
    setCount((c) => {
      const next = c + Math.max(1, Math.round(c * 0.03));
      if (next >= 20000) {
        setRunning(false);
        return 20000;
      }
      return next;
    });
  }, running);

  const n = samples.xs.length;
  const atom = law.atom;
  const atomCount = atom ? samples.xs.filter((x) => x === atom.x).length : 0;

  const hist = useMemo(() => {
    const h = (HI - LO) / HBINS;
    const c = new Array(HBINS).fill(0);
    for (const x of samples.xs) {
      if (atom && x === atom.x) continue;
      c[Math.min(HBINS - 1, Math.max(0, Math.floor((x - LO) / h)))]++;
    }
    return c.map((k) => (n ? k / (n * h) : 0));
  }, [samples, atom, n]);

  const ks = useMemo(() => {
    if (!n) return 0;
    const s = [...samples.xs].sort((a, b) => a - b);
    let D = 0;
    let i = 0;
    while (i < n) {
      let j = i;
      while (j + 1 < n && s[j + 1] === s[i]) j++;
      const F = cdfAt(law, s[i]);
      const Fm = cdfAt(law, s[i] - 1e-9);
      D = Math.max(D, Math.abs((j + 1) / n - F), Math.abs(i / n - Fm));
      i = j + 1;
    }
    return D;
  }, [samples, law, n]);

  const lastK = Math.min(n, 6);
  const paths = Array.from({ length: lastK }, (_, k) => n - lastK + k);
  const last = n ? { u: samples.us[n - 1], x: samples.xs[n - 1] } : null;
  const flatHit = key === 'gap' && last !== null;

  const cdfCurve = useMemo(() => law.xs.map((x, j) => [x, law.Fs[j]] as [number, number]), [law]);

  const setBarAt = (p: [number, number]) => {
    if (key !== 'draw') return;
    const h = (HI - LO) / BARS;
    const i = Math.floor((p[0] - LO) / h);
    if (i < 0 || i >= BARS) return;
    const top = Math.max(...bars) || 1;
    const scaleY = ymax / 1.3; // la altura visible de la barra más alta
    const v = Math.max(0, Math.min(1.2, (p[1] / scaleY) * top));
    setBars((b) => b.map((x, k) => (k === i ? v : x)));
    setCount(0);
  };

  const reset = () => {
    setKey('bimodal');
    setBars(INIT_DRAW);
    setSeed(7);
    setCount(200);
    setRunning(false);
  };

  const add = (k: number) => setCount((c) => Math.min(20000, c + k));

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={tr("Lanza uniformes y sigue su camino: del eje vertical a la curva $F$ y de ahí al eje $x$. En «Dibuja tú», arrastra sobre el panel inferior para pintar la densidad.", "Draw uniform samples and follow their path: from the vertical axis to $F$ and then to the $x$ axis. Under “Draw your own”, drag on the lower panel to paint the density.")}
      controls={
        <>
          <Select
            label={tr("Distribución", "Distribution")}
            value={key}
            options={[
              ...(Object.keys(DISTS) as Exclude<Key, 'draw'>[]).map((k) => ({ value: k as Key, label: distLabel(k) })),
              { value: 'draw' as Key, label: tr("Dibuja tú", "Draw your own") },
            ]}
            onChange={(v) => {
              setKey(v);
              setCount(v === 'draw' ? 0 : 200);
              setRunning(false);
            }}
          />
          <RichText text={key === 'draw' ? tr("densidad constante a trozos que pintas tú (se normaliza sola)", "piecewise constant density you paint (normalized automatically)") : distDesc(key)} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => add(1)}>+1</Button>
            <Button onClick={() => add(100)}>+100</Button>
            <Button onClick={() => add(1000)}>+1000</Button>
            <Button variant="primary" onClick={() => setRunning((r) => !r)}>
              {running ? tr("Parar", "Stop") : tr("Lanzar", "Draw")}
            </Button>
            <Button
              onClick={() => {
                setCount(0);
                setSeed((s) => s + 1);
                setRunning(false);
              }}
            >
              {tr("Vaciar", "Clear")}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Muestras $n$", "Samples $n$")} value={String(n)} />
          {last && <Readout label={tr("Último $U \\to F^{-1}(U)$", "Last $U \\to F^{-1}(U)$")} value={`${num(last.u, 3)} → ${num(last.x, 3)}`} emphasis />}
          <Readout label="$D_n = \sup_x \abs{F_n(x) - F(x)}$" value={n ? num(ks, 4) : tr("sin muestras", "no samples")} />
          <Readout label={tr("Referencia $1.36/\\sqrt{n}$ (95 %)", "Reference $1.36/\\sqrt{n}$ (95%)")} value={n ? num(1.36 / Math.sqrt(n), 4) : tr("sin muestras", "no samples")} />
          {atom && <Readout label={`${tr('Fracción en el átomo', 'Fraction at the atom')} $x = ${atom.x}$ (${tr('debe ser', 'should be')} ${atom.mass})`} value={n ? num(atomCount / n, 3) : tr("sin muestras", "no samples")} />}
          {flatHit && (
            <Callout tone="info">
              <RichText text={tr("Entre $2$ y $4$ la curva es plana: ningún $U$ cae ahí, porque la recta horizontal siempre toca $F$ antes o después del tramo plano. La inversa generalizada salta el hueco.", "Between $2$ and $4$ the curve is flat: no $U$ falls there, because the horizontal line always meets $F$ before or after the flat section. The generalized inverse skips the gap.")} />
            </Callout>
          )}
          {atom && (
            <Callout tone="info">
              <RichText text={locale === 'en' ? `All $U \\in [F(3^-), F(3)] = [${num(cdfAt(law, 3 - 1e-9), 3)}, ${num(cdfAt(law, 3), 3)}]$ hit the vertical jump and land at $x = 3$.` : `Todos los $U \\in [F(3^-), F(3)] = [${num(cdfAt(law, 3 - 1e-9), 3)}, ${num(cdfAt(law, 3), 3)}]$ chocan con el salto vertical y caen en $x = 3$.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
        <RichText text={tr("Función de distribución $F$ y los últimos caminos $U \\to F^{-1}(U)$", "Distribution function $F$ and latest paths $U \\to F^{-1}(U)$")} />
      </div>
      <Plot x={[LO - 0.15, HI]} y={[-0.04, 1.04]} equal={false} height={narrow ? 200 : 240} grid ticks={!narrow} xStep={1} yStep={0.25} ariaLabel={tr("Función de distribución con los caminos de la inversión", "Distribution function with inverse paths")}>
        <Curve points={cdfCurve} color="var(--ink-2)" width={2} />
        {paths.map((i, k) => {
          const u = samples.us[i];
          const x = samples.xs[i];
          const isLast = k === paths.length - 1;
          const col = isLast ? 'var(--viz-5)' : 'var(--viz-1)';
          const op = isLast ? 1 : 0.25 + (0.5 * k) / Math.max(1, paths.length - 1);
          return (
            <g key={i}>
              <Segment from={[LO - 0.15, u]} to={[x, u]} color={col} width={isLast ? 2 : 1.25} opacity={op} />
              <Segment from={[x, u]} to={[x, -0.04]} color={col} width={isLast ? 2 : 1.25} opacity={op} dashed />
              <PointMark at={[LO - 0.15, u]} color={col} r={isLast ? 4.5 : 3} />
              <PointMark at={[x, -0.02]} color={col} r={isLast ? 4.5 : 3} hollow={!isLast} />
            </g>
          );
        })}
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.15rem 0.25rem' }}>
        <RichText text={key === 'draw' ? tr("Densidad que pintas (arrastra) e histograma de las muestras", "Density you paint (drag) and sample histogram") : tr("Densidad objetivo e histograma de las muestras", "Target density and sample histogram")} />
      </div>
      <div
        style={{ touchAction: key === 'draw' ? 'none' : 'auto' }}
        onPointerDown={() => (pressed.current = true)}
        onPointerUp={() => (pressed.current = false)}
        onPointerLeave={() => (pressed.current = false)}
      >
        <Plot
          x={[LO - 0.15, HI]}
          y={[0, ymax]}
          equal={false}
          height={narrow ? 150 : 180}
          grid={false}
          ticks={!narrow}
          xStep={1}
          ariaLabel={tr("Densidad objetivo e histograma", "Target density and histogram")}
          onClick={setBarAt}
          onHover={(p) => {
            if (p && pressed.current) setBarAt(p);
          }}
        >
          {hist.map((hv, i) => {
            const h = (HI - LO) / HBINS;
            const a = LO + i * h;
            return hv > 0 ? (
              <Polygon key={i} points={[[a + 0.01, 0], [a + h - 0.01, 0], [a + h - 0.01, Math.min(hv, ymax)], [a + 0.01, Math.min(hv, ymax)]]} fill="var(--viz-1)" fillOpacity={0.45} width={0} />
            ) : null;
          })}
          <Curve points={density} color="var(--viz-2)" width={2.25} />
          {atom && (
            <g>
              <Segment from={[atom.x, 0]} to={[atom.x, ymax * 0.85]} color="var(--viz-2)" width={3} />
              <PointMark at={[atom.x, ymax * 0.85]} color="var(--viz-2)" r={5} />
              {n > 0 && <Segment from={[atom.x + 0.08, 0]} to={[atom.x + 0.08, ymax * 0.85 * Math.min(1.15, atomCount / n / atom.mass)]} color="var(--viz-1)" width={5} opacity={0.6} />}
            </g>
          )}
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: tr("densidad objetivo", "target density"), color: 'var(--viz-2)', kind: 'line' },
            { label: tr("histograma de $F^{-1}(U)$", "histogram of $F^{-1}(U)$"), color: 'var(--viz-1)', kind: 'area' },
            ...(atom ? [{ label: tr("átomo (altura: masa teórica; barra azul: observada)", "atom (height: theoretical mass; blue bar: observed)"), color: 'var(--viz-2)', kind: 'line' as const }] : []),
            { label: tr("último camino", "last path"), color: 'var(--viz-5)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
