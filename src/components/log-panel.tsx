"use client";

import { Moon } from "lucide-react";
import { useTracker } from "@/components/tracker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
}: {
  onEdit: (entry: Entry) => void;
  onRemove: (entry: Entry) => void;
}) {
  const { entries, now } = useTracker();
  const nowDate = new Date(now);
  const groups = groupEntries(entries, nowDate);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-medium">Log</h2>
        <p className="text-sm text-muted-foreground">
          {entries.length === 0
            ? "Sleep and feeds will land here."
            : "Today and earlier days, newest first."}
        </p>
      </div>
      {entries.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Moon />
            </EmptyMedia>
            <EmptyTitle>Nothing logged yet</EmptyTitle>
            <EmptyDescription>
              When you start a sleep or save a feed, it shows up here. Everything stays on this
              phone.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-6">
          {groups.map((group) => (
            <div key={group.key} className="flex flex-col gap-3">
              <h3 className="text-sm font-medium text-muted-foreground">{group.label}</h3>
              <div className="flex flex-col gap-3">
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
  const title = entryTitle(entry);
  const open =
    (entry.kind === "sleep" || entry.kind === "breast" || entry.kind === "bottle") &&
    entry.endedAt === null;
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          <span className="flex flex-wrap items-center gap-2 break-words">
            {title}
            {open ? <Badge variant="secondary">In progress</Badge> : null}
          </span>
        </CardTitle>
        <CardDescription>{entryDetail(entry, now)}</CardDescription>
      </CardHeader>
      {entry.note.trim() ? (
        <CardContent>
          <p className="whitespace-pre-wrap text-muted-foreground">{entry.note.trim()}</p>
        </CardContent>
      ) : null}
      <CardFooter className="gap-2">
        <Button
          type="button"
          variant="outline"
          size="xl"
          className="flex-1"
          onClick={() => onEdit(entry)}
        >
          Edit
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xl"
          className="flex-1"
          onClick={() => onRemove(entry)}
        >
          Remove
        </Button>
      </CardFooter>
    </Card>
  );
}
