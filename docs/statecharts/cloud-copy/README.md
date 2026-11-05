# Cloud copy: two phones, one account

A statechart of the cloud copy (ADR 0001) as `src/backup/` writes it: two phones signed in to one account, and the server's one snapshot. Phone A is linked and has uploaded version 1; phone B has just signed in, with its own log or (when `NewPhone` is TRUE) with none. The boxes are what Conta shows on each phone.

| Box | What the phone is doing |
| --- | --- |
| Signed in, not linked | Signed in; it has not read the cloud copy yet |
| Choice screen | Both sides have a log and do not share a version: Restaurar or Manter |
| Choice screen, copy moved since | The same screen, but another phone has uploaded since it was put |
| Copied | Linked, and the cloud copy holds this phone's log |
| Changes waiting | Linked, and the log has changes the cloud copy does not have |
| Upload on its way | A `PUT /api/backup` is out |
| Answer lost | The request or its answer was lost; `pending` is still set |

## Rules

TLC checks four, and all hold (417 states, 972 steps):

- **NoSilentOverwrite**: the cloud copy is only replaced by a phone that has seen the version it replaces (its own upload, a restore, or the version on its choice screen). ADR 0001: "A device never overwrites a newer snapshot silently."
- **NoUploadUnlessLinked**: a phone that is not linked uploads nothing.
- **NoChoiceOverOwnCopy**: a phone never meets the choice screen over a cloud copy it wrote itself, even after a lost answer (`settlePending` adopts it).
- No deadlock.

Each can break: with the `phase[p] = "linked"` guard taken off `Upload`, NoUploadUnlessLinked breaks; with the adopt branch taken out of `Settle`, NoChoiceOverOwnCopy breaks; with Keep linking from whatever version it reads (as it did before this model), NoSilentOverwrite breaks.

## The bug this model found

Before the fix, Keep read the cloud copy again and linked from its version, whatever it was. The shortest break was seven steps:

1. The parent logs on phone A.
2. Phone B reads the cloud copy and shows the choice screen, against version 1.
3. Phone A's upload starts.
4. The server stores it: version 2.
5. On phone B the parent taps **Manter este telemóvel**. Keep reads version 2 and links from it.
6. Phone B's upload starts.
7. The server stores it over version 2, which phone B's parent never saw. Phone A's change is gone from the cloud copy.

Now the choice remembers the version it described (`LinkPlan`'s `version`), and Keep (`keepAnswer` in `src/backup/answers.ts`) writes nothing when the copy has moved: the screen is put again against the newer copy, with a notice. In the model that is `Keep`'s `ELSE` branch, and the arrow "taps Manter: asked again".

## What the model leaves out

- Sign out, delete account, and several tabs of one phone (the Web Locks and `stillAsked`).
- Copy and Start empty: the model starts with a cloud copy on the server.
- The await inside the sign-in plan: reading the cloud copy and planning are one step.
- At most version 3, and phone B changes its log at most once. Restore is not changed by the fix: restoring a newer copy than the one shown drops nothing from the cloud copy.

## Run it again

```sh
scripts/statechart <repo>/docs/statecharts/cloud-copy/CloudCopy.tla \
  --config <repo>/docs/statecharts/cloud-copy/CloudCopy.cfg \
  --view <repo>/docs/statecharts/cloud-copy/view.mjs \
  --out /tmp/cloud-copy-out
```

`scripts/statechart` is part of the statechart skill (see `docs/statecharts/sleep/README.md`). Or plain TLC: `java -cp tla2tools.jar tlc2.TLC -config CloudCopy.cfg CloudCopy.tla`; expect no violation.
