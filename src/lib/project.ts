/** Datos públicos del proyecto: repositorio y canal de erratas. */
export const REPOSITORY = 'https://github.com/Guayamose/oryon-learn';

/**
 * Enlace al formulario de erratas de GitHub (.github/ISSUE_TEMPLATE/errata.yml) con la lección ya rellenada.
 * Los parámetros `title` y `lesson` prerrellenan el título y el campo con id `lesson` del formulario.
 */
export function erratumUrl(lessonId: string, path: string): string {
  const params = new URLSearchParams({
    template: 'errata.yml',
    title: `[Errata] ${lessonId}: `,
    lesson: `${lessonId} · ${path}`,
  });
  return `${REPOSITORY}/issues/new?${params.toString()}`;
}
