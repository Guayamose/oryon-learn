import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Player, useStepper, useWidth, Legend } from '@/widgets/kit';
import { num, px, simulateBlocking, simulateIncremental, type LatencyStep } from './lib';

/*
  Interactivo 5 de m08-l05: «Repartir la factura».
  Pregunta: si una operación puede tardar O(n), ¿se puede evitar ese pico sin perder el coste amortizado?
  Se comparan dos arrays dinámicos con la misma secuencia de append: el que copia todo de golpe al llenarse y el que
  reserva el buffer doble antes de tiempo y copia k elementos viejos en cada append, de modo que al llenarse el viejo ya
  está todo copiado y basta cambiar un puntero. Ambas gráficas comparten escala: el pico de la primera desaparece en la
  segunda a cambio de una latencia constante 1 + k en todas las operaciones.
*/

const C_BLOCK = 'var(--viz-8)';
const C_INC = 'var(--viz-3)';
const C_OLD = 'var(--viz-1)';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

function niceTicks(max: number): number[] {
  const raw = max / 3;
  const mag = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9)));
  const f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = 0; v <= max + 1e-9; v += step) out.push(Math.round(v));
  return out;
}

function Buffers({ w, cap, n, mig, capMax, active, en }: { w: number; cap: number; n: number; mig: { newCap: number; ptr: number } | null; capMax: number; active: boolean; en: boolean }) {
  const unit = w / capMax;
  const rows: { y: number; label: string; cap: number; filled: number; color: string; copied?: boolean }[] = [{ y: 0, label: en ? `Old buffer: ${n} of ${cap}` : `Buffer viejo: ${n} de ${cap}`, cap, filled: n, color: C_OLD }];
  if (mig) rows.push({ y: 46, label: en ? `New buffer (${mig.newCap}): ${mig.ptr} copied` : `Buffer nuevo (${mig.newCap}): ${mig.ptr} copiados`, cap: mig.newCap, filled: mig.ptr, color: C_INC, copied: true });
  return (
    <g>
      {rows.map((r) => {
        const cells = r.cap <= 48;
        return (
          <g key={r.y} transform={`translate(0 ${r.y})`}>
            <text x={0} y={10} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
              {r.label}
            </text>
            <rect x={0} y={16} width={px(w)} height={18} rx={3} fill="var(--surface-3)" opacity={0.45} />
            <rect x={0} y={16} width={px(r.cap * unit)} height={18} rx={3} fill="none" stroke="var(--ink-3)" strokeWidth={1.2} />
            {cells
              ? Array.from({ length: r.cap }, (_, j) => (
                  <rect key={j} x={px(j * unit + 0.8)} y={17.5} width={px(Math.max(1, unit - 1.6))} height={15} rx={2} fill={j < r.filled ? r.color : 'var(--surface)'} opacity={j < r.filled ? 0.85 : 1} stroke={j < r.filled ? 'none' : 'var(--line-strong)'} />
                ))
              : <rect x={0} y={16} width={px(r.filled * unit)} height={18} rx={3} fill={r.color} opacity={0.85} />}
          </g>
        );
      })}
      {!mig && active && (
        <text x={0} y={56} style={{ ...txt, fontSize: 10 }}>
          {en ? 'No migration in progress' : 'Sin migración en curso'}
        </text>
      )}
    </g>
  );
}

