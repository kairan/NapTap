"use client";

import { useState } from "react";
import { MINUTE_MS, type Reminder } from "@/naptap/domain/reminders.ts";
import { failedWith, idle, ok } from "@/naptap/domain/remote.ts";
import { ageLineLong } from "@/naptap/domain/view.ts";
import { RemindersScreen } from "@/naptap/reminders/reminders-screen.tsx";
import type { DueReminderItem } from "@/naptap/reminders/reminder-view.ts";
import { DueRemindersCard } from "@/naptap/today/due-reminders-card.tsx";
import { TodayHeader } from "@/naptap/today/today-header.tsx";
import { RemindersTestProvider } from "@/reminders/reminders-context.tsx";
import type { Reminders } from "@/reminders/use-reminders.ts";
import { ComponentCard, Phone, State } from "./board-parts.tsx";
import { DesignLog, useDesign } from "./design-log.tsx";
import { DESIGN_NOW } from "./fixtures.ts";

const noop = () => {};
const asyncNoop = async () => {};

const SAMPLE_REMINDERS: Reminder[] = [
  { target: { kind: "breast" }, afterMs: 180 * MINUTE_MS, times: [] },
  { target: { kind: "medicine" }, times: ["08:00", "20:00"] },
  { target: { kind: "custom", typeId: "design-bath" }, afterMs: 24 * 60 * MINUTE_MS, times: [] },
];

const CAP_REMINDERS: Reminder[] = [
  { target: { kind: "medicine" }, afterMs: 180 * MINUTE_MS, times: ["08:00", "12:00", "16:00", "20:00"] },
];

function stateOf(patch: Partial<Reminders>): Reminders {
  return {
    status: "on",
    sync: ok(null),
    busy: false,
    failed: false,
    turnOn: asyncNoop,
    turnOff: asyncNoop,
    ...patch,
  };
}

function DueCardPreview() {
  const { locale } = useDesign();
  const initial: DueReminderItem[] = [
    {
      key: "sleep",
      target: { kind: "sleep" },
      name: locale === "pt" ? "Sono" : "Sleep",
      custom: null,
      dueAtMs: DESIGN_NOW.getTime() - 14 * MINUTE_MS,
      ago: locale === "pt" ? "há 14min" : "14min ago",
    },
    {
      key: "breast",
      target: { kind: "breast" },
      name: locale === "pt" ? "Amamentação" : "Feed",
      custom: null,
      dueAtMs: DESIGN_NOW.getTime() - 49 * MINUTE_MS,
      ago: locale === "pt" ? "há 49min" : "49min ago",
    },
  ];
  const [dismissed, setDismissed] = useState<string[]>([]);
  const visible = initial.filter((item) => !dismissed.includes(item.key));
  return (
    <div className="naptap-design-fill">
      <DueRemindersCard
        locale={locale}
        items={visible}
        onOpen={noop}
        onDismiss={(key) =>
          setDismissed((current) => {
            const next = [...current, key];
            return initial.every((item) => next.includes(item.key)) ? [] : next;
          })
        }
      />
    </div>
  );
}

export function RemindersCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="reminders">
      <State label="Hoje header and due card" note="Bell button beside the avatar; due card sits above the history list">
        <div className="naptap-design-fill">
          <TodayHeader
            locale={locale}
            name="Isaac"
            ageLine={ageLineLong({ name: "Isaac", birthDate: "2026-04-22" }, DESIGN_NOW, locale)}
            initial="I"
            onAvatar={noop}
            onReminders={noop}
          />
        </div>
        <DueCardPreview />
      </State>
      <State label="Lembretes page (on)" note="Live: tap a type to open its form">
        <Phone>
          <DesignLog reminders={SAMPLE_REMINDERS}>
            <RemindersTestProvider value={stateOf({ status: "on" })}>
              <RemindersScreen onClose={noop} />
            </RemindersTestProvider>
          </DesignLog>
        </Phone>
      </State>
      <State label="Lembretes page (off, first time)" note="Ligar notificações is the one primary action">
        <Phone>
          <DesignLog reminders={[]}>
            <RemindersTestProvider value={stateOf({ status: "off", sync: idle })}>
              <RemindersScreen onClose={noop} />
            </RemindersTestProvider>
          </DesignLog>
        </Phone>
      </State>
      <State label="Status not confirmed" note="The push service did not answer at start: on or off is not known">
        <Phone>
          <DesignLog reminders={SAMPLE_REMINDERS}>
            <RemindersTestProvider value={stateOf({ status: "unknown", sync: idle })}>
              <RemindersScreen onClose={noop} />
            </RemindersTestProvider>
          </DesignLog>
        </Phone>
      </State>
      <State label="iPhone Safari tab" note="Needs home screen; list stays editable">
        <Phone>
          <DesignLog reminders={SAMPLE_REMINDERS}>
            <RemindersTestProvider value={stateOf({ status: "needs-install", sync: idle })}>
              <RemindersScreen onClose={noop} />
            </RemindersTestProvider>
          </DesignLog>
        </Phone>
      </State>
      <State label="Upload failed" note="Coral notice with Tentar de novo">
        <Phone>
          <DesignLog reminders={SAMPLE_REMINDERS}>
            <RemindersTestProvider value={stateOf({ status: "on", sync: failedWith("failed", noop) })}>
              <RemindersScreen onClose={noop} />
            </RemindersTestProvider>
          </DesignLog>
        </Phone>
      </State>
      <State label="Type form (4-time cap)" note="Live: spin wheels or remove a time">
        <Phone>
          <DesignLog reminders={CAP_REMINDERS}>
            <RemindersTestProvider value={stateOf({ status: "on" })}>
              <RemindersScreen onClose={noop} initialTarget={{ kind: "medicine" }} />
            </RemindersTestProvider>
          </DesignLog>
        </Phone>
      </State>
    </ComponentCard>
  );
}
