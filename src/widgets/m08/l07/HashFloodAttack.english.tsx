import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, ControlGroup, Readout, Callout, RichText, LineChart, useWidth, r2, num } from '@/widgets/kit';
import { binLabel, floodInsert, hashAll, keySet, NMAX, type FloodHash, type FloodKeys } from './lib';

/*
  Interactivo 2 de m08-l07: inunda la tabla (demostración inocua contra una tabla de juguete propia).
  Tres funciones hash sobre cadenas: polinómica fija (la de String.hashCode de Java), polinómica con base secreta módulo un
  primo y SipHash-2-4 con clave secreta. Las claves «fabricadas» son 2^k cadenas con el mismo hash de la fija; para las otras
  dos funciones son cadenas cualesquiera, porque el atacante no conoce la clave. Medimos comparaciones de claves, no tiempo.
*/

const FNS: { value: FloodHash; label: string }[] = [
  { value: 'fixed', label: "Fixed polynomial" },
  { value: 'secret', label: "Secret base" },
  { value: 'sip', label: "SipHash-2-4" },
];
const SIZES = [64, 128, 256, 512, 1024, 2048];
const FN_COLOR: Record<FloodHash, string> = { fixed: 'var(--viz-8)', secret: 'var(--viz-1)', sip: 'var(--viz-3)' };
const FN_NAME: Record<FloodHash, string> = { fixed: "fixed polynomial", secret: 'secret base', sip: "SipHash-2-4" };
const fmtInt = (value: number) => num(Math.round(value), 0);

