"use client";

import { LogButton } from "@/motion/log-button.tsx";
import { DayScreen } from "@/naptap/day/day-screen.tsx";
import { registerOrbLabel, registerTitleLabel } from "@/naptap/day/journal-labels.ts";
import { DayViewSwitch } from "@/naptap/day/view-switch";
import { t } from "@/naptap/i18n.ts";
import { EditEntryScreen } from "@/naptap/logger/edit-entry-screen.tsx";
import { startOfDay } from "@/naptap/domain/time.ts";
import { RecentList } from "@/naptap/today/recent-list.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { ComponentCard, Phone, State, Step, Steps } from "./board-parts.tsx";
import { ConfirmActs, SheetMirror } from "./content-sheets.tsx";
import { DesignLog, useDesign } from "./design-log.tsx";
import { DESIGN_NOW, designState, todayView } from "./fixtures.ts";
import { LiveShell } from "./live-screens.tsx";
import { AfterFailedSave, TabBar } from "./navigation.tsx";

const noop = () => {};

function ListCrop({ rows = 3 }: { rows?: number }) {
  const { locale } = useDesign();
  const store = designState("idle", locale);
  return (
    <div className="naptap-home naptap-design-crop">
      <RecentList locale={locale} items={todayView(store).recent.slice(0, rows)} onEdit={noop} onStop={noop} onSeeDay={noop} />
    </div>
  );
}

function Logger({ entryId }: { entryId: string }) {
  return (
    <Phone>
      <DesignLog>
        <EditEntryScreen entryId={entryId} onClose={noop} />
      </DesignLog>
    </Phone>
  );
}

export function EditFlow() {
  return (
    <ComponentCard id="flow-edit" wide>
      <Steps>
        <Step n={1} caption="A tap on a row of the list (here, the diaper at 16:40) opens its logger.">
          <ListCrop />
        </Step>
        <Step n={2} caption="The logger page slides in over the shell; the tab bar is gone. Voltar is top left, Guardar in the dock.">
          <Logger entryId="design-diaper-1640" />
        </Step>
        <Step n={3} caption="Guardar writes to this phone, then the page slides away and the row shows the change.">
          <ListCrop />
        </Step>
        <Step n={4} caption="If the phone could not write, the page stays open and says so above Guardar. Nothing changed.">
          <Phone>
            <AfterFailedSave change>
              <EditEntryScreen entryId="design-diaper-1640" onClose={noop} />
            </AfterFailedSave>
          </Phone>
        </Step>
      </Steps>
    </ComponentCard>
  );
}

export function DiscardFlow() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="flow-discard" wide>
      <Steps>
        <Step n={1} caption="A parent changes a field on a logger page (here, the medicine's dose).">
          <Logger entryId="sample-medicine-1354" />
        </Step>
        <Step n={2} caption="Voltar asks first: a sheet over the dimmed page says Alterações por guardar.">
          <Phone>
            <DesignLog>
              <EditEntryScreen entryId="sample-medicine-1354" onClose={noop} />
            </DesignLog>
            <SheetMirror title={t(locale, "discard.title")} confirmLayer={false}>
              <ConfirmActs first={t(locale, "discard.discard")} second={t(locale, "discard.save")} />
            </SheetMirror>
          </Phone>
        </Step>
        <Step n={3} caption="Descartar leaves with nothing saved; Guardar saves, then leaves; Voltar again goes back to the form.">
          <ListCrop rows={2} />
        </Step>
      </Steps>
      <State label="Try it" note="The real logger: change the dose, then tap the back arrow">
        <Logger entryId="sample-medicine-1354" />
      </State>
    </ComponentCard>
  );
}

function DayWithNav({ sheetOpen }: { sheetOpen: boolean }) {
  const { locale } = useDesign();
  return (
    <Phone>
      <DesignLog>
        <DayScreen
          day={startOfDay(DESIGN_NOW)}
          onEdit={noop}
          onOpenLogger={noop}
          onAvatar={noop}
          onSelectDay={noop}
          onQuickLog={noop}
          viewSwitch={<DayViewSwitch locale={locale} view="day" onView={noop} />}
        />
      </DesignLog>
      {sheetOpen ? (
        // Mirrors the sheet of src/naptap/day/add-sheet.tsx. Its .is-open-sheet is left out on
        // purpose: on this page it would hide every tab bar on the board.
        <SheetMirror title={t(locale, "journal.add")} confirmLayer={false}>
          <div className="naptap-add-grid" lang={locale}>
            {(["sleep", "breast", "diaper", "medicine", "health"] as const).map((kind) => (
              <LogButton key={kind} className={`naptap-add-card naptap-kind-${kind}`}>
                <span className="naptap-add-card-icon">
                  <ActivityGlyph kind={kind} size="row" />
                </span>
                <span>
                  {kind === "sleep" || kind === "breast" ? registerOrbLabel(locale, kind) : registerTitleLabel(locale, kind)}
                </span>
              </LogButton>
            ))}
          </div>
        </SheetMirror>
      ) : (
        <TabBar current="day" />
      )}
    </Phone>
  );
}

export function SheetFlow() {
  return (
    <ComponentCard id="flow-sheet" wide>
      <Steps>
        <Step n={1} caption="Dia with the tab bar over the journal, and the + at the bottom right.">
          <DayWithNav sheetOpen={false} />
        </Step>
        <Step n={2} caption="The + opens the add sheet. The bar hides and leaves the tab order; focus stays in the sheet.">
          <DayWithNav sheetOpen />
        </Step>
        <Step n={3} caption="The whole app over a log in memory. Open Dia, then +; close the sheet to use the board again.">
          <LiveShell />
        </Step>
      </Steps>
    </ComponentCard>
  );
}
