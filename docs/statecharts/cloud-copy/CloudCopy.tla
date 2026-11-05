---- MODULE CloudCopy ----
\* The cloud copy (ADR 0001) with two phones on one account and the server's one snapshot.
\* Phone A is linked and has uploaded version 1. Phone B has just signed in.
EXTENDS Naturals, FiniteSets

CONSTANTS MaxEdits, MaxVer, NewPhone

Phones == {"A", "B"}
NoLog == <<"none", 0>>          \* an empty log
Nothing == <<"nothing", 0>>     \* no upload recorded yet (Copy / Keep)
NoPending == <<NoLog, 0>>

VARIABLES
  log,      \* what each phone's log holds: <<last phone that changed it, its change count>>
  edits,    \* changes made on each phone
  phase,    \* "asking" (signed in, not linked), "choose" (choice screen), "linked"
  rv,       \* the version the phone's record names
  uh,       \* the content the phone last uploaded or restored
  pending,  \* <<content, baseVersion>> of an upload not yet answered, or NoPending
  wire,     \* "idle", "sent", "ok", "conflict"
  sent,     \* <<content, baseVersion>> of the request on the wire
  ansVer,   \* the version in the answer
  seen,     \* the versions this phone uploaded, restored, or showed on its choice screen
  shown,    \* the version the choice screen was put against
  ver, snap,\* the server's one snapshot
  lost      \* a write replaced a snapshot the writing phone never saw

vars == <<log, edits, phase, rv, uh, pending, wire, sent, ansVer, seen, shown, ver, snap, lost>>

Contents == {NoLog} \cup ({"A", "B"} \X (1..MaxEdits))

TypeOK ==
  /\ log \in [Phones -> Contents]
  /\ phase \in [Phones -> {"asking", "choose", "linked"}]
  /\ rv \in [Phones -> 0..MaxVer]
  /\ wire \in [Phones -> {"idle", "sent", "ok", "conflict"}]
  /\ ver \in 1..MaxVer
  /\ snap \in Contents
  /\ lost \in BOOLEAN

Init ==
  /\ ver = 1 /\ snap = <<"A", 1>>
  /\ log \in {f \in [Phones -> Contents] : f["A"] = <<"A", 1>> /\ f["B"] \in (IF NewPhone THEN {NoLog, <<"B", 1>>} ELSE {<<"B", 1>>})}
  /\ edits = [p \in Phones |-> IF log[p] = NoLog THEN 0 ELSE 1]
  /\ phase = [p \in Phones |-> IF p = "A" THEN "linked" ELSE "asking"]
  /\ rv = [p \in Phones |-> IF p = "A" THEN 1 ELSE 0]
  /\ uh = [p \in Phones |-> IF p = "A" THEN <<"A", 1>> ELSE Nothing]
  /\ pending = [p \in Phones |-> NoPending]
  /\ wire = [p \in Phones |-> "idle"]
  /\ sent = [p \in Phones |-> NoPending]
  /\ ansVer = [p \in Phones |-> 0]
  /\ seen = [p \in Phones |-> IF p = "A" THEN {1} ELSE {}]
  /\ shown = [p \in Phones |-> 0]
  /\ lost = FALSE

\* The parent logs something on phone p.
Edit(p) ==
  /\ edits[p] < (IF p = "A" THEN MaxEdits ELSE 1)  \* phone B changes its log at most once
  /\ edits' = [edits EXCEPT ![p] = @ + 1]
  /\ log' = [log EXCEPT ![p] = <<p, edits[p] + 1>>]
  /\ UNCHANGED <<phase, rv, uh, pending, wire, sent, ansVer, seen, shown, ver, snap, lost>>

