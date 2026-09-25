"use client";

import { useRef, useState } from "react";
import { ActionSheet } from "@/components/action-sheet";
import { AppDock, type AppTab } from "@/components/app-dock";
import { BabyDialog } from "@/components/baby-dialog";
import { EditDialog } from "@/components/edit-dialog";
import { HomeScreen } from "@/components/home-screen";
import { LogPanel } from "@/components/log-panel";
import { ReviewSheet } from "@/components/review-sheet";
import { StatsScreen } from "@/components/stats-screen";
import { TrackerProvider, useTracker } from "@/components/tracker";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { entryDetail, entryTitle } from "@/lib/entries";
import type { Entry } from "@/lib/types";

export function NapTapApp() {
  return (
    <TrackerProvider>
      <NapTapShell />
    </TrackerProvider>
  );
}

function NapTapShell() {
  const { ready, recovered, now, entries, deleteEntry } = useTracker();
  const [tab, setTab] = useState<AppTab>("home");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reviewing, setReviewing] = useState<Entry | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [removing, setRemoving] = useState<Entry | null>(null);
  const [babyOpen, setBabyOpen] = useState(false);
  const removeActionRef = useRef<HTMLButtonElement>(null);
  if (!ready) return <LoadingShell />;

  const nowDate = new Date(now);

  function openEntry(id: string) {
    const found = entries.find((entry) => entry.id === id);
    if (found) setReviewing(found);
  }

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-1 flex-col">
      {recovered ? (
        <p className="px-5 pt-4 text-center text-xs text-muted-foreground">
          The saved log couldn’t be read, so it was cleared on this phone.
        </p>
      ) : null}

      {tab === "home" ? (
        <HomeScreen onOpenBaby={() => setBabyOpen(true)} onSelectEntry={openEntry} />
      ) : null}
      {tab === "log" ? (
        <LogPanel
          onEdit={setReviewing}
          onRemove={setRemoving}
          onAdd={() => setSheetOpen(true)}
        />
      ) : null}
      {tab === "stats" ? <StatsScreen /> : null}

      <AppDock
        tab={tab}
        onTab={setTab}
        onAdd={() => setSheetOpen(true)}
        onBaby={() => setBabyOpen(true)}
      />

      <ActionSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
      <ReviewSheet
        entry={
          reviewing
            ? (entries.find((item) => item.id === reviewing.id) ?? reviewing)
            : null
        }
        now={nowDate}
        onClose={() => setReviewing(null)}
        onEdit={(entry) => {
          setReviewing(null);
          setEditing(entry);
        }}
        onRemove={(entry) => {
          setReviewing(null);
          setRemoving(entry);
        }}
      />
      <EditDialog
        entry={editing}
        onClose={() => setEditing(null)}
        onRemove={(entry) => {
          setEditing(null);
          setRemoving(entry);
        }}
      />
      <BabyDialog open={babyOpen} onClose={() => setBabyOpen(false)} />
      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
      >
        <AlertDialogContent initialFocus={removeActionRef}>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this from the log?</AlertDialogTitle>
            <AlertDialogDescription>
              {removing
                ? `${entryTitle(removing)} · ${entryDetail(removing, nowDate)}. This only deletes it on this phone, and it can’t be undone.`
                : "This only deletes it on this phone, and it can’t be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row">
            <AlertDialogCancel size="xl">Keep</AlertDialogCancel>
            <AlertDialogAction
              ref={removeActionRef}
              variant="destructive"
              size="xl"
              onClick={() => {
                if (!removing) return;
                deleteEntry(removing.id);
                if (editing?.id === removing.id) setEditing(null);
                if (reviewing?.id === removing.id) setReviewing(null);
                setRemoving(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function LoadingShell() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-1 flex-col items-center justify-center gap-6 px-6">
      <Skeleton className="size-64 rounded-full" />
      <Skeleton className="h-12 w-48 rounded-full" />
    </main>
  );
}
