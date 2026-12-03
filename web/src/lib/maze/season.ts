/** F-32 (12-03): the winter decorations of the study (tree, garland, wreath, presents, snow) — December to February in Seoul. */
export function winterDecor(now: Date): boolean {
  const month = new Date(now.getTime() + 9 * 3600_000).getUTCMonth() + 1;
  return month === 12 || month <= 2;
}
