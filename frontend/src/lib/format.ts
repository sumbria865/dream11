export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export const uid = () => Math.random().toString(36).slice(2, 10);
export const fmt1 = (n: number | null | undefined) => (n === null || n === undefined ? "n/a" : n.toFixed(1));
export const leadSentence = (text: string) => {
  const end = text.search(/[.!?](?=\s|$)/);
  return end < 0 ? text : text.slice(0, end + 1);
};
