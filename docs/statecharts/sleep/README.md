# Sono no NapTap

A statechart of the sleep log as the app actually writes it. The words on the arrows are the ones on the screen (pt-PT). TLC found one broken rule. This note reports it. It does not change the app.

## Decision (5 November 2026): allow it, warn only

The product owner chose to keep overlapping sleeps allowed. NapTap saves what the parent typed, exactly as before, and the sleep edit page (and the new-sleep page) shows a quiet line, "Sobrepõe-se a outro sono (10:18 – 10:52).", while the times on the form run over another sleep. Nothing is refused, clamped, trimmed or confirmed, no other sleep changes, and the day's sleep total still counts each sleep in full. The ways in below stay open on purpose, so `NoOverlappingSleeps` is a known, accepted break of the model. The warning is `overlappingSleeps` in `src/naptap/domain/log/sleep.ts`.

## What the boxes are

| Box | What the parent is looking at |
| --- | --- |
| Acordado | Início, nothing asleep, no feed running |
| Painel do sono | The Sono panel is open, or the new-sleep sheet, and nothing is asleep |
| A dormir | One sleep is open. Nap and night share this box: the start hour decides the name (07–18 is a soneca, otherwise a noite) |
| Sono com pausa | That open sleep was resumed, so it carries the gap it stood stopped |
| A mamar | A feed is running and no sleep is open |
| A mamar enquanto dorme | A feed is running during the open sleep. Starting a feed does not stop the sleep |
| Sono guardado | At least one finished sleep, and nothing is open |
| Horário por guardar | The edit sheet has a new start or a new end that is not written yet |
| Alterações por guardar | Voltar on that sheet asked whether to keep the edit |
| Sonos sobrepostos | Two sleeps cover the same time. This is the broken state |

Touching intervals are not an overlap: one may end at the instant the next starts. That is the same test as `decideTimer` in `src/inbox/apply.ts`.

## The broken rule

`NoOverlappingSleeps` fails. The other rules TLC checks hold: the log stays well typed, at most one sleep is open, Acordou does nothing unless one is open, an end is never before its start, and a pause is kept only when the sleep has length. TLC found no deadlock. `NoStopWithoutStart` is not a tautology: with the `OpenIndex # 0` guard taken off `Acordou`, TLC breaks it.

`PauseFitsInTheSleep` checks only half of that rule. It catches **Retomar** storing a pause with no gap: TLC breaks it if **Retomar** always sets a pause. It does not test the check in **Guardar** that refuses a pause longer than the sleep. The model never moves a start later or an end earlier, so no action shortens a sleep, and TLC stays green with that check removed.

TLC reached 484 states and 1481 steps. The chart draws 10 states and 36 arrows. 205 steps stay inside one box and are not drawn. The view hides 763 more.

The shortest break is eight taps, and the same steps fail against the functions in `src/naptap/domain/log/` (`sleep.ts` for start, stop, resume and `saveSleep`, `shared.ts` for `intervalProblem`):

1. Open the Sono panel and tap **Dormir agora** at 00:00 (a noite).
2. Time passes to 08:00. Tap **Acordou**. The night is saved as 00:00–08:00.
3. Tap **Dormir agora** again. The new sleep starts at 08:00 and is still open, so it only touches the night.
4. Tap **Mais detalhes**, move **Começou** back to 00:00, and tap **Guardar**.

`saveSleep` on an open sleep accepts any past start (`intervalProblem` refuses only a start ahead of the clock) and never compares the other sleeps. The open sleep is now 00:00–now, which covers the night. A replay of `startSleep`, `stopSleep` and `saveSleep` produced that overlap.

Two more ways into the same box:

- **Retomar.** `resumeSleep` only checks that the chosen sleep is stopped and that none is open. Reopening an earlier sleep extends it to now, so it covers a later one. On the chart, **Retomar** from **Sono guardado** and from **Horário por guardar** both reach **Sonos sobrepostos**. The clock in the model stops at 08:00, so the clearest case is outside those two hours and was replayed on the real functions: sleep A 00:00–08:00, sleep B 08:00–20:00, **Retomar** A at 20:00. A is open from 00:00 to now (the gap is stored as `pausedMs`) and covers B.
- **A later end.** Moving the end of a finished sleep forward is in the model (`MudaFim`) but its arrow is hidden, so the chart does not draw "atrasas o fim". **Guardar** from **Horário por guardar** writes that edit too. Replayed: 00:00–08:00 and 08:00–12:00, then save the first end as 12:00. They overlap. `saveSleep` accepts the times and does not look at the neighbour.

The assistant inbox refuses a second open sleep and an overlap of the same kind. The parent's edit sheet and **Retomar** do not use that check.

What does hold, on these actions and in the replay: a second **Dormir agora** while one sleep is open changes nothing; **Acordou** with nothing open changes nothing; **Descartar** writes nothing; a feed can run on Início while a sleep is open.

## What the model leaves out

- At most two sleeps and two hours (00:00 and 08:00). A third start is disabled. A three-hour clock was 4586 states, past the 500-state chart budget, so only the bug path would have been drawn.
- The sleep form is not opened while a feed is already running. Feeding beside an open sleep on Início is still in the chart.
- A pause is "has a pause", not a number of milliseconds. The app clamps `pausedMs` to the span.
- Typing in a sleep that already ended, from the + of Hoje or Dia. It is allowed with another sleep running (one more way to overlap, with the same warning), and starts nothing.
- Notes, a failed save, and a hand-edited log with two open sleeps are out. `latestOpen` is what the app uses for that last case.
- Time does not pass inside a form.
- Removing a sleep is modelled and then hidden. It does not create an overlap.

## Arrows the chart does not draw

The remove confirm (ask, keep, delete), moving the end on its own, opening a saved row when that does not change the box, starting a feed from a box other than **Acordado**, **A dormir** or **Sono com pausa**, and **Voltar** or **fechar** when the box stays the same. **Mais detalhes** stays labelled: it is on the shortest path to the bug. Hiding any more would drop the discard question, the pause, the feed, or the second way into the overlap.

## Run it again

The spec is `Sleep.tla`, the config is `Sleep.cfg`, the labels are `view.mjs`.

**Check the model.** Get `tla2tools.jar` from the [TLA+ releases](https://github.com/tlaplus/tlaplus/releases) (it needs a Java 11+ runtime), then, from this directory:

```sh
java -cp tla2tools.jar tlc2.TLC -continue Sleep.tla
```

Expect `1482 states generated, 484 distinct states found` and `Invariant NoOverlappingSleeps is violated` many times: that is the result above, not a fault. With `-continue` TLC keeps exploring after a violation and exits 0, so read the output, not the exit code. Without `-continue` it stops at the first violation, prints the shortest trace, and exits 12.

**Redraw the chart.** `scripts/statechart` is not in this repo. It is part of the [statechart](https://github.com/backnotprop/pstack) skill, so run it from a pstack checkout with `mise` on `PATH` (the first run installs Temurin 25 and TLC), pointing at this repo's files by absolute path (`<repo>` is the path to this checkout):

```sh
rm -rf /tmp/sleep-out
scripts/statechart <repo>/docs/statecharts/sleep/Sleep.tla \
  --view <repo>/docs/statecharts/sleep/view.mjs \
  --out /tmp/sleep-out
```

Exit 1 means a rule broke, which is the result above. Pass a new empty `--out` directory. `chart.svg` next to `chart.mmd` was rendered with pele 1.9.0.
