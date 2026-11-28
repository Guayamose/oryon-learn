import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, Polygon, Segmented, Slider, Toggle, Readout, Callout, RichText, LineChart, Legend, usePlot, useNarrow, ROLE, type Vec2 } from '@/widgets/kit';
import { px, sci, sciTex, texSci, int, PlotText } from './lib';

/*
  Interactivo 3 de m03-l03: la ventana de Cauchy.
  Pregunta: ¿cómo se puede saber que una sucesión converge sin conocer su límite?
  El lector elige ε y arrastra N. La banda de altura ε cubre la cola (n ≥ N): la condición de Cauchy pide que toda
  la cola quepa en ella. Abajo, en escala logarítmica, el diámetro de la cola d_N = sup_{m,n ≥ N} |a_m − a_n| frente
  al salto consecutivo |a_{N+1} − a_N|. Con las convergentes p/q de √2 (todas racionales) la cola cabe en cualquier
  banda, pero el límite no es racional: a_N² − 2 = ±1/q² nunca se anula. Con H_n y sen √n los saltos tienden a 0
  y, aun así, la cola nunca cabe: no son de Cauchy.
*/

type Key = 'sqrt2' | 'leibniz' | 'harm' | 'sinsqrt';
const NMAX = 60;

interface SeqInfo {
  label: string;
  a: number[]; // a[n], n = 1..NMAX+1 (a[0] sin uso)
  diam: (N: number) => number; // diámetro de la cola
  jump?: (N: number) => number; // salto |a_{N+1} − a_N| exacto, cuando la resta en coma flotante pierde cifras
  witness?: (N: number) => number; // cota inferior del diámetro cuando es infinito
  y: [number, number];
  limit?: { value: number; tex: string };
  frac?: { p: number[]; q: number[] };
}

function buildSeqs(): Record<Key, SeqInfo> {
  // convergentes de √2: (p, q) -> (p + 2q, p + q)
  const P = [0];
  const Q = [1];
  let p = 1;
  let q = 1;
  for (let n = 1; n <= NMAX + 2; n++) {
    P.push(p);
    Q.push(q);
    [p, q] = [p + 2 * q, p + q];
  }
  const sq = P.map((v, i) => (i === 0 ? NaN : v / Q[i]));
  const lb = [NaN];
  const hm = [NaN];
  let s = 0;
  let h = 0;
  for (let n = 1; n <= NMAX + 2; n++) {
    s += (n % 2 === 1 ? 1 : -1) / n;
    h += 1 / n;
    lb.push(s);
    hm.push(h);
  }
  const H = (n: number) => {
    let t = 0;
    for (let k = 1; k <= n; k++) t += 1 / k;
    return t;
  };
  const sn = Array.from({ length: NMAX + 3 }, (_, n) => (n === 0 ? NaN : Math.sin(Math.sqrt(n))));
  return {
    sqrt2: { label: 'Convergentes de $\\sqrt 2$', a: sq, diam: (N) => 1 / (Q[N] * Q[N + 1]), jump: (N) => 1 / (Q[N] * Q[N + 1]), y: [0.92, 1.58], limit: { value: Math.SQRT2, tex: '\\sqrt 2 \\notin \\mathbb{Q}' }, frac: { p: P, q: Q } },
    leibniz: { label: 'Sumas de $\\sum (-1)^{k+1}/k$', a: lb, diam: (N) => 1 / (N + 1), y: [0.42, 1.06], limit: { value: Math.LN2, tex: '\\ln 2' } },
    harm: { label: 'Armónicas $H_n$', a: hm, diam: () => Infinity, witness: (N) => H(2 * N) - H(N), y: [0.8, 4.9] },
    sinsqrt: { label: '$\\sin\\sqrt n$', a: sn, diam: () => 2, y: [-1.18, 1.18] },
  };
}

const TAIL = ROLE.u;
const OK = 'var(--viz-3)';
const BAD = 'var(--viz-8)';

function Dots({ a, N, lo, hi, x1 }: { a: number[]; N: number; lo: number; hi: number; x1: number }) {
  const { sx, sy } = usePlot();
  const out = [];
  for (let n = 1; n <= Math.min(NMAX, Math.floor(x1)); n++) {
    const inTail = n >= N;
    const outside = inTail && (a[n] < lo - 1e-15 || a[n] > hi + 1e-15);
    out.push(
      <circle
        key={n}
        cx={px(sx(n))}
        cy={px(sy(a[n]))}
        r={inTail ? 3.6 : 3}
        fill={outside ? BAD : inTail ? TAIL : 'var(--ink-3)'}
        stroke="var(--viz-surface)"
        strokeWidth={1.2}
        opacity={inTail ? 1 : 0.7}
      />,
    );
  }
  return <g>{out}</g>;
}

