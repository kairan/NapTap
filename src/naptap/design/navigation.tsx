"use client";

import { CalendarDays, Check, Home, Moon, User } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DayHeader } from "@/naptap/day/day-header.tsx";
import { journalTitle } from "@/naptap/day/journal-labels.ts";
import { JournalWeek } from "@/naptap/day/journal-week.tsx";
import { DayViewSwitch, type DayView } from "@/naptap/day/view-switch";
import { t } from "@/naptap/i18n.ts";
import { EditEntryScreen } from "@/naptap/logger/edit-entry-screen.tsx";
import { GonePage } from "@/naptap/logger/edit-frame.tsx";
import { NewEntryScreen } from "@/naptap/logger/new-entry-screen.tsx";
import { dayKey } from "@/naptap/domain/time.ts";
import { ComponentCard, Phone, State } from "./board-parts.tsx";
import { DesignLog, useDesign } from "./design-log.tsx";
import { DESIGN_NOW, todayView, designState } from "./fixtures.ts";

const noop = () => {};

type Tab = "today" | "day" | "routine" | "account";

// Mirrors the <nav> in src/naptap/shell.tsx, which AppShell draws inline with its own tab
// state; the classes and attributes are the same, so shell.css styles it as the app does. The
// whole shell, live, is in Flows.
export function TabBar({ current }: { current: Tab | null }) {
  const { locale } = useDesign();
  const tabs: { tab: Tab; icon: ReactNode; label: string }[] = [
    { tab: "today", icon: <Home aria-hidden="true" />, label: t(locale, "nav.today") },
    { tab: "day", icon: <CalendarDays aria-hidden="true" />, label: t(locale, "day.strip") },
    { tab: "routine", icon: <Moon aria-hidden="true" />, label: t(locale, "nav.routine") },
    { tab: "account", icon: <User aria-hidden="true" />, label: t(locale, "nav.account") },
  ];
  return (
    <nav className="naptap-nav" aria-label={t(locale, "nav.label")}>
      {tabs.map(({ tab, icon, label }) => (
        <button key={tab} type="button" aria-current={current === tab ? "page" : undefined}>
          {icon}
          {label}
        </button>
      ))}
    </nav>
  );
}

export function TabBarCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="tab-bar">
      {(["today", "day", "routine", "account"] as const).map((tab) => (
        <State key={tab} label={`${tab === "today" ? "Hoje" : tab === "day" ? "Dia" : tab === "routine" ? "Rotina" : "Conta"} current`}>
          <Phone size="short">
            <TabBar current={tab} />
          </Phone>
        </State>
      ))}
      <State label="Sheet open" note="Not drawn: .sky:has(.is-open-sheet) hides it. Try the + in Flows">
        <Phone size="short">
          <div className="naptap-sheet-bg" aria-hidden="true" />
          <div className="naptap-sheet naptap-design-sheet-peek">
            <div className="naptap-grab" />
            <h2>{t(locale, "journal.add")}</h2>
          </div>
        </Phone>
      </State>
    </ComponentCard>
  );
}

export function ViewSwitchCard() {
  const { locale } = useDesign();
  const [view, setView] = useState<DayView>("day");
  const heading = journalTitle(DESIGN_NOW, DESIGN_NOW, locale);
  return (
    <ComponentCard id="view-switch">
      <State label="On Diário" note="Opens Semana">
        <DayViewSwitch locale={locale} view="day" onView={noop} />
      </State>
      <State label="On Semana" note="Opens Diário">
        <DayViewSwitch locale={locale} view="week" onView={noop} />
      </State>
      <State label="In Dia's header" note={`Live: showing ${view === "day" ? "Diário" : "Semana"}`}>
        <div className="naptap-journal naptap-design-fill">
          <DayHeader
            locale={locale}
            title={heading.title}
            isToday={heading.today}
            name="Isaac"
            initial="I"
            viewSwitch={<DayViewSwitch locale={locale} view={view} onView={setView} />}
            onAvatar={noop}
          />
        </div>
      </State>
    </ComponentCard>
  );
}

export function LoggerHeaderCard() {
  return (
    <ComponentCard id="logger-header">
      <State label="New entry" note="Back only: nothing to remove yet">
        <Phone>
          <DesignLog>
            <NewEntryScreen target={{ kind: "medicine" }} onClose={noop} />
          </DesignLog>
        </Phone>
      </State>
      <State label="Existing entry" note="Back and trash">
        <Phone>
          <DesignLog>
            <EditEntryScreen entryId="sample-medicine-1354" onClose={noop} />
          </DesignLog>
        </Phone>
      </State>
    </ComponentCard>
  );
}

