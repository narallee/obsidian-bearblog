import { diffArrays, diffChars } from "diff";

type Part = { text: string; highlight?: boolean };
type Block = { change?: "added" | "removed"; parts: Part[] };
type Comparison = { local: Block[]; website: Block[] };

function lines(text: string) {
  return text ? text.replace(/\r\n?/g, "\n").split("\n") : [];
}

function changedLines(target: Block[], value: string[], change: "added" | "removed") {
  for (const text of value) target.push({ change, parts: [{ text, highlight: true }] });
}

export function compareText(local: string, website: string): Comparison {
  const result: Comparison = { local: [], website: [] };
  const before = lines(local);
  const after = lines(website);
  // When revisions diverge substantially, show whole lines without an expensive fine-grained diff.
  const changes = diffArrays(before, after, { maxEditLength: 500 });
  if (!changes) {
    changedLines(result.local, before, "removed");
    changedLines(result.website, after, "added");
    return result;
  }
  for (let i = 0; i < changes.length; i++) {
    const chunk = changes[i];
    const next = changes[i + 1];
    if (chunk.removed && next?.added) {
      const count = Math.min(chunk.value.length, next.value.length);
      for (let row = 0; row < count; row++) {
        const left = chunk.value[row], right = next.value[row];
        const edits = diffChars(left, right, { maxEditLength: 128 });
        if (!edits) {
          changedLines(result.local, [left], "removed");
          changedLines(result.website, [right], "added");
          continue;
        }
        result.local.push({ change: "removed", parts: edits.filter(e => !e.added)
          .map(e => ({ text: e.value, highlight: e.removed })) });
        result.website.push({ change: "added", parts: edits.filter(e => !e.removed)
          .map(e => ({ text: e.value, highlight: e.added })) });
      }
      changedLines(result.local, chunk.value.slice(count), "removed");
      changedLines(result.website, next.value.slice(count), "added");
      i++;
    } else if (chunk.removed) changedLines(result.local, chunk.value, "removed");
    else if (chunk.added) changedLines(result.website, chunk.value, "added");
    else if (chunk.value.length) {
      const common = { parts: [{ text: chunk.value.join("\n") }] };
      result.local.push(common);
      result.website.push(common);
    }
  }
  return result;
}

export function renderComparison(parent: HTMLElement, blocks: Block[]) {
  for (const { change, parts } of blocks) {
    const line = parent.createSpan({ cls: "bear-diff-line" });
    if (change) {
      line.addClass("bear-diff-" + change);
      line.createSpan({ cls: "bear-diff-sign", text: change === "added" ? "+" : "−" });
    }
    for (const part of parts) {
      if (!part.text) continue;
      if (part.highlight) line.createEl("mark", { text: part.text });
      else line.appendText(part.text);
    }
  }
}
