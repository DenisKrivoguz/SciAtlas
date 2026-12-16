import { vocabulary } from "../desktop/topicMatch.cjs";
export function topics(papers: string[]) {
  return Array.from(vocabulary as Map<string, RegExp>)
    .map(([label, re]) => ({
      label,
      count: papers.filter((t) => re.test(t)).length,
    }))
    .filter((t) => t.count)
    .sort((a, b) => b.count - a.count)
    .map((t) => t.label);
}
