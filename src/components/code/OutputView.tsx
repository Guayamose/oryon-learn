import { memo } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { RunEvent } from '@/lib/runtime/types';
import styles from './OutputView.module.css';

/** Junta los fragmentos consecutivos de stdout/stderr para mostrarlos como un único bloque. */
export function mergeEvents(events: RunEvent[]): RunEvent[] {
  const out: RunEvent[] = [];
  for (const e of events) {
    const last = out[out.length - 1];
    if (e.type === 'stream' && last?.type === 'stream' && last.name === e.name) {
      out[out.length - 1] = { ...last, text: last.text + e.text };
    } else out.push(e);
  }
  return out;
}

/** Aplica los retornos de carro (\r) como una terminal: barras de progreso tipo tqdm. */
function applyCarriageReturns(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const parts = line.split('\r');
      return parts[parts.length - 1] || parts[parts.length - 2] || '';
    })
    .join('\n');
}

export const OutputView = memo(function OutputView({ events }: { events: RunEvent[] }) {
  if (!events.length) return null;
  return (
    <div className={styles.output} aria-live="polite">
      {mergeEvents(events).map((e, i) => {
        switch (e.type) {
          case 'stream':
            return (
              <pre key={i} className={e.name === 'stderr' ? styles.stderr : styles.stdout}>
                {applyCarriageReturns(e.text).replace(/\n$/, '')}
              </pre>
            );
          case 'text':
            return (
              <pre key={i} className={styles.result}>
                {e.text}
              </pre>
            );
          case 'image':
            return (
              <img
                key={i}
                className={styles.image}
                alt="Figura generada por la celda"
                src={e.mime === 'image/png' ? `data:image/png;base64,${e.data}` : `data:image/svg+xml;utf8,${encodeURIComponent(e.data)}`}
              />
            );
          case 'html':
            return <div key={i} className={styles.html} dangerouslySetInnerHTML={{ __html: e.html }} />;
          case 'error':
            return (
              <div key={i} className={styles.error} role="alert">
                <div className={styles.errorHead}>
                  <AlertTriangle size={15} strokeWidth={2} aria-hidden="true" />
                  <strong>{e.ename}</strong>
                  <span>{e.evalue}</span>
                </div>
                {e.traceback && <pre className={styles.traceback}>{e.traceback}</pre>}
              </div>
            );
        }
      })}
    </div>
  );
});
