import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Legend, Callout, RichText, Player, useStepper, useWidth, useNarrow, r2, num } from '@/widgets/kit';
import { REF } from './lib';

/*
  Interactivo 3 de m09-l23: false sharing en líneas de caché.
  Pregunta: ¿por qué cuatro hilos que escriben cada uno en SU contador van más lentos que uno solo?
  Modelo: cada núcleo tiene su caché L1; para escribir en una línea necesita tenerla en estado M (modificada, copia
  única). Si otro núcleo la tiene en M, la línea viaja de una caché a otra y la copia del otro queda invalidada (I).
  «Juntos»: los contadores c0..c3 son 8 B consecutivos de la misma línea de 64 B. «Con relleno»: cada contador en su
  línea. Los hilos escriben por turnos en ráfagas de b escrituras. Debajo, la ralentización medida en el laboratorio
  (contadores juntos frente a separados 128 B). Estado inicial: juntos, cuatro hilos, ráfagas de 1.
*/

type Layout = 'packed' | 'padded';
const TC = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-5)'];

interface Ev {
  writer: number;
  line: number;
  from: number | null; // núcleo que tenía la línea en M (transferencia) o null
  fromMem: boolean; // primera carga desde memoria
  owner: number[]; // dueño de cada línea tras la escritura (−1: nadie)
  counters: number[];
  transfers: number;
  loads: number;
}

function events(H: number, layout: Layout, burst: number, total: number): Ev[] {
  const nLines = layout === 'packed' ? 1 : H;
  const owner = new Array(nLines).fill(-1);
  const counters = new Array(H).fill(0);
  let transfers = 0;
  let loads = 0;
  const out: Ev[] = [];
  for (let k = 0; k < total; k++) {
    const writer = Math.floor(k / burst) % H;
    const line = layout === 'packed' ? 0 : writer;
    let from: number | null = null;
    let fromMem = false;
    if (owner[line] === -1) {
      fromMem = true;
      loads++;
    } else if (owner[line] !== writer) {
      from = owner[line];
      transfers++;
    }
    owner[line] = writer;
    counters[writer]++;
    out.push({ writer, line, from, fromMem, owner: [...owner], counters: [...counters], transfers, loads });
  }
  return out;
}

