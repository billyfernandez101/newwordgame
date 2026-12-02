/** Player-facing messages produced by core logic. Plain, short, no apologies. */
export const COPY = {
  invalid: 'Not a valid answer for this prompt.',
  excludedDefault: "{answer} doesn't count for this prompt.",
} as const;

export function fillAnswer(template: string, answer: string): string {
  return template.replace(/\{answer\}/g, answer);
}
