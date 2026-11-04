import type { ActivityKind } from "@/naptap/domain/types.ts";

export type LoggerTarget =
  | { kind: ActivityKind; editId: string | null }
  | { kind: "custom"; typeId: string; editId: string | null }
  | { kind: "new-type" };
