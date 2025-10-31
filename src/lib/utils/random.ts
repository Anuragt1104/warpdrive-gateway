export function randomId(prefix?: string) {
  const base =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(16).slice(2);

  return prefix ? `${prefix}-${base}` : base;
}