import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, Legend, RichText } from '@/widgets/kit';
import { num, r2, svgHalo, svgText, useNarrow, useWidth } from './lib';

/*
  Interactivo 3 de m04-l02: par a par no es mutua.
  Pregunta: si cada par de variables es independiente, ¿lo es el trío?
  X e Y son monedas con P(X = 1) = p y P(Y = 1) = q, y Z = X xor Y. Arriba, las ocho probabilidades conjuntas P(x, y, z)
  frente a los productos de marginales P(x)P(y)P(z): la independencia mutua exige que coincidan en las ocho. Abajo, las tres
  tablas 2×2 de cada par con su desviación máxima. Con p = q = 1/2 los tres pares son independientes y el trío no. Se
  puede condicionar en Z para ver que X e Y, independientes, dejan de serlo dado Z.
*/

const TOL = 5e-4;
type Table = number[][]; // 2×2

/** P(x, y, z) con X ~ Bern(p), Y ~ Bern(q) independientes y Z = X xor Y. */
function joint3(p: number, q: number): number[][][] {
  const px = [1 - p, p];
  const py = [1 - q, q];
  return [0, 1].map((x) => [0, 1].map((y) => [0, 1].map((z) => (z === (x ^ y) ? px[x] * py[y] : 0))));
}

function marg(t: Table) {
  const a = [t[0][0] + t[0][1], t[1][0] + t[1][1]];
  const b = [t[0][0] + t[1][0], t[0][1] + t[1][1]];
  return { a, b };
}
function dev(t: Table) {
  const { a, b } = marg(t);
  let m = 0;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) m = Math.max(m, Math.abs(t[i][j] - a[i] * b[j]));
  return m;
}

const OK = 'var(--success-ink)';
const BAD = 'var(--danger-ink)';

