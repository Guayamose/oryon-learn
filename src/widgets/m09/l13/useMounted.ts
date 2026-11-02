import { useEffect, useState } from 'react';

/**
 * true solo después de montar en el navegador. Los datos que dependen del ruido de redondeo (el último bit de
 * Math.exp, Math.sin...) cambian entre el V8 del servidor y el del navegador, y harían fallar la hidratación:
 * esos datos se calculan solo en el cliente.
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}
