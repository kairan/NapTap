import { changed, refused, unchanged, type Change } from "../change.ts";
import type { BabyProfile, LogState } from "../types.ts";
import { isBirthDate, startOfDay } from "@/naptap/domain/time.ts";
import { isStoredText, NAME_MAX_LENGTH } from "./shared.ts";

export function saveBaby(
  state: LogState,
  baby: BabyProfile,
  today: Date,
): Change {
  // The name may be empty; the sheet trims it.
  const { name } = baby;
  if (!isStoredText(name, NAME_MAX_LENGTH)) return refused("log.invalid");
  let birthDate = state.baby.birthDate;
  if (baby.birthDate && isBirthDate(baby.birthDate)) {
    const [year, month, day] = baby.birthDate.split("-").map(Number);
    const candidate = new Date(year, month - 1, day);
    if (candidate.getTime() <= startOfDay(today).getTime()) {
      birthDate = baby.birthDate;
    }
  }
  // A birth date that cannot be kept (ahead of today) leaves the stored one: the sheet reads the
  // stored date back and says so (baby.futureDate).
  if (name === state.baby.name && birthDate === state.baby.birthDate) return unchanged;
  return changed({ ...state, baby: { name, birthDate } });
}
