/**
 * Normalize player input and every name/alias/near-miss the same way:
 * NFD + strip diacritics, lowercase, "&" → " and ", . , ' - → space,
 * collapse whitespace, trim, drop a leading "the ".
 */
export function normalize(input: string): string {
  let s = input.normalize('NFD').replace(/\p{M}/gu, '');
  s = s.toLowerCase();
  s = s.replace(/&/g, ' and ');
  // Curly apostrophes and en/em dashes come from phone keyboards; treat them like their plain forms.
  s = s.replace(/[.,'’‘\-–—]/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  if (s.startsWith('the ')) s = s.slice(4);
  return s;
}
