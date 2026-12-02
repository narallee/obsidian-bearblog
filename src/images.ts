import { localImagePath } from "./notes.ts";
import { parser } from "@lezer/markdown";

type ImageRef = {
  from: number;
  to: number;
  path: string;
  replace: (url: string) => string;
};
export function imageReferences(source: string, resolvePath = localImagePath) {
  const tree = parser.parse(source);
  const refs: ImageRef[] = [];
  const definitions = new Map<string, { link: string; title: string }>();
  const normalize = (label: string) =>
    label.trim().replace(/\s+/g, " ").toLowerCase();
  tree.iterate({
    enter({ name, node }) {
      if (name !== "LinkReference") return;
      const key = node.getChild("LinkLabel"),
        url = node.getChild("URL");
      if (!key || !url) return;
      const label = normalize(source.slice(key.from + 1, key.to - 1));
      const title = node.getChild("LinkTitle");
      if (!definitions.has(label))
        definitions.set(label, {
          link: source.slice(url.from, url.to),
          title: title ? " " + source.slice(title.from, title.to) : "",
        });
    },
  });
  tree.iterate({
    enter({ node, name, from, to }) {
      if (name !== "Image") return;
      const original = source.slice(from, to);
      if (original.startsWith("![[") && original.endsWith("]]")) {
        const [link, label] = original.slice(3, -2).split("|");
        const path = resolvePath(link);
        if (!path) return;
        const alt = (label ?? path.split("/").pop() ?? "").replace(
          /[[\]\\]/g,
          "\\$&",
        );
        refs.push({ from, to, path, replace: (url) => `![${alt}](${url})` });
        return false;
      }
      const target = node.getChild("URL");
      if (target) {
        const path = resolvePath(
          source.slice(target.from, target.to).replace(/^<|>$/g, ""),
        );
        if (path)
          refs.push({
            from: target.from,
            to: target.to,
            path,
            replace: (url) => url,
          });
        return false;
      }
      const label = node.getChild("LinkLabel");
      const marks = node.getChildren("LinkMark");
      if (marks.length < 2) return false;
      const alt = source.slice(marks[0].to, marks[1].from);
      const key = label
        ? source.slice(label.from + 1, label.to - 1) || alt
        : alt;
      const definition = definitions.get(normalize(key));
      if (!definition) return false;
      const path = resolvePath(definition.link.replace(/^<|>$/g, ""));
      if (path)
        refs.push({
          from,
          to,
          path,
          replace: (url) => `![${alt}](${url}${definition.title})`,
        });
      return false;
    },
  });
  return refs;
}
