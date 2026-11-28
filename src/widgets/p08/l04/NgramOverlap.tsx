import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Readout, Select, Slider, Toggle, Callout, num } from '@/widgets/kit';
import { jaccard, ngramSet, words } from './lib';

/**
 * Interactivo «Qué ve cada filtro» (p08-l04).
 * Parejas reales del catálogo CWE 5.0: un ejemplo observado que caería en entrenamiento y otro que caería en evaluación
 * si se partiera solo por CVE. El lector cambia n y la normalización y ve qué detecta la coincidencia exacta,
 * el filtro de n-gramas y la similitud de Jaccard entre 5-shingles.
 */

interface Pair {
  key: string;
  title: string;
  a: { cve: string; cwe: string; text: string };
  b: { cve: string; cwe: string; text: string };
  verdict: string;
}

const PAIRS: Pair[] = [
  {
    key: 'corta',
    title: 'Texto idéntico y corto',
    a: { cve: 'CVE-2000-1133', cwe: 'CWE-41', text: 'Bypass directory access restrictions using trailing dot in URL' },
    b: { cve: 'CVE-2004-0061', cwe: 'CWE-41', text: 'Bypass directory access restrictions using trailing dot in URL' },
    verdict: 'Fuga: dos CVE distintos con la misma descripción. Tiene 9 palabras, así que no contiene ningún 13-grama: el filtro de n-gramas no lo ve; la comparación exacta y Jaccard, sí.',
  },
  {
    key: 'mayus',
    title: 'Mayúscula y punto final',
    a: { cve: 'CVE-2001-1565', cwe: 'CWE-214', text: 'username/password on command line allows local users to view via "ps" or other process listing programs' },
    b: { cve: 'CVE-2004-1948', cwe: 'CWE-214', text: 'Username/password on command line allows local users to view via "ps" or other process listing programs.' },
    verdict: 'Fuga: el mismo texto con otra mayúscula y un punto final. Sin normalizar, la comparación exacta no lo ve; los 13-gramas sí, pero solo porque en medio quedan 14 palabras idénticas.',
  },
  {
    key: 'prefijo',
    title: 'Un prefijo añadido',
    a: { cve: 'CVE-2005-1951', cwe: 'CWE-93', text: 'Chain: Application accepts CRLF in an object ID, allowing HTTP response splitting.' },
    b: { cve: 'CVE-2004-2146', cwe: 'CWE-113', text: 'Application accepts CRLF in an object ID, allowing HTTP response splitting.' },
    verdict: 'Fuga: solo cambia «Chain:», y el catálogo lo archiva bajo dos entradas distintas (CWE-93 y CWE-113). Once palabras en común, menos de 13: el filtro de 13-gramas no salta y la coincidencia exacta tampoco. Jaccard sí.',
  },
  {
    key: 'larga',
    title: 'Texto largo con una coletilla',
    a: { cve: 'CVE-2009-4307', cwe: 'CWE-1335', text: 'An unexpected large value in the ext4 filesystem causes an overshift condition resulting in a divide by zero.' },
    b: { cve: 'CVE-2012-2100', cwe: 'CWE-1335', text: 'An unexpected large value in the ext4 filesystem causes an overshift condition resulting in a divide by zero - fix of CVE-2009-4307.' },
    verdict: 'Fuga: el segundo aviso es la corrección del primero. Comparten 18 palabras seguidas: el caso para el que se diseñó el filtro de 13-gramas.',
  },
  {
    key: 'hermana',
    title: 'Vulnerabilidad hermana',
    a: { cve: 'CVE-2008-2934', cwe: 'CWE-824', text: 'Crafted GIF image leads to free of uninitialized pointer.' },
    b: { cve: 'CVE-2009-0040', cwe: 'CWE-824', text: 'Crafted PNG image leads to free of uninitialized pointer.' },
    verdict: 'Dudoso: son dos fallos reales distintos con la misma causa. No es una copia, pero quien vio uno acierta el otro por plantilla. Decide y documenta la regla antes de mirar resultados.',
  },
  {
    key: 'formula',
    title: 'Fórmula del NVD compartida',
    a: { cve: 'CVE-2003-0429', cwe: 'CWE-130', text: 'Traffic analyzer allows remote attackers to cause a denial of service and possibly execute arbitrary code via invalid IPv4 or IPv6 prefix lengths, possibly triggering a buffer overflow.' },
    b: { cve: 'CVE-2003-0252', cwe: 'CWE-193', text: 'Off-by-one error allows remote attackers to cause a denial of service and possibly execute arbitrary code via requests that do not contain newlines.' },
    verdict: 'Falso positivo: dos debilidades distintas que solo comparten la fórmula «allows remote attackers to cause a denial of service and possibly execute arbitrary code via». Con n = 13 el filtro descarta un ejemplo legítimo.',
  },
];

