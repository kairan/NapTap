export const NOTE_MAX_LENGTH = 3000;

export function noteCounterLabel(length: number): string {
  return `${Math.min(length, NOTE_MAX_LENGTH)}/${NOTE_MAX_LENGTH}`;
}