export default function HashFloodAttack() {
  const [fn, setFn] = useState<FloodHash>('fixed');
  const [kind, setKind] = useState<FloodKeys>('forged');
  const [n, setN] = useState(1024);
  const [frac, setFrac] = useState(1);
  const [secret, setSecret] = useState(1);
  const [refS, W] = useWidth<HTMLDivElement>(300, 220);

  const keys = useMemo(() => keySet(kind, frac, 3), [kind, frac]);
  const hashes = useMemo(
    () => ({ fixed: hashAll('fixed', keys, secret), secret: hashAll('secret', keys, secret), sip: hashAll('sip', keys, secret) }),
    [keys, secret],
  );
  const forgedUpTo = useMemo(() => {
    const pre = new Int32Array(NMAX + 1);
    for (let i = 0; i < NMAX; i++) pre[i + 1] = pre[i] + (kind === 'forged' && /^(Aa|BB)+$/.test(keys[i]) ? 1 : 0);
    return pre;
  }, [keys, kind]);

  const run = useMemo(() => floodInsert(hashes[fn], n), [hashes, fn, n]);
  const curves = useMemo(() => {
    const out: Record<FloodHash, [number, number][]> = { fixed: [], secret: [], sip: [] };
    for (const f of ['fixed', 'secret', 'sip'] as FloodHash[]) for (const s of SIZES) out[f].push([s, Math.max(1, floodInsert(hashes[f], s).comparisons)]);
    return out;
  }, [hashes]);

  const evil = forgedUpTo[n];
  const total = run.comparisons;
  const quad = (n * (n - 1)) / 2;
  const ideal = floodInsert(hashes.sip, n).comparisons;

  const message = (() => {
    if (kind === 'random') return "On ordinary keys, all three functions behave similarly: a few comparisons per insertion and short chains. The problem lies in deliberately chosen traffic.";
    if (fn === 'fixed') {
      if (frac >= 1) return `The ${fmtInt(n)} crafted keys have the same 32-bit hash, so they fall into the same bucket regardless of the table size: ${fmtInt(total)} comparisons, exactly $n(n-1)/2$.`;
      return `Only ${fmtInt(evil)} of the ${fmtInt(n)} keys are from the attacker and already form a chain of ${fmtInt(run.longest)}: you pay ${fmtInt(total)} comparisons, versus ${fmtInt(ideal)} with a hash the attacker cannot predict.`;
    }
    return `These keys were constructed against the fixed function. The attacker does not know ${fn === 'secret' ? "the base" : "the 128-bit key"} here, so they behave like arbitrary strings: ${fmtInt(total)} comparisons and a longest chain of ${run.longest}. Click 'New secret key': little changes, which is the intended behavior.`;
  })();
  const attacked = kind === 'forged' && fn === 'fixed';

  /* ----------------------- histograma de longitudes ----------------------- */
  const padL = 34;
  const padR = 8;
  const top = 18;
  const bw = (W - padL - padR) / 12;
  // en pantallas estrechas las etiquetas de los intervalos (8-15, 16-31...) se giran para que no se pisen
  const narrowBins = bw < 34;
  const bot = narrowBins ? 54 : 40;
  const H = narrowBins ? 224 : 210;
  const maxLog = Math.log10(1 + run.m);
  const bars = run.hist.map((c, b) => {
    const h = c > 0 ? Math.max(2, (Math.log10(1 + c) / maxLog) * (H - top - bot)) : 0;
    const x = padL + b * bw;
    return (
      <g key={b}>
        <rect x={r2(x + 2)} y={r2(H - bot - h)} width={r2(Math.max(2, bw - 4))} height={r2(h)} rx={2} fill={b >= 8 ? 'var(--viz-8)' : 'var(--viz-1)'} opacity={0.9} />
        {c > 0 && (
          <text x={r2(x + bw / 2)} y={r2(H - bot - h - 4)} textAnchor="middle" fontSize={bw < 24 ? 8.5 : 10} fill="var(--ink-2)">
            {c >= 1000 ? `${(c / 1000).toFixed(1)}k` : c}
          </text>
        )}
        {narrowBins && b >= 8 ? (
          <text x={r2(x + bw / 2 + 4)} y={H - bot + 10} textAnchor="end" fontSize={8.5} fill="var(--ink-3)" transform={`rotate(-40 ${r2(x + bw / 2 + 4)} ${H - bot + 10})`}>
            {binLabel(b)}
          </text>
        ) : (
          <text x={r2(x + bw / 2)} y={H - bot + 13} textAnchor="middle" fontSize={bw < 24 ? 8.5 : 10} fill="var(--ink-3)">
            {binLabel(b)}
          </text>
        )}
      </g>
    );
  });
  const ticks = [1, 10, 100, 1000].filter((t) => t <= run.m);

  return (
    <Widget locale="en"
      layout="bottom"
      hint="A demonstration using our own toy table. Choose the function and key type. For constructed keys, the attacker knows the algorithm but not the secret key. Reduce the attacker's traffic share to see how much damage a minority can cause."
      onReset={() => {
        setFn('fixed');
        setKind('forged');
        setN(1024);
        setFrac(1);
        setSecret(1);
      }}
      controls={
        <>
          <ControlGroup title="Hash function of the table">
            <Segmented value={fn} onChange={setFn} options={FNS} />
            <Button onClick={() => setSecret((s) => s + 1)} title="Draw a new base or secret key">
              New secret key
            </Button>
          </ControlGroup>
          <ControlGroup title="Keys that arrive">
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { value: 'random', label: "Legitimate" },
                { value: 'forged', label: "Crafted" },
              ]}
            />
            <Slider label="Keys in the table, $n$" value={n} min={64} max={2048} step={64} onChange={setN} format={(v) => fmtInt(v)} />
            <Slider label="Attacker's share of traffic" value={frac} min={0.1} max={1} step={0.1} disabled={kind === 'random'} onChange={setFrac} format={(v) => `${Math.round(v * 100)} %`} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Key comparisons" value={fmtInt(total)} emphasis color={attacked ? 'var(--viz-8)' : undefined} />
          <Readout label="Per insertion (mean)" value={(total / n).toFixed(1)} />
          <Readout label="Longest chain" value={fmtInt(run.longest)} emphasis />
          <Readout label="Ratio to $n(n-1)/2$" value={(total / Math.max(1, quad)).toFixed(3)} />
          <Readout label="Table size" value={`${fmtInt(run.m)} buckets`} />
          <Callout tone={attacked ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.6rem 1rem', alignItems: 'start', minWidth: 0 }}>
        <div ref={refS} style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text={`Chain lengths with ${FN_NAME[fn]}: number of buckets of each length`} />
          </div>
          <svg width={W} height={H} role="img" aria-label="Chain-length histogram" style={{ display: 'block', background: 'var(--surface-2)', borderRadius: 6 }}>
            {ticks.map((t) => {
              const y = r2(H - bot - (Math.log10(1 + t) / maxLog) * (H - top - bot));
              return (
                <g key={t}>
                  <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--line)" />
                  <text x={padL - 4} y={y + 3} textAnchor="end" fontSize={9.5} fill="var(--ink-3)">
                    {t}
                  </text>
                </g>
              );
            })}
            {bars}
            <text x={padL + (W - padL - padR) / 2} y={H - 8} textAnchor="middle" fontSize={10.5} fill="var(--ink-2)">
              chain length (red bars: 8 or more)
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text="Cumulative comparisons against $n$ (log axes)" />
          </div>
          <LineChart
            height={H + 30}
            x={{ label: 'n', log: true, domain: [64, 2048], ticks: 5 }}
            y={{ label: "comparisons", log: true, domain: [1, 4e6], ticks: 6 }}
            endDots={false}
            marker={n}
            series={[
              { name: FN_NAME.fixed, points: curves.fixed, color: FN_COLOR.fixed },
              { name: FN_NAME.secret, points: curves.secret, color: FN_COLOR.secret },
              { name: FN_NAME.sip, points: curves.sip, color: FN_COLOR.sip },
              { name: 'n²/2', points: SIZES.map((s) => [s, (s * s) / 2] as [number, number]), color: 'var(--ink-2)', dashed: true },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
