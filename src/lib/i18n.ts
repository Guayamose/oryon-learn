export type Locale = 'es' | 'en';

const englishPrefix = /^\/en(?=\/|[?#]|$)/;

export function localeFromPath(pathname: string): Locale {
  return englishPrefix.test(pathname) ? 'en' : 'es';
}

/** Keep the same page, query, and fragment when switching between languages. */
export function localizedPath(path: string, locale: Locale): string {
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  const unprefixed = path.replace(englishPrefix, '');
  const rooted = unprefixed.startsWith('/') ? unprefixed : `/${unprefixed}`;
  return locale === 'en' ? `/en${rooted}` : rooted;
}
