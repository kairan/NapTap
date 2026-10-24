"use client";

import { createContext, useContext } from "react";
import type { CloudCopy } from "./use-cloud-copy.ts";

export const CloudCopyContext = createContext<CloudCopy | null>(null);

/** The cloud copy state, or null outside CloudCopyProvider. */
export function useCloudCopyState(): CloudCopy | null {
  return useContext(CloudCopyContext);
}
