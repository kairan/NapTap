---- MODULE Sleep ----
\* NapTap sleep logging, as the Sky app actually does it.
\*
\* Code this follows (src/naptap/):
\*   startSleep / stopSleep / resumeSleep / saveTimed / deleteEntry / openSleep  in domain/log/sleep.ts, log/timed.ts, log/entries.ts
\*   quickLog start-sleep and stop-sleep                                         in domain/quick-log.ts
\*   The Sono panel (Dormir agora / Acordou / Mais detalhes)                     in today/sleep-panel.tsx
\*   NewSleepForm (Iniciar), SleepForm (Retomar), the frame (Guardar, Voltar, remover)  in logger/new-sleep-form.tsx, logger/sleep-form.tsx, logger/edit-frame.tsx
\*   A feed may run during a sleep (startSide does not look at sleep)           in domain/log/breast.ts, domain/now-state.ts
\*   Nap vs night is the start hour: 7..18 is a soneca, otherwise a noite       in domain/journal-layout.ts
\*
\* The model keeps at most two sleeps and two hours (0 night, 8 nap).
\* A third sleep, notes, a failed save, and the form while a feed is already running are left out.
\* Time passes on Início, not inside a form. A feed still runs beside an open sleep there.
\* Touching intervals (one ends where the next starts) are not an overlap, same as src/inbox/apply.ts.
\* The parent's Guardar and Retomar do not use that check. The invariant does.

EXTENDS Integers, Sequences, FiniteSets

Times == {0, 8}

VARIABLES
  hour,        \* 0 | 8
  sleeps,      \* sequence of at most two [start, end, pause]; end = -1 while open
  place,       \* home | panel | fresh | edit | discard | delete
  focus,       \* 0, or the index of the sleep on the form
  dirty,       \* no | earlier | later
  draftStart,  \* the start the form would save, or -1
  draftEnd,    \* the end the form would save, or -1
  feed,        \* a breastfeeding session is running
  orphanStop   \* TRUE only if Acordou ran with no open sleep

vars == <<hour, sleeps, place, focus, dirty, draftStart, draftEnd, feed, orphanStop>>

OpenIndex ==
  IF \A i \in 1..Len(sleeps) : sleeps[i].end # -1
  THEN 0
  ELSE CHOOSE i \in 1..Len(sleeps) : sleeps[i].end = -1

EffEnd(s) == IF s.end = -1 THEN hour ELSE s.end
Span(s) == EffEnd(s) - s.start
Overlaps(a, b) == a.start < EffEnd(b) /\ b.start < EffEnd(a)

SleepRec == [start : Times, end : Times \cup {-1}, pause : {0, 1}]

