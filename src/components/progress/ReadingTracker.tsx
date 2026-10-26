import { useEffect, useRef } from 'react';
import { useProgress } from '@/lib/progress/store';

/** Registra la visita, mide cuánto se ha leído y dibuja la barra de lectura bajo la cabecera. */
export default function ReadingTracker({ lessonId, url, title }: { lessonId: string; url: string; title: string }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    useProgress.getState().visit(lessonId, url, title);
    const article = document.querySelector<HTMLElement>('[data-lesson-body]');
    if (!article) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = article.getBoundingClientRect();
      const total = rect.height - window.innerHeight * 0.6;
      const frac = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 1;
      if (bar.current) bar.current.style.transform = `scaleX(${frac})`;
      useProgress.getState().setRead(lessonId, frac);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [lessonId, url, title]);
  return (
    <div
      aria-hidden="true"
      className="reading-progress"
      style={{ position: 'fixed', top: 'var(--header-h)', left: 0, right: 0, height: '2px', zIndex: 49, pointerEvents: 'none' }}
    >
      <div
        ref={bar}
        style={{
          height: '100%',
          background: 'var(--page-accent, var(--accent))',
          transform: 'scaleX(0)',
          transformOrigin: '0 50%',
          transition: 'transform 80ms linear',
        }}
      />
    </div>
  );
}
