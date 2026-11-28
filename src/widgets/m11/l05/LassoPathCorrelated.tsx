import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, PointMark, Slider, Readout, Legend, Callout, RichText, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { groupProblem, enetPath } from './lib';
import { PanelTitle, TwoPanels, Cell, XTicks, PlotText } from './ui';

/*
  Interactivo 4 de m11-l05: caminos del lasso y de la elastic net con un grupo de variables correlacionadas.
  Pregunta: ¿qué hace cada método con tres variables casi iguales que tienen el mismo efecto?
  Modelo explícito (lib.ts, groupProblem): n = 100, x₁, x₂, x₃ con correlación ρ entre ellas, x₄ … x₈ independientes,
  y = x₁ + x₂ + x₃ + 1.5 x₄ − x₅ + 1.5 ε. Columnas estandarizadas. Caminos por descenso por coordenadas con arranque en
  caliente en 60 valores de λ desde λ_max(α) = max_j |x_jᵀy|/(nα) hasta λ_max/1000 (eje: log₁₀(λ_max/λ)).
  Las estadísticas de semillas repiten el ajuste en 30 muestras del mismo modelo.
*/

const K = 60;
const DEC = 3;
const SEEDS = 30;
const COLORS = [ROLE.e1, ROLE.e2, 'var(--viz-7)', 'var(--viz-1)', 'var(--viz-8)', 'var(--ink-3)', 'var(--ink-3)', 'var(--ink-3)'];
const INIT = { rho: 0.95, alpha: 0.5, seed: 1, pos: 0.6 };

const sd3 = (v: number[]) => {
  const m = (v[0] + v[1] + v[2]) / 3;
  return Math.sqrt(((v[0] - m) ** 2 + (v[1] - m) ** 2 + (v[2] - m) ** 2) / 3);
};

