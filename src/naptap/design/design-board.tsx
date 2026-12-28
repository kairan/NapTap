"use client";

import { useState, useSyncExternalStore } from "react";
import { LogMotionRoot } from "@/motion/root.tsx";
import { skyPhase, type SkyAppearance } from "@/naptap/domain/appearance.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { t } from "@/naptap/i18n.ts";
import { Section } from "./board-parts.tsx";
import { SECTION_TITLES } from "./catalog.ts";
import { ButtonCard, ChoiceCard, IconButtonCard, OrbCard, SideCard } from "./content-buttons.tsx";
import { NoticesCard, RowsCard, WheelsCard } from "./content-forms.tsx";
import { EventColourCard, GlyphCard, SleepKindCard, SwitchCard } from "./content-glyphs.tsx";
import { FilterChipCard, LiveCard, RecentCard, SleepCardsCard, StateCard } from "./content-lists.tsx";
import { PanelCard } from "./content-panels.tsx";
import { DayPlanCardStates, DayRoutineCard, RoutineFiguresCard } from "./content-plan.tsx";
import { RemindersCard } from "./content-reminders.tsx";
import { AvatarCard, EmptyCard, SkyPickerCard } from "./content-screens.tsx";
import { SignInCard } from "./content-sign-in.tsx";
import { ConfirmCard, DiscardCard, NoticeCard, PickerCard } from "./content-sheets.tsx";
import { DesignContext } from "./design-log.tsx";
import { DiscardFlow, EditFlow, SheetFlow } from "./flows-logger.tsx";
import { OneTapFlow, TimerFlow } from "./flows-today.tsx";
import { ColourCard, SkiesCard } from "./foundations-colour.tsx";
import { FocusCard, MinimumsCard, MotionCard, SpringsCard } from "./foundations-motion.tsx";
import { DepthCard, RadiusCard, SpaceCard, TypeCard } from "./foundations-type.tsx";
import { DayPickerCard, DockCard, LoggerHeaderCard, TabBarCard, ViewSwitchCard } from "./navigation.tsx";

const SKIES: SkyAppearance[] = ["dawn", "day", "dusk", "night"];
const LOCALES: Locale[] = ["pt", "en"];

const subscribeNothing = () => () => {};

/**
 * The board only draws in the browser: its sheets portal into the page, its swatches read the
 * loaded stylesheets, and its clock is local time, which the server's need not share.
 */
function useInBrowser(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

export function DesignBoard({ initialSky }: { initialSky?: SkyAppearance }) {
  const inBrowser = useInBrowser();
  const [sky, setSky] = useState<SkyAppearance>(() => initialSky ?? skyPhase(new Date()));
  const [locale, setLocale] = useState<Locale>("pt");
  if (!inBrowser) return <div className="naptap sky sky-night naptap-design" />;

  return (
    <DesignContext.Provider value={{ locale, sky }}>
      <LogMotionRoot night={sky === "night"}>
        <div className={`naptap sky sky-${sky} naptap-design`} data-testid="design-board" lang={locale}>
          <header className="naptap-design-bar">
            <h1 className="naptap-serif">NapTap design</h1>
            <div className="naptap-design-bar-group" role="group" aria-label="Sky">
              {SKIES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className="naptap-design-toggle"
                  aria-pressed={sky === option}
                  onClick={() => setSky(option)}
                >
                  {t(locale, `sky.theme.${option}`)}
                </button>
              ))}
            </div>
            <div className="naptap-design-bar-group" role="group" aria-label="Language">
              {LOCALES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className="naptap-design-toggle"
                  aria-pressed={locale === option}
                  onClick={() => setLocale(option)}
                >
                  {option}
                </button>
              ))}
            </div>
            <nav className="naptap-design-links" aria-label="Sections">
              {Object.entries(SECTION_TITLES).map(([id, title]) => (
                <a key={id} href={`#${id}`}>
                  {title}
                </a>
              ))}
            </nav>
          </header>

          <div className="naptap-design-main">
            <p className="naptap-design-lede">
              Every reusable piece of NapTap, drawn by the app&apos;s own components and stylesheets over a fixed log
              (the Isaac sample day at 18:04 on 28 September 2026, in memory: nothing here reads or writes your log).
              Pick a sky and a language above; tap anything marked live.
            </p>

            <Section id="foundations" title={SECTION_TITLES.foundations} intro="Tokens from src/naptap/tokens.css, read from the page's stylesheets as the browser resolves them.">
              <SkiesCard />
              <ColourCard />
              <TypeCard />
              <SpaceCard />
              <RadiusCard />
              <DepthCard />
              <MotionCard />
              <SpringsCard />
              <FocusCard />
              <MinimumsCard />
            </Section>

            <Section id="navigation" title={SECTION_TITLES.navigation} intro="How a parent moves: the tab bar, Dia's two views, a logger page's header and dock, and the day chips.">
              <TabBarCard />
              <ViewSwitchCard />
              <LoggerHeaderCard />
              <DockCard />
              <DayPickerCard />
            </Section>

            <Section id="content" title={SECTION_TITLES.content} intro="The pieces screens are built from, each in every state the app can put it in.">
              <ButtonCard />
              <ChoiceCard />
              <SideCard />
              <IconButtonCard />
              <OrbCard />
              <PanelCard />
              <RecentCard />
              <StateCard />
              <SleepCardsCard />
              <DayPlanCardStates />
              <RoutineFiguresCard />
              <LiveCard />
              <DayRoutineCard />
              <FilterChipCard />
              <GlyphCard />
              <SleepKindCard />
              <EventColourCard />
              <RowsCard />
              <WheelsCard />
              <SwitchCard />
              <NoticesCard />
              <ConfirmCard />
              <DiscardCard />
              <PickerCard />
              <NoticeCard />
              <EmptyCard />
              <AvatarCard />
              <SkyPickerCard />
              <SignInCard />
              <RemindersCard />
            </Section>

            <Section id="flows" title={SECTION_TITLES.flows} intro="The paths that matter most, frame by frame, each frame the app's own rendering of the log after the step before.">
              <OneTapFlow />
              <TimerFlow />
              <EditFlow />
              <DiscardFlow />
              <SheetFlow />
            </Section>
          </div>
        </div>
      </LogMotionRoot>
    </DesignContext.Provider>
  );
}
