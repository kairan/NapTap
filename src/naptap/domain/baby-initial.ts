export function babyInitial(name: string): string | null {
  const trimmed = name.trim();
  return trimmed ? trimmed[0]!.toUpperCase() : null;
}