TypeOK ==
  /\ hour \in Times
  /\ place \in {"home", "panel", "fresh", "edit", "discard", "delete"}
  /\ dirty \in {"no", "earlier", "later"}
  /\ draftStart \in Times \cup {-1}
  /\ draftEnd \in Times \cup {-1}
  /\ feed \in BOOLEAN
  /\ orphanStop \in BOOLEAN
  /\ Len(sleeps) <= 2
  /\ \A i \in 1..Len(sleeps) : sleeps[i] \in SleepRec
  /\ focus \in 0..Len(sleeps)
  /\ (place = "fresh" => focus = 0 /\ dirty = "no" /\ OpenIndex = 0)
  /\ (place \in {"edit", "discard", "delete"} => focus \in 1..Len(sleeps))
  /\ (place = "discard" => dirty # "no")
  \* Trash opens over a dirty form, so "delete" keeps the unsaved edit underneath.
  /\ (dirty # "no" => place \in {"edit", "discard", "delete"})
  /\ (place \in {"home", "panel", "fresh"} => dirty = "no")
  /\ (dirty = "earlier" => draftStart \in Times /\ draftStart < sleeps[focus].start)
  /\ (dirty = "later" =>
        /\ draftEnd \in Times
        /\ sleeps[focus].end # -1
        /\ draftEnd > sleeps[focus].end
        /\ draftEnd <= hour)

\* What the reader expects of the log.
AtMostOneOpen == Cardinality({i \in 1..Len(sleeps) : sleeps[i].end = -1}) <= 1

\* Acordou is on the panel, the row, and the running form only while a sleep is open.
\* quickLog stop-sleep and stopSleep on any other id change nothing.
NoStopWithoutStart == orphanStop = FALSE

\* A saved end is never before the start, and never in the future. An open sleep has no end.
EndNotBeforeStart ==
  \A i \in 1..Len(sleeps) :
    /\ sleeps[i].start <= hour
    /\ (sleeps[i].end = -1 \/ (sleeps[i].end >= sleeps[i].start /\ sleeps[i].end <= hour))

\* saveTimed clamps pausedMs to the span, and the pause wheels stop at that span.
\* Here a pause is only "kept" or not; it is kept only when the sleep has length.
\* What this checks: Retomar keeps a pause only when there was a gap (TLC breaks it if
\* Retomar always sets pause). What it does not: the model never moves a start later or an
\* end earlier, so no action shortens a sleep and the clamp in Guardar never runs. TLC stays
\* green with that clamp removed.
PauseFitsInTheSleep ==
  \A i \in 1..Len(sleeps) : sleeps[i].pause = 0 \/ Span(sleeps[i]) > 0

\* Two sleeps overlap when each starts before the other ends. Touching does not count.
\* An open sleep runs until the current hour.
NoOverlappingSleeps ==
  \A i, j \in 1..Len(sleeps) : i < j => ~Overlaps(sleeps[i], sleeps[j])

Init ==
  /\ hour = 0
  /\ sleeps = <<>>
  /\ place = "home"
  /\ focus = 0
  /\ dirty = "no"
  /\ draftStart = -1
  /\ draftEnd = -1
  /\ feed = FALSE
  /\ orphanStop = FALSE

clearDraft ==
  /\ dirty' = "no"
  /\ draftStart' = -1
  /\ draftEnd' = -1

\* The clock moves on Início. A form holds the hour it was opened at.
PassaOTempo ==
  /\ hour < 8
  /\ place \in {"home", "panel"}
  /\ hour' = 8
  /\ UNCHANGED <<sleeps, place, focus, dirty, draftStart, draftEnd, feed, orphanStop>>

AbrePainel ==
  /\ place = "home"
  /\ place' = "panel"
  /\ UNCHANGED <<hour, sleeps, focus, dirty, draftStart, draftEnd, feed, orphanStop>>

FechaPainel ==
  /\ place = "panel"
  /\ place' = "home"
  /\ UNCHANGED <<hour, sleeps, focus, dirty, draftStart, draftEnd, feed, orphanStop>>

\* The add sheet of Hoje and Dia. With a sleep open the page has no Iniciar: it only logs a sleep
\* that already ended. The model leaves typing one out, so there it has nothing to open.
AbreNovo ==
  /\ place = "home"
  /\ ~feed
  /\ OpenIndex = 0
  /\ place' = "fresh"
  /\ focus' = 0
  /\ clearDraft
  /\ UNCHANGED <<hour, sleeps, feed, orphanStop>>

\* The panel says "Dormir agora". The new page says "Iniciar". Both call startSleep,
\* which does nothing while one is open. The model also stops at two stored sleeps.
Iniciar ==
  /\ OpenIndex = 0
  /\ Len(sleeps) < 2
  /\ place \in {"panel", "fresh"}
  /\ sleeps' = Append(sleeps, [start |-> hour, end |-> -1, pause |-> 0])
  /\ place' = IF place = "fresh" THEN "edit" ELSE place
  /\ focus' = IF place = "fresh" THEN Len(sleeps) + 1 ELSE focus
  /\ clearDraft
  /\ UNCHANGED <<hour, feed, orphanStop>>

\* "Acordou" on the panel, on the running row, and Parar on the running form.
\* Stopping remounts the form, so an unsaved edit of that sleep is dropped.
\* orphanStop records a press with nothing open, so NoStopWithoutStart breaks if the guard goes.
\* The IF keeps the update defined in that case (stopSleep on no open sleep writes nothing).
Acordou ==
  /\ OpenIndex # 0
  /\ \/ place \in {"home", "panel"}
     \/ (place = "edit" /\ focus = OpenIndex)
  /\ sleeps' = IF OpenIndex = 0 THEN sleeps ELSE [sleeps EXCEPT ![OpenIndex].end = hour]
  /\ orphanStop' = (OpenIndex = 0)
  /\ clearDraft
  /\ UNCHANGED <<hour, place, focus, feed>>

\* Retomar on a finished sleep, and only when none is open. The gap becomes the pause.
\* An unsaved edit is dropped, because the form remounts when endedAt changes.
Retomar ==
  /\ place = "edit"
  /\ focus \in 1..Len(sleeps)
  /\ sleeps[focus].end # -1
  /\ OpenIndex = 0
  /\ LET s == sleeps[focus]
     IN sleeps' = [sleeps EXCEPT ![focus] =
          [start |-> s.start,
           end |-> -1,
           pause |-> IF hour > s.end THEN 1 ELSE s.pause]]
  /\ clearDraft
  /\ UNCHANGED <<hour, place, focus, feed, orphanStop>>

AbreFicha ==
  /\ place = "home"
  /\ ~feed
  /\ \E i \in 1..Len(sleeps) :
       /\ place' = "edit"
       /\ focus' = i
       /\ clearDraft
       /\ UNCHANGED <<hour, sleeps, feed, orphanStop>>

MaisDetalhes ==
  /\ place = "panel"
  /\ ~feed
  /\ OpenIndex # 0
  /\ place' = "edit"
  /\ focus' = OpenIndex
  /\ clearDraft
  /\ UNCHANGED <<hour, sleeps, feed, orphanStop>>

\* The start wheel. Any earlier hour, not in the future. The end field is hidden while it runs,
\* so a later end is only offered on a finished sleep. saveTimed keeps an invalid time out;
\* these drafts are ones it would accept.
MudaInicio(t) ==
  /\ place = "edit"
  /\ dirty = "no"
  /\ focus \in 1..Len(sleeps)
  /\ t \in Times
  /\ t < sleeps[focus].start
  /\ dirty' = "earlier"
  /\ draftStart' = t
  /\ draftEnd' = -1
  /\ UNCHANGED <<hour, sleeps, place, focus, feed, orphanStop>>

MudaFim(t) ==
  /\ place = "edit"
  /\ dirty = "no"
  /\ focus \in 1..Len(sleeps)
  /\ sleeps[focus].end # -1
  /\ t \in Times
  /\ t > sleeps[focus].end
  /\ t <= hour
  /\ dirty' = "later"
  /\ draftStart' = -1
  /\ draftEnd' = t
  /\ UNCHANGED <<hour, sleeps, place, focus, feed, orphanStop>>

\* Guardar writes the draft and closes. On the discard sheet, Guardar does the same.
\* saveTimed on an open sleep leaves it open. A pause is cleared when the span is empty.
Guardar ==
  /\ dirty \in {"earlier", "later"}
  /\ place \in {"edit", "discard"}
  /\ focus \in 1..Len(sleeps)
  /\ LET s == sleeps[focus]
         start == IF dirty = "earlier" THEN draftStart ELSE s.start
         end == IF dirty = "later" THEN draftEnd ELSE s.end
         span == (IF end = -1 THEN hour ELSE end) - start
     IN sleeps' = [sleeps EXCEPT ![focus] =
          [start |-> start, end |-> end, pause |-> IF span > 0 THEN s.pause ELSE 0]]
  /\ place' = "home"
  /\ focus' = 0
  /\ clearDraft
  /\ UNCHANGED <<hour, feed, orphanStop>>

