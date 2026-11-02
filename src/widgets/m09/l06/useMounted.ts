import { useEffect, useState } from 'react';

/**
 * true solo en el cliente, tras el primer render. Los interactivos de esta lección muestran cifras al nivel del
 * redondeo (errores de 1e-16, cifras correctas), que pueden diferir en el último bit entre el servidor y el
 * navegador (Math.hypot no está correctamente redondeado). Esas lecturas se pintan solo tras montar para que la
 * hidratación coincida.
 */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}