function Lat({ steps, s, W, mL, mR, y0, h, ymax, color, title, bound, en }: { steps: LatencyStep[]; s: number; W: number; mL: number; mR: number; y0: number; h: number; ymax: number; color: string; title: string; bound?: number; en: boolean }) {
  const N = steps.length;
  const bw = (W - mL - mR) / N;
  const X = (i: number) => mL + (i - 0.5) * bw;
  const Y = (v: number) => y0 + h - (v / ymax) * h;
  const ticks = niceTicks(ymax);
  return (
    <g>
      <text x={mL} y={y0 - 8} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)' }}>
        {title}
      </text>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={mL} x2={W - mR} y1={px(Y(v))} y2={px(Y(v))} stroke="var(--line)" />
          <text x={mL - 6} y={px(Y(v) + 3.5)} textAnchor="end" style={txt}>
            {v}
          </text>
        </g>
      ))}
      {steps.map((st, idx) => {
        const i = idx + 1;
        const past = i <= s;
        return <line key={i} x1={px(X(i))} x2={px(X(i))} y1={px(y0 + h)} y2={px(Y(st.cost))} stroke={past ? color : 'var(--ink-muted)'} strokeWidth={Math.max(1, Math.min(5, bw * 0.7))} opacity={past ? 0.95 : 0.22} />;
      })}
      {bound !== undefined && (
        <g>
          <line x1={mL} x2={W - mR} y1={px(Y(bound))} y2={px(Y(bound))} stroke="var(--viz-5)" strokeWidth={1.8} strokeDasharray="6 4" />
          <text x={W - mR - 2} y={px(Y(bound) - 5)} textAnchor="end" style={{ ...txt, fill: 'var(--ink)', fontWeight: 600, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3.5, strokeLinejoin: 'round' }}>
            {en ? 'worst-case bound' : 'cota de peor caso'} 1 + k = {bound}
          </text>
        </g>
      )}
      <line x1={px(X(Math.max(1, s)))} x2={px(X(Math.max(1, s)))} y1={y0} y2={y0 + h} stroke="var(--ink-3)" strokeDasharray="2 3" opacity={s > 0 ? 1 : 0} />
      <line x1={mL} x2={W - mR} y1={y0 + h} y2={y0 + h} stroke="var(--line-strong)" />
    </g>
  );
}