function PairPanel({ title, ra, rb, t, note }: { title: string; ra: string; rb: string; t: Table | null; note?: string }) {
  const en = useWidgetLocale() === 'en';
  const W = 188;
  const H = 150;
  const x0 = 58;
  const y0 = 30;
  const cw = 62;
  const ch = 50;
  const d = t ? dev(t) : 0;
  const indep = t ? d < TOL : false;
  const m = t ? marg(t) : { a: [0, 0], b: [0, 0] };
  const maxCell = t ? Math.max(...t.flat(), 1e-9) : 1;
  return (
    <div style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: 10, padding: '0.45rem 0.5rem 0.4rem', background: 'var(--surface)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.4rem', flexWrap: 'wrap' }}>
        <span style={{ font: '700 0.84rem var(--font-sans)', color: 'var(--ink)' }}>
          <RichText text={title} />
        </span>
        {t ? (
          <span style={{ font: '700 0.74rem var(--font-sans)', color: indep ? OK : BAD }}>{indep ? (en?'✓ independent':'✓ independientes') : (en?'✗ dependent':'✗ dependientes')}</span>
        ) : (
          <span style={{ font: '600 0.74rem var(--font-sans)', color: 'var(--ink-3)' }}>{en?'undefined':'sin definir'}</span>
        )}
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${en?'Joint table of':'Tabla conjunta de'} ${ra} ${en?'and':'y'} ${rb}`} style={{ display: 'block', maxWidth: 240, margin: '0 auto' }}>
        {t && (
          <>
            {[0, 1].map((j) => (
              <text key={`c${j}`} x={x0 + cw * j + cw / 2} y={y0 - 14} textAnchor="middle" style={{ ...svgText, fontSize: 10.5 }}>
                {`${rb}=${j}`}
              </text>
            ))}
            {[0, 1].map((j) => (
              <text key={`cm${j}`} x={x0 + cw * j + cw / 2} y={y0 - 3} textAnchor="middle" style={{ ...svgText, fontSize: 9.5, fill: 'var(--ink-3)' }}>
                {num(m.b[j], 2)}
              </text>
            ))}
            {[0, 1].map((i) => (
              <g key={`r${i}`}>
                <text x={x0 - 6} y={y0 + ch * i + ch / 2 - 1} textAnchor="end" style={{ ...svgText, fontSize: 10.5 }}>
                  {`${ra}=${i}`}
                </text>
                <text x={x0 - 6} y={y0 + ch * i + ch / 2 + 11} textAnchor="end" style={{ ...svgText, fontSize: 9.5, fill: 'var(--ink-3)' }}>
                  {num(m.a[i], 2)}
                </text>
              </g>
            ))}
            {[0, 1].map((i) =>
              [0, 1].map((j) => {
                const v = t[i][j];
                const prod = m.a[i] * m.b[j];
                const bad = Math.abs(v - prod) >= TOL;
                return (
                  <g key={`${i}${j}`}>
                    <rect x={x0 + cw * j + 1.5} y={y0 + ch * i + 1.5} width={cw - 3} height={ch - 3} rx={4} fill="var(--viz-1)" fillOpacity={0.06 + 0.5 * (v / maxCell)} stroke={bad ? 'var(--viz-8)' : 'var(--viz-axis)'} strokeWidth={bad ? 2 : 1} />
                    <text x={x0 + cw * j + cw / 2} y={y0 + ch * i + ch / 2 - 1} textAnchor="middle" style={{ ...svgText, fontSize: 13, fontWeight: 700, fill: 'var(--ink)' }}>
                      {num(v, 3)}
                    </text>
                    <text x={x0 + cw * j + cw / 2} y={y0 + ch * i + ch / 2 + 13} textAnchor="middle" style={{ ...svgText, fontSize: 9.5, fill: bad ? 'var(--danger-ink)' : 'var(--ink-3)' }}>
                      {`prod. ${num(prod, 3)}`}
                    </text>
                  </g>
                );
              }),
            )}
            <text x={x0 + cw} y={y0 + 2 * ch + 18} textAnchor="middle" style={{ ...svgText, fontSize: 10.5, fill: indep ? OK : BAD, fontWeight: 600 }}>
              {`${en?'maximum deviation':'desviación máxima'} ${num(d, 3)}`}
            </text>
          </>
        )}
        {!t && (
          <text x={W / 2} y={H / 2} textAnchor="middle" style={svgText}>
            {note ?? 'P(Z = z) = 0'}
          </text>
        )}
      </svg>
    </div>
  );
}

export default function XorIndependence({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [p, setP] = useState(0.5);
  const [q, setQ] = useState(0.5);
  const [zc, setZc] = useState<'none' | '0' | '1'>('none');
  const narrow = useNarrow();
  const [ref, W] = useWidth<HTMLDivElement>(640, 260);

  const J = joint3(p, q);
  const px = [1 - p, p];
  const py = [1 - q, q];
  const pzv = [J[0][0][0] + J[0][1][0] + J[1][0][0] + J[1][1][0], J[0][0][1] + J[0][1][1] + J[1][0][1] + J[1][1][1]];

  const sum3 = (f: (x: number, y: number, z: number) => [number, number]) => {
    const t: Table = [
      [0, 0],
      [0, 0],
    ];
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) {
      const [i, j] = f(x, y, z);
      t[i][j] += J[x][y][z];
    }
    return t;
  };
  const tXY = sum3((x, y) => [x, y]);
  const tXZ = sum3((x, _y, z) => [x, z]);
  const tYZ = sum3((_x, y, z) => [y, z]);
  const zi = zc === 'none' ? -1 : Number(zc);
  const tXYz: Table | null =
    zi < 0 || pzv[zi] < 1e-12
      ? null
      : [
          [J[0][0][zi] / pzv[zi], J[0][1][zi] / pzv[zi]],
          [J[1][0][zi] / pzv[zi], J[1][1][zi] / pzv[zi]],
        ];

  const devs = { xy: dev(tXY), xz: dev(tXZ), yz: dev(tYZ) };
  let devAll = 0;
  const cells: { x: number; y: number; z: number; v: number; prod: number }[] = [];
  for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) {
    const prod = px[x] * py[y] * pzv[z];
    cells.push({ x, y, z, v: J[x][y][z], prod });
    devAll = Math.max(devAll, Math.abs(J[x][y][z] - prod));
  }
  const pairwise = devs.xy < TOL && devs.xz < TOL && devs.yz < TOL;
  const mutual = devAll < TOL;
  const condDev = tXYz ? dev(tXYz) : 0;

  const status = (() => {
    if (zi >= 0 && !tXYz) return { tone: 'warn' as const, text: en?`For these coins $\\Pr(Z = ${zi}) = 0$: the elementary definition cannot condition on an impossible event.`:`Con estas monedas $\\Pr(Z = ${zi}) = 0$: no se puede condicionar en un suceso imposible con la definición elemental.` };
    if (tXYz && devs.xy < TOL && condDev >= TOL) return { tone: 'warn' as const, text: en?`$X$ and $Y$ are independent but not given $Z = ${zi}$ (deviation ${num(condDev, 3)}): knowing $Z$ and $X$ determines $Y$. Conditioning on a common effect creates dependence.`:`$X$ e $Y$ son independientes, pero dado $Z = ${zi}$ no lo son (desviación ${num(condDev, 3)}): conocer $Z$ y $X$ determina $Y$. Condicionar en un efecto común crea dependencia.` };
    if (pairwise && !mutual) return { tone: 'warn' as const, text: en?'All three pairs are independent, yet the triple is not: $\\Pr(X{=}1, Y{=}1, Z{=}1) = 0$ while the marginal product is 0.125. Pairwise independence does not imply mutual independence.':'Los tres pares son independientes y, sin embargo, el trío no: $\\Pr(X{=}1, Y{=}1, Z{=}1) = 0$ mientras que el producto de marginales vale 0.125. Independencia par a par no implica independencia mutua.' };
    if (pairwise && mutual) return { tone: 'good' as const, text: en?'Here there is mutual independence, but trivially: some variable is constant (probability 0 or 1), and a constant is independent of everything.':'Aquí sí hay independencia mutua, pero de forma trivial: alguna variable es constante (probabilidad 0 o 1) y una constante es independiente de todo.' };
    const bad = [devs.xy >= TOL && '$X, Y$', devs.xz >= TOL && '$X, Z$', devs.yz >= TOL && '$Y, Z$'].filter(Boolean).join(en?' and ':' y ');
    return { tone: 'info' as const, text: en?`Pairwise independence already fails for: ${bad}. ($X$ and $Y$ are always independent: they are chosen separately.) $Z$ is independent of $X$ only if $Y$ is fair (or $X$ constant), and of $Y$ only if $X$ is fair (or $Y$ constant).`:`Ya se rompe la independencia par a par en: ${bad}. ($X$ e $Y$ lo son siempre: se eligen por separado.) $Z$ es independiente de $X$ solo si $Y$ es una moneda justa (o $X$ es constante), y de $Y$ solo si lo es $X$ (o $Y$ es constante).` };
  })();

  /* ------------------------- barras ------------------------- */
  const m = { l: 40, r: 10, t: 14, b: 40 };
  const H = narrow ? 190 : 210;
  const bw = Math.max(120, W - m.l - m.r);
  const ch = H - m.t - m.b;
  const top = Math.max(0.3, ...cells.map((c) => Math.max(c.v, c.prod))) * 1.08;
  const yy = (v: number) => m.t + ch - (v / top) * ch;
  const slot = bw / 8;
  const barW = slot * 0.5;
  const yTicks = (top > 0.6 ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.125, 0.25, 0.375]).filter((v) => v <= top);

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setP(0.5);
        setQ(0.5);
        setZc('none');
      }}
      hint={en?'Leave $p = q = 0.5$ and inspect the eight bars. Move only $p$: which pair stops being independent? Then condition on $Z$.':'Deja $p = q = 0.5$ y mira las ocho barras. Después mueve solo $p$: ¿qué par deja de ser independiente? Y condiciona en $Z$.'}
      controls={
        <>
          <Slider label="$p = \Pr(X = 1)$" value={p} min={0} max={1} step={0.01} onChange={setP} format={(v) => num(v, 2)} color="var(--viz-2)" />
          <Slider label="$q = \Pr(Y = 1)$" value={q} min={0} max={1} step={0.01} onChange={setQ} format={(v) => num(v, 2)} color="var(--viz-3)" />
          <Segmented
            label={en?'Condition $X, Y$ on':'Condicionar $X, Y$ en'}
            value={zc}
            onChange={setZc}
            options={[
              { value: 'none', label: en?'nothing':'nada' },
              { value: '0', label: '$Z = 0$' },
              { value: '1', label: '$Z = 1$' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$\Pr(Z = 1)$" value={num(pzv[1], 3)} />
          <Readout label={en?'Deviation of $X, Y$':'Desviación de $X, Y$'} value={num(devs.xy, 3)} />
          <Readout label={en?'Deviation of $X, Z$':'Desviación de $X, Z$'} value={num(devs.xz, 3)} />
          <Readout label={en?'Deviation of $Y, Z$':'Desviación de $Y, Z$'} value={num(devs.yz, 3)} />
          <Readout label={en?'Triple deviation':'Desviación del trío'} value={num(devAll, 3)} emphasis />
          <Readout label={en?'Pairwise / mutual':'Par a par / mutua'} value={`${pairwise ? (en?'yes':'sí') : 'no'} / ${mutual ? (en?'yes':'sí') : 'no'}`} emphasis />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.1rem' }}>
          <RichText text={en?'Mutual independence: $\\Pr(x, y, z) = \\Pr(x)\\Pr(y)\\Pr(z)$ in all eight cells':'Independencia mutua: $\\Pr(x, y, z) = \\Pr(x)\\Pr(y)\\Pr(z)$ en las ocho celdas'} />
        </div>
        <svg width="100%" viewBox={`0 0 ${r2(W)} ${H}`} role="img" aria-label={en?'Joint probability of each of eight combinations versus marginal product':'Probabilidad conjunta de cada una de las ocho combinaciones frente al producto de marginales'} style={{ display: 'block', maxWidth: '100%' }}>
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={r2(m.l + bw)} y1={r2(yy(v))} y2={r2(yy(v))} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} />
              <text x={m.l - 6} y={r2(yy(v) + 4)} textAnchor="end" style={svgText}>
                {num(v, v === 0.125 || v === 0.375 ? 3 : 2)}
              </text>
            </g>
          ))}
          {cells.map((c, i) => {
            const cx = m.l + slot * i + slot / 2;
            const bad = Math.abs(c.v - c.prod) >= TOL;
            return (
              <g key={i}>
                <rect x={r2(cx - barW / 2)} y={r2(yy(c.v))} width={r2(barW)} height={r2(Math.max(0, yy(0) - yy(c.v)))} rx={2} fill="var(--viz-1)" fillOpacity={0.85} />
                <rect x={r2(cx - barW * 0.7)} y={r2(yy(c.prod))} width={r2(barW * 1.4)} height={r2(Math.max(0, yy(0) - yy(c.prod)))} fill="none" stroke={bad ? 'var(--viz-8)' : 'var(--ink-2)'} strokeWidth={1.5} strokeDasharray="4 3" />
                {c.v < 1e-9 && (
                  <text x={r2(cx)} y={r2(yy(0) - 5)} textAnchor="middle" style={{ ...svgHalo, fontWeight: 700 }}>
                    0
                  </text>
                )}
                <text x={r2(cx)} y={r2(yy(0) + 15)} textAnchor="middle" style={{ ...svgText, fontWeight: bad ? 700 : 500, fill: bad ? 'var(--danger-ink)' : 'var(--ink-2)', fontSize: narrow ? 10 : 12 }}>
                  {`${c.x} ${c.y} ${c.z}`}
                </text>
              </g>
            );
          })}
          <text x={m.l} y={r2(yy(0) + 31)} style={{ ...svgText, fill: 'var(--ink-3)', fontSize: 10.5 }}>
            {en?'values of (x, y, z); recall z = x xor y':'valores de (x, y, z); recuerda que z = x xor y'}
          </text>
        </svg>
        <Legend
          items={[
            { label: en?'actual $\\Pr(x, y, z)$':'$\\Pr(x, y, z)$ real', color: 'var(--viz-1)', kind: 'area' },
            { label: en?'$\\Pr(x)\\Pr(y)\\Pr(z)$ if mutually independent':'$\\Pr(x)\\Pr(y)\\Pr(z)$ si fueran mutuamente independientes', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0.6rem', marginTop: '0.7rem' }}>
          {zi >= 0 ? <PairPanel title={`$X, Y \\mid Z = ${zi}$`} ra="x" rb="y" t={tXYz} /> : <PairPanel title="$X, Y$" ra="x" rb="y" t={tXY} />}
          <PairPanel title="$X, Z$" ra="x" rb="z" t={tXZ} />
          <PairPanel title="$Y, Z$" ra="y" rb="z" t={tYZ} />
        </div>
      </div>
    </Widget>
  );
}