export default function CauchyWindow({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const seqs = useMemo(buildSeqs, []);
  const [key, setKey] = useState<Key>('sqrt2');
  const [logEps, setLogEps] = useState(-2);
  const [N, setN] = useState(3);
  const [zoom, setZoom] = useState(false);
  const narrow = useNarrow();

  const S = seqs[key];
  const eps = 10 ** logEps;
  const a = S.a;
  const d = S.diam(N);
  const jumpAt = (m: number) => (S.jump ? S.jump(m) : Math.abs(a[m + 1] - a[m]));
  const gap = jumpAt(N);
  const fits = d < eps;
  // centro de la banda: el punto medio de la cola (inf y sup) cuando la cola es acotada
  const center = key === 'sqrt2' || key === 'leibniz' ? (a[N] + a[N + 1]) / 2 : key === 'sinsqrt' ? 0 : a[N];
  const lo = center - eps / 2;
  const hi = center + eps / 2;

  let Neps: number | null = null;
  if (key === 'leibniz') {
    // d_m = 1/(m + 1) < ε  ⟺  m > 1/ε − 1. Con ε pequeño el N necesario pasa de 10⁵: se calcula en forma cerrada.
    let m = Math.max(1, Math.floor(1 / eps - 1) + 1);
    while (m > 1 && S.diam(m - 1) < eps) m--;
    while (!(S.diam(m) < eps)) m++;
    Neps = m;
  } else if (Number.isFinite(S.diam(1)) && S.diam(1) < 2) {
    for (let m = 1; m < 100000; m++) {
      const dm = key === 'sqrt2' && m > NMAX ? 0 : S.diam(m);
      if (dm < eps) {
        Neps = m;
        break;
      }
    }
  }

  // ventana del gráfico superior
  const w = Math.max(eps, Number.isFinite(d) && d < 2 ? d : 0, 1e-12);
  const yDom: [number, number] = zoom ? [center - 1.8 * w, center + 1.8 * w] : S.y;
  const xDom: [number, number] = zoom ? [Math.max(0, N - 1.5), Math.min(NMAX + 0.5, N + 14)] : [0, NMAX + 1];

  const tailX0 = N - 0.4;
  const tailX1 = NMAX + 0.6;

  // gráfico inferior: diámetro de la cola y salto consecutivo frente a N
  const Ns = Array.from({ length: NMAX - 1 }, (_, i) => i + 1);
  // Las convergentes de √2 bajan hasta ~10⁻⁴⁵: la curva sale por el borde inferior del eje (interpolando en
  // escala logarítmica el punto de corte) en lugar de quedarse pegada al suelo, que parecería un estancamiento.
  const FLOOR = 1e-12;
  const cut = (pts: [number, number][]): [number, number][] => {
    const out: [number, number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x, v] = pts[i];
      if (v >= FLOOR) {
        out.push([x, v]);
        continue;
      }
      if (i > 0) {
        const [x0, v0] = pts[i - 1];
        const t = (Math.log(v0) - Math.log(FLOOR)) / (Math.log(v0) - Math.log(v));
        out.push([px(x0 + t * (x - x0)), FLOOR]);
      }
      break;
    }
    return out;
  };
  const diamSeries = cut(Number.isFinite(S.diam(1)) ? Ns.map((m): [number, number] => [m, S.diam(m)]) : Ns.map((m): [number, number] => [m, S.witness!(m)]));
  const gapSeries = cut(Ns.map((m): [number, number] => [m, jumpAt(m)]));
  const epsSeries: [number, number][] = [
    [1, eps],
    [NMAX - 1, eps],
  ];

  let fracText = '';
  let defectText = '';
  if (S.frac) {
    const pN = S.frac.p[N];
    const qN = S.frac.q[N];
    const sgn = N % 2 === 0 ? '+' : '-'; // p² − 2q² = (−1)^N
    fracText = Number.isSafeInteger(pN) ? `${pN}/${qN}` : `\\approx ${sciTex(pN, 3)}/${sciTex(qN, 3)}`;
    defectText = Number.isSafeInteger(qN * qN) ? `${sgn}1/${qN * qN}` : `${sgn === '+' ? '' : '-'}${sciTex(1 / (qN * qN), 3)}`;
  }

  const NepsTex = Neps === null ? '' : String(Neps).replace(/\B(?=(\d{3})+(?!\d))/g, '\\,');

  const status = (() => {
    if (key === 'sqrt2')
      return fits
        ? { tone: 'good' as const, text: en ? `The entire tail fits in the band: for $\\varepsilon = ${texSci(eps, 2)}$, $N = ${Neps}$ suffices. Every term is rational but none satisfies $a^2 = 2$: this Cauchy sequence has no limit in $\\mathbb{Q}$.` : `Toda la cola cabe en la banda: con $\\varepsilon = ${texSci(eps, 2)}$ basta $N = ${Neps}$. Todos los términos son racionales, pero ninguno cumple $a^2 = 2$: en $\\mathbb{Q}$ esta sucesión de Cauchy no tiene límite.` }
        : { tone: 'warn' as const, text: en ? `The tail still leaves the band. Drag $N$ right: $N = ${Neps}$ suffices.` : `La cola aún se sale de la banda. Arrastra $N$ hacia la derecha: basta $N = ${Neps}$.` };
    if (key === 'leibniz')
      return fits
        ? { tone: 'good' as const, text: en ? `The tail fits: $d_N = 1/(N+1) < \\varepsilon$. It converges to $\\ln 2$, but slowly: $N(\\varepsilon) \\approx 1/\\varepsilon$.` : `La cola cabe: $d_N = 1/(N+1) < \\varepsilon$. Converge a $\\ln 2$, pero despacio: $N(\\varepsilon) \\approx 1/\\varepsilon$.` }
        : { tone: 'warn' as const, text: en ? `The tail leaves the band: $N \\ge ${NepsTex}$ is needed, i.e. $N + 1 > 1/\\varepsilon$${Neps !== null && Neps > NMAX - 1 ? ', far beyond the graph' : ''}.` : `La cola se sale: hace falta $N \\ge ${NepsTex}$, es decir, $N + 1 > 1/\\varepsilon$${Neps !== null && Neps > NMAX - 1 ? ', mucho más allá de lo que muestra el gráfico' : ''}.` };
    if (key === 'harm')
      return { tone: 'warn' as const, text: en ? 'Jumps $1/(N+1)$ tend to 0, but $H_{2N} - H_N \\ge 1/2$ for all $N$: the tail fits no band with $\\varepsilon \\le 1/2$, and indeed $H_n \\to \\infty$.' : 'Los saltos $1/(N+1)$ tienden a 0, pero $H_{2N} - H_N \\ge 1/2$ para todo $N$: la cola no cabe en ninguna banda con $\\varepsilon \\le 1/2$, y de hecho $H_n \\to \\infty$.' };
    return { tone: 'warn' as const, text: en ? 'Jumps are bounded by $1/(2\\sqrt N) \\to 0$ and the sequence is bounded, but its tail revisits neighborhoods of $1$ and $-1$: its diameter is $2$ for every $N$. Bounded with vanishing jumps, yet not Cauchy.' : 'Los saltos están acotados por $1/(2\\sqrt N) \\to 0$ y la sucesión es acotada, pero la cola vuelve a pasar cerca de $1$ y de $-1$: su diámetro es $2$ para todo $N$. Acotada, con saltos que tienden a 0, y aun así no es de Cauchy.' };
  })();

  const reset = () => {
    setKey('sqrt2');
    setLogEps(-2);
    setN(3);
    setZoom(false);
  };

  const plotH = narrow ? 230 : 280;
  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={reset}
      hint={en ? 'Choose $\\varepsilon$ and drag point $N$. The whole tail (blue) must fit in the band; red points lie outside.' : 'Elige $\\varepsilon$ y arrastra el punto $N$. La cola (azul) tiene que caber entera en la banda; los puntos rojos se salen.'}
      controls={
        <>
          <Segmented
            label={en ? 'Sequence' : 'Sucesión'}
            value={key}
            onChange={(v) => {
              setKey(v);
              setN(3);
              setZoom(false);
            }}
            options={[
              { value: 'sqrt2', label: '$p_n/q_n \\to \\sqrt2$' },
              { value: 'leibniz', label: '$\\sum \\frac{(-1)^{k+1}}{k}$' },
              { value: 'harm', label: '$H_n$' },
              { value: 'sinsqrt', label: '$\\sin\\sqrt n$' },
            ]}
          />
          <Slider label={en ? 'Width $\\varepsilon$' : 'Anchura $\\varepsilon$'} value={logEps} min={-8} max={0} step={0.05} onChange={setLogEps} format={(v) => sci(10 ** v, 2)} color={OK} />
          <Slider label={en ? 'Tail start $N$' : 'Inicio de la cola $N$'} value={N} min={1} max={NMAX - 1} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} color={TAIL} />
          <Toggle label={en ? 'Zoom window' : 'Ampliar la ventana'} checked={zoom} onChange={setZoom} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Tail diameter $d_N$' : 'Diámetro de la cola $d_N$'} value={sciTex(d, 3)} tex emphasis color={fits ? OK : BAD} />
          <Readout label={en ? 'Jump $|a_{N+1} - a_N|$' : 'Salto $|a_{N+1} - a_N|$'} value={sciTex(gap, 3)} tex />
          <Readout label={en ? 'Does the tail fit in the band?' : '¿Cabe la cola en la banda?'} value={fits ? (en ? 'yes' : 'sí') : 'no'} />
          <Readout label={en ? 'Smallest $N$ for this $\\varepsilon$' : 'Menor $N$ que sirve para este $\\varepsilon$'} value={Neps === null ? (en ? 'does not exist' : 'no existe') : int(Neps)} />
          {S.frac && <Readout label="$a_N = p_N/q_N$" value={fracText} tex />}
          {S.frac && <Readout label="$a_N^2 - 2 = \pm 1/q_N^2$" value={defectText} tex />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ fontSize: '0.85rem', color: 'var(--ink-2)', marginBottom: '0.25rem' }}>
        <RichText text={`${en ? S.label.replace('Convergentes de', 'Convergents of').replace('Sumas de', 'Sums of').replace('Armónicas', 'Harmonic numbers') : S.label}: $a_n$ ${en ? 'versus' : 'frente a'} $n$`} />
      </div>
      <div style={{ marginBottom: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'tail $n \\ge N$' : 'cola $n \\ge N$', color: TAIL, kind: 'dot' },
            { label: en ? 'outside the band' : 'fuera de la banda', color: BAD, kind: 'dot' },
            { label: en ? 'band of width $\\varepsilon$' : `banda de anchura $\\varepsilon$`, color: fits ? OK : BAD, kind: 'area' },
          ]}
        />
      </div>
      <Plot x={xDom} y={yDom} equal={false} height={plotH} grid="major" margin={{ left: zoom ? 58 : 34, right: 10 }} ariaLabel={en ? 'Sequence terms and epsilon-width band over the tail' : 'Términos de la sucesión y banda de anchura épsilon sobre la cola'}>
        <Polygon
          points={[
            [tailX0, lo],
            [tailX1, lo],
            [tailX1, hi],
            [tailX0, hi],
          ]}
          fill={fits ? OK : BAD}
          fillOpacity={0.16}
          stroke={fits ? OK : BAD}
          width={1}
        />
        <Segment from={[tailX0, yDom[0]]} to={[tailX0, yDom[1]]} color="var(--ink-3)" width={1} dashed />
        {S.limit && <Segment from={[xDom[0], S.limit.value]} to={[xDom[1], S.limit.value]} color="var(--ink-2)" width={1.25} dashed />}
        {S.limit && !zoom && <PlotText at={[xDom[1], S.limit.value]} anchor="end" offset={[-4, -11]}>{key === 'sqrt2' ? (en ? '√2, not in ℚ' : '√2, que no está en ℚ') : 'ln 2'}</PlotText>}
        <Dots a={a} N={N} lo={lo} hi={hi} x1={xDom[1]} />
        <Draggable
          value={[N, a[N]] as Vec2}
          onChange={(p) => setN(Math.max(1, Math.min(NMAX - 1, Math.round(p[0]))))}
          constrain={(p) => {
            const m = Math.max(1, Math.min(NMAX - 1, Math.round(p[0])));
            return [m, a[m]];
          }}
          snap={1}
          color={TAIL}
          r={6.5}
          label="N"
          labelOffset={[8, -22]}
          name={en ? 'tail start N' : 'inicio de la cola N'}
        />
      </Plot>
      <div style={{ marginTop: '0.6rem' }}>
        <LineChart
          height={narrow ? 190 : 210}
          marker={N}
          series={[
            { name: key === 'harm' ? (en ? '$H_{2N} - H_N$ (lower bound for $d_N = \\infty$)' : '$H_{2N} - H_N$ (cota inferior de $d_N = \\infty$)') : (en ? 'tail diameter $d_N$' : 'diámetro de la cola $d_N$'), points: diamSeries, color: TAIL },
            { name: en ? 'jump $|a_{N+1} - a_N|$' : 'salto $|a_{N+1} - a_N|$', points: gapSeries, color: 'var(--viz-2)', dashed: true },
            { name: '$\\varepsilon$', points: epsSeries, color: OK, dashed: true },
          ]}
          x={{ label: 'N', domain: [1, NMAX - 1] }}
          y={{ label: en ? 'size' : 'tamaño', log: true, domain: [FLOOR, 10] }}
          endDots={false}
        />
      </div>
    </Widget>
  );
}
