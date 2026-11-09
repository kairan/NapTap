import type { BabyProfile, LogState } from "../types.ts";
import { isBirthDate, startOfDay } from "@/naptap/domain/time.ts";
import { trimName } from "./shared.ts";

export function saveBaby(
  state: LogState,
  baby: BabyProfile,
  today: Date,
): LogState {
  const name = trimName(baby.name);
  let birthDate = state.baby.birthDate;
  if (baby.birthDate && isBirthDate(baby.birthDate)) {
    const [year, month, day] = baby.birthDate.split("-").map(Number);
    const candidate = new Date(year, month - 1, day);
    if (candidate.getTime() <= startOfDay(today).getTime()) {
      birthDate = baby.birthDate;
    }
  }
  return { ...state, baby: { name, birthDate } };
}
