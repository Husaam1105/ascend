import * as RD from '@radix-ui/react-dialog';
import { AlertTriangle, Check, ChevronDown, Info, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { dismissToast, useStore, type Toast } from '../../store/store';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

const BTN = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover border border-transparent',
  secondary: 'bg-raised text-ink border border-transparent hover:bg-line',
  ghost: 'text-ink hover:bg-raised border border-transparent',
  text: 'text-accent underline decoration-control underline-offset-4 hover:decoration-accent border border-transparent px-1!',
  danger: 'bg-surface text-danger border border-danger hover:bg-danger-soft',
};
export const buttonClass = (variant: keyof typeof BTN = 'secondary', size: 'md' | 'sm' = 'md') =>
  cx('inline-flex items-center justify-center gap-2 rounded-full font-semibold text-[0.9375rem] transition-colors duration-150 disabled:opacity-55 disabled:cursor-not-allowed text-center', size === 'md' ? 'min-h-11 px-5' : 'min-h-11 sm:min-h-9 px-4', BTN[variant]);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BTN; size?: 'md' | 'sm' };
export const Button = ({ variant = 'secondary', size = 'md', className, type = 'button', ...p }: ButtonProps) => <button type={type} className={cx(buttonClass(variant, size), className)} {...p} />;
export const IconButton = ({ label, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) => (
  <button type="button" aria-label={label} title={label} className={cx('inline-flex size-11 sm:size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-raised hover:text-ink transition-colors disabled:opacity-40', className)} {...p}>{children}</button>
);

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (a: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode }) {
  const id = useId();
  const help = error ?? hint;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children({ id, 'aria-describedby': help ? `${id}-help` : undefined, 'aria-invalid': error ? true : undefined })}
      {help && <p id={`${id}-help`} role={error ? 'alert' : undefined} className={cx('text-xs', error ? 'text-danger' : 'text-muted')}>{help}</p>}
    </div>
  );
}
const control = 'w-full min-w-0 rounded-xl border border-control bg-surface px-3 text-base text-ink aria-invalid:border-danger';
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cx(control, 'h-11', className)} {...p} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} className={cx(control, 'py-2.5', className)} {...p} />;
export const Select = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <span className="relative block min-w-0">
    <select className={cx(control, 'h-11 appearance-none pr-9 text-ellipsis', className)} {...p}>{children}</select>
    <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-3.5 size-4 text-muted" />
  </span>
);
type FieldBase = { label: string; hint?: string; error?: string };
export const TextField = ({ label, hint, error, ...p }: FieldBase & InputHTMLAttributes<HTMLInputElement>) => <Field label={label} hint={hint} error={error}>{(a) => <Input {...a} {...p} />}</Field>;
export const AreaField = ({ label, hint, error, ...p }: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement>) => <Field label={label} hint={hint} error={error}>{(a) => <Textarea {...a} {...p} />}</Field>;
export const SelectField = ({ label, hint, error, ...p }: FieldBase & SelectHTMLAttributes<HTMLSelectElement>) => <Field label={label} hint={hint} error={error}>{(a) => <Select {...a} {...p} />}</Field>;

