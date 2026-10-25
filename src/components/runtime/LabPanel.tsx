import { useEffect, useState } from 'react';
import { Cpu, Plug, Unplug, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { readLabConfig, useRuntime, writeLabConfig } from '@/lib/runtime/store';
import { probeLab } from '@/lib/runtime/jupyter-session';
import styles from './lab.module.css';

/** Estado y conexión del laboratorio local (Jupyter en 127.0.0.1 con el entorno .venv y la GPU). */
export default function LabPanel() {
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
          <strong>{connected ? 'Laboratorio local conectado' : lab.config ? 'Laboratorio configurado pero sin respuesta' : 'Laboratorio local no conectado'}</strong>
          <span>
            {connected
              ? `Servidor ${lab.config?.url}. Las celdas marcadas como «GPU local» se ejecutan en tu máquina.`
              : 'Las celdas «GPU local» (PyTorch, CUDA, gymnasium...) necesitan el laboratorio en marcha.'}
          </span>
        </div>
        {lab.config && (
          <button className="btn btn-ghost" type="button" onClick={disconnect}>
            <Unplug size={15} aria-hidden="true" /> Olvidar conexión
          </button>
        )}
      </div>

      <ol className={styles.steps}>
        <li>
          En una terminal, en la carpeta del proyecto: <code>npm run lab</code>
        </li>
        <li>Abre el enlace de conexión que imprime (solo la primera vez en cada navegador). Queda guardado en este navegador.</li>
        <li>El indicador «GPU local» de la cabecera se pone en verde. Listo.</li>
      </ol>

      <details className={styles.manual}>
        <summary>Conectar a mano</summary>
        <div className={styles.form}>
          <label>
            URL del servidor
            <input value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
          <label>
            Token (en .lab/token)
            <input value={token} onChange={(e) => setToken(e.target.value)} type="password" autoComplete="off" />
          </label>
          <button className="btn btn-primary" type="button" onClick={connect} disabled={checking || !token}>
            {checking ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Plug size={15} aria-hidden="true" />} Conectar
          </button>
          {result !== null && (
            <span className={styles.result} data-ok={result || undefined}>
              {result ? <CheckCircle2 size={15} aria-hidden="true" /> : <XCircle size={15} aria-hidden="true" />}
              {result ? 'Conectado' : 'No responde: ¿está en marcha npm run lab? ¿El token es correcto?'}
            </span>
          )}
        </div>
      </details>
    </div>
  );
}
