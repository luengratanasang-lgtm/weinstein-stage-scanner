// Building blocks of the Stage Scanner design system (Claude Design).
// Styles live in app/globals.css as ss-* classes that read only tokens.

import type { ReactNode } from "react";
import { fmtSigned, isNum } from "@/lib/data";

const ICONS = {
  search: "M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM16 16l4.5 4.5",
  check: "M5 12.5l4.5 4.5L19 7.5",
  x: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  "chevron-left": "M15 6l-6 6 6 6",
  "chevron-right": "M9 6l6 6-6 6",
  "sort-asc": "M8 14l4-4 4 4",
  "sort-desc": "M8 10l4 4 4-4",
  star: "M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5M12 8h.01",
  plus: "M12 5v14M5 12h14",
  link: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  trash: "M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  calc: "M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
} as const;
export type IconName = keyof typeof ICONS;

/** Line icon on a 24 grid, 1.75px stroke, currentColor. */
export function Icon({ name, size = 16, title }: { name: IconName; size?: number; title?: string }) {
  return (
    <svg
      className="ss-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title ? <title>{title}</title> : null}
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Page header (eyebrow, title, subtitle, actions) above the page's panels. */
export function PageHead({
  eyebrow,
  title,
  meta,
  subtitle,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="ss-page__head">
      <div className="ss-page__heading">
        {eyebrow ? <div className="ss-page__eyebrow">{eyebrow}</div> : null}
        <div className="ss-page__titlerow">
          <h1 className="ss-page__title">{title}</h1>
          {meta}
        </div>
        {subtitle ? <p className="ss-page__sub">{subtitle}</p> : null}
      </div>
      {actions ? <div className="ss-page__actions">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  actions,
  footer,
  flush,
  chart,
  className,
  children,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  /** No body padding: for tables and tabs that run edge to edge. */
  flush?: boolean;
  /** Small padding: for charts. */
  chart?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const body = flush ? "ss-panel__body--flush" : chart ? "ss-panel__body--chart" : "ss-panel__body";
  return (
    <section className={`ss-panel${className ? ` ${className}` : ""}`}>
      {title || actions ? (
        <div className="ss-panel__head">
          <div className="ss-panel__heading">
            {title ? <h2 className="ss-panel__title">{title}</h2> : null}
            {subtitle ? <p className="ss-panel__sub">{subtitle}</p> : null}
          </div>
          {actions ? <div className="ss-panel__actions">{actions}</div> : null}
        </div>
      ) : null}
      <div className={title || actions ? body : flush ? "" : body}>{children}</div>
      {footer ? <div className="ss-panel__foot">{footer}</div> : null}
    </section>
  );
}

/** A signed change with ▲/▼, never colour alone. */
export function Change({
  value,
  digits = 2,
  percent = true,
  suffix = "",
}: {
  value: number | null | undefined;
  digits?: number;
  percent?: boolean;
  suffix?: string;
}) {
  if (!isNum(value)) return <span className="ss-change ss-change--flat">–</span>;
  const dir = value === 0 ? "flat" : value > 0 ? "up" : "down";
  return (
    <span className={`ss-change ss-change--${dir}`}>
      {dir === "flat" ? null : (
        <span className="ss-change__glyph" aria-hidden>
          {dir === "up" ? "▲" : "▼"}
        </span>
      )}
      <span>
        {fmtSigned(value, digits)}
        {percent ? "%" : ""}
        {suffix}
      </span>
    </span>
  );
}

export function StatTile({
  label,
  value,
  sub,
  stage,
  selected,
  onClick,
  textValue,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  stage?: 1 | 2 | 3 | 4;
  selected?: boolean;
  onClick?: () => void;
  /** The value is words, not a figure. */
  textValue?: boolean;
}) {
  const inner = (
    <>
      <div className="ss-stat__label">
        {stage ? <span className={`ss-dot ss-dot--${stage}`} aria-hidden /> : null}
        <span>{label}</span>
      </div>
      <div className={`ss-stat__value${textValue ? " ss-stat__value--text" : ""}`}>{value}</div>
      {sub ? <div className="ss-stat__sub">{sub}</div> : null}
    </>
  );
  if (onClick)
    return (
      <button
        type="button"
        className={`ss-stat ss-stat--button${selected ? " is-selected" : ""}`}
        aria-pressed={!!selected}
        onClick={onClick}
      >
        {inner}
      </button>
    );
  return <div className="ss-stat">{inner}</div>;
}

export function FilterChip({
  selected,
  count,
  stage,
  onClick,
  children,
}: {
  selected: boolean;
  count?: number;
  stage?: 1 | 2 | 3 | 4;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="ss-chip" aria-pressed={selected} onClick={onClick}>
      {stage ? <span className={`ss-dot ss-dot--${stage}`} aria-hidden /> : null}
      {children}
      {count !== undefined ? <span className="ss-chip__count">{count.toLocaleString()}</span> : null}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="ss-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          title={o.title}
          className="ss-seg__opt"
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface Rule {
  id: string;
  label: ReactNode;
  detail?: ReactNode;
  value?: ReactNode;
  /** null = neither (not enough data, or a flat reading). */
  pass: boolean | null;
  /** Verdict shown when pass is null. */
  neutral?: string;
}

/** Fixed rules with pass/fail, the value compared, and an x/y score. */
export function RuleChecklist({ rules, caption = "เงื่อนไขผ่าน" }: { rules: Rule[]; caption?: string }) {
  const judged = rules.filter((r) => r.pass !== null);
  const passed = judged.filter((r) => r.pass).length;
  return (
    <div className="ss-rules">
      <div className="ss-rules__summary">
        <span className="ss-rules__score">
          {passed}/{judged.length}
        </span>
        <span className="ss-rules__caption">{caption}</span>
        <span className="ss-rules__meter" aria-hidden>
          {rules.map((r) => (
            <i key={r.id} className={`ss-rules__seg${r.pass === true ? " is-pass" : r.pass === false ? " is-fail" : ""}`} />
          ))}
        </span>
      </div>
      <ol className="ss-rules__list">
        {rules.map((r) => (
          <li key={r.id} className={`ss-rule${r.pass === true ? " is-pass" : r.pass === false ? " is-fail" : ""}`}>
            <span className="ss-rule__mark" aria-hidden>
              {r.pass === null ? "–" : <Icon name={r.pass ? "check" : "x"} size={14} />}
            </span>
            <div>
              <div className="ss-rule__label">{r.label}</div>
              {r.detail ? <div className="ss-rule__detail">{r.detail}</div> : null}
            </div>
            <div className="ss-rule__value">
              {r.value !== undefined ? <span className="ss-rule__figure">{r.value}</span> : null}
              <span className="ss-rule__verdict">{r.pass === null ? (r.neutral ?? "ข้อมูลไม่พอ") : r.pass ? "ผ่าน" : "ไม่ผ่าน"}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
