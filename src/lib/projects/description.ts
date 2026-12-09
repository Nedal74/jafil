export const descriptionHeading = /^(#{1,3})[ \t]+(.+?)\s*$/;

export function parseProjectDescription(description: string) {
  let title: string | undefined;
  const blocks: { kind: "text" | "h2" | "h3"; text: string }[] = [];
  let lines: string[] = [];
  function flushText() {
    const text = lines.join("\n").trim();
    if (text) blocks.push({ kind: "text", text });
    lines = [];
  }

  for (const line of description.split(/\r?\n/)) {
    const heading = line.match(descriptionHeading);
    if (!heading?.[2].trim()) {
      lines.push(line);
      continue;
    }
    flushText();
    if (heading[1] === "#" && title === undefined) {
      title = heading[2].trim();
    } else {
      blocks.push({ kind: heading[1] === "###" ? "h3" : "h2", text: heading[2].trim() });
    }
  }
  flushText();
  return { title, blocks };
}
