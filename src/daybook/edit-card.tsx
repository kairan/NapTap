import {
  ArrowLeft,
  Camera,
  Clock,
  Flag,
  Image as ImageIcon,
  ImagePlus,
  MessageSquare,
  Pause,
  Timer,
  Trash2,
  User,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { fromDatetimeLocal } from "../lib/time.ts";
import { babyInitial } from "./baby-initial.ts";
import { t } from "./i18n.ts";
import type { Locale } from "./types.ts";
import {
  formatClock,
  formatDayStamp,
  formatDuration,
  fromDurationInput,
  toDurationInput,
} from "./time.ts";
import { useDaybook } from "./store.tsx";

export function LoggerShell({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const { store } = useDaybook();
  const initial = babyInitial(store.baby.name);
  const name = store.baby.name.trim();

  return (
    <div className="daybook daybook-logger flex min-h-0 flex-1 flex-col bg-[#14171c]">
      <header
        data-logger-chrome="header"
        className="daybook-logger-header relative z-[60] flex items-center gap-3 bg-[oklch(0.62_0.14_145)] px-3 py-3 text-white"
      >
        <button type="button" className="p-1" onClick={onClose} aria-label="Back">
          <ArrowLeft className="size-5" aria-hidden="true" />
        </button>
        <span className="flex size-9 items-center justify-center rounded-full border border-white/80 text-sm font-medium">
          {initial ?? <User className="size-4" aria-hidden="true" />}
        </span>
        <p className="min-w-0 flex-1 truncate font-medium">{name || "\u00a0"}</p>
      </header>
      <div className="daybook-logger-body relative flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-6">
        {children}
      </div>
    </div>
  );
}

export function DiscardConfirm({
  locale,
  open,
  onDiscard,
  onSave,
}: {
  locale: Locale;
  open: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  if (!open) return null;
  return (
    <div
      data-logger-chrome="confirm"
      className="daybook-logger-confirm absolute inset-0 z-50 flex items-center justify-center bg-black/55 px-8"
      role="presentation"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="daybook-discard-title"
        data-action="discard-confirm"
        className="w-full max-w-[280px] rounded-2xl bg-[#2a2f38] p-5 text-center text-white shadow-xl"
      >
        <h2 id="daybook-discard-title" className="text-lg font-semibold">
          {t(locale, "discard.title")}
        </h2>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            data-action="discard-leave"
            className="rounded-full border border-[#3b8fd4] px-3 py-2.5 text-sm font-medium text-white"
            onClick={onDiscard}
          >
            {t(locale, "discard.discard")}
          </button>
          <button
            type="button"
            data-action="discard-save"
            className="rounded-full bg-[#3b8fd4] px-3 py-2.5 text-sm font-medium text-white"
            onClick={onSave}
          >
            {t(locale, "discard.save")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DeleteConfirm({
  locale,
  open,
  onKeep,
  onRemove,
  title,
}: {
  locale: Locale;
  open: boolean;
  onKeep: () => void;
  onRemove: () => void;
  title?: string;
}) {
  if (!open) return null;
  return (
    <div
      data-logger-chrome="confirm"
      className="daybook-logger-confirm absolute inset-0 z-50 flex items-center justify-center bg-black/55 px-8"
      role="presentation"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="daybook-delete-title"
        data-action="delete-confirm"
        className="w-full max-w-[280px] rounded-2xl bg-[#2a2f38] p-5 text-center text-white shadow-xl"
      >
        <h2 id="daybook-delete-title" className="text-lg font-semibold">
          {title ?? t(locale, "delete.title")}
        </h2>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            data-action="delete-keep"
            className="rounded-full border border-[#3b8fd4] px-3 py-2.5 text-sm font-medium text-white"
            onClick={onKeep}
          >
            {t(locale, "delete.keep")}
          </button>
          <button
            type="button"
            data-action="delete-remove"
            className="rounded-full bg-[#3b8fd4] px-3 py-2.5 text-sm font-medium text-white"
            onClick={onRemove}
          >
            {t(locale, "delete.remove")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ActivityMark({
  color,
  running,
  children,
}: {
  color: string;
  running: boolean;
  children: ReactNode;
}) {
  return (
    <div className="relative mx-auto mb-6 flex size-28 items-center justify-center">
      <span
        className="flex size-28 items-center justify-center rounded-full border border-white/25"
        style={{ color }}
      >
        {children}
      </span>
      {running ? (
        <Clock
          className="absolute right-3 bottom-3 size-7 rounded-full bg-[#14171c] p-0.5"
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}

export function CribMark() {
  return (
    <svg viewBox="0 0 48 32" className="h-10 w-14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <rect x="4" y="8" width="40" height="18" rx="3" />
      <path d="M4 14h40M12 14v12M20 14v12M28 14v12M36 14v12" />
    </svg>
  );
}

export function BreastMark() {
  return (
    <svg viewBox="0 0 48 32" className="h-10 w-14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 8c-6 1-10 6-10 12 0 4 3 7 7 7h6c2 0 3-2 3-4" />
      <path d="M32 8c6 1 10 6 10 12 0 4-3 7-7 7h-6c-2 0-3-2-3-4" />
      <path d="M20 16c1.5 3 6.5 3 8 0" />
      <path d="M16 10 12 3M32 10l4-7" />
    </svg>
  );
}

export function EditHeading({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-white/70">{subtitle}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">{actions}</div>
    </div>
  );
}

export function IconButton({
  label,
  onClick,
  inert,
  children,
}: {
  label: string;
  onClick?: () => void;
  inert?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="p-2 text-white/80"
      aria-label={label}
      data-inert={inert ? "true" : undefined}
      data-action={label === "Trash" ? "trash" : undefined}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function TrashButton({ onClick }: { onClick: () => void }) {
  return (
    <IconButton label="Trash" onClick={onClick}>
      <Trash2 className="size-5" aria-hidden="true" />
    </IconButton>
  );
}

export function DetailCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-2xl bg-[#242830] px-4 py-2">{children}</div>
  );
}

export function DetailRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-white/5 py-3 last:border-b-0">
      <Icon className="size-4 shrink-0 text-white/55" aria-hidden="true" />
      <span className="text-sm text-white/80">{label}</span>
      <div className="ml-auto flex min-w-0 items-center justify-end gap-2 text-sm font-medium">
        {children}
      </div>
    </div>
  );
}

export function DurationField({
  id,
  valueMs,
  locale,
  onChange,
}: {
  id: string;
  valueMs: number;
  locale: Locale;
  onChange: (ms: number) => void;
}) {
  return (
    <label htmlFor={id} className="relative inline-flex cursor-pointer items-center">
      <span className="underline decoration-white/80 underline-offset-4 tabular-nums">
        {formatDuration(valueMs, locale)}
      </span>
      <input
        id={id}
        type="time"
        step="1"
        value={toDurationInput(valueMs)}
        onChange={(event) => {
          const next = fromDurationInput(event.target.value);
          if (next === null) return;
          onChange(next);
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

export function StampField({
  id,
  value,
  locale,
  onChange,
}: {
  id: string;
  value: string;
  locale: Locale;
  onChange: (value: string) => void;
}) {
  const date = fromDatetimeLocal(value);
  return (
    <label htmlFor={id} className="relative inline-flex cursor-pointer items-center gap-3">
      <span className="underline decoration-white/80 underline-offset-4">
        {date ? formatDayStamp(date, locale) : "—"}
      </span>
      <span className="underline decoration-white/80 underline-offset-4">
        {date ? formatClock(date) : ""}
      </span>
      <input
        id={id}
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

export function NotesBlock({
  locale,
  value,
  counter,
  onChange,
}: {
  locale: Locale;
  value: string;
  counter: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="border-b border-white/5 py-3">
      <div className="flex items-center gap-3">
        <MessageSquare className="size-4 shrink-0 text-white/55" aria-hidden="true" />
        <span className="text-sm text-white/80">{t(locale, "card.notes")}</span>
      </div>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 min-h-10 w-full resize-none bg-transparent text-sm outline-none"
      />
      <p className="text-right text-xs text-white/45">{counter}</p>
    </div>
  );
}

export function AttachmentsRow({ locale }: { locale: Locale }) {
  return (
    <div data-inert="true" className="flex items-center gap-3 py-3">
      <ImageIcon className="size-4 shrink-0 text-white/55" aria-hidden="true" />
      <span className="text-sm text-white/80">{t(locale, "card.attachments")}</span>
      <span className="ml-auto flex items-center gap-3 text-white/80">
        <ImagePlus className="size-5" aria-hidden="true" />
        <Camera className="size-5" aria-hidden="true" />
      </span>
    </div>
  );
}

export function SaveButton({ label, disabled = false }: { label: string; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="mt-6 w-full rounded-full bg-[#3b8fd4] py-3.5 text-base font-medium text-white disabled:opacity-40"
    >
      {label}
    </button>
  );
}

export function StopPill({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mx-auto mb-5 flex items-center gap-2 rounded-full bg-[#73c44a] px-10 py-3 text-base font-medium text-white"
    >
      <span className="size-3 rounded-[2px] bg-white" aria-hidden="true" />
      {label}
    </button>
  );
}

export const rowIcons = {
  duration: Timer,
  pause: Pause,
  started: Clock,
  ended: Flag,
  time: Clock,
  amount: Utensils,
};
