import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cpu } from 'lucide-react';
import { readLabConfig, useRuntime, writeLabConfig } from '@/lib/runtime/store';
import { probeLab } from '@/lib/runtime/jupyter-session';
import { localizedPath, type Locale } from '@/lib/i18n';
import styles from './LabConnector.module.css';

/**
 * Detecta y gestiona la conexión con el laboratorio local (npm run lab).
 * Lee el enlace de conexión (#lab=...&token=...), lo guarda y comprueba periódicamente que el servidor responde.
 * Muestra un indicador en la cabecera.
 */
export default function LabConnector({ locale = 'es' }: { locale?: Locale }) {
  const lab = useRuntime((s) => s.lab);
  const setLab = useRuntime((s) => s.setLab);
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setSlot(document.getElementById('lab-status-slot'));
    const hash = new URLSearchParams(location.hash.slice(1));
    const url = hash.get('lab');
    const token = hash.get('token');
    if (url && token) {
      writeLabConfig({ url, token });
      history.replaceState(null, '', location.pathname + location.search);
    }
    const cfg = readLabConfig();
    setLab({ config: cfg, state: cfg ? 'connecting' : 'disconnected' });
    if (!cfg) return;

    let alive = true;
    const check = async () => {
      const ok = await probeLab(cfg);
      if (alive) setLab({ state: ok ? 'connected' : 'disconnected' });
    };
    check();
    const id = window.setInterval(check, 20000);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [setLab]);

  // Astro reconoce el fragmento como React y evita probar este componente con MDX durante SSR.
  if (!slot || !lab.config) return <></>;
  const connected = lab.state === 'connected';
  const label = locale === 'en'
    ? (connected ? (lab.kernel === 'busy' ? 'GPU busy' : 'Local GPU') : 'Lab disconnected')
    : (connected ? (lab.kernel === 'busy' ? 'GPU ocupada' : 'GPU local') : 'Lab desconectado');
  return createPortal(
    <a
      href={localizedPath('/laboratorio/', locale)}
      className={styles.pill}
      data-state={connected ? (lab.kernel === 'busy' ? 'busy' : 'on') : 'off'}
      title={locale === 'en'
        ? (connected ? 'Local lab connected (PyTorch + CUDA)' : 'The local lab is not responding. Start it with npm run lab')
        : (connected ? 'Laboratorio local conectado (PyTorch + CUDA)' : 'El laboratorio local no responde. Arráncalo con npm run lab')}
    >
      <Cpu size={14} strokeWidth={2} aria-hidden="true" />
      <span className={styles.dot} aria-hidden="true" />
      <span className={styles.text}>{label}</span>
    </a>,
    slot,
  );
}

export function disconnectLab() {
  writeLabConfig(null);
  useRuntime.getState().setLab({ config: null, state: 'disconnected' });
}
