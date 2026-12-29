import { falseAvName } from "@/lib/discover/kind";

const KEY = "phoenix-tags";

export type TagType = { id: string; name: string };
export type FilmTag = { id: string; typeId: string; name: string };
export type TaggedFilm = {
  key: string;
  id: string;
  name: string;
  kind: "drive#file";
  size: number;
  modifiedTime: string;
  thumbnailLink: string;
  category: string;
  mimeType: string;
  extension: string;
  duration: number;
  width: number;
  height: number;
  local: boolean;
  localPath: string;
  tagIds: string[];
  shelf: string;
  avReady?: boolean;
};

export type TagBook = { types: TagType[]; tags: FilmTag[]; films: TaggedFilm[] };

type NamedFile = {
  id?: string;
  name?: string;
  size?: number;
  modifiedTime?: string;
  thumbnailLink?: string;
  category?: string;
  mimeType?: string;
  extension?: string;
  duration?: number;
  width?: number;
  height?: number;
  local?: boolean;
  localPath?: string;
  key?: string;
  shelf?: string;
};

export const SHELVES = ["AV", "亞洲", "歐美", "里番", "3D", "2.5D", "2D", "Ai", "其他"] as const;

export function cleanShelf(value: unknown) {
  const name = String(value || "");
  return (SHELVES as readonly string[]).includes(name) ? name : "";
}

function keepFilm(film: TaggedFilm) {
  return film.tagIds.length > 0 || Boolean(film.shelf);
}

function empty(): TagBook {
  return { types: [], tags: [], films: [] };
}

