export interface SearchItem {
  kind: 'module' | 'lesson' | 'concept';
  title: string;
  subtitle: string;
  url: string;
  /** texto adicional en el que se busca (nombre en inglés, resumen) */
  extra: string;
  block: string;
}