export default function FalseSharing({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [layout, setLayout] = useState<Layout>('packed');
  const [H, setH] = useState(4);
  const [burst, setBurst] = useState(1);
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 280);
  const TOTAL = 24;
  const evs = useMemo(() => events(H, layout, burst, TOTAL), [H, layout, burst]);
  const stepper = useStepper(TOTAL, { interval: 650, startAtEnd: true });
  const k = Math.min(stepper.step, TOTAL - 1);
  const ev = evs[k];
  const final = evs[TOTAL - 1];

  // geometría
  const coreW = r2(Math.min(132, (w - 12 * (H - 1)) / H));
  const gap = r2((w - H * coreW) / Math.max(1, H - 1));
  const coreX = (t: number) => r2(H === 1 ? (w - coreW) / 2 : t * (coreW + gap));
  const coreY = 6;
  const coreH = 74;
  const tight = coreW < 110; // en pantallas estrechas el contador va en una segunda línea
  const slot = r2(Math.min(narrow ? 13 : 16, (coreW - 30) / 8));
  const memY = coreH + 72;
  const nLines = layout === 'packed' ? 1 : H;
  const lineW = 8 * slot;
  const memLineX = (L: number) => r2(layout === 'packed' ? (w - lineW) / 2 : coreX(L) + (coreW - lineW) / 2);
  const svgH = memY + slot + 22;

  const slotOf = (t: number) => (layout === 'packed' ? t : 0); // ranura de 8 B que ocupa el contador t en su línea

  const lineBox = (x: number, y: number, L: number, state: 'M' | 'I' | 'mem', key: string) => (
    <g key={key} transform={`translate(${x}, ${y})`}>
      {Array.from({ length: 8 }, (_, s) => {
        const t = layout === 'packed' ? (s < H ? s : -1) : s === 0 ? L : -1;
        return (
          <rect key={s} x={r2(s * slot)} y={0} width={slot} height={slot} fill={t >= 0 ? TC[t] : 'var(--surface)'} fillOpacity={t >= 0 ? (state === 'I' ? 0.15 : 0.75) : 1} stroke="var(--viz-grid)" />
        );
      })}
      <rect x={0} y={0} width={lineW} height={slot} fill="none" stroke={state === 'M' ? 'var(--ink)' : 'var(--ink-3)'} strokeWidth={state === 'M' ? 2 : 1} strokeDasharray={state === 'I' ? '3 2' : undefined} rx={2} />
    </g>
  );

  const fs = REF.falseSharing;
  const maxSlow = Math.max(...fs.atomic.map(([, s]) => s), ...fs.normal.map(([, s]) => s), 1);
  const SERIES = [
    { key: 'normal' as const, label: tr("incremento normal", "ordinary increment"), color: 'var(--viz-2)' },
    { key: 'atomic' as const, label: tr("incremento atómico", "atomic increment"), color: 'var(--viz-8)' },
  ];

  return (
    <Widget locale={locale}
      onReset={() => {
        setLayout('packed');
        setH(4);
        setBurst(1);
        stepper.reset();
      }}
      hint={tr("Reproduce la animación y compara «Juntos» con «Con relleno». Alarga las ráfagas: ¿cuántas transferencias por escritura quedan?", "Play the animation and compare “Packed” with “Padded”. Lengthen the bursts: how many transfers per write remain?")}
      controls={
        <>
          <Segmented
            label={tr("Disposición de los contadores", "Counter layout")}
            value={layout}
            options={[
              { value: 'packed', label: tr("Juntos (8 B)", "Packed (8 B)") },
              { value: 'padded', label: tr("Con relleno (64 B)", "Padded (64 B)") },
            ]}
            onChange={(v) => {
              setLayout(v);
              stepper.reset();
            }}
          />
          <Segmented
            label={tr("Hilos", "Threads")}
            value={String(H)}
            options={[2, 3, 4].map((h) => ({ value: String(h), label: String(h) }))}
            onChange={(v) => {
              setH(Number(v));
              stepper.reset();
            }}
          />
          <Segmented
            label={tr("Escrituras seguidas de cada hilo b", "Consecutive writes per thread b")}
            value={String(burst)}
            options={[1, 2, 4, 8].map((b) => ({ value: String(b), label: String(b) }))}
            onChange={(v) => {
              setBurst(Number(v));
              stepper.reset();
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Escrituras", "Writes")} value={`${k + 1}`} />
          <Readout label={tr("Cargas desde memoria", "Memory loads")} value={`${ev.loads}`} />
          <Readout label={tr("Transferencias entre cachés", "Transfers between caches")} value={`${ev.transfers}`} emphasis color={ev.transfers ? 'var(--viz-8)' : undefined} />
          <Readout label={`${tr('Transferencias por escritura', 'Transfers per write')} (${TOTAL} ${tr('escrituras', 'writes')})`} value={num(final.transfers / TOTAL, 2)} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={svgH} viewBox={`0 0 ${w} ${svgH}`} role="img" aria-label={tr("Núcleos con sus cachés y la línea de memoria de los contadores", "Cores with their caches and the counters’ memory line")} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <defs>
            <marker id="fs-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--viz-8)" />
            </marker>
          </defs>
          {Array.from({ length: H }, (_, t) => {
            const active = ev.writer === t;
            const myLines = layout === 'packed' ? [0] : [t];
            return (
              <g key={t}>
                <rect x={coreX(t)} y={coreY} width={coreW} height={coreH} rx={8} fill="var(--surface)" stroke={TC[t]} strokeWidth={active ? 3 : 1.4} />
                <text x={r2(coreX(t) + 8)} y={coreY + 16} fontSize={tight ? 10.5 : 11.5} fontWeight={650} fill={TC[t]}>{`${tr('núcleo', 'core')} ${t}`}</text>
                <text x={tight ? r2(coreX(t) + 8) : r2(coreX(t) + coreW - 8)} y={tight ? coreY + 31 : coreY + 16} fontSize={tight ? 10 : 11} textAnchor={tight ? 'start' : 'end'} fill="var(--ink-2)" fontFamily="var(--font-mono)">{`c${t}=${ev.counters[t]}`}</text>
                {!tight && <text x={r2(coreX(t) + 8)} y={coreY + 33} fontSize={10} fill="var(--viz-text)">L1</text>}
                {myLines.map((L) => {
                  const st: 'M' | 'I' = ev.owner[L] === t ? 'M' : 'I';
                  const has = ev.owner[L] === t || evs.slice(0, k + 1).some((e) => e.writer === t && e.line === L);
                  return (
                    <g key={L}>
                      {has && lineBox(r2(coreX(t) + 8), coreY + 40, L, st, `c${t}-${L}`)}
                      {has && (
                        <text x={r2(coreX(t) + 8 + lineW + 4)} y={coreY + 40 + slot - 3} fontSize={11} fontWeight={700} fill={st === 'M' ? 'var(--ink)' : 'var(--viz-8)'}>
                          {st}
                        </text>
                      )}
                      {has && slotOf(t) >= 0 && active && (
                        <rect x={r2(coreX(t) + 8 + slotOf(t) * slot - 1)} y={coreY + 39} width={slot + 2} height={slot + 2} fill="none" stroke="var(--accent)" strokeWidth={2} />
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          {/* transferencia de la línea entre cachés */}
          {ev.from !== null && (
            <path
              d={`M${r2(coreX(ev.from) + coreW / 2)},${coreY + coreH + 2} C${r2(coreX(ev.from) + coreW / 2)},${coreY + coreH + 40} ${r2(coreX(ev.writer) + coreW / 2)},${coreY + coreH + 40} ${r2(coreX(ev.writer) + coreW / 2)},${coreY + coreH + 4}`}
              fill="none"
              stroke="var(--viz-8)"
              strokeWidth={2.2}
              markerEnd="url(#fs-arrow)"
            />
          )}
          {ev.fromMem && (
            <line x1={r2(memLineX(ev.line) + lineW / 2)} y1={memY - 4} x2={r2(coreX(ev.writer) + coreW / 2)} y2={coreY + coreH + 4} stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="4 3" />
          )}
          <text x={0} y={memY - 10} fontSize={10.5} fill="var(--viz-text)">{layout === 'packed' ? tr("memoria: una línea de 64 B con los contadores", "memory: one 64 B line with the counters") : tr("memoria: una línea por contador", "memory: one line per counter")}</text>
          {Array.from({ length: nLines }, (_, L) => lineBox(memLineX(L), memY, L, 'mem', `m${L}`))}
        </svg>
        <div style={{ font: '0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.2rem 0 0.4rem' }}>
          {locale === 'en' ? (ev.from !== null ? `Write ${k + 1}: core ${ev.writer} requests the line, modified in core ${ev.from}; it moves between caches and core ${ev.from}’s copy is invalidated.` : ev.fromMem ? `Write ${k + 1}: core ${ev.writer} fetches the line from memory for the first time.` : `Write ${k + 1}: core ${ev.writer} already has the line in M and writes without traffic.`) : ev.from !== null ? `Escritura ${k + 1}: el núcleo ${ev.writer} pide la línea, que estaba modificada en el núcleo ${ev.from}; viaja de una caché a otra y la copia del núcleo ${ev.from} queda invalidada.` : ev.fromMem ? `Escritura ${k + 1}: el núcleo ${ev.writer} trae la línea de memoria por primera vez.` : `Escritura ${k + 1}: el núcleo ${ev.writer} ya tiene la línea en M y escribe sin tráfico.`}
        </div>
      </div>
      <Player stepper={stepper} label={(s) => `${tr('escritura', 'write')} ${Math.min(s + 1, TOTAL)} / ${TOTAL}`} />
      <Legend
        items={[
          { label: tr("M: copia modificada, única", "M: modified, unique copy"), color: 'var(--ink)', kind: 'area' },
          { label: tr("I: copia invalidada", "I: invalidated copy"), color: 'var(--viz-8)', kind: 'dash' },
          { label: tr("transferencia entre cachés", "transfer between caches"), color: 'var(--viz-8)', kind: 'arrow' },
        ]}
      />
      <div style={{ marginTop: '0.5rem', font: '650 0.82rem var(--font-sans)', color: 'var(--ink-2)' }}>{tr("Medido en el laboratorio: tiempo con los contadores juntos / separados 64 B", "Measured in the lab: time with counters packed / separated by 64 B")}</div>
      <Legend items={SERIES.map((s) => ({ label: s.label, color: s.color, kind: 'area' as const }))} />
      <div style={{ display: 'grid', gap: 6, marginTop: 4, marginBottom: 10 }}>
        {fs.normal.map(([h], i) => (
          <div key={h} style={{ display: 'grid', gridTemplateColumns: '4.6rem minmax(0, 1fr)', alignItems: 'center', gap: 6, font: '0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>
            <span>{`${h} ${h === 1 ? tr('hilo', 'thread') : tr('hilos', 'threads')}`}</span>
            <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
              {SERIES.map((sr) => {
                const s = fs[sr.key][i][1];
                return (
                  <div key={sr.key} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 3.4rem', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <span style={{ display: 'block', height: 10, borderRadius: 3, background: sr.color, opacity: 0.85, width: `${(100 * s) / maxSlow}%` }} />
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink)' }}>{`${num(s, 1)}×`}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <Callout tone={layout === 'packed' ? 'warn' : 'good'}>
        <RichText
          text={
            locale === 'en' ? (layout === 'packed' ? `The threads share no data, but they do share a cache line: ${final.transfers} of ${TOTAL} writes force it to move between caches. With atomic increments each write requires exclusive ownership, as in the animation with bursts of 1; with ordinary increments the write buffer groups several per trip, like longer bursts, reducing the measured effect.` : `Each counter has its own line: after ${final.loads} initial loads, no write generates traffic between caches.`) : layout === 'packed'
              ? `Los hilos no comparten ningún dato, pero sí la línea: ${final.transfers} de ${TOTAL} escrituras obligan a moverla de una caché a otra. Con incrementos atómicos cada escritura necesita la línea en exclusiva, como en la animación con ráfagas de 1; con incrementos normales el buffer de escrituras agrupa varias por viaje, como las ráfagas largas, y el efecto medido es menor.`
              : `Cada contador vive en su línea: tras ${final.loads} cargas iniciales, ninguna escritura genera tráfico entre cachés.`
          }
        />
      </Callout>
    </Widget>
  );
}