export default function Deamortize({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [k, setK] = useState(2);
  const [N, setN] = useState(70);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const block = useMemo(() => simulateBlocking(N), [N]);
  const inc = useMemo(() => simulateIncremental(N, k), [N, k]);
  const stepper = useStepper(N + 1, { interval: 110, startAtEnd: true });
  const s = Math.min(stepper.step, N);

  const maxBlock = Math.max(...block.map((x) => x.cost));
  const maxInc = Math.max(...inc.map((x) => x.cost));
  const totBlock = block.reduce((a, x) => a + x.cost, 0);
  const totInc = inc.reduce((a, x) => a + x.cost, 0);
  const ymax = Math.max(maxBlock, 4) * 1.05;

  const capMax = Math.max(2, ...inc.map((x) => Math.max(x.cap, x.migrating ? x.migrating.newCap : 0)), ...block.map((x) => x.cap));
  const curI = s > 0 ? inc[s - 1] : { n: 0, cost: 0, cap: 2, migrating: null };
  const curB = s > 0 ? block[s - 1] : { n: 0, cost: 0, cap: 2, migrating: null };

  const mL = 34;
  const mR = 10;
  const hA = 96;
  const yA = 22;
  const yB = yA + hA + 34;
  const H = yB + hA + 18;
  const stripW = W - 16;

  const status = (() => {
    if (s === 0) return { tone: 'info' as const, text: en ? 'Both arrays start with capacity 2. The lower one does not wait until full: when few spaces remain it allocates a buffer twice as large and starts migrating.' : 'Los dos arrays empiezan con capacidad 2. El de abajo no espera a llenarse: cuando quedan pocos huecos reserva el buffer doble y empieza a mudarse.' };
    if (curB.cost > 8) return { tone: 'warn' as const, text: en ? `At append ${s}, the all-at-once array was full and copied ${curB.cost - 1} elements at once: latency ${curB.cost}. The incremental array took ${curI.cost}.` : `En el append ${s}, el array «de golpe» estaba lleno y copió ${curB.cost - 1} elementos de una vez: latencia ${curB.cost}. El incremental tardó ${curI.cost}.` };
    return { tone: 'good' as const, text: en ? `Append ${s}: all at once, ${curB.cost}; incremental, ${curI.cost} (1 write${curI.cost > 1 ? ` and ${curI.cost - 1} element copies` : ''}).` : `Append ${s}: de golpe, ${curB.cost}; incremental, ${curI.cost} (1 de escribir${curI.cost > 1 ? ` y ${curI.cost - 1} de mudar elementos` : ''}).` };
  })();

  return (
    <Widget
      onReset={() => {
        setK(2);
        setN(70);
        stepper.setPlaying(false);
        stepper.setStep(70);
      }}
      hint={en ? "Press ▶. Above, there is a spike whenever the array fills; below, migration spreads the work and no operation exceeds 1 + k. Increase k: migration starts later and maximum latency rises." : "Pulsa ▶. Arriba, un pico cada vez que se llena el array; abajo, la mudanza reparte el trabajo y ninguna operación pasa de 1 + k. Sube k: la migración empieza más tarde y la latencia máxima crece."}
      controls={
        <>
          <Slider label={en ? "Copies per operation $k$" : "Copias por operación $k$"} value={k} min={2} max={6} step={1} onChange={setK} format={(v) => String(v)} color={C_INC} />
          <Slider
            label={en ? "Operations $N$" : "Operaciones $N$"}
            value={N}
            min={20}
            max={200}
            step={1}
            onChange={(v) => {
              setN(v);
              stepper.setStep(v);
            }}
            format={(v) => String(v)}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Maximum latency, all at once" : "Latencia máxima, de golpe"} value={String(maxBlock)} color={C_BLOCK} emphasis />
          <Readout label={en ? "Maximum latency, incremental" : "Latencia máxima, incremental"} value={String(maxInc)} color={C_INC} emphasis />
          <Readout label={en ? "Total work, all at once" : "Trabajo total, de golpe"} value={String(totBlock)} />
          <Readout label={en ? "Total work, incremental" : "Trabajo total, incremental"} value={`${totInc} (${num(totInc / totBlock, 2)}×)`} />
          <Readout label={en ? "Cost per operation (mean)" : "Coste por operación (media)"} value={`${num(totBlock / N, 2)} ${en ? 'and' : 'y'} ${num(totInc / N, 2)}`} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={104} role="img" aria-label={en ? "Incremental array buffers at the current step" : "Buffers del array incremental en el paso actual"} style={{ display: 'block', maxWidth: '100%' }}>
          <g transform="translate(8 0)">
            <Buffers w={stripW} cap={curI.cap} n={curI.n} mig={curI.migrating} capMax={capMax} active={s > 0} en={en} />
          </g>
        </svg>
        <svg width={W} height={H} role="img" aria-label={en ? "Append latency, all at once versus incremental, on the same scale" : "Latencia de cada append, de golpe frente a incremental, con la misma escala"} style={{ display: 'block', maxWidth: '100%' }}>
          <Lat steps={block} s={s} W={W} mL={mL} mR={mR} y0={yA} h={hA} ymax={ymax} color={C_BLOCK} title={en ? "Latency per append: copy all at once" : "Latencia por append: copiar todo de golpe"} en={en} />
          <Lat steps={inc} s={s} W={W} mL={mL} mR={mR} y0={yB} h={hA} ymax={ymax} color={C_INC} title={en ? `Latency per append: incremental migration, k = ${k}` : `Latencia por append: mudanza incremental, k = ${k}`} bound={1 + k} en={en} />
        </svg>
        <div style={{ margin: '0.1rem 0 0.3rem 0.25rem' }}>
          <Player stepper={stepper} label={(q) => (q === 0 ? (en ? 'Start' : 'Inicio') : `Append ${q} ${en ? 'of' : 'de'} ${N}`)} />
        </div>
        <div style={{ margin: '0 0 0 0.25rem' }}>
          <Legend
            items={[
              { label: en ? 'all at once' : 'de golpe', color: C_BLOCK, kind: 'area' },
              { label: 'incremental', color: C_INC, kind: 'area' },
              { label: en ? 'old buffer' : 'buffer viejo', color: C_OLD, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
