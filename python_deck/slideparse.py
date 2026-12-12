import re


def parse_deck(markdown):
    source = str(markdown or "")
    metadata = {}
    frontmatter = re.match(r"^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)", source)
    if frontmatter:
        for line in frontmatter.group(1).splitlines():
            entry = re.match(r"^\s*([\w-]+)\s*:\s*(.*?)\s*$", line)
            if entry:
                metadata[entry.group(1)] = entry.group(2).strip("\"'")
        source = source[frontmatter.end():]

    slides = []
    for index, raw in enumerate(re.split(r"(?:^|\r?\n)---\s*(?=\r?\n|$)", source)):
        notes = "\n".join(match.group(1).strip() for match in re.finditer(
            r"<!--\s*note:\s*([\s\S]*?)\s*-->", raw, re.IGNORECASE
        ))
        directives = {
            match.group(1): match.group(2).strip()
            for match in re.finditer(
                r"<!--\s*_([A-Za-z][\w-]*):\s*([\s\S]*?)\s*-->", raw
            )
        }
        content = re.sub(
            r"<!--\s*(?:note:\s*[\s\S]*?|_[A-Za-z][\w-]*:\s*[\s\S]*?)\s*-->",
            "",
            raw,
            flags=re.IGNORECASE,
        )
        blocks = []
        paragraph = []
        items = []
        column = 0

        def flush_paragraph():
            nonlocal paragraph
            if paragraph:
                blocks.append({
                    "type": "paragraph", "text": " ".join(paragraph).strip(),
                    "column": column,
                })
                paragraph = []

        def flush_list():
            nonlocal items
            if items:
                blocks.append({"type": "list", "items": items, "column": column})
                items = []

        for line in content.splitlines():
            line = line.strip()
            if not line:
                flush_paragraph()
                flush_list()
                continue
            if re.fullmatch(r":::\s*column", line):
                flush_paragraph()
                flush_list()
                column += 1
                continue
            if re.fullmatch(r":::\s*columns?", line) or line == ":::":
                flush_paragraph()
                flush_list()
                continue
            heading = re.match(r"^(#{1,6})\s+(.+)$", line)
            item = re.match(r"^(?:[-*+]|\d+\.)\s+(.+)$", line)
            if heading:
                flush_paragraph()
                flush_list()
                blocks.append({
                    "type": "heading", "level": len(heading.group(1)),
                    "text": heading.group(2), "column": column,
                })
            elif item:
                flush_paragraph()
                items.append(item.group(1))
            elif not line.startswith("<!--"):
                flush_list()
                paragraph.append(line)
        flush_paragraph()
        flush_list()
        if blocks or notes:
            slides.append({
                "id": f"slide-{index + 1}", "index": index,
                "notes": notes, "directives": directives, "blocks": blocks,
            })
    return {"metadata": metadata, "slides": slides}