\* After sign-in the phone reads the cloud copy and plans (planLink).
Plan(p) ==
  /\ phase[p] = "asking"
  /\ seen' = [seen EXCEPT ![p] = @ \cup {ver}]
  /\ IF snap = log[p] THEN
       /\ phase' = [phase EXCEPT ![p] = "linked"]
       /\ rv' = [rv EXCEPT ![p] = ver] /\ uh' = [uh EXCEPT ![p] = snap]
       /\ UNCHANGED log
     ELSE IF log[p] = NoLog THEN
       \* A new phone: restored at once.
       /\ phase' = [phase EXCEPT ![p] = "linked"]
       /\ log' = [log EXCEPT ![p] = snap]
       /\ rv' = [rv EXCEPT ![p] = ver] /\ uh' = [uh EXCEPT ![p] = snap]
     ELSE
       /\ phase' = [phase EXCEPT ![p] = "choose"]
       /\ UNCHANGED <<log, rv, uh>>
  /\ shown' = [shown EXCEPT ![p] = ver]
  /\ UNCHANGED <<edits, pending, wire, sent, ansVer, ver, snap, lost>>

\* Choice screen: Restaurar. Reads the cloud copy again and puts it on the phone.
Restore(p) ==
  /\ phase[p] = "choose"
  /\ phase' = [phase EXCEPT ![p] = "linked"]
  /\ log' = [log EXCEPT ![p] = snap]
  /\ rv' = [rv EXCEPT ![p] = ver] /\ uh' = [uh EXCEPT ![p] = snap]
  /\ pending' = [pending EXCEPT ![p] = NoPending]
  /\ seen' = [seen EXCEPT ![p] = @ \cup {ver}]
  /\ UNCHANGED <<edits, wire, sent, ansVer, shown, ver, snap, lost>>

\* Choice screen: Manter este telemóvel. keepPhone reads the cloud copy's version again and
\* links from it, so the next upload replaces it (newRecord(accountId, null, version)).
Keep(p) ==
  /\ phase[p] = "choose"
  /\ IF ver = shown[p] THEN
       /\ phase' = [phase EXCEPT ![p] = "linked"]
       /\ rv' = [rv EXCEPT ![p] = ver] /\ uh' = [uh EXCEPT ![p] = Nothing]
       /\ pending' = [pending EXCEPT ![p] = NoPending]
       /\ UNCHANGED <<seen, shown>>
     ELSE
       \* The cloud copy moved since the question: ask again, against the newer copy.
       /\ shown' = [shown EXCEPT ![p] = ver]
       /\ seen' = [seen EXCEPT ![p] = @ \cup {ver}]
       /\ UNCHANGED <<phase, rv, uh, pending>>
  /\ UNCHANGED <<log, edits, wire, sent, ansVer, ver, snap, lost>>

\* runUpload: nothing pending, the log differs from what was uploaded.
Upload(p) ==
  /\ phase[p] = "linked" /\ wire[p] = "idle" /\ pending[p] = NoPending
  /\ log[p] # uh[p]
  /\ pending' = [pending EXCEPT ![p] = <<log[p], rv[p]>>]
  /\ sent' = [sent EXCEPT ![p] = <<log[p], rv[p]>>]
  /\ wire' = [wire EXCEPT ![p] = "sent"]
  /\ UNCHANGED <<log, edits, phase, rv, uh, ansVer, seen, shown, ver, snap, lost>>

\* PUT /api/backup: compare-and-set on baseVersion; the same body again is a success.
ServerTakes(p) ==
  /\ wire[p] = "sent"
  /\ LET content == sent[p][1]
         base == sent[p][2]
     IN IF snap = content THEN
          /\ wire' = [wire EXCEPT ![p] = "ok"] /\ ansVer' = [ansVer EXCEPT ![p] = ver]
          /\ UNCHANGED <<ver, snap, seen, lost>>
        ELSE IF ver = base THEN
          /\ ver < MaxVer
          /\ lost' = (lost \/ ver \notin seen[p])
          /\ ver' = ver + 1 /\ snap' = content
          /\ seen' = [seen EXCEPT ![p] = @ \cup {ver + 1}]
          /\ wire' = [wire EXCEPT ![p] = "ok"] /\ ansVer' = [ansVer EXCEPT ![p] = ver + 1]
        ELSE
          /\ wire' = [wire EXCEPT ![p] = "conflict"] /\ ansVer' = [ansVer EXCEPT ![p] = ver]
          /\ UNCHANGED <<ver, snap, seen, lost>>
  /\ UNCHANGED <<log, edits, phase, rv, uh, pending, sent, shown>>