\* Voltar: a confirm closes first; a dirty form asks; a clean form closes.
Voltar ==
  \/ /\ place = "delete"
     /\ place' = "edit"
     /\ UNCHANGED <<hour, sleeps, focus, dirty, draftStart, draftEnd, feed, orphanStop>>
  \/ /\ place = "discard"
     /\ place' = "edit"
     /\ UNCHANGED <<hour, sleeps, focus, dirty, draftStart, draftEnd, feed, orphanStop>>
  \/ /\ place = "edit"
     /\ dirty # "no"
     /\ place' = "discard"
     /\ UNCHANGED <<hour, sleeps, focus, dirty, draftStart, draftEnd, feed, orphanStop>>
  \/ /\ place = "edit"
     /\ dirty = "no"
     /\ place' = "home"
     /\ focus' = 0
     /\ UNCHANGED <<hour, sleeps, dirty, draftStart, draftEnd, feed, orphanStop>>
  \/ /\ place = "fresh"
     /\ place' = "home"
     /\ focus' = 0
     /\ UNCHANGED <<hour, sleeps, dirty, draftStart, draftEnd, feed, orphanStop>>

Descartar ==
  /\ place = "discard"
  /\ place' = "home"
  /\ focus' = 0
  /\ clearDraft
  /\ UNCHANGED <<hour, sleeps, feed, orphanStop>>

PedirApagar ==
  /\ place = "edit"
  /\ focus \in 1..Len(sleeps)
  /\ place' = "delete"
  /\ UNCHANGED <<hour, sleeps, focus, dirty, draftStart, draftEnd, feed, orphanStop>>

Manter ==
  /\ place = "delete"
  /\ place' = "edit"
  /\ UNCHANGED <<hour, sleeps, focus, dirty, draftStart, draftEnd, feed, orphanStop>>

Remover ==
  /\ place = "delete"
  /\ focus \in 1..Len(sleeps)
  /\ sleeps' = SubSeq(sleeps, 1, focus - 1) \o SubSeq(sleeps, focus + 1, Len(sleeps))
  /\ place' = "home"
  /\ focus' = 0
  /\ clearDraft
  /\ UNCHANGED <<hour, feed, orphanStop>>

\* The breast panel is not the sleep panel. Starting a feed does not stop the sleep.
ComecaAMamar ==
  /\ ~feed
  /\ place = "home"
  /\ feed' = TRUE
  /\ UNCHANGED <<hour, sleeps, place, focus, dirty, draftStart, draftEnd, orphanStop>>

TerminaAMamar ==
  /\ feed
  /\ place \in {"home", "panel"}
  /\ feed' = FALSE
  /\ UNCHANGED <<hour, sleeps, place, focus, dirty, draftStart, draftEnd, orphanStop>>

Next ==
  \/ PassaOTempo
  \/ AbrePainel
  \/ FechaPainel
  \/ AbreNovo
  \/ Iniciar
  \/ Acordou
  \/ Retomar
  \/ AbreFicha
  \/ MaisDetalhes
  \/ \E t \in Times : MudaInicio(t)
  \/ \E t \in Times : MudaFim(t)
  \/ Guardar
  \/ Voltar
  \/ Descartar
  \/ PedirApagar
  \/ Manter
  \/ Remover
  \/ ComecaAMamar
  \/ TerminaAMamar

Spec == Init /\ [][Next]_vars
====
