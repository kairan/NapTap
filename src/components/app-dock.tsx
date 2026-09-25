"use client";

import { Baby, BarChart3, Home, Plus, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AppTab = "home" | "log" | "stats";

export function AppDock({
  tab,
  onTab,
  onAdd,
  onBaby,
}: {
  tab: AppTab;
  onTab: (tab: AppTab) => void;
  onAdd: () => void;
  onBaby: () => void;
}) {
  return (
    <div className="pointer-events-none sticky bottom-0 z-40 flex justify-center px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-2">
      <nav
        aria-label="App"
        className="pointer-events-auto flex items-center gap-1 rounded-full bg-card/90 px-2 py-1.5 ring-1 ring-foreground/8 backdrop-blur-xl"
      >
        <DockButton label="Today" active={tab === "home"} onClick={() => onTab("home")}>
          <Home />
        </DockButton>
        <DockButton label="Log" active={tab === "log"} onClick={() => onTab("log")}>
          <ScrollText />
        </DockButton>
        <Button
          type="button"
          size="icon-lg"
          aria-label="Log something"
          className="size-12 rounded-full"
          onClick={onAdd}
        >
          <Plus />
        </Button>
        <DockButton label="Stats" active={tab === "stats"} onClick={() => onTab("stats")}>
          <BarChart3 />
        </DockButton>
        <DockButton label="Baby" active={false} onClick={onBaby}>
          <Baby />
        </DockButton>
      </nav>
    </div>
  );
}

function DockButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-lg"
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={cn("rounded-full", active && "bg-secondary")}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
