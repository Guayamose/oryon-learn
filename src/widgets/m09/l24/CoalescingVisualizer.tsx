import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, useWidth, useNarrow, r2, pct } from '@/widgets/kit';
import { warpAccess } from './lib';

/*
  Interactivo 2 de m09-l24: coalescencia de accesos.
  Pregunta: ¿cuántos bytes trae la memoria para servir una instrucción de carga de un warp?
  Modelo (el de la celda «Contar sectores»): el carril t lee x[offset + t·stride], con elementos de 4, 8 o 16 bytes;
  la memoria sirve sectores alineados de 32 B y la eficiencia es bytes útiles / bytes de los sectores traídos.
  En el modo AoS/SoA, un warp lee uno o varios campos de un array de estructuras de k floats
  (stride k, desplazamiento = campo) o de una estructura de arrays (stride 1 por campo).
  Estado inicial: stride 2 en float32, la mitad de cada sector se desperdicia.
*/

type Mode = 'array' | 'aos';

export default function CoalescingVisualizer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [mode, setMode] = useState<Mode>('array');
  const [stride, setStride] = useState(2);
  const [offset, setOffset] = useState(0);
  const [elem, setElem] = useState(4);
  const [fields, setFields] = useState(8);
  const [used, setUsed] = useState(1);
  const [layout, setLayout] = useState<'aos' | 'soa'>('aos');
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 280);

  // una o varias instrucciones de carga (una por campo usado)
  const loads = useMemo(() => {
    if (mode === 'array') return [warpAccess(stride, offset, elem)];
    if (layout === 'aos') return Array.from({ length: used }, (_, f) => warpAccess(fields, f, 4));
    // SoA: cada campo es su propio array de 32 floats contiguos (los dibujamos uno detrás de otro, alineados)
    return Array.from({ length: used }, (_, f) => warpAccess(1, f * 32, 4));
  }, [mode, stride, offset, elem, fields, used, layout]);

  const perInstr = loads.map((l) => l.sectors.length);
  const union = new Set<number>();
  for (const l of loads) for (const s of l.sectors) union.add(s);
  const useful = loads.reduce((a, l) => a + l.usefulBytes, 0);
  const fetchedPerInstr = perInstr.reduce((a, b) => a + b, 0) * 32;
  const fetchedUnion = union.size * 32;
  const effInstr = useful / fetchedPerInstr;
  const effUnion = useful / fetchedUnion;

  // escala horizontal: de 0 al final del último sector tocado (mínimo una línea de 128 B)
  const maxByte = Math.max(128, (Math.max(...union) + 1) * 32);
  const span = Math.ceil(maxByte / 128) * 128;
  const padL = 8;
  const padR = 8;
  const plotW = w - padL - padR;
  const bx = (b: number) => r2(padL + (b / span) * plotW);
  const laneY = 22;
  const laneH = 16;
  const memY = narrow ? 120 : 132;
  const memH = 34;
  const svgH = memY + memH + 34;
  const laneW = plotW / 32;
  const loadColors = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-2)', 'var(--viz-8)'];
  const nSectors = span / 32;
  const showSectorGrid = plotW / nSectors >= 3;

  const reset = () => {
    setMode('array');
    setStride(2);
    setOffset(0);
    setElem(4);
    setFields(8);
    setUsed(1);
    setLayout('aos');
  };

  const verdict = effUnion >= 0.999 ? 'good' : effUnion >= 0.5 ? 'info' : 'warn';

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={english ? mode === 'array' ? 'Adjust stride and offset: see how many sectors (orange) are fetched for the 32 accesses (blue).' : 'Read one field of each particle with AoS and SoA. Then read all fields: what can the cache reuse?' : mode === 'array' ? 'Mueve el stride y el desplazamiento: mira cuántos sectores (naranja) hay que traer para los 32 accesos (azul).' : 'Lee un solo campo de cada partícula con AoS y con SoA. Después lee todos los campos: ¿qué recupera la caché?'}
      controls={
        <>
          <Segmented
            label={english ? 'Pattern' : 'Patrón'}
            value={mode}
            options={[
              { value: 'array', label: 'x[o + t·s]' },
              { value: 'aos', label: english ? 'AoS versus SoA' : 'AoS frente a SoA' },
            ]}
            onChange={setMode}
          />
          {mode === 'array' ? (
            <>
              <Slider label={english ? 'Stride s (elements)' : 'Stride s (elementos)'} value={stride} min={1} max={32} step={1} onChange={(v) => setStride(Math.round(v))} format={(v) => `${Math.round(v)}`} />
              <Slider label={english ? 'Offset o (elements)' : 'Desplazamiento o (elementos)'} value={offset} min={0} max={31} step={1} onChange={(v) => setOffset(Math.round(v))} format={(v) => `${Math.round(v)}`} />
              <Segmented
                label={english ? 'Element size' : 'Tamaño del elemento'}
                value={String(elem)}
                options={[
                  { value: '4', label: '4 B (float)' },
                  { value: '8', label: '8 B (double)' },
                  { value: '16', label: '16 B (float4)' },
                ]}
                onChange={(v) => setElem(Number(v))}
              />
            </>
          ) : (
            <>
              <Segmented
                label={english ? 'Layout' : 'Disposición'}
                value={layout}
                options={[
                  { value: 'aos', label: english ? 'Array of structures' : 'Array de estructuras' },
                  { value: 'soa', label: english ? 'Structure of arrays' : 'Estructura de arrays' },
                ]}
                onChange={setLayout}
              />
              <Segmented
                label={english ? 'Float fields per particle' : 'Campos float por partícula'}
                value={String(fields)}
                options={[
                  { value: '2', label: '2' },
                  { value: '4', label: '4' },
                  { value: '8', label: '8' },
                ]}
                onChange={(v) => {
                  const k = Number(v);
                  setFields(k);
                  setUsed((u) => Math.min(u, k));
                }}
              />
              <Slider label={english ? 'Fields read by the kernel' : 'Campos que lee el kernel'} value={used} min={1} max={fields} step={1} onChange={(v) => setUsed(Math.round(v))} format={(v) => `${Math.round(v)}`} />
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={english ? 'Useful bytes' : 'Bytes útiles'} value={`${useful} B`} />
          <Readout label={loads.length > 1 ? (english ? 'Requested sectors (sum per instruction)' : 'Sectores pedidos (suma por instrucción)') : (english ? 'Requested 32 B sectors' : 'Sectores de 32 B pedidos')} value={loads.length > 1 ? `${perInstr.join(' + ')} = ${perInstr.reduce((a, b) => a + b, 0)}` : `${perInstr[0]}`} />
          {loads.length > 1 && <Readout label={english ? 'Distinct sectors (if cached)' : 'Sectores distintos (si la caché los retiene)'} value={`${union.size}`} />}
          <Readout label={english ? 'Efficiency' : 'Eficiencia'} value={loads.length > 1 ? `${pct(effInstr, 1)} ${english ? 'per instruction' : 'por instrucción'} · ${pct(effUnion, 1)} ${english ? 'with cache' : 'con caché'}` : pct(effUnion, 1)} emphasis />
          <Readout label={english ? '128 B lines touched' : 'Líneas de 128 B tocadas'} value={`${new Set([...union].map((s) => Math.floor(s / 4))).size}`} />
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={w} height={r2(svgH)} viewBox={`0 0 ${w} ${r2(svgH)}`} role="img" aria-label={english ? 'The 32 threads of a warp and memory sectors requested by its load instruction' : 'Los 32 hilos de un warp y los sectores de memoria que pide su instrucción de carga'} style={{ display: 'block', fontFamily: 'var(--font-sans)' }}>
          <text x={padL} y={12} fontSize={10.5} fill="var(--viz-text)">{english ? 'warp lanes (0 to 31)' : 'carriles del warp (0 a 31)'}</text>
          {Array.from({ length: 32 }, (_, t) => (
            <rect key={`l${t}`} x={r2(padL + t * laneW + 0.5)} y={laneY} width={r2(Math.max(laneW - 1, 1))} height={laneH} rx={2} fill="var(--surface)" stroke="var(--line)" />
          ))}
          {/* conexiones de cada carril a su dirección */}
          {loads.map((l, li) =>
            l.addrs.map((a, t) =>
              a === null ? null : (
                <line key={`c${li}-${t}`} x1={r2(padL + (t + 0.5) * laneW)} y1={laneY + laneH} x2={r2((bx(a) + bx(a + (mode === 'array' ? elem : 4))) / 2)} y2={memY} stroke={loads.length > 1 ? loadColors[li % 8] : 'var(--viz-1)'} strokeWidth={1} opacity={0.5} />
              ),
            ),
          )}
          {/* memoria: sectores de 32 B */}
          {showSectorGrid &&
            Array.from({ length: nSectors }, (_, s) => (
              <rect key={`s${s}`} x={bx(s * 32)} y={memY} width={r2(bx((s + 1) * 32) - bx(s * 32))} height={memH} fill="none" stroke="var(--viz-grid)" strokeWidth={0.75} />
            ))}
          {[...union].map((s) => (
            <rect key={`f${s}`} x={bx(s * 32)} y={memY} width={r2(bx((s + 1) * 32) - bx(s * 32))} height={memH} fill="var(--viz-2)" fillOpacity={0.22} stroke="var(--viz-2)" strokeWidth={1.25} />
          ))}
          {loads.map((l, li) =>
            l.addrs.map((a, t) =>
              a === null ? null : (
                <rect key={`u${li}-${t}`} x={bx(a)} y={r2(memY + 6)} width={r2(Math.max(bx(a + (mode === 'array' ? elem : 4)) - bx(a), 1))} height={memH - 12} fill={loads.length > 1 ? loadColors[li % 8] : 'var(--viz-1)'} />
              ),
            ),
          )}
          {/* fronteras de línea de 128 B */}
          {Array.from({ length: span / 128 + 1 }, (_, k) => (
            <line key={`b${k}`} x1={bx(k * 128)} x2={bx(k * 128)} y1={memY - 5} y2={memY + memH + 5} stroke="var(--ink-2)" strokeWidth={1.25} />
          ))}
          <text x={padL} y={r2(memY + memH + 18)} fontSize={10.5} fill="var(--viz-text)">byte 0</text>
          <text x={r2(w - padR)} y={r2(memY + memH + 18)} textAnchor="end" fontSize={10.5} fill="var(--viz-text)">{`byte ${span}`}</text>
          <text x={r2(w / 2)} y={r2(memY + memH + 18)} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">{english ? 'global memory (marks every 128 B)' : 'memoria global (marcas cada 128 B)'}</text>
        </svg>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: loads.length > 1 ? (english ? 'useful bytes (one color per field)' : 'bytes útiles (un color por campo)') : (english ? 'useful bytes' : 'bytes útiles'), color: 'var(--viz-1)', kind: 'area' },
            { label: english ? '32 B sector fetched' : 'sector de 32 B traído', color: 'var(--viz-2)', kind: 'area' },
            { label: english ? '128 B line boundary' : 'frontera de línea de 128 B', color: 'var(--ink-2)', kind: 'line' },
          ]}
        />
      </div>
      <Callout tone={verdict}>
        {english ? mode === 'array'
          ? effUnion >= 0.999
            ? `Coalesced: ${union.size} contiguous sectors and all their bytes are useful.`
            : `${fetchedUnion} B are fetched to use ${useful} B. ${stride * elem >= 32 ? 'Each lane falls in a different sector: the warp requests 32 sectors.' : offset > 0 && stride === 1 ? 'The offset misaligns the access: one extra sector is needed at an end.' : 'Each sector is shared by few lanes.'}`
          : layout === 'aos'
            ? `With AoS each load instruction skips ${fields * 4} B between lanes. ${used < fields ? `The kernel uses only ${used} of ${fields} fields: the other bytes of each sector are transferred unnecessarily.` : 'If it reads all fields, the cache reuses sectors between instructions and what travels from DRAM becomes useful again.'}`
            : `With SoA each field is contiguous: each instruction requests ${perInstr[0]} full sectors, regardless of the number of fields.`
        : mode === 'array'
          ? effUnion >= 0.999
            ? `Coalescido: ${union.size} sectores contiguos y todos sus bytes sirven.`
            : `Se traen ${fetchedUnion} B para usar ${useful} B. ${stride * elem >= 32 ? 'Cada carril cae en un sector distinto: el warp pide 32 sectores.' : offset > 0 && stride === 1 ? 'El desplazamiento desalinea el acceso: hace falta un sector más en un extremo.' : 'Cada sector se comparte entre pocos carriles.'}`
          : layout === 'aos'
            ? `Con AoS cada instrucción de carga salta ${fields * 4} B entre carriles. ${used < fields ? `El kernel solo usa ${used} de ${fields} campos: los demás bytes de cada sector viajan para nada.` : 'Si lee todos los campos, la caché reutiliza los sectores entre instrucciones y lo que viaja desde la DRAM vuelve a ser útil.'}`
            : `Con SoA cada campo es contiguo: cada instrucción pide ${perInstr[0]} sectores llenos, sea cual sea el número de campos.`}
      </Callout>
    </Widget>
  );
}
