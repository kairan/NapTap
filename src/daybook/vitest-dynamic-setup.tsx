import type { ComponentType } from "react";
import { beforeAll, vi } from "vitest";

// The shell splits its screens into chunks with next/dynamic (sky-shell.tsx). A test clicks and
// asserts at once, so the chunks load before the first test and render without a Suspense step.
const loading: Promise<unknown>[] = [];

vi.mock("next/dynamic", () => ({
  default: <P extends object>(load: () => Promise<ComponentType<P>>) => {
    let Loaded: ComponentType<P> | null = null;
    loading.push(load().then((component) => (Loaded = component)));
    return function Dynamic(props: P) {
      return Loaded ? <Loaded {...props} /> : null;
    };
  },
}));

beforeAll(() => Promise.all(loading));
