/** Which room of the model a device of the XWEB probably is, from its name only. A suggestion: an admin confirms it before anything is shown. */
const tidy = (s: string) => s.toLowerCase().replace(/chiller|chilled|chilling/g, 'chill').replace(/[\s._\-/()#:]+/g, '');
export function suggestRoom(device: string, rooms: readonly string[]): string | null {
  const d = tidy(device), hits = rooms.filter((r) => {
    const k = tidy(r); if (k.length < 3) return false;
    for (let i = d.indexOf(k); i >= 0; i = d.indexOf(k, i + 1)) if (!(/\d$/.test(k) && /\d/.test(d[i + k.length] ?? '')) && !/[a-z]/.test(d[i - 1] ?? '')) return true; // "chill 1" is not "chill 12"
    return false;
  }).sort((a, b) => tidy(b).length - tidy(a).length);
  return hits.length && (hits.length === 1 || tidy(hits[0]).length > tidy(hits[1]).length) ? hits[0] : null;
}
