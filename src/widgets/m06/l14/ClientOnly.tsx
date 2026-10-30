import { useEffect, useState, type ReactNode } from 'react';

/*
  Renderiza los hijos solo en el cliente. Los interactivos que ejecutan una optimización completa al montarse
  (L-BFGS, BFGS, Newton-CG) acumulan miles de operaciones en coma flotante, y Math.pow, Math.exp o Math.log pueden
  diferir en el último bit entre Node (servidor) y el navegador: el resultado final de la búsqueda lineal cambia y
  la hidratación falla. Con el cálculo solo en el cliente, el HTML del servidor es un marco estable.
*/
export default function ClientOnly({ children, minHeight = 460 }: { children: ReactNode; minHeight?: number }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (ready) return <>{children}</>;
  return (
    <div
      aria-busy="true"
      style={{ minHeight, display: 'grid', placeItems: 'center', color: 'var(--ink-3)', fontSize: '0.9rem', border: '1px dashed var(--line)', borderRadius: 8 }}
    >
      Cargando el interactivo…
    </div>
  );
}