export function Checkbox({ checked, onChange, label, hideLabel, className }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hideLabel?: boolean; className?: string }) {
  return (
    <label className={cx('inline-flex min-h-11 cursor-pointer items-center gap-3', hideLabel && 'min-w-11 justify-center', className)}>
      <span className="relative inline-flex size-5 shrink-0">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer size-5 cursor-pointer appearance-none rounded-[5px] border-[1.5px] border-control bg-surface transition-colors checked:border-success checked:bg-success" />
        <Check aria-hidden strokeWidth={3} className="pointer-events-none absolute inset-0.5 size-4 text-surface opacity-0 peer-checked:opacity-100" />
      </span>
      <span className={hideLabel ? 'sr-only' : 'text-sm'}>{label}</span>
    </label>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'success' | 'warn' | 'danger' }) {
  const tones = { neutral: 'bg-raised text-muted', accent: 'bg-accent-soft text-accent', success: 'bg-success-soft text-success', warn: 'bg-warn-soft text-warn', danger: 'bg-danger-soft text-danger' };
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-sm px-2 py-0.5 text-xs font-medium', tones[tone])}>{children}</span>;
}
export function Progress({ value, label, className }: { value: number; label: string; className?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className={cx('h-2 overflow-hidden rounded-full bg-track', className)}><div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} /></div>;
}
export const Card = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx('rounded-3xl bg-surface shadow-card', className)}>{children}</div>;
export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={cx('min-w-0', className)} aria-label={title}><div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1"><h2 className="text-xl font-semibold">{title}</h2>{action}</div>{children}</section>;
}
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="rounded-3xl bg-surface shadow-card px-5 py-8 sm:px-8"><p className="font-semibold">{title}</p>{children && <div className="mt-1 max-w-prose text-sm text-muted">{children}</div>}{action && <div className="mt-4 flex flex-wrap gap-2">{action}</div>}</div>;
}
export function Banner({ tone = 'accent', title, children, action }: { tone?: 'accent' | 'warn' | 'danger' | 'success'; title: string; children?: ReactNode; action?: ReactNode }) {
  const tones = { accent: 'bg-raised', success: 'bg-success-soft', warn: 'bg-warn-soft', danger: 'bg-danger-soft' };
  const icon = { accent: 'text-accent', success: 'text-success', warn: 'text-warn', danger: 'text-danger' };
  const I = tone === 'warn' || tone === 'danger' ? AlertTriangle : Info;
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('flex flex-wrap gap-x-3 gap-y-2 rounded-lg px-4 py-3', children ? 'items-start' : 'items-center', tones[tone])}>
      <I aria-hidden className={cx('size-5 shrink-0', !!children && 'mt-0.5', icon[tone])} />
      <div className="min-w-0 flex-1 basis-52 text-sm"><p className="font-semibold">{title}</p>{children && <div className="text-ink">{children}</div>}</div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function Overlay({ open, onClose, title, description, children, footer, side }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; side?: boolean }) {
  // These dialogs open from state, not a trigger element, so focus has to be returned by hand.
  const opener = useRef<HTMLElement | null>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    useStore.setState((s) => ({ overlays: [...s.overlays, id] }));
    return () => useStore.setState((s) => ({ overlays: s.overlays.filter((x) => x !== id) }));
  }, [open, id]);
  return (
    <RD.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <RD.Portal>
        <RD.Overlay className="overlay-in fixed inset-0 z-40 bg-scrim" />
        <RD.Content aria-describedby={description ? undefined : ''} onOpenAutoFocus={() => { opener.current = document.activeElement as HTMLElement | null; }}
          onCloseAutoFocus={(e) => { e.preventDefault(); (opener.current?.isConnected ? opener.current : document.getElementById('main'))?.focus({ preventScroll: true }); }}
          onInteractOutside={(e) => { if ((e.target as Element).closest('[data-toasts]')) e.preventDefault(); }} className={cx('fixed z-50 flex flex-col bg-surface shadow-overlay',
          side ? 'drawer-in inset-y-0 right-0 w-full max-w-xl border-l border-line' : 'overlay-in inset-x-0 bottom-0 mx-auto max-h-[92dvh] w-full rounded-t-lg sm:bottom-auto sm:top-1/2 sm:max-h-[86dvh] sm:max-w-xl sm:-translate-y-1/2 sm:rounded-lg')}>
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
            <div className="min-w-0"><RD.Title className="text-lg font-semibold">{title}</RD.Title>{description && <RD.Description className="text-sm text-muted">{description}</RD.Description>}</div>
            <RD.Close asChild><IconButton label="Close"><X className="size-5" /></IconButton></RD.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
          <Toasts inDialog={id} />
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 sm:px-6">{footer}</div>}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}
export function Confirm({ open, onClose, onConfirm, title, children, confirmLabel, danger }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; children: ReactNode; confirmLabel: string; danger?: boolean }) {
  return <Overlay open={open} onClose={onClose} title={title} footer={<><Button onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</Button></>}><div className="space-y-3 text-sm">{children}</div></Overlay>;
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label: string }) {
  const move = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + items.length) % items.length;
    onChange(items[n].id);
    (e.currentTarget.parentElement?.children[n] as HTMLElement | undefined)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-x-1 border-b border-line">
      {items.map((t, i) => <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-controls={`panel-${t.id}`} aria-selected={value === t.id} tabIndex={value === t.id ? 0 : -1} onKeyDown={(e) => move(e, i)} onClick={() => onChange(t.id)} className={cx('-mb-px min-h-11 border-b-2 px-3 text-sm font-medium transition-colors', value === t.id ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink')}>{t.label}</button>)}
    </div>
  );
}
export const TabPanel = ({ id, children }: { id: string; children: ReactNode }) => <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} className="pt-6">{children}</div>;
export function Chips<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label: string }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{items.map((c) => <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onChange(c.id)} className={cx('min-h-11 rounded-full border px-3.5 text-sm transition-colors sm:min-h-9', value === c.id ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-line bg-surface text-muted hover:border-control hover:text-ink')}>{c.label}</button>)}</div>;
}
export function PageHeader({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <header className="mb-7 flex flex-wrap items-end justify-between gap-4"><div className="min-w-0"><h1 className="text-2xl font-semibold">{title}</h1>{children && <p className="mt-1.5 max-w-prose text-muted">{children}</p>}</div>{action && <div className="flex flex-wrap gap-2">{action}</div>}</header>;
}
function ToastItem({ t }: { t: Toast }) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => dismissToast(t.id), t.undo || t.tone === 'error' ? 9000 : 5000);
    return () => clearTimeout(timer);
  }, [held, t]);
  return (
    <div onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} className="overlay-in pointer-events-auto flex min-h-11 max-w-md items-center gap-2 rounded-md bg-ink py-1 pl-4 pr-1 text-sm text-canvas shadow-overlay max-lg:not-last:hidden">
      {t.tone === 'error' && <AlertTriangle aria-hidden className="size-4 shrink-0" />}
      <span className="py-1.5">{t.message}</span>
      {t.undo && <button type="button" className="min-h-11 rounded-sm px-3 font-semibold underline underline-offset-4 outline-canvas! sm:min-h-9" onClick={() => { dismissToast(t.id); t.undo?.(); }}>Undo</button>}
      <button type="button" aria-label="Dismiss" className="inline-flex size-11 shrink-0 items-center justify-center rounded-sm outline-canvas! sm:size-9" onClick={() => dismissToast(t.id)}><X className="size-4" /></button>
    </div>
  );
}
/** Messages. While a dialog is open they appear inside it, because nothing outside a dialog can be reached. */
export function Toasts({ inDialog }: { inDialog?: string }) {
  const toasts = useStore((s) => s.toasts);
  const top = useStore((s) => s.overlays.at(-1));
  const here = inDialog === top;
  return (
    <div data-toasts aria-live="polite" role="status" className={cx('pointer-events-none flex flex-col items-center gap-2', inDialog ? 'px-5 not-empty:pb-3' : 'fixed inset-x-4 bottom-20 z-60 lg:bottom-6')}>
      {here && toasts.map((t) => <ToastItem key={t.id} t={t} />)}
    </div>
  );
}