export default function LassoPathCorrelated({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [rho, setRho] = useState(INIT.rho);
  const [alpha, setAlpha] = useState(INIT.alpha);
  const [seed, setSeed] = useState(INIT.seed);
  const [pos, setPos] = useState(INIT.pos);
  const narrow = useNarrow();

  const prob = useMemo(() => groupProblem(rho, seed), [rho, seed]);
  const lasso = useMemo(() => enetPath(prob, 1, K, DEC), [prob]);
  const enet = useMemo(() => enetPath(prob, alpha, K, DEC), [prob, alpha]);

  const kAt = Math.round((pos / DEC) * (K - 1));
  const bl = lasso.coefs[kAt];
  const be = enet.coefs[kAt];

  // 30 semillas: con el mismo modelo, ¿qué variable del grupo se queda el peso?
  const seedStats = useMemo(() => {
    const res: { l: number[]; e: number[] }[] = [];
    for (let s = 1; s <= SEEDS; s++) {
      const P = groupProblem(rho, s);
      res.push({ l: enetPath(P, 1, K, DEC).coefs.map((c) => c.slice(0, 3)).flat(), e: enetPath(P, alpha, K, DEC).coefs.map((c) => c.slice(0, 3)).flat() });
    }
    return res;
  }, [rho, alpha]);

  const at = (flat: number[]) => flat.slice(3 * kAt, 3 * kAt + 3);
  const stat = (key: 'l' | 'e') => {
    let act = 0;
    let disp = 0;
    const winner = [0, 0, 0];
    for (const r of seedStats) {
      const g = at(r[key]);
      act += g.filter((v) => v !== 0).length;
      disp += sd3(g);
      const ab = g.map(Math.abs);
      if (Math.max(...ab) > 0) winner[ab.indexOf(Math.max(...ab))]++;
    }
    return { act: act / SEEDS, disp: disp / SEEDS, winner };
  };
  const sl = stat('l');
  const se = stat('e');

  const yr = useMemo(() => {
    let lo = -0.3;
    let hi = 0.5;
    for (const c of [...lasso.coefs, ...enet.coefs]) for (const v of c) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return [lo - 0.15, hi + 0.15] as [number, number];
  }, [lasso, enet]);

  const xs = Array.from({ length: K }, (_, k) => (DEC * k) / (K - 1));
  const paths = (coefs: number[][]) =>
    Array.from({ length: 8 }, (_, j) => coefs.map((c, k): Vec2 => [xs[k], c[j]]));

  const ticks = [0, 1, 2, 3].map((d) => ({ at: d, text: d === 0 ? 'λmax' : `λmax/${10 ** d}` }));
  const span = yr[1] - yr[0];
  const yLab = yr[0] - 0.07 * span; // banda inferior para las etiquetas del eje x
  const x0 = -0.32; // banda izquierda para las del eje y
  const yTicks = [-1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3].filter((v) => v > yr[0] + 0.05 && v < yr[1] - 0.05);
  const panel = (title: string, coefs: number[][], beta: number[]) => (
    <Cell>
      <PanelTitle text={title} />
      <Plot x={[x0, DEC + (narrow ? 0.42 : 0.2)]} y={[yr[0] - 0.14 * span, yr[1]]} equal={false} height={narrow ? 230 : 290} grid={false} ticks={false} axes={false} ariaLabel={`${en ? 'Coefficient path' : 'Camino de coeficientes'}: ${title}`}>
        {[0, 1, 2, 3].map((d) => (
          <Segment key={d} from={[d, yr[0]]} to={[d, yr[1]]} color="var(--viz-grid)" width={1} />
        ))}
        {yTicks.map((v) => (
          <g key={`h${v}`}>
            <Segment from={[-0.05, v]} to={[DEC + 0.05, v]} color={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={1} />
            <PlotText at={[-0.07, v]} anchor="end" style={{ fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {num(v, 1)}
            </PlotText>
          </g>
        ))}
        {paths(coefs)
          .map((pts, j) => ({ pts, j }))
          .reverse()
          .map(({ pts, j }) => (
            <Curve key={j} points={pts} color={COLORS[j]} width={j < 3 ? 2.5 : j < 5 ? 2 : 1.25} opacity={j < 5 ? 1 : 0.7} />
          ))}
        <Segment from={[pos, yr[0]]} to={[pos, yr[1]]} color="var(--ink-2)" width={1.25} dashed />
        {beta.slice(0, 3).map((v, j) => (
          <PointMark key={j} at={[pos, v]} color={COLORS[j]} r={4.5} />
        ))}
        <XTicks ticks={ticks} y={yLab} />
      </Plot>
    </Cell>
  );

  const reset = () => {
    setRho(INIT.rho);
    setAlpha(INIT.alpha);
    setSeed(INIT.seed);
    setPos(INIT.pos);
  };

  const fmtG = (v: number[]) => v.map((x) => num(x, 2)).join(', ');
  return (
    <Widget
      onReset={reset}
      layout="bottom"
      hint={en ? "Change the seed: with high $\\rho$, lasso shifts group weight from one variable to another; elastic net shares it. Move the dashed line to read coefficients." : "Cambia la semilla: con $\\rho$ alto, el lasso pasa el peso del grupo de una variable a otra; la elastic net lo reparte. Mueve la línea discontinua para leer los coeficientes."}
      controls={
        <>
          <Slider label={en ? "Group correlation $\\rho$" : "Correlación del grupo $\\rho$"} value={rho} min={0} max={0.99} step={0.01} onChange={setRho} format={(v) => num(v, 2)} />
          <Slider label={en ? "Sample seed" : "Semilla de la muestra"} value={seed} min={1} max={SEEDS} step={1} onChange={(v) => setSeed(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? "Elastic net mixture $\\alpha$" : "Mezcla $\\alpha$ de la elastic net"} value={alpha} min={0.1} max={0.9} step={0.05} onChange={setAlpha} format={(v) => num(v, 2)} />
          <Slider label={en ? "Position on the path, $\\log_{10}(\\lambda_{\\max}/\\lambda)$" : "Posición en el camino, $\\log_{10}(\\lambda_{\\max}/\\lambda)$"} value={pos} min={0} max={DEC} step={0.05} onChange={setPos} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.25rem 1.25rem', minWidth: 0 }}>
          <div style={{ minWidth: 0 }}>
            <Readout label={en ? "Lasso: $\\hat\\beta_1, \\hat\\beta_2, \\hat\\beta_3$ in this sample" : "Lasso: $\\hat\\beta_1, \\hat\\beta_2, \\hat\\beta_3$ en esta muestra"} value={fmtG(bl.slice(0, 3))} color={ROLE.u} />
            <Readout label={en ? "Lasso, 30 samples: active group variables (mean)" : "Lasso, 30 muestras: variables del grupo activas (media)"} value={num(sl.act, 2)} />
            <Readout label={en ? "Lasso, 30 samples: within-group standard deviation" : "Lasso, 30 muestras: desv. típica dentro del grupo"} value={num(sl.disp, 3)} />
            <Readout label={en ? "Lasso: largest is $x_1, x_2, x_3$ (times out of 30)" : "Lasso: la mayor es $x_1, x_2, x_3$ (veces de 30)"} value={sl.winner.join(' / ')} />
          </div>
          <div style={{ minWidth: 0 }}>
            <Readout label={en ? "Elastic net: $\\hat\\beta_1, \\hat\\beta_2, \\hat\\beta_3$ in this sample" : "Elastic net: $\\hat\\beta_1, \\hat\\beta_2, \\hat\\beta_3$ en esta muestra"} value={fmtG(be.slice(0, 3))} color={ROLE.u} />
            <Readout label={en ? "Elastic net, 30 samples: active group variables" : "Elastic net, 30 muestras: variables del grupo activas"} value={num(se.act, 2)} />
            <Readout label={en ? "Elastic net, 30 samples: within-group standard deviation" : "Elastic net, 30 muestras: desv. típica dentro del grupo"} value={num(se.disp, 3)} />
            <Readout label={en ? "Group sum: lasso, elastic net (truth 3)" : "Suma del grupo: lasso, elastic net (verdad 3)"} value={`${num(bl[0] + bl[1] + bl[2], 2)}, ${num(be[0] + be[1] + be[2], 2)}`} />
          </div>
          <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Callout tone={rho >= 0.8 ? 'warn' : 'info'}>
              <RichText
                text={
                  rho >= 0.8
                    ? (en ? `With $\\rho = ${num(rho, 2)}$ lasso gives the group mean dispersion ${num(sl.disp, 2)} versus ${num(se.disp, 2)} for elastic net: which variable carries the weight depends on the sample, not the symmetric model.` : `Con $\\rho = ${num(rho, 2)}$ el lasso da al grupo una dispersión media de ${num(sl.disp, 2)} frente a ${num(se.disp, 2)} de la elastic net: qué variable se lleva el peso depende de la muestra, no del modelo, que es simétrico.`)
                    : (en ? `With moderate correlation both methods treat the group similarly. Raise $\\rho$ above 0.9.` : `Con correlación moderada los dos métodos tratan el grupo de forma parecida. Sube $\\rho$ por encima de 0.9.`)
                }
              />
            </Callout>
          </div>
        </div>
      }
    >
      <TwoPanels narrow={narrow}>
        {panel('Lasso ($\\alpha = 1$)', lasso.coefs, bl)}
        {panel(`Elastic net ($\\alpha = ${num(alpha, 2)}$)`, enet.coefs, be)}
      </TwoPanels>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: en ? '$x_1$ (group)' : '$x_1$ (grupo)', color: COLORS[0], kind: 'line' },
            { label: en ? '$x_2$ (group)' : '$x_2$ (grupo)', color: COLORS[1], kind: 'line' },
            { label: en ? '$x_3$ (group)' : '$x_3$ (grupo)', color: COLORS[2], kind: 'line' },
            { label: en ? '$x_4$ (effect 1.5)' : '$x_4$ (efecto 1.5)', color: COLORS[3], kind: 'line' },
            { label: en ? '$x_5$ (effect −1)' : '$x_5$ (efecto −1)', color: COLORS[4], kind: 'line' },
            { label: en ? '$x_6, x_7, x_8$ (no effect)' : '$x_6, x_7, x_8$ (sin efecto)', color: COLORS[5], kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
