import { useId, useState, type ReactNode, type CSSProperties } from 'react';
import { RotateCcw, Maximize2, Minimize2 } from 'lucide-react';
import { RichText, Tex } from '@/components/math/Tex';
import type { Locale } from '@/lib/i18n';
import { useWidgetLocale, WidgetLocaleContext } from './locale';
import styles from './kit.module.css';

/* ------------------------------------------------------------------ */
/* Marco del interactivo                                               */
/* ------------------------------------------------------------------ */

export interface WidgetProps {
  children: ReactNode;
  /** controles (sliders, botones...) que aparecen en el panel lateral o inferior */
  controls?: ReactNode;
  /** lecturas en vivo (Readout) bajo los controles */
  readouts?: ReactNode;
  /** texto de ayuda breve: qué hacer ("Arrastra los vectores...") */
  hint?: string;
  /** callback del botón Restablecer */
  onReset?: () => void;
  /** disposición de los controles: a la derecha del lienzo o debajo */
  layout?: 'side' | 'bottom';
  /** permite ampliar a pantalla completa */
  expandable?: boolean;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
  locale?: Locale;
}

/** Contenedor estándar de todos los interactivos: lienzo + controles + lecturas + ayuda. */
export function Widget({ children, controls, readouts, hint, onReset, layout = 'side', expandable = false, className, style, ariaLabel, locale: localeOverride }: WidgetProps) {
  const [expanded, setExpanded] = useState(false);
  const locale = useWidgetLocale(localeOverride);
  const hasPanel = !!(controls || readouts);
  const content = (
    <div
      className={`${styles.widget} ${className ?? ''}`}
      data-layout={hasPanel ? layout : 'none'}
      data-expanded={expanded || undefined}
      style={style}
      role="group"
      aria-label={ariaLabel}
    >
      <div className={styles.stage}>{children}</div>
      {hasPanel && (
        <div className={styles.panel}>
          {controls && <div className={styles.controls}>{controls}</div>}
          {readouts && <div className={styles.readouts}>{readouts}</div>}
        </div>
      )}
      {(hint || onReset || expandable) && (
        <div className={styles.footer}>
          {hint && <RichText text={hint} className={styles.hint} />}
          <span className={styles.spacer} />
          {onReset && (
            <button type="button" className={styles.ghostBtn} onClick={onReset}>
              <RotateCcw size={13} aria-hidden="true" /> {locale === 'en' ? 'Reset' : 'Restablecer'}
            </button>
          )}
          {expandable && (
            <button type="button" className={styles.ghostBtn} onClick={() => setExpanded((e) => !e)} aria-pressed={expanded}>
              {expanded ? <Minimize2 size={13} aria-hidden="true" /> : <Maximize2 size={13} aria-hidden="true" />}
              {locale === 'en' ? (expanded ? 'Reduce' : 'Expand') : (expanded ? 'Reducir' : 'Ampliar')}
            </button>
          )}
        </div>
      )}
    </div>
  );
  return <WidgetLocaleContext.Provider value={locale}>{content}</WidgetLocaleContext.Provider>;
}

/* ------------------------------------------------------------------ */
/* Controles                                                           */
/* ------------------------------------------------------------------ */

export interface SliderProps {
  /** etiqueta (admite $...$) */
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  /** cómo mostrar el valor; por defecto 2 decimales */
  format?: (v: number) => string;
  /** color de identidad del parámetro (por ejemplo, el del vector que controla) */
  color?: string;
  disabled?: boolean;
}

export function Slider({ label, value, min, max, step = 0.01, onChange, format, color, disabled }: SliderProps) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={styles.slider} data-disabled={disabled || undefined} style={{ '--track': color ?? 'var(--accent)', '--pct': `${pct}%` } as CSSProperties}>
      <div className={styles.sliderHead}>
        <label htmlFor={id}>
          <RichText text={label} />
        </label>
        <output htmlFor={id} className={styles.value}>
          {format ? format(value) : value.toFixed(step >= 1 ? 0 : step >= 0.1 ? 1 : 2)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  color,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  color?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <label className={styles.toggle} htmlFor={id} data-disabled={disabled || undefined} style={{ '--track': color ?? 'var(--accent)' } as CSSProperties}>
      <input id={id} type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className={styles.switch} aria-hidden="true" />
      <RichText text={label} />
    </label>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className={styles.segmentedWrap}>
      {label && <span className={styles.controlLabel}><RichText text={label} /></span>}
      <div className={styles.segmented} role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value} data-active={o.value === value || undefined} onClick={() => onChange(o.value)}>
            <RichText text={o.label} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function Button({ children, onClick, variant = 'default', disabled, title }: { children: ReactNode; onClick: () => void; variant?: 'default' | 'primary'; disabled?: boolean; title?: string }) {
  return (
    <button type="button" className={styles.btn} data-variant={variant} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div className={styles.selectWrap}>
      <label htmlFor={id} className={styles.controlLabel}>
        <RichText text={label} />
      </label>
      <select id={id} className={styles.select} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Agrupa controles con un título opcional. */
export function ControlGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className={styles.group}>
      {title && <div className={styles.groupTitle}><RichText text={title} /></div>}
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Lecturas y leyenda                                                  */
/* ------------------------------------------------------------------ */

/** Lectura en vivo: etiqueta + valor. Si tex=true, el valor se compone con KaTeX. */
export function Readout({ label, value, tex = false, color, emphasis = false }: { label: string; value: string; tex?: boolean; color?: string; emphasis?: boolean }) {
  return (
    <div className={styles.readout} data-emphasis={emphasis || undefined}>
      <span className={styles.readoutLabel}>
        {color && <span className={styles.swatch} style={{ background: color }} aria-hidden="true" />}
        <RichText text={label} />
      </span>
      <span className={styles.readoutValue}>{tex ? <Tex>{value}</Tex> : value}</span>
    </div>
  );
}

/** Fórmula grande que se actualiza en vivo (por ejemplo, la matriz actual). */
export function LiveTex({ tex, caption }: { tex: string; caption?: string }) {
  return (
    <div className={styles.liveTex}>
      <Tex display>{tex}</Tex>
      {caption && <RichText text={caption} className={styles.liveCaption} />}
    </div>
  );
}

export interface LegendItem {
  label: string;
  color: string;
  /** forma de la marca */
  kind?: 'line' | 'dot' | 'area' | 'arrow' | 'dash';
}

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className={styles.legend}>
      {items.map((it) => (
        <li key={it.label}>
          <span className={styles.legendMark} data-kind={it.kind ?? 'line'} style={{ '--c': it.color } as CSSProperties} aria-hidden="true" />
          <RichText text={it.label} />
        </li>
      ))}
    </ul>
  );
}

/** Mensaje de estado del interactivo (por ejemplo "¡La matriz es singular!"). */
export function Callout({ tone = 'info', children }: { tone?: 'info' | 'good' | 'warn'; children: ReactNode }) {
  return (
    <div className={styles.wcallout} data-tone={tone} role="status">
      {children}
    </div>
  );
}
