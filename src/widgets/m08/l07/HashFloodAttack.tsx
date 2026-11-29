import HashFloodAttackEnglish from './HashFloodAttack.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, ControlGroup, Readout, Callout, RichText, LineChart, useWidth, r2 } from '@/widgets/kit';
import { binLabel, floodInsert, fmtInt, hashAll, keySet, NMAX, type FloodHash, type FloodKeys } from './lib';

/*
  Interactivo 2 de m08-l07: inunda la tabla (demostración inocua contra una tabla de juguete propia).
  Tres funciones hash sobre cadenas: polinómica fija (la de String.hashCode de Java), polinómica con base secreta módulo un
  primo y SipHash-2-4 con clave secreta. Las claves «fabricadas» son 2^k cadenas con el mismo hash de la fija; para las otras
  dos funciones son cadenas cualesquiera, porque el atacante no conoce la clave. Medimos comparaciones de claves, no tiempo.
*/

const FNS: { value: FloodHash; label: string }[] = [
  { value: 'fixed', label: 'Polinómica fija' },
  { value: 'secret', label: 'Base secreta' },
  { value: 'sip', label: 'SipHash-2-4' },
];
const SIZES = [64, 128, 256, 512, 1024, 2048];
const FN_COLOR: Record<FloodHash, string> = { fixed: 'var(--viz-8)', secret: 'var(--viz-1)', sip: 'var(--viz-3)' };
const FN_NAME: Record<FloodHash, string> = { fixed: 'polinómica fija', secret: 'base secreta', sip: 'SipHash-2-4' };

function HashFloodAttackSpanish() {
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
    if (kind === 'random') return 'Con claves legítimas las tres funciones se comportan igual: unas cuantas comparaciones por inserción y cadenas cortas. El problema no está en el tráfico normal, está en el elegido.';
    if (fn === 'fixed') {
      if (frac >= 1) return `Las ${fmtInt(n)} claves fabricadas tienen el mismo hash de 32 bits, así que caen en la misma cubeta sea cual sea el tamaño de la tabla: ${fmtInt(total)} comparaciones, exactamente $n(n-1)/2$.`;
      return `Solo ${fmtInt(evil)} de las ${fmtInt(n)} claves son del atacante y ya forman una cadena de ${fmtInt(run.longest)}: pagas ${fmtInt(total)} comparaciones, frente a ${fmtInt(ideal)} con un hash que no pueda predecir.`;
    }
    return `Las claves se fabricaron contra la función fija. Aquí el atacante no conoce ${fn === 'secret' ? 'la base' : 'la clave de 128 bits'}, así que son cadenas cualesquiera: ${fmtInt(total)} comparaciones y una cadena máxima de ${run.longest}. Pulsa «Nueva clave secreta»: casi nada cambia, y eso es lo que se busca.`;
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
    <Widget
      layout="bottom"
      hint="Demostración contra una tabla de juguete propia. Elige la función y el tipo de claves; con «fabricadas» el atacante conoce el algoritmo pero no la clave secreta. Baja el porcentaje de claves del atacante para ver cuánto daño hace una minoría."
      onReset={() => {
        setFn('fixed');
        setKind('forged');
        setN(1024);
        setFrac(1);
        setSecret(1);
      }}
      controls={
        <>
          <ControlGroup title="Función hash de la tabla">
            <Segmented value={fn} onChange={setFn} options={FNS} />
            <Button onClick={() => setSecret((s) => s + 1)} title="Sortea otra base o clave secreta">
              Nueva clave secreta
            </Button>
          </ControlGroup>
          <ControlGroup title="Claves que llegan">
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { value: 'random', label: 'Legítimas' },
                { value: 'forged', label: 'Fabricadas' },
              ]}
            />
            <Slider label="Claves en la tabla, $n$" value={n} min={64} max={2048} step={64} onChange={setN} format={(v) => fmtInt(v)} />
            <Slider label="Parte del tráfico del atacante" value={frac} min={0.1} max={1} step={0.1} disabled={kind === 'random'} onChange={setFrac} format={(v) => `${Math.round(v * 100)} %`} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label="Comparaciones de claves" value={fmtInt(total)} emphasis color={attacked ? 'var(--viz-8)' : undefined} />
          <Readout label="Por inserción (media)" value={(total / n).toFixed(1)} />
          <Readout label="Cadena más larga" value={fmtInt(run.longest)} emphasis />
          <Readout label="Cociente con $n(n-1)/2$" value={(total / Math.max(1, quad)).toFixed(3)} />
          <Readout label="Tamaño de la tabla" value={`${fmtInt(run.m)} cubetas`} />
          <Callout tone={attacked ? 'warn' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.6rem 1rem', alignItems: 'start', minWidth: 0 }}>
        <div ref={refS} style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text={`Longitud de las cadenas con ${FN_NAME[fn]}: cuántas cubetas tienen cada longitud`} />
          </div>
          <svg width={W} height={H} role="img" aria-label="Histograma de longitudes de cadena" style={{ display: 'block', background: 'var(--surface-2)', borderRadius: 6 }}>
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
              longitud de la cadena (barras rojas: 8 o más)
            </text>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', fontWeight: 600, padding: '0 0.1rem 0.25rem' }}>
            <RichText text="Comparaciones acumuladas frente a $n$ (ejes logarítmicos)" />
          </div>
          <LineChart
            height={H + 30}
            x={{ label: 'n', log: true, domain: [64, 2048], ticks: 5 }}
            y={{ label: 'comparaciones', log: true, domain: [1, 4e6], ticks: 6 }}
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


export default function HashFloodAttack({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <HashFloodAttackEnglish /> : <HashFloodAttackSpanish />;
}
