type NotePart = { text: string; index: number; href?: string };

const webUrls = /https?:\/\/[^\s<>"'«»“”‘’]+/gi;
const trailingPunctuation = /[.,!?;:…]/u;
const brackets = [
  ["(", ")"],
  ["[", "]"],
  ["{", "}"],
];

function trimUrl(token: string) {
  const unmatched = new Map(
    brackets.map(([open, close]) => [
      close,
      token.split(close).length - token.split(open).length,
    ]),
  );
  let end = token.length;
  while (end > 0) {
    const last = token.charAt(end - 1);
    const surplus = unmatched.get(last) ?? 0;
    if (surplus > 0) {
      unmatched.set(last, surplus - 1);
    } else if (!trailingPunctuation.test(last)) {
      break;
    }
    end--;
  }
  return token.slice(0, end);
}

function isValidUrl(href: string) {
  try {
    return new URL(href).hostname.length > 0;
  } catch {
    return false;
  }
}

export function taskNoteParts(note: string): NotePart[] {
  const parts: NotePart[] = [];
  let cursor = 0;
  for (const match of note.matchAll(webUrls)) {
    const href = trimUrl(match[0]);
    if (!isValidUrl(href)) {
      continue;
    }
    if (match.index > cursor) {
      parts.push({ text: note.slice(cursor, match.index), index: cursor });
    }
    parts.push({ text: href, href, index: match.index });
    cursor = match.index + href.length;
  }
  if (cursor < note.length) {
    parts.push({ text: note.slice(cursor), index: cursor });
  }
  return parts;
}