function newId() {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `tag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function cleanTagName(value: string) {
  const name = String(value || "").trim();
  if (!name || name.length > 80 || /[\\/]/.test(name)) return "";
  return name;
}

const AV_TYPES = new Set(["內容", "女優", "片商"]);

function scrubFalseAv(film: TaggedFilm, avTagIds: Set<string>, knownTagIds: Set<string>): TaggedFilm {
  const shelf = cleanShelf(film.shelf);
  if (!falseAvName(film.name || "")) {
    return { ...film, shelf, avReady: Boolean(film.avReady) };
  }
  return {
    ...film,
    tagIds: film.tagIds.filter((id) => knownTagIds.has(id) && !avTagIds.has(id)),
    shelf: shelf && shelf !== "AV" ? shelf : "",
    avReady: false,
  };
}

function validType(value: unknown): value is TagType {
  if (!value || typeof value !== "object") return false;
  const row = value as TagType;
  return Boolean(row.id && cleanTagName(row.name));
}

function validTag(value: unknown): value is FilmTag {
  if (!value || typeof value !== "object") return false;
  const row = value as FilmTag;
  return Boolean(row.id && row.typeId && cleanTagName(row.name));
}

function validFilm(value: unknown): value is TaggedFilm {
  if (!value || typeof value !== "object") return false;
  const row = value as TaggedFilm;
  return Boolean(row.key && row.name && Array.isArray(row.tagIds));
}

export function readTagBook(): TagBook {
  if (typeof localStorage === "undefined") return empty();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Partial<TagBook>;
    const types = (Array.isArray(parsed.types) ? parsed.types : []).filter(validType).map((type) => ({ id: type.id, name: cleanTagName(type.name) }));
    const hasContent = types.some((type) => type.name === "內容");
    const namedTypes = types.map((type) => type.name === "AV" && !hasContent ? { ...type, name: "內容" } : type);
    const typeIds = new Set(namedTypes.map((type) => type.id));
    const tags = (Array.isArray(parsed.tags) ? parsed.tags : []).filter(validTag).filter((tag) => typeIds.has(tag.typeId)).map((tag) => ({
      id: tag.id,
      typeId: tag.typeId,
      name: cleanTagName(tag.name),
    }));
    const tagIds = new Set(tags.map((tag) => tag.id));
    const avTypeIds = new Set(namedTypes.filter((type) => AV_TYPES.has(type.name)).map((type) => type.id));
    const avTagIds = new Set(tags.filter((tag) => avTypeIds.has(tag.typeId)).map((tag) => tag.id));
    const films = (Array.isArray(parsed.films) ? parsed.films : []).filter(validFilm).map((film) => {
      const next = scrubFalseAv(film, avTagIds, tagIds);
      return {
        ...next,
        kind: "drive#file" as const,
        thumbnailLink: /^(data|blob):/i.test(String(film.thumbnailLink || "")) ? "" : String(film.thumbnailLink || ""),
        tagIds: next.tagIds.filter((id) => tagIds.has(id)),
      };
    }).filter(keepFilm);
    return { types: namedTypes, tags, films };
  } catch {
    return empty();
  }
}

export function writeTagBook(book: TagBook) {
  localStorage.setItem(KEY, JSON.stringify(book));
}

export function filmKey(file: NamedFile) {
  if (file.local) {
    const path = String(file.localPath || file.id || "");
    return path ? `local:${path}` : "";
  }
  if (file.key && String(file.key).startsWith("cloud:")) return String(file.key);
  return file.id ? `cloud:${file.id}` : "";
}

function snapshot(file: NamedFile, tagIds: string[]): TaggedFilm {
  const thumb = String(file.thumbnailLink || "");
  return {
    key: filmKey(file),
    id: String(file.id || ""),
    name: String(file.name || "影片"),
    kind: "drive#file",
    size: Number(file.size) || 0,
    modifiedTime: String(file.modifiedTime || ""),
    thumbnailLink: /^(data|blob):/i.test(thumb) ? "" : thumb,
    category: String(file.category || ""),
    mimeType: String(file.mimeType || ""),
    extension: String(file.extension || ""),
    duration: Number(file.duration) || 0,
    width: Number(file.width) || 0,
    height: Number(file.height) || 0,
    local: Boolean(file.local),
    localPath: String(file.localPath || ""),
    tagIds,
    shelf: cleanShelf(file.shelf),
  };
}

const EMPTY_TAG_IDS: readonly string[] = [];

const bookIndex = new WeakMap<TagBook, {
  films: Map<string, TaggedFilm>;
  filmsById: Map<string, TaggedFilm>;
  tags: Map<string, FilmTag>;
  types: Map<string, TagType>;
  labels: Map<string, string>;
  names: Map<string, string>;
}>();

function indexBook(book: TagBook) {
  const hit = bookIndex.get(book);
  if (hit) return hit;
  const films = new Map<string, TaggedFilm>();
  const filmsById = new Map<string, TaggedFilm>();
  for (const film of book.films) {
    if (film.key) films.set(film.key, film);
    if (film.id) filmsById.set(film.id, film);
  }
  const next = {
    films,
    filmsById,
    tags: new Map(book.tags.map((tag) => [tag.id, tag])),
    types: new Map(book.types.map((type) => [type.id, type])),
    labels: new Map<string, string>(),
    names: new Map<string, string>(),
  };
  bookIndex.set(book, next);
  return next;
}

function namesFrom(book: TagBook, tagIds: string[]) {
  const index = indexBook(book);
  return tagIds.map((id) => {
    const tag = index.tags.get(id);
    if (!tag) return "";
    const type = index.types.get(tag.typeId);
    return type ? `${type.name} ${tag.name}` : tag.name;
  }).filter(Boolean).join(" ");
}

export function hasTagId(book: TagBook, tagId: string) {
  return indexBook(book).tags.has(tagId);
}

export function tagIdsFor(book: TagBook, file: NamedFile): readonly string[] {
  const index = indexBook(book);
  return index.films.get(filmKey(file))?.tagIds || EMPTY_TAG_IDS;
}

export function filmByKeyOrId(book: TagBook, file: NamedFile): TaggedFilm | undefined {
  const index = indexBook(book);
  const key = filmKey(file);
  return (key ? index.films.get(key) : undefined) || (file.id ? index.filmsById.get(String(file.id)) : undefined);
}

export function labelFor(book: TagBook, file: NamedFile) {
  const index = indexBook(book);
  const key = filmKey(file);
  const cached = index.labels.get(key);
  if (cached !== undefined) return cached;
  const film = index.films.get(key);
  if (!film) return "";
  const label = film.tagIds.map((id) => index.tags.get(id)?.name || "").filter(Boolean).join(" · ");
  index.labels.set(key, label);
  return label;
}

export function namesFor(book: TagBook, file: NamedFile) {
  const index = indexBook(book);
  const key = filmKey(file);
  const cached = index.names.get(key);
  if (cached !== undefined) return cached;
  const film = index.films.get(key);
  if (!film) return "";
  const names = namesFrom(book, film.tagIds);
  index.names.set(key, names);
  return names;
}

export function filmsAsFiles(book: TagBook, shelf = "") {
  const index = indexBook(book);
  const rows = shelf ? book.films.filter((film) => film.shelf === shelf) : book.films;
  return rows.map((film) => {
    const tagNames = namesFrom(book, film.tagIds);
    const tagLabel = tagNames
      ? film.tagIds.map((id) => index.tags.get(id)?.name || "").filter(Boolean).join(" · ")
      : "";
    return {
      ...film,
      starred: false,
      tagIds: film.tagIds,
      tagLabel,
      tagNames,
    };
  });
}

export function createType(book: TagBook, value: string) {
  const name = cleanTagName(value);
  if (!name) return { ok: false as const, message: "這個名稱不能用。" };
  if (book.types.some((type) => type.name === name)) return { ok: false as const, message: "已經有這個類型。" };
  const id = newId();
  return { ok: true as const, id, book: { ...book, types: [...book.types, { id, name }] } };
}

export function createTag(book: TagBook, typeId: string, value: string) {
  const name = cleanTagName(value);
  if (!book.types.some((type) => type.id === typeId)) return { ok: false as const, message: "請先選定類型。" };
  if (!name) return { ok: false as const, message: "這個名稱不能用。" };
  if (book.tags.some((tag) => tag.typeId === typeId && tag.name === name)) return { ok: false as const, message: "這個類型下已經有這個標籤。" };
  const id = newId();
  return { ok: true as const, id, book: { ...book, tags: [...book.tags, { id, typeId, name }] } };
}

export function renameType(book: TagBook, typeId: string, value: string) {
  const name = cleanTagName(value);
  if (!name) return { ok: false as const, message: "這個名稱不能用。" };
  if (book.types.some((type) => type.id !== typeId && type.name === name)) return { ok: false as const, message: "已經有這個類型。" };
  if (!book.types.some((type) => type.id === typeId)) return { ok: false as const, message: "找不到這個類型。" };
  return { ok: true as const, book: { ...book, types: book.types.map((type) => type.id === typeId ? { ...type, name } : type) } };
}

export function renameTag(book: TagBook, tagId: string, value: string) {
  const name = cleanTagName(value);
  const current = book.tags.find((tag) => tag.id === tagId);
  if (!current) return { ok: false as const, message: "找不到這個標籤。" };
  if (!name) return { ok: false as const, message: "這個名稱不能用。" };
  if (book.tags.some((tag) => tag.id !== tagId && tag.typeId === current.typeId && tag.name === name)) return { ok: false as const, message: "這個類型下已經有這個標籤。" };
  return { ok: true as const, book: { ...book, tags: book.tags.map((tag) => tag.id === tagId ? { ...tag, name } : tag) } };
}

export function removeType(book: TagBook, typeId: string) {
  const gone = new Set(book.tags.filter((tag) => tag.typeId === typeId).map((tag) => tag.id));
  return {
    types: book.types.filter((type) => type.id !== typeId),
    tags: book.tags.filter((tag) => tag.typeId !== typeId),
    films: book.films.map((film) => ({ ...film, tagIds: film.tagIds.filter((id) => !gone.has(id)) })).filter(keepFilm),
  };
}

export function removeTag(book: TagBook, tagId: string) {
  return removeTags(book, [tagId]);
}

export function removeTags(book: TagBook, ids: string[]) {
  const gone = new Set(ids);
  return {
    ...book,
    tags: book.tags.filter((tag) => !gone.has(tag.id)),
    films: book.films.map((film) => ({ ...film, tagIds: film.tagIds.filter((id) => !gone.has(id)) })).filter(keepFilm),
  };
}

export function toggleFilmTag(book: TagBook, file: NamedFile, tagId: string, on: boolean) {
  const key = filmKey(file);
  if (!key || !book.tags.some((tag) => tag.id === tagId)) return book;
  const films = book.films.map((film) => ({ ...film, tagIds: film.tagIds.slice() }));
  const found = films.find((film) => film.key === key);
  if (!found) {
    if (!on) return book;
    films.push(snapshot(file, [tagId]));
  } else {
    const ids = new Set(found.tagIds);
    if (on) ids.add(tagId);
    else ids.delete(tagId);
    found.tagIds = [...ids];
    found.name = String(file.name || found.name);
    const thumb = String(file.thumbnailLink || "");
    if (thumb && !/^(data|blob):/i.test(thumb)) found.thumbnailLink = thumb;
  }
  return { ...book, films: films.filter(keepFilm) };
}

export function filmShelf(book: TagBook, file: NamedFile) {
  return book.films.find((item) => item.key === filmKey(file))?.shelf || "";
}

export function setFilmShelf(book: TagBook, file: NamedFile, shelf: string): TagBook {
  const name = cleanShelf(shelf);
  const key = filmKey(file);
  if (!name || !key) return book;
  const films = book.films.map((film) => ({ ...film, tagIds: film.tagIds.slice() }));
  let found = films.find((film) => film.key === key);
  if (!found) {
    found = snapshot(file, []);
    films.push(found);
  }
  if (found.shelf === name) return book;
  found.shelf = name;
  found.name = String(file.name || found.name);
  return { ...book, films };
}

export function filmHasTag(book: TagBook, file: NamedFile, tagId: string) {
  const film = book.films.find((item) => item.key === filmKey(file));
  return Boolean(film && film.tagIds.includes(tagId));
}

/** 把一組名字掛到指定標籤類型。shelf 有值時順便把片子放進那個分頁。 */
export function applyTypedTags(book: TagBook, file: NamedFile, typeName: string, names: string[], shelf = ""): TagBook {
  const clean = [...new Set(names.map((name) => cleanTagName(name)).filter(Boolean))];
  const key = filmKey(file);
  if (!key || !cleanTagName(typeName)) return book;
  let next = book;
  let type = next.types.find((item) => item.name === typeName);
  if (!type) {
    if (!clean.length) return shelf ? setFilmShelf(book, file, shelf) : book;
    const made = createType(next, typeName);
    if (!made.ok) return book;
    next = made.book;
    type = next.types.find((item) => item.id === made.id);
  }
  if (!type) return book;
  const ids: string[] = [];
  for (const name of clean) {
    let tag = next.tags.find((item) => item.typeId === type.id && item.name === name);
    if (!tag) {
      const made = createTag(next, type.id, name);
      if (!made.ok) continue;
      next = made.book;
      tag = next.tags.find((item) => item.id === made.id);
    }
    if (tag) ids.push(tag.id);
  }
  if (!ids.length) return shelf ? setFilmShelf(next, file, shelf) : next === book ? book : next;
  const films = next.films.map((film) => ({ ...film, tagIds: film.tagIds.slice() }));
  let found = films.find((film) => film.key === key);
  if (!found) {
    found = snapshot(file, []);
    films.push(found);
  }
  const have = new Set(found.tagIds);
  let changed = next !== book;
  for (const id of ids) {
    if (have.has(id)) continue;
    have.add(id);
    changed = true;
  }
  const nextShelf = shelf && found.shelf !== shelf ? shelf : found.shelf;
  if (nextShelf !== found.shelf) changed = true;
  if (!changed) return book;
  found.tagIds = [...have];
  if (nextShelf) found.shelf = nextShelf;
  found.name = String(file.name || found.name);
  const thumb = String(file.thumbnailLink || "");
  if (thumb && !/^(data|blob):/i.test(thumb)) found.thumbnailLink = thumb;
  return { ...next, films: films.filter(keepFilm) };
}

export function applyAvTags(book: TagBook, file: NamedFile, names: string[]): TagBook {
  return applyTypedTags(book, file, "內容", names, "AV");
}

export function applyAvWork(book: TagBook, file: NamedFile, parts: { tags?: string[]; actresses?: string[]; studio?: string[] }): TagBook {
  const current = filmShelf(book, file);
  const shelf = current && current !== "AV" ? "" : "AV";
  let next = applyTypedTags(book, file, "內容", parts.tags || [], shelf);
  if (parts.actresses?.length) next = applyTypedTags(next, file, "女優", parts.actresses);
  if (parts.studio?.length) next = applyTypedTags(next, file, "片商", parts.studio);
  return markAvReady(next, file);
}

function markAvReady(book: TagBook, file: NamedFile): TagBook {
  const key = filmKey(file);
  if (!key) return book;
  const current = book.films.find((item) => item.key === key);
  if (current?.avReady) return book;
  const films = book.films.map((film) => ({ ...film, tagIds: film.tagIds.slice() }));
  let found = films.find((film) => film.key === key);
  if (!found) {
    found = snapshot(file, []);
    films.push(found);
  }
  found.avReady = true;
  if (!found.shelf) found.shelf = "AV";
  return { ...book, films };
}

export function avReady(book: TagBook, file: NamedFile) {
  const film = book.films.find((item) => item.key === filmKey(file));
  return Boolean(film?.avReady);
}

export function hasAvTags(book: TagBook, file: NamedFile) {
  const type = book.types.find((item) => item.name === "內容");
  if (!type) return false;
  const ids = new Set(book.tags.filter((tag) => tag.typeId === type.id).map((tag) => tag.id));
  const film = book.films.find((item) => item.key === filmKey(file));
  return Boolean(film && film.tagIds.some((id) => ids.has(id)));
}