export default function NgramOverlap({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const labels: Record<string, [string, string]> = {
    corta: ['Short identical text', 'Leakage: two CVE entries share a nine-word description. Exact matching and Jaccard detect the duplicate. A 13-gram filter needs at least thirteen words.'],
    mayus: ['Capitalization and final period', 'Leakage: capitalization and a final period are the only changes. The unnormalized exact match fails, while 14 identical consecutive words are enough for a 13-gram match.'],
    prefijo: ['Added prefix', 'Leakage: the catalogue places the two reports under different entries, but the only textual change is the prefix. Eleven words overlap. Jaccard detects the overlap while the 13-gram and exact-match checks miss it.'],
    larga: ['Long text with an added suffix', 'Leakage: the second report fixes the first and repeats 18 consecutive words. This is the case the 13-gram filter is designed to catch.'],
    hermana: ['Related vulnerability', 'Ambiguous: two distinct issues have the same underlying cause. Familiarity with one can make the other easy to recognize. Decide how to treat this case before checking results.'],
    formula: ['Shared NVD wording', 'False positive: two different weaknesses happen to use the same stock phrase. A filter with n = 13 drops an otherwise valid evaluation example.'],
  };
  const [key, setKey] = useState('corta');
  const [n, setN] = useState(13);
  const [normalize, setNormalize] = useState(true);
  const pair = PAIRS.find((p) => p.key === key) ?? PAIRS[0];

  const m = useMemo(() => {
    const ta = words(pair.a.text, normalize);
    const tb = words(pair.b.text, normalize);
    const ga = ngramSet(ta, n);
    const gb = ngramSet(tb, n);
    const shared = new Set([...ga].filter((g) => gb.has(g)));
    const mark = (t: string[], other: Set<string>) => {
      const on = new Array(t.length).fill(false);
      for (let i = 0; i + n <= t.length; i++) if (other.has(t.slice(i, i + n).join('\u0001'))) for (let k = i; k < i + n; k++) on[k] = true;
      return on;
    };
    // coincidencia más larga de palabras consecutivas
    let longest = 0;
    for (let i = 0; i < ta.length; i++)
      for (let j = 0; j < tb.length; j++) {
        let k = 0;
        while (i + k < ta.length && j + k < tb.length && ta[i + k] === tb[j + k]) k++;
        longest = Math.max(longest, k);
      }
    const sh = (t: string[]) => (t.length >= 5 ? ngramSet(t, 5) : new Set([t.join('\u0001')]));
    return {
      ta,
      tb,
      shared: shared.size,
      onA: mark(ta, gb),
      onB: mark(tb, ga),
      exact: ta.join(' ') === tb.join(' '),
      longest,
      jac: jaccard(sh(ta), sh(tb)),
      short: Math.min(ta.length, tb.length) < n,
    };
  }, [pair, n, normalize]);

  const flag = (hit: boolean) => (hit ? (en ? "detected" : "detecta") : (en ? "undetected" : "no detecta"));
  const Side = ({ who, toks, on }: { who: Pair['a']; toks: string[]; on: boolean[] }) => (
    <div style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: 8, padding: '0.6rem 0.7rem', background: 'var(--surface)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', justifyContent: 'space-between', fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: 6 }}>
        <span>{who.cve}</span>
        <span style={{ color: 'var(--ink-2)', fontWeight: 600 }}>{who.cwe}</span>
      </div>
      <p style={{ margin: 0, lineHeight: 1.75, fontSize: 'var(--text-sm)', overflowWrap: 'anywhere' }}>
        {toks.map((t, i) => (
          <span key={i}>
            <span
              style={{
                background: on[i] ? 'color-mix(in srgb, var(--viz-2) 26%, transparent)' : 'transparent',
                borderBottom: on[i] ? '2px solid var(--viz-2)' : '2px solid transparent',
                borderRadius: 3,
                padding: '0 1px',
              }}
            >
              {t}
            </span>{' '}
          </span>
        ))}
      </p>
    </div>
  );

  return (
    <Widget
      hint={en ? "Choose a pair, change $n$, and try toggling normalization. Check which filters flag each case." : "Elige una pareja, cambia $n$ y quita la normalización. ¿Qué filtro ve cada caso?"}
      onReset={() => {
        setKey('corta');
        setN(13);
        setNormalize(true);
      }}
      controls={
        <>
          <Select label={en ? "Pair from the catalogue" : "Pareja real del catálogo"} value={key} onChange={setKey} options={PAIRS.map((p) => ({ value: p.key, label: en ? labels[p.key][0] : p.title }))} />
          <Slider label={en ? "n-gram length $n$" : "Longitud del n-grama $n$"} value={n} min={2} max={20} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Toggle label={en ? "Normalize (lowercase and words only)" : "Normalizar (minúsculas y solo palabras)"} checked={normalize} onChange={setNormalize} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Words" : "Palabras"} value={(en ? `${m.ta.length} and ${m.tb.length}` : `${m.ta.length} y ${m.tb.length}`)} />
          <Readout label={en ? "Longest match" : "Coincidencia más larga"} value={(en ? `${m.longest} words` : `${m.longest} palabras`)} />
          <Readout label={(en ? `Shared ${n}-grams` : `${n}-gramas compartidos`)} value={String(m.shared)} color="var(--viz-2)" />
          <Readout label={en ? "5-shingle Jaccard" : "Jaccard de 5-shingles"} value={num(m.jac, 2)} />
          <Readout label={en ? "Exact match" : "Coincidencia exacta"} value={flag(m.exact)} emphasis={m.exact} />
          <Readout label={(en ? `${n}-gram filter` : `Filtro de ${n}-gramas`)} value={flag(m.shared > 0)} emphasis={m.shared > 0} />
          <Readout label="Jaccard ≥ 0.5" value={flag(m.jac >= 0.5)} emphasis={m.jac >= 0.5} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '0.6rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: 4 }}>{en ? "Training candidate" : "Candidato de entrenamiento"}</div>
          <Side who={pair.a} toks={m.ta} on={m.onA} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: 4 }}>{en ? "Evaluation report" : "Aviso de evaluación"}</div>
          <Side who={pair.b} toks={m.tb} on={m.onB} />
        </div>
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        <Callout tone={pair.key === 'formula' ? 'warn' : pair.key === 'hermana' ? 'info' : 'good'}>{en ? labels[pair.key][1] : pair.verdict}</Callout>
        {m.short && (
          <p style={{ margin: '0.4rem 0 0', fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
            {en ? <>One text has fewer than {n} words. This filter needs at least one {n}-gram from each text to detect a match.</> : <>Un texto tiene menos de {n} palabras: no contiene ningún {n}-grama y este filtro no puede verlo, sea cual sea la otra cadena.</>}
          </p>
        )}
      </div>
    </Widget>
  );
}
