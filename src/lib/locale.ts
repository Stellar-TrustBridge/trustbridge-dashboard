export function getActiveLocale(localeCookie?: string): string {
  if (!localeCookie) return "en";

  try {
    return Intl.getCanonicalLocales(localeCookie)[0] ?? "en";
  } catch {
    return "en";
  }
}
