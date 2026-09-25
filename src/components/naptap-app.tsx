"use client";

import { useState } from "react";
import { Settings } from "lucide-react";
import { BabyDialog } from "@/components/baby-dialog";
import { EditDialog } from "@/components/edit-dialog";
import { FeedDialog } from "@/components/feed-dialog";
import { LogPanel } from "@/components/log-panel";
import { TodayPanel } from "@/components/today-panel";
import { TrackerProvider, useTracker } from "@/components/tracker";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { entryDetail, entryTitle } from "@/lib/entries";
import { displayName, formatAge, formatTime, partOfDay } from "@/lib/time";
import type { Entry, SleepKind } from "@/lib/types";

export function NapTapApp() {
  return (
    <TrackerProvider>
      <NapTapShell />
    </TrackerProvider>
  );
}

function NapTapShell() {
  const { ready, recovered, now, baby, deleteEntry } = useTracker();
  const [sleepChoice, setSleepChoice] = useState<SleepKind | "auto">("auto");
  const [draftNote, setDraftNote] = useState("");
  const [solidOpen, setSolidOpen] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [removing, setRemoving] = useState<Entry | null>(null);
  const [babyOpen, setBabyOpen] = useState(false);
  if (!ready) return <LoadingShell />;

  const nowDate = new Date(now);
  const age = baby.birthDate ? formatAge(baby.birthDate, nowDate) : null;
  const meta = [age, partOfDay(nowDate), formatTime(nowDate)].filter(Boolean).join(" · ");
  const today = (
    <TodayPanel
      sleepChoice={sleepChoice}
      onSleepChoice={setSleepChoice}
      draftNote={draftNote}
      onDraftNote={setDraftNote}
      onSolid={() => setSolidOpen(true)}
    />
  );
  const log = <LogPanel onEdit={setEditing} onRemove={setRemoving} />;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 lg:px-8 lg:py-10">
      <header className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase">
            NapTap
          </p>
          <h1 className="truncate text-2xl font-medium tracking-tight">{displayName(baby.name)}</h1>
          <p className="text-sm text-muted-foreground">{meta}</p>
        </div>
        <Button type="button" variant="outline" size="xl" onClick={() => setBabyOpen(true)}>
          <Settings data-icon="inline-start" />
          Baby
        </Button>
      </header>

      {recovered ? (
        <Alert>
          <AlertTitle>Couldn’t read the saved log</AlertTitle>
          <AlertDescription>
            It was cleared so NapTap can open. New sleep and feeds will be kept on this phone.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="lg:hidden">
        <Tabs defaultValue="today" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="today">Today</TabsTrigger>
            <TabsTrigger value="log">Log</TabsTrigger>
          </TabsList>
          <TabsContent value="today" className="pt-2">
            {today}
          </TabsContent>
          <TabsContent value="log" className="pt-2">
            {log}
          </TabsContent>
        </Tabs>
      </div>

      <div className="hidden lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
        {today}
        {log}
      </div>

      <p className="text-center text-sm text-muted-foreground">
        Kept on this phone. No account, no cloud.
      </p>

      <FeedDialog open={solidOpen} onClose={() => setSolidOpen(false)} />
      <EditDialog entry={editing} onClose={() => setEditing(null)} />
      <BabyDialog open={babyOpen} onClose={() => setBabyOpen(false)} />
      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
      >
        <AlertDialogContent>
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
              variant="destructive"
              size="xl"
              onClick={() => {
                if (!removing) return;
                deleteEntry(removing.id);
                if (editing?.id === removing.id) setEditing(null);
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
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 lg:px-8">
      <Skeleton className="h-16 w-48" />
      <Skeleton className="h-72 w-full" />
      <div className="grid grid-cols-3 gap-2">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    </main>
  );
}
