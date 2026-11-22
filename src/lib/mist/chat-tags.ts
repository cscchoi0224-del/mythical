const KEY = "mist-chat-tags";

export type ChatTag = { id: string; name: string };
export type ChatTagBook = { tags: ChatTag[]; chats: Record<string, string[]> };

function empty(): ChatTagBook {
  return { tags: [], chats: {} };
}

function newId() {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `tag-${Date.now().toString(36)}`;
}

export function cleanChatTag(value: string) {
  const name = value.trim().replace(/^#/, "");
  if (!name || name.length > 24 || /[\n,]/.test(name)) return "";
  return name;
}

export function readChatTags(): ChatTagBook {
  if (typeof localStorage === "undefined") return empty();
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "") as Partial<ChatTagBook>;
    const tags = (parsed.tags ?? []).filter((tag): tag is ChatTag => Boolean(tag?.id && cleanChatTag(tag.name))).map((tag) => ({ id: tag.id, name: cleanChatTag(tag.name) }));
    const known = new Set(tags.map((tag) => tag.id));
    const chats: Record<string, string[]> = {};
    for (const [key, ids] of Object.entries(parsed.chats ?? {})) {
      const next = (Array.isArray(ids) ? ids : []).filter((id) => known.has(id));
      if (next.length) chats[key] = next;
    }
    return { tags, chats };
  } catch {
    return empty();
  }
}

function save(book: ChatTagBook) {
  localStorage.setItem(KEY, JSON.stringify(book));
  return book;
}

export function createChatTag(book: ChatTagBook, raw: string) {
  const name = cleanChatTag(raw);
  if (!name) return book;
  const existing = book.tags.find((tag) => tag.name.toLowerCase() === name.toLowerCase());
  if (existing) return book;
  return save({ ...book, tags: [...book.tags, { id: newId(), name }] });
}

export function removeChatTag(book: ChatTagBook, id: string) {
  const chats: Record<string, string[]> = {};
  for (const [key, ids] of Object.entries(book.chats)) {
    const next = ids.filter((item) => item !== id);
    if (next.length) chats[key] = next;
  }
  return save({ tags: book.tags.filter((tag) => tag.id !== id), chats });
}

export function toggleChatTag(book: ChatTagBook, chatKey: string, tagId: string) {
  if (!book.tags.some((tag) => tag.id === tagId)) return book;
  const current = book.chats[chatKey] ?? [];
  const next = current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId];
  const chats = { ...book.chats };
  if (next.length) chats[chatKey] = next;
  else delete chats[chatKey];
  return save({ ...book, chats });
}

export function tagNames(book: ChatTagBook, chatKey: string) {
  const ids = book.chats[chatKey] ?? [];
  return book.tags.filter((tag) => ids.includes(tag.id)).map((tag) => tag.name);
}
