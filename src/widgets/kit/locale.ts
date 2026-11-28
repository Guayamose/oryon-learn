import { createContext, useContext, useEffect, useState } from 'react';
import type { Locale } from '@/lib/i18n';

export const WidgetLocaleContext = createContext<Locale | undefined>(undefined);

/** Resolve the language from the lesson, enclosing widget, or hydrated document. */
export function useWidgetLocale(override?: Locale): Locale {
  const inherited = useContext(WidgetLocaleContext);
  const [locale, setLocale] = useState<Locale>('es');
  useEffect(() => {
    if (override || inherited) return;
    setLocale(document.documentElement.lang.toLowerCase().startsWith('en') ? 'en' : 'es');
  }, [override, inherited]);
  return override ?? inherited ?? locale;
}