\* The answer reaches the phone.
Answer(p) ==
  /\ wire[p] \in {"ok", "conflict"}
  /\ wire' = [wire EXCEPT ![p] = "idle"]
  /\ pending' = [pending EXCEPT ![p] = NoPending]
  /\ IF wire[p] = "ok" THEN
       /\ rv' = [rv EXCEPT ![p] = ansVer[p]] /\ uh' = [uh EXCEPT ![p] = sent[p][1]]
       /\ UNCHANGED <<phase, seen, shown>>
     ELSE
       /\ phase' = [phase EXCEPT ![p] = "choose"]
       /\ seen' = [seen EXCEPT ![p] = @ \cup {ansVer[p]}]
       /\ shown' = [shown EXCEPT ![p] = ansVer[p]]
       /\ UNCHANGED <<rv, uh>>
  /\ UNCHANGED <<log, edits, sent, ansVer, ver, snap, lost>>

\* The request or its answer is lost. `pending` stays set.
Lose(p) ==
  /\ wire[p] # "idle"
  /\ wire' = [wire EXCEPT ![p] = "idle"]
  /\ UNCHANGED <<log, edits, phase, rv, uh, pending, sent, ansVer, seen, shown, ver, snap, lost>>

\* settlePending: the next upload first reads the cloud copy.
Settle(p) ==
  /\ phase[p] = "linked" /\ wire[p] = "idle" /\ pending[p] # NoPending
  /\ IF snap = pending[p][1] THEN
       /\ rv' = [rv EXCEPT ![p] = ver] /\ uh' = [uh EXCEPT ![p] = pending[p][1]]
       /\ pending' = [pending EXCEPT ![p] = NoPending]
       /\ UNCHANGED <<phase, seen, shown>>
     ELSE IF ver = pending[p][2] THEN
       /\ pending' = [pending EXCEPT ![p] = NoPending]
       /\ UNCHANGED <<phase, rv, uh, seen, shown>>
     ELSE
       /\ phase' = [phase EXCEPT ![p] = "choose"]
       /\ seen' = [seen EXCEPT ![p] = @ \cup {ver}]
       /\ shown' = [shown EXCEPT ![p] = ver]
       /\ UNCHANGED <<rv, uh, pending>>
  /\ UNCHANGED <<log, edits, wire, sent, ansVer, ver, snap, lost>>

Moves ==
  \E p \in Phones :
    Edit(p) \/ Plan(p) \/ Restore(p) \/ Keep(p) \/ Upload(p) \/ ServerTakes(p)
    \/ Answer(p) \/ Lose(p) \/ Settle(p)

Done == ~ENABLED Moves /\ UNCHANGED vars

Next ==
  \/ \E p \in Phones : Edit(p)
  \/ \E p \in Phones : Plan(p)
  \/ \E p \in Phones : Restore(p)
  \/ \E p \in Phones : Keep(p)
  \/ \E p \in Phones : Upload(p)
  \/ \E p \in Phones : ServerTakes(p)
  \/ \E p \in Phones : Answer(p)
  \/ \E p \in Phones : Lose(p)
  \/ \E p \in Phones : Settle(p)
  \/ Done

Spec == Init /\ [][Next]_vars

\* Rules
\* The cloud copy is only replaced by a phone that has seen the version it replaces:
\* its own upload, a restore, or the version on its choice screen.
NoSilentOverwrite == ~lost

\* A phone that is not linked uploads nothing.
NoUploadUnlessLinked == \A p \in Phones : wire[p] = "sent" => phase[p] = "linked"

\* A phone never meets the choice screen over a cloud copy it wrote itself (a lost answer).
NoChoiceOverOwnCopy == \A p \in Phones : phase[p] = "choose" => snap[1] # p
====