/**
 * Taps the page's Guardar once it is drawn, against a log that refuses every save: what a parent
 * sees when the phone could not write. The form's own message, not a copy of it. The tap lives
 * inside the log, so a log drawn again (a new sky or language) is tapped again.
 */
export function AfterFailedSave({ change = false, children }: { change?: boolean; children: ReactNode }) {
  return (
    <DesignLog failSaves>
      <TapSave change={change}>{children}</TapSave>
    </DesignLog>
  );
}

/**
 * `change` first picks a choice that is not pressed (a diaper's kind): Guardar on an untouched
 * entry has nothing to write, so it would never reach the write that fails.
 */
function TapSave({ change, children }: { change: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Picked, then saved on the render after, so Guardar reads the new choice. No timer: the
  // screenshots freeze the clock. Each step runs once, though development runs effects twice.
  const [picked, setPicked] = useState(!change);
  const done = useRef({ pick: false, save: false });
  useEffect(() => {
    if (picked || done.current.pick) return;
    done.current.pick = true;
    ref.current?.querySelector<HTMLButtonElement>('.naptap-edit-choices button[aria-pressed="false"]')?.click();
    setPicked(true);
  }, [picked]);
  useEffect(() => {
    if (!picked || done.current.save) return;
    done.current.save = true;
    ref.current?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
  }, [picked]);
  return (
    <div ref={ref} className="naptap-design-screen">
      {children}
    </div>
  );
}

export function DockCard() {
  const { locale } = useDesign();
  const removed = designState("idle", locale).entries.find((entry) => entry.id === "design-diaper-1640") ?? null;
  return (
    <ComponentCard id="dock">
      <State label="Guardar alone">
        <div className="naptap-edit naptap-design-dock">
          <div className="naptap-edit-form">
            <div className="naptap-edit-dock">
              <button type="button" className="naptap-button naptap-button-primary naptap-edit-save">
                <Check aria-hidden="true" size={18} strokeWidth={2.25} />
                {t(locale, "timer.save")}
              </button>
            </div>
          </div>
        </div>
      </State>
      <State label="Actions and Guardar" note="New diaper: the conditions dock above Guardar">
        <Phone>
          <DesignLog>
            <NewEntryScreen target={{ kind: "diaper" }} onClose={noop} />
          </DesignLog>
        </Phone>
      </State>
      <State label="Refused save" note="The phone could not write: the page stays, the problem sits above Guardar">
        <Phone>
          <AfterFailedSave change>
            <EditEntryScreen entryId="design-diaper-1640" onClose={noop} />
          </AfterFailedSave>
        </Phone>
      </State>
      <State label="Waits for another timer" note="A finished sleep while another runs: Retomar is off, and the note says why">
        <Phone>
          <DesignLog scenario="sleeping">
            <EditEntryScreen entryId="sample-sleep-1448" onClose={noop} />
          </DesignLog>
        </Phone>
      </State>
      <State label="New, with one running" note="A new sleep while another runs: no Iniciar, the note says why, and Guardar is the primary">
        <Phone>
          <DesignLog scenario="sleeping">
            <NewEntryScreen target={{ kind: "sleep" }} onClose={noop} />
          </DesignLog>
        </Phone>
      </State>
      <State label="Removed elsewhere" note="Another tab removed the entry: the page stays, says so, and has nothing to save">
        <Phone>
          <DesignLog>
            <GonePage what="entry" entry={removed} type={null} eventTypes={[]} locale={locale} onClose={noop} />
          </DesignLog>
        </Phone>
      </State>
    </ComponentCard>
  );
}

export function DayPickerCard() {
  const { locale } = useDesign();
  const store = designState("idle", locale);
  const { journal } = todayView(store);
  const [active, setActive] = useState(dayKey(DESIGN_NOW));
  return (
    <ComponentCard id="day-picker">
      <State label="Today picked" note="Live: tap another day">
        <div className="naptap-journal naptap-design-fill">
          <JournalWeek locale={locale} week={journal.week} activeKey={active} onSelectDay={setActive} />
        </div>
      </State>
    </ComponentCard>
  );
}
