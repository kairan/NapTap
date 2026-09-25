"use client";

import { Moon, Trash2 } from "lucide-react";
import { EventGlyph, iconForEntry, toneForEntry } from "@/components/event-glyph";
import { useTracker } from "@/components/tracker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { entryDetail, entryTitle, groupEntries } from "@/lib/entries";
import type { Entry } from "@/lib/types";

export function LogPanel({
  onEdit,
  onRemove,
  onAdd,
}: {
  onEdit: (entry: Entry) => void;
  onRemove: (entry: Entry) => void;
  onAdd: () => void;
}) {
  const { entries, now } = useTracker();
  const nowDate = new Date(now);
  const groups = groupEntries(entries, nowDate);

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-8 pb-4">
      <header className="flex flex-col gap-1">
        <p className="text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase">
          Log
        </p>
        <h1 className="font-heading text-2xl font-medium tracking-tight">
          {entries.length === 0 ? "Nothing yet" : "Today and earlier"}
        </h1>
      </header>
      {entries.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Moon />
            </EmptyMedia>
            <EmptyTitle>The clock is empty</EmptyTitle>
            <EmptyDescription>
              Tap + to start a sleep or a feed. Everything stays on this phone.
            </EmptyDescription>
          </EmptyHeader>
          <Button type="button" className="rounded-full" onClick={onAdd}>
            Log something
          </Button>
        </Empty>
      ) : (
        <div className="flex flex-col gap-6">
          {groups.map((group) => (
            <div key={group.key} className="flex flex-col gap-1">
              <h2 className="px-2 text-xs font-medium text-muted-foreground">{group.label}</h2>
              <div className="flex flex-col">
                {group.items.map((entry) => (
                  <LogRow
                    key={entry.id}
                    entry={entry}
                    now={nowDate}
                    onEdit={onEdit}
                    onRemove={onRemove}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function LogRow({
  entry,
  now,
  onEdit,
  onRemove,
}: {
  entry: Entry;
  now: Date;
  onEdit: (entry: Entry) => void;
  onRemove: (entry: Entry) => void;
}) {
  const open =
    (entry.kind === "sleep" || entry.kind === "breast" || entry.kind === "bottle") &&
    entry.endedAt === null;
  return (
    <div className="flex items-center gap-1 rounded-2xl px-2 py-1 hover:bg-secondary/70">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left"
        onClick={() => onEdit(entry)}
      >
        <EventGlyph tone={toneForEntry(entry)} icon={iconForEntry(entry)} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium">{entryTitle(entry)}</span>
            {open ? <Badge variant="secondary">Live</Badge> : null}
          </span>
          <span className="truncate text-sm text-muted-foreground">{entryDetail(entry, now)}</span>
          {entry.note.trim() ? (
            <span className="truncate text-xs text-muted-foreground">{entry.note.trim()}</span>
          ) : null}
        </span>
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        className="shrink-0 rounded-full text-muted-foreground"
        aria-label={`Remove ${entryTitle(entry)}`}
        onClick={() => onRemove(entry)}
      >
        <Trash2 />
      </Button>
    </div>
  );
}
