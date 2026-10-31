import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Candeeiro de ruído branco",
  robots: { index: false },
};

// A hidden prototype of the sleep chart. It is not linked from the daybook.
export default function PrototipoSonoPage() {
  return (
    <iframe
      title="Candeeiro de ruído branco"
      src="/prototypes/candeeiro.html"
      className="h-dvh w-full border-0"
    />
  );
}
