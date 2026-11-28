import { useEffect, useState } from 'react';
import { Cpu, Plug, Unplug, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { readLabConfig, useRuntime, writeLabConfig } from '@/lib/runtime/store';
import { probeLab } from '@/lib/runtime/jupyter-session';
import type { Locale } from '@/lib/i18n';
import styles from './lab.module.css';

/** Estado y conexión del laboratorio local (Jupyter en 127.0.0.1 con el entorno .venv y la GPU). */
export default function LabPanel({ locale = 'es' }: { locale?: Locale }) {
  const lab = useRuntime((s) => s.lab);
  const setLab = useRuntime((s) => s.setLab);
  const [url, setUrl] = useState('http://127.0.0.1:8888');
  const [token, setToken] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<null | boolean>(null);

  useEffect(() => {
    const cfg = readLabConfig();
    if (cfg) setUrl(cfg.url);
  }, [lab.config]);

  const connect = async () => {
    setChecking(true);
    const cfg = { url: url.replace(/\/$/, ''), token: token.trim() };
    const ok = await probeLab(cfg, 4000);
    setResult(ok);
    setChecking(false);
    if (ok) {
      writeLabConfig(cfg);
      setLab({ config: cfg, state: 'connected' });
      setToken('');
    }
  };

  const disconnect = () => {
    writeLabConfig(null);
    setLab({ config: null, state: 'disconnected' });
    setResult(null);
  };

  const connected = lab.state === 'connected';
  return (
    <div className={styles.panel}>
      <div className={styles.status} data-on={connected || undefined}>
        <Cpu size={22} aria-hidden="true" />
        <div>
          <strong>{locale === 'en'
            ? (connected ? 'Local lab connected' : lab.config ? 'Lab configured but not responding' : 'Local lab not connected')
            : (connected ? 'Laboratorio local conectado' : lab.config ? 'Laboratorio configurado pero sin respuesta' : 'Laboratorio local no conectado')}</strong>
          <span>
            {locale === 'en'
              ? (connected
                ? `Server ${lab.config?.url}. Cells marked “Local GPU” run on your computer.`
                : '“Local GPU” cells (PyTorch, CUDA, gymnasium...) require the lab to be running.')
              : (connected
                ? `Servidor ${lab.config?.url}. Las celdas marcadas como «GPU local» se ejecutan en tu máquina.`
                : 'Las celdas «GPU local» (PyTorch, CUDA, gymnasium...) necesitan el laboratorio en marcha.')}
          </span>
        </div>
        {lab.config && (
          <button className="btn btn-ghost" type="button" onClick={disconnect}>
            <Unplug size={15} aria-hidden="true" /> {locale === 'en' ? 'Forget connection' : 'Olvidar conexión'}
          </button>
        )}
      </div>

      <ol className={styles.steps}>
        <li>
          {locale === 'en' ? 'In a terminal, in the project folder: ' : 'En una terminal, en la carpeta del proyecto: '}<code>npm run lab</code>
        </li>
        <li>{locale === 'en' ? 'Open the connection link it prints (only the first time in each browser). It is saved in this browser.' : 'Abre el enlace de conexión que imprime (solo la primera vez en cada navegador). Queda guardado en este navegador.'}</li>
        <li>{locale === 'en' ? 'The “Local GPU” indicator in the header turns green.' : 'El indicador «GPU local» de la cabecera se pone en verde. Listo.'}</li>
      </ol>

      <details className={styles.manual}>
        <summary>{locale === 'en' ? 'Connect manually' : 'Conectar a mano'}</summary>
        <div className={styles.form}>
          <label>
            {locale === 'en' ? 'Server URL' : 'URL del servidor'}
            <input value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
          <label>
            {locale === 'en' ? 'Token (in .lab/token)' : 'Token (en .lab/token)'}
            <input value={token} onChange={(e) => setToken(e.target.value)} type="password" autoComplete="off" />
          </label>
          <button className="btn btn-primary" type="button" onClick={connect} disabled={checking || !token}>
            {checking ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Plug size={15} aria-hidden="true" />} {locale === 'en' ? 'Connect' : 'Conectar'}
          </button>
          {result !== null && (
            <span className={styles.result} data-ok={result || undefined}>
              {result ? <CheckCircle2 size={15} aria-hidden="true" /> : <XCircle size={15} aria-hidden="true" />}
              {locale === 'en'
                ? (result ? 'Connected' : 'Not responding. Is npm run lab running? Is the token correct?')
                : (result ? 'Conectado' : 'No responde: ¿está en marcha npm run lab? ¿El token es correcto?')}
            </span>
          )}
        </div>
      </details>
    </div>
  );
}
