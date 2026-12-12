const NOTE_PATTERN = /<!--\s*note:\s*([\s\S]*?)\s*-->/gi;
const DIRECTIVE_PATTERN = /<!--\s*_([A-Za-z][\w-]*):\s*([\s\S]*?)\s*-->/g;

function parseFrontmatter(source) {
  const match = source.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
  if (!match) return { metadata: {}, body: source };

  const metadata = {};
  for (const line of match[1].split(/\r?\n/)) {
    const entry = line.match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (entry) metadata[entry[1]] = entry[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return { metadata, body: source.slice(match[0].length) };
}

function parseBlocks(content) {
  const lines = content.split(/\r?\n/);
  const blocks = [];
  let paragraph = [];
  let list = [];
  let column = 0;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: 'paragraph', text: paragraph.join(' ').trim(), column });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list.length) {
      blocks.push({ type: 'list', items: list, column });
      list = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    if (/^:::\s*column\s*$/.test(line)) {
      flushParagraph();
      flushList();
      column += 1;
      continue;
    }
    if (/^:::\s*columns?\s*$/.test(line)) {
      flushParagraph();
      flushList();
      continue;
    }
    if (/^:::\s*$/.test(line)) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2], column });
      continue;
    }
    const item = line.match(/^(?:[-*+]|\d+\.)\s+(.+)$/);
    if (item) {
      flushParagraph();
      list.push(item[1]);
      continue;
    }
    if (/^<!--/.test(line)) continue;
    flushList();
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return blocks;
}

export function parseDeck(markdown) {
  const { metadata, body } = parseFrontmatter(String(markdown ?? ''));
  const slides = body
    .split(/(?:^|\r?\n)---\s*(?=\r?\n|$)/)
    .map((raw, index) => {
      const notes = [...raw.matchAll(NOTE_PATTERN)].map((match) => match[1].trim()).join('\n');
      const directives = Object.fromEntries(
        [...raw.matchAll(DIRECTIVE_PATTERN)].map((match) => [match[1], match[2].trim()])
      );
      const content = raw.replace(NOTE_PATTERN, '').replace(DIRECTIVE_PATTERN, '').trim();
      return {
        id: `slide-${index + 1}`,
        index,
        notes,
        directives,
        blocks: parseBlocks(content)
      };
    })
    .filter((slide) => slide.blocks.length || slide.notes);

  return { metadata, slides };
}
