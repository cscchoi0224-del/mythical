import {
  Archive,
  ArrowLeft,
  Bell,
  BellOff,
  ChevronLeft,
  ChevronDown,
  CloudUpload,
  Copy,
  Forward,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Paperclip,
  Pin,
  Play,
  Reply,
  Search,
  Send,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type InputHTMLAttributes, type ReactNode, type RefObject } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { noteScroll } from "@/lib/scroll-lane";
import { Avatar } from "@/components/mist/Avatar";
import { RealmSwitch } from "@/components/realm-switch";
import { desktopBridge, desktopPlayBlob } from "@/lib/desktop";
import { withAppPrefix } from "@/lib/prefix";
import { clock, dayKey, dayLabel, formatDuration, listTime } from "@/lib/mist/model";
import { createChatTag, readChatTags, removeChatTag, tagNames, toggleChatTag, type ChatTagBook } from "@/lib/mist/chat-tags";
import { useMist } from "@/lib/mist/store";
import { useShelf, picturePayload } from "@/lib/shelf";
import { useMagnetQueue } from "@/lib/magnet-queue";
import { deliverToPikPak } from "@/lib/mist/to-pikpak";
import { setChimeraLayer, setChimeraSides, sideClickBlocked } from "@/lib/side-buttons";
import {
  forwardMessage,
  humanize,
  isTelegramLink,
  openTelegramLink,
  loadCreds,
  loadDialogs,
  loadFolders,
  loadMessages,
  loadAround,
  loadComments,
  listen,
  login,
  logout,
  markRead,
  mediaCacheKey,
  mediaObjectUrl,
  peekMediaUrl,
  holdTgMedia,
  releaseTgMedia,
  openForwardTarget,
  originalFile,
  pressButton,
  beginVideoDownload,
  cancelVideoDownload,
  removeMessage,
  restore,
  saveCreds,
  searchMessages,
  sendFile,
  sendText,
  toggleArchive,
  toggleMute,
  togglePin,
  inFolder,
  whoAmI,
  type LiveMsg,
  type LiveRow,
  type TgFolder,
} from "@/lib/mist/tg";
import { cn } from "@/lib/utils";

type Gate = "checking" | "auth" | "ready";
type AuthStep = "form" | "code" | "password";
type Folder = "all" | "dm" | "group" | "channel" | `tg:${string}`;
type Wait = { resolve: (value: string) => void; reject: (err: Error) => void };

const FOLDERS: { id: Folder; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "dm", label: "個人" },
  { id: "group", label: "群組" },
  { id: "channel", label: "頻道" },
];

function savedCreds() {
  if (typeof window === "undefined") return null;
  return loadCreds();
}

function hasSession() {
  return typeof window !== "undefined" && Boolean(localStorage.getItem("mist-tg-session"));
}

function sortRows(list: LiveRow[]) {
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date - a.date);
}

function bodyOf(msg: LiveMsg) {
  return msg.text || msg.media || "訊息";
}

export function AccountApp() {
  const compact = useMist((s) => s.compact);
  const listWidth = useMist((s) => s.listWidth);
  const setListWidth = useMist((s) => s.setListWidth);
  const showPreview = useMist((s) => s.showPreview);

  const initial = savedCreds();
  const [gate, setGate] = useState<Gate>(() => (initial && hasSession() ? "checking" : "auth"));
  const [apiId, setApiId] = useState(initial ? String(initial.apiId) : "");
  const [apiHash, setApiHash] = useState(initial?.apiHash ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [step, setStep] = useState<AuthStep>("form");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [codeHelp, setCodeHelp] = useState("請輸入 Telegram 發來的驗證碼");
  const [hint, setHint] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const wait = useRef<Wait | null>(null);
  const surfaced = useRef(false);

  const [me, setMe] = useState("");
  const [rows, setRows] = useState<LiveRow[]>([]);
  const [archived, setArchived] = useState<LiveRow[]>([]);
  const [synced, setSynced] = useState(false);
  const [listError, setListError] = useState("");
  const [inboxDone, setInboxDone] = useState(false);
  const [archiveDone, setArchiveDone] = useState(false);
  const [mode, setMode] = useState<"inbox" | "archived">("inbox");
  const [folder, setFolder] = useState<Folder>("all");
  const [tgFolders, setTgFolders] = useState<TgFolder[]>([]);
  const [chatTags, setChatTags] = useState<ChatTagBook>(() => readChatTags());
  const [pickedTag, setPickedTag] = useState("");
  const [tagFor, setTagFor] = useState<LiveRow | null>(null);
  const [tagDraft, setTagDraft] = useState("");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<number | null>(null);
  const [trail, setTrail] = useState<{ key: string; title: string; messageId: number } | null>(null);
  const [cache, setCache] = useState<Record<string, LiveMsg[]>>({});
  const [olderDone, setOlderDone] = useState<Record<string, boolean>>({});
  const [threadError, setThreadError] = useState("");
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [menuKey, setMenuKey] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const history = useRef(new Set<string>());

  const rowsRef = useRef(rows);
  const archRef = useRef(archived);
  const activeRef = useRef(active);
  const moreLock = useRef(false);
  const refreshLock = useRef(false);
  const refreshAgain = useRef(false);
  rowsRef.current = rows;
  archRef.current = archived;
  activeRef.current = active;

  useLayoutEffect(() => {
    void useMist.persist.rehydrate();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(""), 1600);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const creds = loadCreds();
    if (!creds) return;
    setApiId((value) => value || String(creds.apiId));
    setApiHash((value) => value || creds.apiHash);
    setPhone((value) => value || creds.phone || "");
  }, []);

  useEffect(() => {
    const id = Number(apiId.trim());
    const hash = apiHash.trim();
    if (!Number.isInteger(id) || id <= 0 || hash.length < 16) return;
    saveCreds({ apiId: id, apiHash: hash, phone: phone.replace(/[\s-]/g, "") || undefined });
  }, [apiId, apiHash, phone]);

  const reload = async () => {
    const [inbox, arch, groups] = await Promise.all([
      loadDialogs(false),
      loadDialogs(true).catch(() => [] as LiveRow[]),
      loadFolders().catch(() => [] as TgFolder[]),
    ]);
    setRows(inbox);
    setArchived(arch);
    setTgFolders(groups);
    setSynced(true);
    setListError("");
    if (inbox.length < 80) setInboxDone(true);
    if (arch.length < 40) setArchiveDone(true);
  };

  const mergeRows = (current: LiveRow[], fresh: LiveRow[]) => {
    const map = new Map(current.map((row) => [row.key, row]));
    for (const row of fresh) map.set(row.key, row);
    return sortRows([...map.values()]);
  };

  const refreshLists = async () => {
    if (refreshLock.current) {
      refreshAgain.current = true;
      return;
    }
    refreshLock.current = true;
    try {
      do {
        refreshAgain.current = false;
        const [inbox, arch, groups] = await Promise.all([
          loadDialogs(false),
          loadDialogs(true).catch(() => [] as LiveRow[]),
          loadFolders().catch(() => [] as TgFolder[]),
        ]);
        setRows((current) => mergeRows(current, inbox));
        setArchived((current) => mergeRows(current, arch));
        setTgFolders(groups);
        setSynced(true);
        setListError("");
      } while (refreshAgain.current);
    } catch (err) {
      setToast(humanize(err));
    } finally {
      refreshLock.current = false;
    }
  };

  const loadOlderDialogs = async () => {
    if (moreLock.current) return;
    const archivedMode = mode === "archived";
    if (archivedMode ? archiveDone : inboxDone) return;
    const source = archivedMode ? archRef.current : rowsRef.current;
    const last = [...source].reverse().find((row) => row.date > 0);
    if (!last) return;
    moreLock.current = true;
    try {
      const page = await loadDialogs(archivedMode, last.key);
      const known = new Set(source.map((row) => row.key));
      const fresh = page.filter((row) => row.key && !known.has(row.key));
      if (fresh.length === 0 || page.length < 40) {
        if (archivedMode) setArchiveDone(true);
        else setInboxDone(true);
      }
      if (fresh.length === 0) return;
      const apply = (list: LiveRow[]) => {
        const seen = new Set(list.map((row) => row.key));
        return sortRows([...list, ...fresh.filter((row) => !seen.has(row.key))]);
      };
      if (archivedMode) setArchived(apply);
      else setRows(apply);
    } catch (err) {
      setToast(humanize(err));
    } finally {
      moreLock.current = false;
    }
  };

  useEffect(() => {
    if (gate !== "checking") return;
    const creds = loadCreds();
    if (!creds || !hasSession()) {
      setGate("auth");
      return;
    }
    let dead = false;
    void restore(creds)
      .then((ok) => {
        if (!dead) setGate(ok ? "ready" : "auth");
      })
      .catch((err) => {
        if (dead) return;
        setError(humanize(err));
        setGate("auth");
      });
    return () => {
      dead = true;
    };
  }, [gate]);

  useEffect(() => {
    if (gate !== "ready") return;
    let dead = false;
    void reload().catch((err) => {
      if (!dead) setListError(humanize(err));
    });
    void whoAmI().then((name) => {
      if (!dead && name) setMe(name);
    });
    return () => {
      dead = true;
    };
  }, [gate]);

  const refreshTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
  }, []);
  const scheduleRefresh = () => {
    if (refreshTimer.current) return;
    refreshTimer.current = window.setTimeout(() => {
      refreshTimer.current = null;
      void refreshLists();
    }, 500);
  };

  const onLiveRef = useRef<(key: string, msg: LiveMsg) => void>(() => undefined);
  onLiveRef.current = (key, msg) => {
    setCache((current) => {
      const prev = current[key] ?? [];
      if (prev.some((item) => item.id === msg.id)) return current;
      return { ...current, [key]: [...prev, msg].sort((a, b) => a.id - b.id) };
    });
    const known = rowsRef.current.some((row) => row.key === key) || archRef.current.some((row) => row.key === key);
    const viewing = activeRef.current === key;
    const row = rowsRef.current.find((item) => item.key === key) ?? archRef.current.find((item) => item.key === key);
    const text = bodyOf(msg);
    const preview = msg.out ? `你：${text}` : row?.kind === "group" && msg.from ? `${msg.from}：${text}` : text;
    const bump = (list: LiveRow[]) => {
      let found = false;
      const next = list.map((item) => {
        if (item.key !== key) return item;
        found = true;
        return {
          ...item,
          preview,
          date: msg.date || Date.now(),
          unread: viewing || msg.out ? 0 : item.unread + 1,
        };
      });
      return found ? sortRows(next) : list;
    };
    setRows(bump);
    setArchived(bump);
    if (viewing) void markRead(key);
    if (!known) scheduleRefresh();
  };

  useEffect(() => {
    if (gate !== "ready") return;
    let stop = () => {};
    let dead = false;
    void listen((key, msg) => onLiveRef.current(key, msg)).then((fn) => {
      if (dead) fn();
      else stop = fn;
    });
    return () => {
      dead = true;
      stop();
    };
  }, [gate]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menuKey) {
        setMenuKey(null);
        return;
      }
      if (active && window.matchMedia("(max-width: 767px)").matches) setActive(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuKey, active]);

  const startLogin = async () => {
    const id = Number(apiId.trim());
    const hash = apiHash.trim();
    const normalized = phone.replace(/[\s-]/g, "");
    if (!Number.isInteger(id) || id <= 0 || hash.length < 16) {
      setError("請填上 my.telegram.org 的 api_id 和 api_hash。");
      return;
    }
    if (!/^\+\d{8,15}$/.test(normalized)) {
      setError("電話要連國碼，例如 +85291234567。");
      return;
    }
    setError("");
    setBusy(true);
    surfaced.current = false;
    try {
      await login({ apiId: id, apiHash: hash, phone: normalized }, normalized, {
        onCode: (detail) => {
          setCodeHelp(detail);
          setCode("");
          setStep("code");
          setBusy(false);
          return new Promise<string>((resolve, reject) => {
            wait.current = { resolve, reject };
          });
        },
        onPassword: (passwordHint) => {
          setHint(passwordHint ?? "");
          setPassword("");
          setStep("password");
          setBusy(false);
          return new Promise<string>((resolve, reject) => {
            wait.current = { resolve, reject };
          });
        },
        onError: (err) => {
          if (err instanceof Error && err.name === "LoginCancel") return;
          surfaced.current = true;
          setError(humanize(err));
          setBusy(false);
        },
      });
      setPhone(normalized);
      setStep("form");
      setGate("ready");
    } catch (err) {
      setBusy(false);
      if (!surfaced.current) {
        const message = err instanceof Error ? err.message : "";
        if (message && message !== "AUTH_USER_CANCEL") setError(humanize(err));
      }
      setStep("form");
    }
  };

  const submitWait = (value: string) => {
    const pending = wait.current;
    wait.current = null;
    if (!pending) return;
    setBusy(true);
    setError("");
    pending.resolve(value);
  };

  const cancelWait = () => {
    const pending = wait.current;
    wait.current = null;
    const err = new Error("取消");
    err.name = "LoginCancel";
    pending?.reject(err);
    setBusy(false);
    setStep("form");
  };

  const openRow = (key: string) => {
    forwardChat.current = null;
    setActive(key);
    setRows((list) => list.map((row) => (row.key === key ? { ...row, unread: 0 } : row)));
    setArchived((list) => list.map((row) => (row.key === key ? { ...row, unread: 0 } : row)));
    void markRead(key);
    if (history.current.has(key)) return;
    history.current.add(key);
    setPendingKey(key);
    setThreadError("");
    void loadMessages(key)
      .then((list) => {
        setCache((current) => {
          const prev = current[key] ?? [];
          const ids = new Set(list.map((item) => item.id));
          const extra = prev.filter((item) => !ids.has(item.id));
          return { ...current, [key]: [...list, ...extra].sort((a, b) => a.id - b.id) };
        });
        if (list.length < 40) setOlderDone((current) => ({ ...current, [key]: true }));
      })
      .catch((err) => {
        history.current.delete(key);
        setThreadError(humanize(err));
      })
      .finally(() => setPendingKey((current) => (current === key ? null : current)));
  };

  const forwardChat = useRef<string | null>(null);
  const menuKeyRef = useRef(menuKey);
  const tagForRef = useRef(tagFor);
  const openRowRef = useRef(openRow);
  menuKeyRef.current = menuKey;
  tagForRef.current = tagFor;
  openRowRef.current = openRow;

  useEffect(() => {
    setChimeraSides({
      back: () => {
        if (menuKeyRef.current) {
          setMenuKey(null);
          return;
        }
        if (tagForRef.current) {
          setTagFor(null);
          return;
        }
        if (!activeRef.current) return;
        forwardChat.current = activeRef.current;
        setActive(null);
      },
      forward: () => {
        if (activeRef.current) return;
        const key = forwardChat.current;
        if (!key) return;
        forwardChat.current = null;
        openRowRef.current(key);
      },
    });
    return () => setChimeraSides(null);
  }, []);

  const openInside = (row: LiveRow, messageId?: number, back?: { key: string; title: string; messageId: number }) => {
    setMode("inbox");
    setRows((list) => (list.some((item) => item.key === row.key) ? list : sortRows([row, ...list])));
    setTrail(back && back.key !== row.key ? back : null);
    setFocusId(messageId ?? null);
    openRow(row.key);
    if (!messageId) return;
    void loadAround(row.key, messageId)
      .then((list) => {
        setCache((current) => {
          const prev = current[row.key] ?? [];
          const ids = new Set(prev.map((item) => item.id));
          const extra = list.filter((item) => !ids.has(item.id));
          return { ...current, [row.key]: [...prev, ...extra].sort((a, b) => a.id - b.id) };
        });
      })
      .catch((err) => setToast(humanize(err)));
  };

  const deferredQuery = useDeferredValue(query);
  const allRows = mode === "archived" ? archived : rows;
  const visible = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const chosen = tgFolders.find((item) => `tg:${item.id}` === folder);
    return allRows
      .filter((row) => {
        if (chosen && !inFolder(row, chosen)) return false;
        if (!chosen && mode === "inbox" && folder !== "all" && row.kind !== folder) return false;
        if (pickedTag && !(chatTags.chats[row.key] ?? []).includes(pickedTag)) return false;
        if (!q) return true;
        const names = tagNames(chatTags, row.key).join(" ");
        return `${row.title}\n${row.preview}\n${names}`.toLowerCase().includes(q);
      })
      .map((row) => {
        if (!chosen) return row;
        return { ...row, pinned: chosen.pinned.includes(row.key) };
      })
      .sort((a, b) => {
        if (!chosen) return 0;
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (a.pinned && b.pinned) return chosen.pinned.indexOf(a.key) - chosen.pinned.indexOf(b.key);
        return b.date - a.date;
      });
  }, [allRows, chatTags, deferredQuery, folder, mode, pickedTag, tgFolders]);

  const rowByKey = useMemo(() => {
    const map = new Map<string, LiveRow>();
    for (const row of archived) map.set(row.key, row);
    for (const row of rows) map.set(row.key, row);
    return map;
  }, [archived, rows]);

  const activeRow = active ? rowByKey.get(active) ?? null : null;

  const patchRow = (key: string, patch: (row: LiveRow) => LiveRow) => {
    const apply = (list: LiveRow[]) =>
      list.some((row) => row.key === key) ? sortRows(list.map((row) => (row.key === key ? patch(row) : row))) : list;
    setRows(apply);
    setArchived(apply);
  };

  const onPin = async (row: LiveRow) => {
    setMenuKey(null);
    try {
      await togglePin(row.key);
      patchRow(row.key, (item) => ({ ...item, pinned: !item.pinned }));
    } catch (err) {
      setToast(humanize(err));
    }
  };

  const onMute = async (row: LiveRow) => {
    setMenuKey(null);
    try {
      await toggleMute(row.key, row.muted);
      patchRow(row.key, (item) => ({ ...item, muted: !item.muted }));
    } catch (err) {
      setToast(humanize(err));
    }
  };

  const onArchive = async (row: LiveRow) => {
    setMenuKey(null);
    try {
      await toggleArchive(row.key);
      if (row.archived) {
        setArchived((list) => list.filter((item) => item.key !== row.key));
        setRows((list) => sortRows([{ ...row, archived: false }, ...list.filter((item) => item.key !== row.key)]));
      } else {
        setRows((list) => list.filter((item) => item.key !== row.key));
        setArchived((list) => sortRows([{ ...row, archived: true }, ...list.filter((item) => item.key !== row.key)]));
        if (active === row.key) setActive(null);
      }
    } catch (err) {
      setToast(humanize(err));
    }
  };

  const signOut = async (forget: boolean) => {
    setBusy(true);
    try {
      await logout(forget);
    } finally {
      setBusy(false);
    }
    if (forget) {
      setApiId("");
      setApiHash("");
      setPhone("");
    }
    history.current.clear();
    setGate("auth");
    setStep("form");
    setRows([]);
    setArchived([]);
    setInboxDone(false);
    setArchiveDone(false);
    setTgFolders([]);
    setCache({});
    setPendingKey(null);
    setActive(null);
    setMe("");
    setSynced(false);
    setMode("inbox");
  };

  useEffect(() => {
    const onLogout = (event: Event) => {
      const forget = Boolean((event as CustomEvent<{ forget?: boolean }>).detail?.forget);
      void signOut(forget);
    };
    window.addEventListener("mythical-chimera-logout", onLogout);
    return () => window.removeEventListener("mythical-chimera-logout", onLogout);
  });

  const menuRow = menuKey ? rowByKey.get(menuKey) ?? null : null;
  const listSectionRef = useRef<HTMLElement>(null);
  const dragWidthRef = useRef<number | null>(null);
  const liveRef = useRef({
    active,
    cache,
    olderDone,
    trail,
    rowByKey,
    openRow,
    openInside,
    patchRow,
    reload,
    refreshLists,
    loadOlderDialogs,
  });
  liveRef.current = {
    active,
    cache,
    olderDone,
    trail,
    rowByKey,
    openRow,
    openInside,
    patchRow,
    reload,
    refreshLists,
    loadOlderDialogs,
  };

  const handleListOpen = useCallback((key: string) => {
    setTrail(null);
    setFocusId(null);
    liveRef.current.openRow(key);
  }, []);
  const handleListRetry = useCallback(() => {
    setListError("");
    setInboxDone(false);
    setArchiveDone(false);
    void liveRef.current.reload().catch((err) => setListError(humanize(err)));
  }, []);
  const handleNearTop = useCallback(() => {
    void liveRef.current.refreshLists();
  }, []);
  const handleNearEnd = useCallback(() => {
    void liveRef.current.loadOlderDialogs();
  }, []);
  const handleBack = useCallback(() => setActive(null), []);
  const handleActiveMenu = useCallback(() => {
    const key = liveRef.current.active;
    if (key) setMenuKey(key);
  }, []);
  const handleOlder = useCallback(async () => {
    const { active: key, cache: liveCache, olderDone: liveOlderDone } = liveRef.current;
    if (!key) return 0;
    const list = liveCache[key] ?? EMPTY_THREAD;
    const oldest = list.reduce((min, item) => (item.id < min ? item.id : min), list[0]?.id ?? 0);
    if (!oldest || liveOlderDone[key]) return 0;
    const older = await loadMessages(key, oldest);
    let freshCount = 0;
    setCache((current) => {
      const prev = current[key] ?? [];
      const ids = new Set(prev.map((item) => item.id));
      const fresh = older.filter((item) => !ids.has(item.id));
      freshCount = fresh.length;
      return { ...current, [key]: [...fresh, ...prev].sort((a, b) => a.id - b.id) };
    });
    if (freshCount === 0 || older.length < 40) setOlderDone((current) => ({ ...current, [key]: true }));
    return freshCount;
  }, []);
  const handleSent = useCallback((msg: LiveMsg) => {
    const key = liveRef.current.active;
    if (!key) return;
    setCache((current) => {
      const prev = current[key] ?? [];
      if (prev.some((item) => item.id === msg.id)) return current;
      return { ...current, [key]: [...prev, msg] };
    });
    liveRef.current.patchRow(key, (item) => ({
      ...item,
      preview: `你：${bodyOf(msg)}`,
      date: msg.date || Date.now(),
    }));
  }, []);
  const handleDeleted = useCallback((id: number) => {
    const key = liveRef.current.active;
    if (!key) return;
    setCache((current) => ({
      ...current,
      [key]: (current[key] ?? []).filter((item) => item.id !== id),
    }));
  }, []);
  const handleOpenChat = useCallback((row: LiveRow, messageId?: number, back?: { key: string; title: string; messageId: number }) => {
    liveRef.current.openInside(row, messageId, back);
  }, []);
  const handleReturn = useCallback(() => {
    const { trail: currentTrail, rowByKey: map } = liveRef.current;
    if (!currentTrail) return;
    const target = map.get(currentTrail.key);
    if (!target) {
      setTrail(null);
      setToast("原來的對話不在列表裡。");
      return;
    }
    liveRef.current.openInside(target, currentTrail.messageId);
  }, []);

  return (
    <div className="h-dvh overflow-hidden bg-bg text-ink">
      {gate !== "ready" ? (
        <LoginScreen
          gate={gate}
          step={step}
          apiId={apiId}
          apiHash={apiHash}
          phone={phone}
          code={code}
          password={password}
          codeHelp={codeHelp}
          hint={hint}
          error={error}
          busy={busy}
          onApiId={setApiId}
          onApiHash={setApiHash}
          onPhone={setPhone}
          onCode={setCode}
          onPassword={setPassword}
          onSubmit={() => void startLogin()}
          onCodeSubmit={() => submitWait(code.trim())}
          onPasswordSubmit={() => submitWait(password)}
          onBack={cancelWait}
        />
      ) : (
        <div className="flex h-full min-h-0">
          <section
            ref={listSectionRef}
            aria-label="對話列表"
            style={{ ["--list-w" as string]: `${listWidth}px` }}
            className={cn(
              "h-full min-h-0 w-full min-w-0 flex-col bg-panel md:flex md:w-[var(--list-w)] md:shrink-0",
              active ? "hidden md:flex" : "flex",
            )}
          >
            <ListPane
              me={me}
              mode={mode}
              folder={folder}
              tgFolders={tgFolders}
              chatTags={chatTags}
              pickedTag={pickedTag}
              onPickTag={setPickedTag}
              query={query}
              rows={visible}
              archivedCount={archived.length}
              compact={compact}
              showPreview={showPreview}
              active={active}
              synced={synced}
              error={listError}
              onQuery={setQuery}
              onFolder={setFolder}
              onMode={setMode}
              onOpen={handleListOpen}
              onMenu={setMenuKey}
              onRetry={handleListRetry}
              onNearTop={handleNearTop}
              onNearEnd={handleNearEnd}
            />
          </section>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="調整列表寬度"
            className="group relative hidden w-1.5 shrink-0 cursor-col-resize touch-none bg-line hover:bg-brass md:block"
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              event.currentTarget.dataset.x = String(event.clientX);
              event.currentTarget.dataset.w = String(listWidth);
              dragWidthRef.current = listWidth;
              document.body.style.cursor = "col-resize";
              document.body.style.userSelect = "none";
            }}
            onPointerMove={(event) => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const startX = Number(event.currentTarget.dataset.x);
              const startW = Number(event.currentTarget.dataset.w);
              const next = startW + (event.clientX - startX);
              const max = Math.max(280, Math.min(760, window.innerWidth - 320));
              const clamped = Math.round(Math.min(max, Math.max(220, next)));
              dragWidthRef.current = clamped;
              listSectionRef.current?.style.setProperty("--list-w", `${clamped}px`);
            }}
            onPointerUp={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
              document.body.style.cursor = "";
              document.body.style.userSelect = "";
              if (dragWidthRef.current != null) {
                setListWidth(dragWidthRef.current);
                dragWidthRef.current = null;
              }
            }}
            onPointerCancel={() => {
              document.body.style.cursor = "";
              document.body.style.userSelect = "";
              if (dragWidthRef.current != null) {
                setListWidth(dragWidthRef.current);
                dragWidthRef.current = null;
              }
            }}
          >
            <span className="absolute inset-y-0 -left-1 -right-1" />
          </div>
          <section aria-label="訊息" className={cn("h-full min-h-0 min-w-0 flex-1 flex-col bg-bg", active ? "flex" : "hidden md:flex")}>
            {active && activeRow ? (
              <Conversation
                row={activeRow}
                messages={cache[active] ?? EMPTY_THREAD}
                olderDone={Boolean(olderDone[active])}
                loading={pendingKey === active}
                error={threadError}
                onBack={handleBack}
                onMenu={handleActiveMenu}
                onOlder={handleOlder}
                onSent={handleSent}
                onDeleted={handleDeleted}
                onToast={setToast}
                onOpenChat={handleOpenChat}
                focusId={focusId}
                returnTo={trail && trail.key !== active ? trail : null}
                onReturn={handleReturn}
                targets={rows}
              />
            ) : (
              <div className="grid h-full place-items-center px-8 text-center">
                <div>
                  <img src={withAppPrefix("/chimera.png")} alt="" className="mx-auto size-16 rounded-2xl" />
                  <p className="mt-4 text-lg font-semibold">選一個對話</p>
                  <p className="mt-1 text-sm text-muted">訊息直接跟 Telegram 往來，留在這部裝置。</p>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {menuRow ? (
        <BottomSheet title={menuRow.title} onClose={() => setMenuKey(null)}>
          <MenuButton icon={<Pin className="size-4" />} label={menuRow.pinned ? "取消置頂" : "置頂"} onClick={() => void onPin(menuRow)} />
          <MenuButton icon={<Tag className="size-4" />} label="標籤" onClick={() => { setTagDraft(""); setTagFor(menuRow); setMenuKey(null); }} />
          <MenuButton
            icon={menuRow.muted ? <Bell className="size-4" /> : <BellOff className="size-4" />}
            label={menuRow.muted ? "取消靜音" : "靜音"}
            onClick={() => void onMute(menuRow)}
          />
          <MenuButton icon={<Archive className="size-4" />} label={menuRow.archived ? "移出封存" : "封存"} onClick={() => void onArchive(menuRow)} />
        </BottomSheet>
      ) : null}

      {tagFor ? (
        <BottomSheet title={`${tagFor.title} 的標籤`} onClose={() => setTagFor(null)}>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const next = createChatTag(chatTags, tagDraft);
              const created = next.tags.find((tag) => tag.name.toLowerCase() === tagDraft.trim().replace(/^#/, "").toLowerCase());
              setChatTags(created ? toggleChatTag(next, tagFor.key, created.id) : next);
              setTagDraft("");
            }}
          >
            <input
              value={tagDraft}
              onChange={(event) => setTagDraft(event.target.value)}
              placeholder="新標籤"
              aria-label="新標籤"
              className="h-11 min-w-0 flex-1 rounded-full bg-mist px-4 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-mint"
            />
            <button type="submit" className="h-11 shrink-0 rounded-full glass-select px-4 text-sm font-semibold text-brass">
              新增
            </button>
          </form>
          <div className="mt-3 flex max-h-64 flex-col overflow-y-auto">
            {chatTags.tags.length === 0 ? <p className="py-6 text-center text-sm text-muted">還沒有標籤。上面新增一個，就會加到這個對話。</p> : null}
            {chatTags.tags.map((tag) => {
              const on = (chatTags.chats[tagFor.key] ?? []).includes(tag.id);
              return (
                <div key={tag.id} className="flex h-12 items-center gap-2">
                  <button type="button" onClick={() => setChatTags(toggleChatTag(chatTags, tagFor.key, tag.id))} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    <span className={cn("grid size-5 place-items-center rounded-full border", on ? "glass-select text-brass" : "border-line")}>{on ? "✓" : ""}</span>
                    <span className="truncate">#{tag.name}</span>
                  </button>
                  <button type="button" aria-label={`刪除 ${tag.name}`} className="grid size-9 place-items-center text-muted" onClick={() => { setChatTags(removeChatTag(chatTags, tag.id)); if (pickedTag === tag.id) setPickedTag(""); }}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </BottomSheet>
      ) : null}

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-toast grid place-items-center">
          <div className="mist-fade mt-6 rounded-full bg-ink px-4 py-2 text-sm text-panel">{toast}</div>
        </div>
      ) : null}
    </div>
  );
}

function LoginScreen(props: {
  gate: Gate;
  step: AuthStep;
  apiId: string;
  apiHash: string;
  phone: string;
  code: string;
  password: string;
  codeHelp: string;
  hint: string;
  error: string;
  busy: boolean;
  onApiId: (value: string) => void;
  onApiHash: (value: string) => void;
  onPhone: (value: string) => void;
  onCode: (value: string) => void;
  onPassword: (value: string) => void;
  onSubmit: () => void;
  onCodeSubmit: () => void;
  onPasswordSubmit: () => void;
  onBack: () => void;
}) {
  if (props.gate === "checking") {
    return (
      <main className="grid h-full place-items-center px-6 text-center">
        <div>
          <Loader2 className="mx-auto size-6 animate-spin text-mint" />
          <p className="mt-3 text-sm text-muted">正在核對這個瀏覽器的登入</p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex h-full min-h-0 w-full max-w-md flex-col px-5 pt-safe">
      <div className="flex items-center gap-3 py-4">
        <RealmSwitch />
      </div>
      <div className="scroll min-h-0 flex-1 overflow-y-auto pb-8">
        {props.step === "form" ? (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              props.onSubmit();
            }}
          >
            <p className="text-sm leading-relaxed text-muted">
              到{" "}
              <a className="font-medium text-mint underline" href="https://my.telegram.org" target="_blank" rel="noreferrer">
                my.telegram.org
              </a>{" "}
              用電話登入，打開 API development tools，建立應用後複製 api_id 和 api_hash。填過一次就記在這部裝置，之後不用再輸入。
            </p>
            <Field label="api_id" inputMode="numeric" autoComplete="off" value={props.apiId} onChange={props.onApiId} placeholder="12345678" />
            <Field label="api_hash" autoComplete="off" spellCheck={false} value={props.apiHash} onChange={props.onApiHash} placeholder="32 位字元" />
            <Field label="電話（連國碼）" inputMode="tel" autoComplete="tel" value={props.phone} onChange={props.onPhone} placeholder="+85291234567" />
            {props.error ? (
              <p className="rounded-2xl bg-soft px-4 py-3 text-sm leading-relaxed" role="alert">
                {props.error}
              </p>
            ) : null}
            <button type="submit" disabled={props.busy} className="h-12 rounded-full bg-mint text-base font-semibold text-on-mint disabled:opacity-60">
              {props.busy ? "正在連線…" : "取得驗證碼"}
            </button>
          </form>
        ) : null}
        {props.step === "code" ? (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (props.code.trim()) props.onCodeSubmit();
            }}
          >
            <p className="text-sm leading-relaxed text-muted">{props.codeHelp}</p>
            <Field label="驗證碼" inputMode="numeric" autoComplete="one-time-code" value={props.code} onChange={props.onCode} placeholder="12345" />
            {props.error ? (
              <p className="rounded-2xl bg-soft px-4 py-3 text-sm" role="alert">
                {props.error}
              </p>
            ) : null}
            <button type="submit" disabled={props.busy || !props.code.trim()} className="h-12 rounded-full bg-mint text-base font-semibold text-on-mint disabled:opacity-60">
              {props.busy ? "正在核對…" : "登入"}
            </button>
            <button type="button" className="h-11 text-sm text-muted" onClick={props.onBack}>
              返回
            </button>
          </form>
        ) : null}
        {props.step === "password" ? (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (props.password) props.onPasswordSubmit();
            }}
          >
            <p className="text-sm leading-relaxed text-muted">這個帳號開了兩步驗證{props.hint ? `。提示：${props.hint}` : "。"}</p>
            <Field label="密碼" type="password" autoComplete="current-password" value={props.password} onChange={props.onPassword} />
            {props.error ? (
              <p className="rounded-2xl bg-soft px-4 py-3 text-sm" role="alert">
                {props.error}
              </p>
            ) : null}
            <button type="submit" disabled={props.busy || !props.password} className="h-12 rounded-full bg-mint text-base font-semibold text-on-mint disabled:opacity-60">
              {props.busy ? "正在核對…" : "確認"}
            </button>
            <button type="button" className="h-11 text-sm text-muted" onClick={props.onBack}>
              返回
            </button>
          </form>
        ) : null}
      </div>
    </main>
  );
}

function Field({
  label,
  value,
  onChange,
  ...props
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>
      <input
        {...props}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-12 w-full rounded-2xl bg-mist px-4 text-base text-ink outline-none placeholder:text-faint focus:ring-2 focus:ring-mint"
      />
    </label>
  );
}

const ListPane = memo(function ListPane(props: {
  me: string;
  mode: "inbox" | "archived";
  folder: Folder;
  tgFolders: TgFolder[];
  chatTags: ChatTagBook;
  pickedTag: string;
  onPickTag: (id: string) => void;
  query: string;
  rows: LiveRow[];
  archivedCount: number;
  compact: boolean;
  showPreview: boolean;
  active: string | null;
  synced: boolean;
  error: string;
  onQuery: (value: string) => void;
  onFolder: (folder: Folder) => void;
  onMode: (mode: "inbox" | "archived") => void;
  onOpen: (key: string) => void;
  onMenu: (key: string) => void;
  onRetry: () => void;
  onNearTop: () => void;
  onNearEnd: () => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const prefixRef = useRef<HTMLDivElement>(null);
  const topSentinel = useRef<HTMLDivElement>(null);
  const endSentinel = useRef<HTMLDivElement>(null);
  const departed = useRef(false);
  const topAction = useRef(props.onNearTop);
  const endAction = useRef(props.onNearEnd);
  const [scrollMargin, setScrollMargin] = useState(0);
  topAction.current = props.onNearTop;
  endAction.current = props.onNearEnd;
  const tagTextByKey = useMemo(() => {
    const map = new Map<string, string>();
    if (!props.chatTags.tags.length) return map;
    for (const key of Object.keys(props.chatTags.chats)) {
      const names = tagNames(props.chatTags, key);
      if (names.length) map.set(key, names.map((name) => `#${name}`).join(" "));
    }
    return map;
  }, [props.chatTags]);
  const showSections = props.mode === "inbox" && !props.query.trim() && props.rows.some((row) => row.pinned);
  const entries = useMemo(() => props.rows.map((row, index) => {
    const prev = props.rows[index - 1];
    const label = showSections && row.pinned && !prev?.pinned ? "置頂" : showSections && prev?.pinned && !row.pinned ? "對話" : "";
    return { key: row.key, row, label };
  }), [props.rows, showSections]);
  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => listRef.current,
    estimateSize: (index) => (entries[index]?.label ? (props.compact ? 92 : 108) : props.compact ? 68 : 80),
    overscan: 8,
    scrollMargin,
    getItemKey: (index) => entries[index]?.key ?? index,
  });
  useLayoutEffect(() => {
    setScrollMargin(prefixRef.current?.offsetHeight ?? 0);
  }, [props.error, props.mode, props.archivedCount, props.query, props.synced, props.pickedTag, entries.length]);
  useEffect(() => {
    departed.current = false;
    const root = listRef.current;
    const top = topSentinel.current;
    const end = endSentinel.current;
    if (!root || !top || !end) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === top) {
            if (!entry.isIntersecting) {
              departed.current = true;
              continue;
            }
            if (!departed.current) continue;
            departed.current = false;
            topAction.current();
            continue;
          }
          if (entry.isIntersecting) endAction.current();
        }
      },
      { root, rootMargin: "64px 0px 280px 0px" },
    );
    observer.observe(top);
    observer.observe(end);
    return () => observer.disconnect();
  }, [props.mode, props.rows.length]);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 border-b border-line bg-bg/98 px-3 pt-safe sm:px-4">
        <div className="flex h-14 items-center gap-2">
          {props.mode === "archived" ? (
            <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg" aria-label="返回對話" onClick={() => props.onMode("inbox")}>
              <ArrowLeft className="size-5" />
            </button>
          ) : null}
          <div className="min-w-0 flex-1">
            <RealmSwitch />
          </div>
        </div>
        <label className="relative mb-3 block">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <input
            value={props.query}
            onChange={(event) => props.onQuery(event.target.value)}
            placeholder={props.mode === "archived" ? "搜尋封存" : "搜尋對話或標籤"}
            aria-label="搜尋"
            className="h-11 w-full rounded-full bg-mist pr-4 pl-10 text-base text-ink outline-none placeholder:text-faint focus:ring-2 focus:ring-mint"
          />
        </label>
        {props.mode === "inbox" ? (
          <div className="scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-3">
            {[
              FOLDERS[0],
              ...props.tgFolders.map((item) => ({
                id: `tg:${item.id}` as Folder,
                label: item.emoticon ? `${item.emoticon} ${item.title}` : item.title,
              })),
              ...FOLDERS.slice(1),
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => props.onFolder(tab.id)}
                className={cn("h-10 max-w-44 shrink-0 truncate rounded-full border px-4 text-sm font-medium", props.folder === tab.id ? "glass-select text-brass" : "border-transparent bg-mist text-muted")}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : null}
        {props.mode === "inbox" && props.chatTags.tags.length ? (
          <div className="scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-3">
            {props.chatTags.tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => props.onPickTag(props.pickedTag === tag.id ? "" : tag.id)}
                className={cn("h-8 max-w-40 shrink-0 truncate rounded-full border px-3 text-xs font-medium", props.pickedTag === tag.id ? "glass-select text-brass" : "border-transparent bg-mist text-muted")}
              >
                #{tag.name}
              </button>
            ))}
          </div>
        ) : null}
      </header>
      <div
        ref={listRef}
        className="lane scroll min-h-0 flex-1 overflow-y-auto overscroll-contain"
        onScroll={(event) => {
          noteScroll(event.currentTarget);
          const el = event.currentTarget;
          if (el.scrollTop > 48) departed.current = true;
          if (departed.current && el.scrollTop < 8) {
            departed.current = false;
            props.onNearTop();
          }
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 280) props.onNearEnd();
        }}
      >
        <div ref={topSentinel} className="h-px" aria-hidden="true" />
        <div ref={prefixRef}>
          {props.error ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm text-muted">{props.error}</p>
              <button type="button" className="mt-3 h-10 rounded-full bg-mist px-4 text-sm font-medium" onClick={props.onRetry}>
                重試
              </button>
            </div>
          ) : null}
          {props.mode === "inbox" && props.archivedCount > 0 && !props.query.trim() ? (
            <button type="button" onClick={() => props.onMode("archived")} className="flex h-14 w-full items-center gap-3 px-4 text-left">
              <span className="grid size-12 place-items-center rounded-full bg-mist text-mint">
                <Archive className="size-5" />
              </span>
              <span className="flex min-w-0 flex-1 items-center justify-between border-b border-line py-3">
                <span className="font-medium">已封存</span>
                <span className="text-sm tabular-nums text-muted">{props.archivedCount}</span>
              </span>
            </button>
          ) : null}
          {!props.synced && !props.error ? <p className="px-6 py-16 text-center text-sm text-muted">正在同步對話…</p> : null}
          {props.synced && props.rows.length === 0 ? (
            <p className="px-6 py-16 text-center text-sm text-muted">{props.query.trim() || props.pickedTag ? "沒有符合的對話" : "這裡還沒有對話"}</p>
          ) : null}
        </div>
        {entries.length ? (
          <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((item) => {
              const entry = entries[item.index];
              if (!entry) return null;
              return (
                <div
                  key={item.key}
                  data-index={item.index}
                  ref={virtualizer.measureElement}
                  className="absolute top-0 left-0 w-full"
                  style={{ transform: `translateY(${item.start - scrollMargin}px)` }}
                >
                  {entry.label ? <p className="px-4 pt-3 pb-1 text-xs font-medium tracking-wide text-faint">{entry.label}</p> : null}
                  <DialogRow
                    row={entry.row}
                    tagText={tagTextByKey.get(entry.row.key) ?? ""}
                    active={props.active === entry.row.key}
                    compact={props.compact}
                    preview={props.showPreview ? entry.row.preview : "訊息"}
                    onOpen={props.onOpen}
                    onMenu={props.onMenu}
                  />
                </div>
              );
            })}
          </div>
        ) : null}
        <div ref={endSentinel} className="h-px" aria-hidden="true" />
      </div>
    </div>
  );
});

const DialogRow = memo(function DialogRow({
  row,
  tagText,
  active,
  compact,
  preview,
  onOpen,
  onMenu,
}: {
  row: LiveRow;
  tagText: string;
  active: boolean;
  compact: boolean;
  preview: string;
  onOpen: (key: string) => void;
  onMenu: (key: string) => void;
}) {
  const timer = useRef<number | null>(null);
  const held = useRef(false);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);
  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <button
      type="button"
      onClick={() => {
        if (held.current) {
          held.current = false;
          return;
        }
        onOpen(row.key);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        onOpen(row.key);
        onMenu(row.key);
      }}
      onPointerDown={(event) => {
        if (event.pointerType === "mouse" || event.button !== 0) return;
        held.current = false;
        clear();
        timer.current = window.setTimeout(() => {
          held.current = true;
          onOpen(row.key);
          onMenu(row.key);
        }, 460);
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      className={cn("flex w-full items-center gap-3 px-4 text-left select-none", compact ? "py-1.5" : "py-0.5", active && "bg-mist")}
    >
      <Avatar name={row.title} size={compact ? "sm" : "md"} online={row.online && row.kind === "dm"} />
      <span className={cn("min-w-0 flex-1 border-b border-line", compact ? "py-2" : "py-3")}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate font-medium">{row.title}</span>
            {row.pinned ? <Pin className="size-3 shrink-0 text-faint" aria-hidden="true" /> : null}
            {row.muted ? <BellOff className="size-3 shrink-0 text-faint" aria-hidden="true" /> : null}
          </span>
          <span className={cn("shrink-0 text-xs tabular-nums", row.unread > 0 && !row.muted ? "text-mint" : "text-muted")}>
            {row.date ? listTime(row.date) : ""}
          </span>
        </span>
        {tagText ? <span className="mt-0.5 block truncate text-xs text-brass">{tagText}</span> : null}
        <span className="mt-0.5 flex items-center justify-between gap-3">
          <span className="truncate text-sm text-muted">{preview}</span>
          {row.unread > 0 ? (
            <span
              className={cn(
                "grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums",
                row.muted ? "bg-mist text-muted" : "bg-mint text-on-mint",
              )}
            >
              {row.unread > 99 ? "99+" : row.unread}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
});

const EMPTY_THREAD: LiveMsg[] = [];

type MessageEntry = {
  key: string;
  msg: LiveMsg;
  album: LiveMsg[];
  day: boolean;
};

type MessageBridge = {
  togglePick: (ids: number[], point: { x: number; y: number } | null, openMenu?: boolean) => void;
  replacePick: (ids: number[], point: { x: number; y: number } | null, openMenu?: boolean) => void;
  jumpForward: (msg: LiveMsg) => void;
  openPicture: (id: number) => void;
  findTag: (name: string) => void;
  onToast: (text: string) => void;
  onOpenChat: (row: LiveRow, messageId?: number, back?: { key: string; title: string; messageId: number }) => void;
  toggleThread: (msg: LiveMsg, album: LiveMsg[]) => void;
};

const MessageRow = memo(function MessageRow({
  entry,
  chatKey,
  rowKind,
  frame,
  replyMsg,
  allOn,
  pickedAlbumKey,
  threadOpen,
  threadBusy,
  threadMsgs,
  bridge,
}: {
  entry: MessageEntry;
  chatKey: string;
  rowKind: LiveRow["kind"];
  frame: string;
  replyMsg: LiveMsg | undefined;
  allOn: boolean;
  pickedAlbumKey: string;
  threadOpen: boolean;
  threadBusy: boolean;
  threadMsgs: LiveMsg[];
  bridge: RefObject<MessageBridge | null>;
}) {
  const { msg, album, day } = entry;
  const caption = album.map((item) => item.text).filter(Boolean).join("\n");
  const stamp = album[album.length - 1] ?? msg;
  const forwarded = msg.forward ?? album.find((item) => item.forward)?.forward;
  const albumIds = album.map((item) => item.id);
  const pickedLocal = pickedAlbumKey ? new Set(pickedAlbumKey.split(",").map(Number)) : null;
  const actionButtons = album.flatMap((item) => (item.buttons ?? []).map((button, index) => ({ button, id: item.id, index })));
  const hasComments = album.some((item) => item.comments >= 0);

  return (
    <>
      {day && msg.date ? <p className="my-3 text-center text-xs text-faint">{dayLabel(msg.date)}</p> : null}
      <div className={cn("mb-1.5 flex min-w-0", msg.out ? "justify-end" : "justify-start")}>
        <div
          role="button"
          tabIndex={0}
          data-mid={msg.id}
          onMouseDown={(event) => {
            if (event.button !== 0) return;
            const node = event.currentTarget;
            node.dataset.drag = "0";
            const x = event.clientX;
            const y = event.clientY;
            const move = (ev: MouseEvent) => {
              if (Math.abs(ev.clientX - x) > 4 || Math.abs(ev.clientY - y) > 4) node.dataset.drag = "1";
            };
            const up = () => {
              window.removeEventListener("mousemove", move);
              window.removeEventListener("mouseup", up);
            };
            window.addEventListener("mousemove", move);
            window.addEventListener("mouseup", up);
          }}
          onClick={(event) => {
            const target = event.target as HTMLElement;
            if (target.closest("button, a, video, input, textarea")) return;
            if (event.currentTarget.dataset.drag === "1") return;
            const selection = window.getSelection();
            if (selection && !selection.isCollapsed && selection.toString().trim()) return;
            const point = { x: event.clientX, y: event.clientY };
            if (event.ctrlKey || event.metaKey) {
              event.preventDefault();
              bridge.current?.togglePick(albumIds, point, false);
              return;
            }
            bridge.current?.replacePick(albumIds, point, false);
          }}
          onContextMenu={(event) => {
            const target = event.target as HTMLElement;
            if (target.closest("[data-media]")) return;
            event.preventDefault();
            const point = { x: event.clientX, y: event.clientY };
            if (event.ctrlKey || event.metaKey) bridge.current?.togglePick(albumIds, point, true);
            else bridge.current?.replacePick(albumIds, point, true);
          }}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            const rect = event.currentTarget.getBoundingClientRect();
            bridge.current?.replacePick(albumIds, { x: rect.left, y: rect.bottom });
          }}
          className={cn(
            "msg-bubble select-text min-w-0 max-w-full rounded-3xl text-left break-words outline-none",
            album.length > 1 || msg.visual ? "w-full p-1" : "w-fit px-3.5 py-2",
            msg.out ? "rounded-br-md bg-bubble text-bubble-ink" : "rounded-bl-md bg-them text-ivory",
            allOn && "ring-2 ring-mint",
          )}
          style={{ maxWidth: frame === "sm" ? "min(18rem, 100%)" : frame === "lg" ? "min(48rem, 100%)" : "min(36rem, 100%)" }}
        >
          {!msg.out && rowKind === "group" && msg.from ? (
            <span className={cn("mb-0.5 block text-xs font-medium text-mint", msg.visual && "px-2.5 pt-1")}>{msg.from}</span>
          ) : null}
          {forwarded ? (
            forwarded.chatKey ? (
              <button
                type="button"
                className={cn("mb-1 block max-w-full truncate text-left text-xs font-medium text-mint", msg.visual && "px-2.5 pt-1")}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  bridge.current?.jumpForward({ ...msg, forward: forwarded });
                }}
              >
                轉發自 {forwarded.name}
              </button>
            ) : (
              <span className={cn("mb-1 block max-w-full truncate text-xs font-medium text-mint", msg.visual && "px-2.5 pt-1")}>轉發自 {forwarded.name}</span>
            )
          ) : null}
          {replyMsg ? (
            <span className={cn("mb-1 block truncate rounded-xl bg-soft px-2 py-1 text-xs text-muted", msg.visual && "mx-1.5")}>
              {bodyOf(replyMsg)}
            </span>
          ) : null}
          {album.length > 1 ? (
            <div className={cn("grid gap-0.5 overflow-hidden rounded-2xl", album.length <= 4 ? "grid-cols-2" : "grid-cols-3")}>
              {album.map((item) => (
                <MediaFrame
                  key={item.id}
                  chatKey={chatKey}
                  msg={item}
                  album
                  picked={Boolean(pickedLocal?.has(item.id)) && !allOn}
                  onOpen={() => bridge.current?.openPicture(item.id)}
                  onSelect={(point, additive) => (additive ? bridge.current?.togglePick([item.id], point, true) : bridge.current?.replacePick([item.id], point, true))}
                />
              ))}
            </div>
          ) : msg.visual ? (
            <MediaFrame
              chatKey={chatKey}
              msg={msg}
              picked={Boolean(pickedLocal?.has(msg.id)) && !allOn}
              onOpen={() => bridge.current?.openPicture(msg.id)}
              onSelect={(point, additive) => (additive ? bridge.current?.togglePick([msg.id], point, true) : bridge.current?.replacePick([msg.id], point, true))}
            />
          ) : null}
          {caption ? (
            <span className={cn("text-[15px] leading-relaxed break-words whitespace-pre-wrap", (album.length > 1 || msg.visual) && "block px-2.5 pt-1.5")}>
              <MessageText
                text={album.length === 1 ? msg.text : caption}
                links={album.length === 1 ? msg.links : []}
                onTag={(name) => bridge.current?.findTag(name)}
                onMagnet={(url) => {
                  if (!useShelf.getState().creds) {
                    bridge.current?.onToast("請先在 Phoenix 登入 PikPak");
                    return;
                  }
                  useMagnetQueue.getState().push(url);
                }}
                onShare={(url) => useMagnetQueue.getState().pushShare(url)}
                onLink={(url) => {
                  const b = bridge.current;
                  if (b) openLink(url, b.onToast, b.onOpenChat);
                }}
              />
            </span>
          ) : null}
          {actionButtons.length ? (
            <span className="mt-2 flex flex-col gap-1">
              {actionButtons.map(({ button, id, index }) => (
                <button
                  key={`${id}-${index}`}
                  type="button"
                  className="rounded-lg border border-line bg-panel px-2.5 py-1.5 text-left text-sm text-ivory"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    const b = bridge.current;
                    if (button.url) {
                      if (b) openLink(button.url, b.onToast, b.onOpenChat);
                      return;
                    }
                    void pressButton(chatKey, id, button.data)
                      .then((result) => {
                        const live = bridge.current;
                        if (!live) return;
                        if (result.url) openLink(result.url, live.onToast, live.onOpenChat);
                        else live.onToast(result.message || "已送出");
                      })
                      .catch((err) => bridge.current?.onToast(humanize(err)));
                  }}
                >
                  {button.text}
                </button>
              ))}
            </span>
          ) : null}
          {album.length === 1 && !msg.visual && (msg.media === "Torrent" || /\.torrent$/i.test(msg.fileName || "")) ? (
            <button
              type="button"
              className="magnet-link mt-1 block max-w-full truncate text-left text-sm"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                if (!useShelf.getState().creds) {
                  bridge.current?.onToast("請先在 Phoenix 登入 PikPak");
                  return;
                }
                useMagnetQueue.getState().pushTorrent(chatKey, msg.id, msg.fileName || "file.torrent");
              }}
            >
              {msg.fileName || "Torrent"}
            </button>
          ) : album.length === 1 && !msg.visual && msg.fileName ? (
            <span className="mt-1 flex min-w-0 items-center gap-2 rounded-xl bg-panel px-2 py-1.5 text-sm text-ivory">
              <Paperclip className="size-4 shrink-0 text-brass" />
              <span className="min-w-0 flex-1 truncate">{msg.fileName}</span>
              {msg.fileSize ? <span className="shrink-0 text-xs text-muted">{msg.fileSize}</span> : null}
            </span>
          ) : album.length === 1 && !msg.visual && msg.page ? (
            <PageCard
              page={msg.page}
              onOpen={() => {
                const url = msg.page?.url || "";
                if (/mypikpak\.(?:com|net)\/s\//i.test(url)) {
                  useMagnetQueue.getState().pushShare(url);
                  return;
                }
                if (url.startsWith("magnet:")) {
                  if (!useShelf.getState().creds) {
                    bridge.current?.onToast("請先在 Phoenix 登入 PikPak");
                    return;
                  }
                  useMagnetQueue.getState().push(url);
                  return;
                }
                const b = bridge.current;
                if (url && b) openLink(url, b.onToast, b.onOpenChat);
              }}
            />
          ) : album.length === 1 && !msg.visual && msg.media ? <span className={cn("block text-sm", msg.text && "mt-1 text-muted")}>{msg.media}</span> : null}
          <span className={cn("mt-1 block text-right text-[11px] tabular-nums text-faint", (album.length > 1 || msg.visual) && "px-2.5 pb-1")}>
            {stamp.date ? clock(stamp.date) : ""}
          </span>
          {hasComments ? (
            <CommentThread
              chatKey={chatKey}
              open={threadOpen}
              count={Math.max(...album.map((item) => item.comments))}
              busy={threadBusy}
              items={threadMsgs}
              onToggle={() => bridge.current?.toggleThread(msg, album)}
              onLink={(url) => {
                const b = bridge.current;
                if (b) openLink(url, b.onToast, b.onOpenChat);
              }}
              onTag={(name) => bridge.current?.findTag(name)}
            />
          ) : null}
        </div>
      </div>
    </>
  );
});

const ChatComposer = memo(function ChatComposer({
  chatKey,
  reply,
  focusNonce,
  onClearReply,
  onSent,
  onToast,
}: {
  chatKey: string;
  reply: LiveMsg | null;
  focusNonce: number;
  onClearReply: () => void;
  onSent: (msg: LiveMsg) => void;
  onToast: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (focusNonce > 0) inputRef.current?.focus();
  }, [focusNonce]);

  const submit = async () => {
    const value = text.trim();
    if (sending || (!value && !file)) return;
    setSending(true);
    const draft = text;
    const attachment = file;
    const replyId = reply?.id;
    setText("");
    setFile(null);
    onClearReply();
    try {
      const sent = attachment ? await sendFile(chatKey, attachment, value) : await sendText(chatKey, value, replyId);
      onSent(sent);
    } catch (err) {
      setText(draft);
      setFile(attachment);
      onToast(humanize(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <footer className="pb-safe border-t border-line bg-panel px-3 pt-2">
      {reply ? (
        <div className="mb-2 flex items-center gap-2 rounded-2xl bg-soft px-3 py-2 text-sm">
          <Reply className="size-4 shrink-0 text-mint" />
          <span className="min-w-0 flex-1 truncate text-muted">{bodyOf(reply)}</span>
          <button type="button" aria-label="取消回覆" onClick={onClearReply}>
            <X className="size-4" />
          </button>
        </div>
      ) : null}
      {file ? (
        <div className="mb-2 flex items-center gap-2 rounded-2xl bg-mist px-3 py-2 text-sm">
          <Paperclip className="size-4 shrink-0 text-mint" />
          <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <button type="button" aria-label="移除檔案" onClick={() => setFile(null)}>
            <X className="size-4" />
          </button>
        </div>
      ) : null}
      <div className="flex items-end gap-2">
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full" aria-label="附加檔案" onClick={() => fileRef.current?.click()}>
          <Paperclip className="size-5" />
        </button>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(event) => {
            const next = event.target.files?.[0] ?? null;
            setFile(next);
            event.target.value = "";
          }}
        />
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          placeholder="訊息"
          aria-label="訊息"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            if (window.matchMedia("(pointer: coarse)").matches) return;
            event.preventDefault();
            void submit();
          }}
          className="max-h-32 min-h-12 flex-1 resize-none rounded-3xl bg-mist px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-mint"
        />
        <button
          type="button"
          aria-label="傳送"
          disabled={sending || (!text.trim() && !file)}
          onClick={() => void submit()}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-mint text-on-mint disabled:opacity-40"
        >
          <Send className="size-5" />
        </button>
      </div>
    </footer>
  );
});

const Conversation = memo(function Conversation({
  row,
  messages,
  olderDone,
  loading,
  error,
  onBack,
  onMenu,
  onOlder,
  onSent,
  onDeleted,
  onToast,
  onOpenChat,
  focusId,
  returnTo,
  onReturn,
  targets,
}: {
  row: LiveRow;
  messages: LiveMsg[];
  olderDone: boolean;
  loading: boolean;
  error: string;
  onBack: () => void;
  onMenu: () => void;
  onOlder: () => Promise<number>;
  onSent: (msg: LiveMsg) => void;
  onDeleted: (id: number) => void;
  onToast: (text: string) => void;
  onOpenChat: (row: LiveRow, messageId?: number, back?: { key: string; title: string; messageId: number }) => void;
  focusId: number | null;
  returnTo?: { key: string; title: string; messageId: number } | null;
  onReturn?: () => void;
  targets: LiveRow[];
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const frame = useMist((s) => s.frame);
  const stick = useRef(true);
  const anchoring = useRef(false);
  const adjust = useRef<{ height: number; top: number; token: number } | null>(null);
  const anchorToken = useRef(0);
  const seenKey = useRef(row.key);
  const [reply, setReply] = useState<LiveMsg | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const [pickedIds, setPickedIds] = useState<number[]>([]);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [forwardIds, setForwardIds] = useState<number[] | null>(null);
  const [savingPik, setSavingPik] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [tagQuery, setTagQuery] = useState("");
  const [tagHits, setTagHits] = useState<LiveMsg[] | null>(null);
  const [tagDone, setTagDone] = useState(false);
  const [tagBusy, setTagBusy] = useState(false);
  const [pictureId, setPictureId] = useState<number | null>(null);
  const [threadId, setThreadId] = useState<number | null>(null);
  const [threadMsgs, setThreadMsgs] = useState<LiveMsg[]>([]);
  const [threadBusy, setThreadBusy] = useState(false);
  const loadingRef = useRef(false);
  const pictureRef = useRef(pictureId);
  const threadRef = useRef(threadId);
  const forwardRef = useRef(forwardIds);
  const confirmRef = useRef(confirmDelete);
  pictureRef.current = pictureId;
  threadRef.current = threadId;
  forwardRef.current = forwardIds;
  confirmRef.current = confirmDelete;

  useEffect(() => {
    setChimeraLayer(() => {
      if (pictureRef.current != null) {
        setPictureId(null);
        return true;
      }
      if (threadRef.current != null) {
        setThreadId(null);
        return true;
      }
      if (forwardRef.current != null) {
        setForwardIds(null);
        return true;
      }
      if (confirmRef.current) {
        setConfirmDelete(false);
        return true;
      }
      return false;
    });
    return () => setChimeraLayer(null);
  }, []);

  useEffect(() => {
    stick.current = true;
    setPickedIds([]);
    setMenuAt(null);
    setReply(null);
    setConfirmDelete(false);
    setTagQuery("");
    setTagHits(null);
    setTagDone(false);
    setPictureId(null);
    setThreadId(null);
    setThreadMsgs([]);
  }, [row.key]);

  const loadOlder = async () => {
    if (loadingRef.current || olderDone) return;
    loadingRef.current = true;
    stick.current = false;
    const el = scroller.current;
    if (el) {
      anchorToken.current += 1;
      adjust.current = { height: el.scrollHeight, top: el.scrollTop, token: anchorToken.current };
    }
    setLoadingOlder(true);
    try {
      const added = await onOlder();
      if (added === 0) adjust.current = null;
    } catch (err) {
      adjust.current = null;
      onToast(humanize(err));
    } finally {
      loadingRef.current = false;
      setLoadingOlder(false);
    }
  };

  const loadOlderHits = async () => {
    if (!tagQuery || tagDone || loadingRef.current) return;
    const list = tagHits ?? [];
    const oldest = list.reduce((min, item) => (item.id < min ? item.id : min), list[0]?.id ?? 0);
    if (!oldest) return;
    loadingRef.current = true;
    stick.current = false;
    const el = scroller.current;
    if (el) {
      anchorToken.current += 1;
      adjust.current = { height: el.scrollHeight, top: el.scrollTop, token: anchorToken.current };
    }
    setLoadingOlder(true);
    try {
      const older = await searchMessages(row.key, `#${tagQuery}`, oldest);
      const seen = new Set(list.map((item) => item.id));
      const fresh = older.filter((item) => !seen.has(item.id));
      if (fresh.length === 0) adjust.current = null;
      if (fresh.length === 0 || older.length < 40) setTagDone(true);
      if (fresh.length) {
        setTagHits((current) => {
          const prev = current ?? [];
          const ids = new Set(prev.map((item) => item.id));
          return [...older.filter((item) => !ids.has(item.id)), ...prev].sort((a, b) => a.id - b.id);
        });
      }
    } catch (err) {
      adjust.current = null;
      onToast(humanize(err));
    } finally {
      loadingRef.current = false;
      setLoadingOlder(false);
    }
  };

  const handleSent = useCallback((sent: LiveMsg) => {
    stick.current = true;
    onSent(sent);
  }, [onSent]);

  const clearReply = useCallback(() => setReply(null), []);

  const shown = tagQuery ? tagHits ?? EMPTY_THREAD : messages;
  const msgById = useMemo(() => {
    const map = new Map<number, LiveMsg>();
    for (const item of messages) map.set(item.id, item);
    return map;
  }, [messages]);
  const pickedSet = useMemo(() => new Set(pickedIds), [pickedIds]);
  const pickedMsgs = useMemo(() => (pickedSet.size ? shown.filter((item) => pickedSet.has(item.id)) : EMPTY_THREAD), [shown, pickedSet]);
  const chosen = pickedMsgs.at(-1) ?? null;
  const shownRef = useRef(shown);
  const pickedRef = useRef(pickedIds);
  shownRef.current = shown;
  pickedRef.current = pickedIds;
  const entries = useMemo(() => {
    const groups = new Map<string, LiveMsg[]>();
    for (const item of shown) {
      if (!item.group) continue;
      let bucket = groups.get(item.group);
      if (!bucket) {
        bucket = [];
        groups.set(item.group, bucket);
      }
      bucket.push(item);
    }
    const list: MessageEntry[] = [];
    for (let index = 0; index < shown.length; index += 1) {
      const msg = shown[index];
      const prev = shown[index - 1];
      if (msg.group && prev?.group === msg.group) continue;
      const album = msg.group ? groups.get(msg.group) ?? [msg] : [msg];
      list.push({
        key: String(msg.id),
        msg,
        album,
        day: !prev || dayKey(prev.date) !== dayKey(msg.date),
      });
    }
    return list;
  }, [shown]);
  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 88,
    overscan: 8,
    getItemKey: (index) => entries[index]?.key ?? index,
  });
  const totalSize = virtualizer.getTotalSize();
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const switched = seenKey.current !== row.key;
    seenKey.current = row.key;
    const saved = adjust.current;
    const pin = (top: number) => {
      anchoring.current = true;
      el.scrollTop = top;
      requestAnimationFrame(() => {
        anchoring.current = false;
      });
    };
    if (saved && !switched) {
      const delta = el.scrollHeight - saved.height;
      const top = saved.top + delta;
      const token = saved.token;
      adjust.current = { height: el.scrollHeight, top, token };
      pin(top);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const node = scroller.current;
          const live = adjust.current;
          if (!node || !live || live.token !== token) return;
          const delta2 = node.scrollHeight - live.height;
          if (delta2) {
            anchoring.current = true;
            node.scrollTop = live.top + delta2;
            requestAnimationFrame(() => {
              anchoring.current = false;
            });
          }
          if (adjust.current?.token === token) adjust.current = null;
        });
      });
      return;
    }
    adjust.current = null;
    if (switched || stick.current) pin(el.scrollHeight);
  }, [messages, row.key, totalSize]);
  useEffect(() => {
    if (!focusId) return;
    stick.current = false;
    const index = entries.findIndex((entry) => entry.msg.id === focusId || entry.album.some((item) => item.id === focusId));
    if (index >= 0) virtualizer.scrollToIndex(index, { align: "center" });
  }, [focusId, row.key, messages]);
  const placeMenu = (point: { x: number; y: number }) => {
    const width = 220;
    const height = 292;
    setMenuAt({
      x: Math.max(8, Math.min(point.x, window.innerWidth - width - 8)),
      y: Math.max(8, Math.min(point.y, window.innerHeight - height - 8)),
    });
  };
  const replacePick = (ids: number[], point: { x: number; y: number } | null, openMenu = false) => {
    setConfirmDelete(false);
    setPickedIds(ids);
    if (openMenu && point) placeMenu(point);
    else setMenuAt(null);
  };
  const togglePick = (ids: number[], point: { x: number; y: number } | null, openMenu = false) => {
    const set = new Set(pickedRef.current);
    const on = ids.length > 0 && ids.every((id) => set.has(id));
    if (on) for (const id of ids) set.delete(id);
    else for (const id of ids) set.add(id);
    const next = [...set];
    setConfirmDelete(false);
    setPickedIds(next);
    if (!next.length || !openMenu || !point) setMenuAt(null);
    else placeMenu(point);
  };
  const closeMenu = () => {
    setPickedIds([]);
    setMenuAt(null);
    setConfirmDelete(false);
  };

  const findTag = (name: string) => {
    setTagQuery(name);
    setTagBusy(true);
    setTagDone(false);
    closeMenu();
    void searchMessages(row.key, `#${name}`)
      .then((list) => setTagHits(list))
      .catch((err) => {
        setTagHits([]);
        onToast(humanize(err));
      })
      .finally(() => setTagBusy(false));
  };

  const jumpForward = (msg: LiveMsg) => {
    const forward = msg.forward;
    if (!forward?.chatKey) {
      onToast(forward ? "這則轉發隱藏了來源。" : "這則轉發沒有原來的位置。");
      return;
    }
    const back = forward.chatKey === row.key ? undefined : { key: row.key, title: row.title, messageId: msg.id };
    closeMenu();
    void openForwardTarget(forward)
      .then((found) => onOpenChat(found.row, found.messageId, back))
      .catch((err) => onToast(humanize(err)));
  };

  const toggleThread = (msg: LiveMsg, album: LiveMsg[]) => {
    const target = album.find((item) => item.comments >= 0);
    if (!target) return;
    if (threadRef.current === msg.id) {
      setThreadId(null);
      return;
    }
    setThreadId(msg.id);
    setThreadMsgs([]);
    setThreadBusy(true);
    void loadComments(row.key, target.id)
      .then((list) => setThreadMsgs(list))
      .catch((err) => onToast(humanize(err)))
      .finally(() => setThreadBusy(false));
  };

  const msgBridge = useRef<MessageBridge | null>(null);
  msgBridge.current = {
    togglePick,
    replacePick,
    jumpForward,
    openPicture: setPictureId,
    findTag,
    onToast,
    onOpenChat,
    toggleThread,
  };

  useEffect(() => {
    const down = (event: PointerEvent) => {
      if (!pickedRef.current.length) return;
      const node = event.target as HTMLElement | null;
      if (node?.closest("[data-msg-menu], [data-mid]")) return;
      closeMenu();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!pickedRef.current.length) return;
        closeMenu();
        return;
      }
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "a") return;
      const node = event.target as HTMLElement | null;
      if (node?.closest("input, textarea, [contenteditable='true']")) return;
      if (pictureRef.current != null || forwardRef.current != null) return;
      event.preventDefault();
      const ids = shownRef.current.map((item) => item.id);
      if (!ids.length) return;
      setConfirmDelete(false);
      setPickedIds(ids);
      setMenuAt(null);
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("keydown", key);
    };
  }, [row.key]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 border-b border-line bg-panel pt-safe md:pt-0">
        <div className="flex h-14 items-center gap-1 px-2">
          <button type="button" className="grid size-11 place-items-center rounded-full md:hidden" aria-label="返回" onClick={onBack}>
            <ChevronLeft className="size-5" />
          </button>
          <Avatar name={row.title} size="sm" online={row.online && row.kind === "dm"} />
          <div className="min-w-0 flex-1 px-2">
            <p className="truncate font-semibold">{row.title}</p>
            <p className="truncate text-xs text-muted">{row.kind === "group" ? "群組" : row.kind === "channel" ? "頻道" : row.online ? "在線" : "個人對話"}</p>
          </div>
          <button type="button" className="grid size-11 place-items-center rounded-full" aria-label="對話選項" onClick={onMenu}>
            <MoreHorizontal className="size-5" />
          </button>
        </div>
        {tagQuery ? (
          <div className="flex h-10 items-center gap-2 border-t border-line px-3">
            <span className="min-w-0 flex-1 truncate text-sm">搜尋 #{tagQuery}</span>
            <button
              type="button"
              className="text-sm text-muted"
              onClick={() => {
                setTagQuery("");
                setTagHits(null);
                setTagDone(false);
              }}
            >
              關閉
            </button>
          </div>
        ) : null}
      </header>
      <div
        ref={scroller}
        className="lane scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
        style={{ overflowAnchor: "none" }}
        onScroll={(event) => {
          noteScroll(event.currentTarget);
          if (anchoring.current) return;
          const el = event.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          if (el.scrollTop >= 120 || loadingRef.current) return;
          if (tagQuery) {
            if (!tagDone) void loadOlderHits();
          } else if (!olderDone) void loadOlder();
        }}
      >
        {!olderDone && shown.length > 0 && (tagQuery ? !tagDone : true) ? (
          <div className="mb-3 text-center" data-older="">
            <button type="button" className="h-8 rounded-full bg-mist px-3 text-xs text-muted" onClick={() => void (tagQuery ? loadOlderHits() : loadOlder())}>
              {loadingOlder ? "載入中…" : "更早的訊息"}
            </button>
          </div>
        ) : null}
        {error ? <p className="py-8 text-center text-sm text-muted">{error}</p> : null}
        {!error && shown.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted">
            {tagQuery ? (tagBusy ? "正在搜尋…" : "沒有這個標籤的訊息") : loading ? "正在載入訊息…" : "還沒有訊息"}
          </p>
        ) : null}
        <div className="relative w-full" style={{ height: totalSize }}>
          {virtualizer.getVirtualItems().map((item) => {
            const entry = entries[item.index];
            if (!entry) return null;
            const { msg, album } = entry;
            const replyMsg = msg.replyId ? msgById.get(msg.replyId) : undefined;
            let pickedCount = 0;
            let pickedAlbumKey = "";
            if (pickedSet.size > 0) {
              const hits: number[] = [];
              for (const part of album) {
                if (pickedSet.has(part.id)) hits.push(part.id);
              }
              pickedCount = hits.length;
              if (pickedCount > 0 && pickedCount < album.length) pickedAlbumKey = hits.join(",");
            }
            const allOn = album.length > 0 && pickedCount === album.length;
            const isThreadOpen = threadId === msg.id;
            return (
              <div
                key={item.key}
                data-index={item.index}
                ref={virtualizer.measureElement}
                className="absolute top-0 left-0 w-full"
                style={{ transform: `translateY(${item.start}px)` }}
              >
                <MessageRow
                  entry={entry}
                  chatKey={row.key}
                  rowKind={row.kind}
                  frame={frame}
                  replyMsg={replyMsg}
                  allOn={allOn}
                  pickedAlbumKey={pickedAlbumKey}
                  threadOpen={isThreadOpen}
                  threadBusy={isThreadOpen && threadBusy}
                  threadMsgs={isThreadOpen ? threadMsgs : EMPTY_THREAD}
                  bridge={msgBridge}
                />
              </div>
            );
          })}
        </div>
      </div>
      {pickedIds.length > 0 && chosen && menuAt ? (
        <div
          data-msg-menu=""
          className="fixed z-[70] w-52 overflow-hidden rounded-xl border border-line bg-panel py-1 shadow-lg"
          style={{ left: menuAt.x, top: menuAt.y }}
        >
          {pickedIds.length > 1 ? <p className="px-3 py-1 text-xs text-muted">已選 {pickedIds.length}</p> : null}
          {pickedIds.length === 1 ? (
            <Tiny
              icon={<Reply className="size-4" />}
              label="回覆"
              onClick={() => {
                setReply(chosen);
                closeMenu();
                setFocusNonce((n) => n + 1);
              }}
            />
          ) : null}
          <Tiny
            icon={<Copy className="size-4" />}
            label="複製"
            onClick={() => {
              const value = pickedMsgs.map((item) => item.text || item.media).filter(Boolean).join("\n");
              if (!value) return;
              void navigator.clipboard.writeText(value).then(
                () => onToast("已複製"),
                () => onToast("複製失敗"),
              );
              closeMenu();
            }}
          />
          <Tiny
            icon={<Forward className="size-4" />}
            label="轉發"
            onClick={() => {
              setForwardIds(pickedIds.length ? [...pickedIds] : null);
              setMenuAt(null);
            }}
          />
          {pickedIds.length === 1 && chosen.forward?.chatKey ? (
            <Tiny icon={<ArrowLeft className="size-4" />} label="原處" onClick={() => jumpForward(chosen)} />
          ) : null}
          <Tiny
            icon={<CloudUpload className="size-4" />}
            label={savingPik ? "正在發送" : "發送到PikPak"}
            onClick={() => {
              if (savingPik) return;
              const items = pickedMsgs;
              setSavingPik(true);
              void (async () => {
                try {
                  let note = "";
                  for (const item of items) note = await deliverToPikPak(row.key, item.id, item.text || item.media);
                  onToast(items.length > 1 ? `已發送 ${items.length} 則` : note);
                  closeMenu();
                } catch (err) {
                  onToast(humanize(err));
                } finally {
                  setSavingPik(false);
                }
              })();
            }}
          />
          {confirmDelete ? (
            <button
              type="button"
              className="flex h-10 w-full items-center px-3 text-left text-sm font-medium text-danger"
              onClick={() => {
                const ids = [...pickedIds];
                closeMenu();
                setTagHits((current) => current?.filter((item) => !ids.includes(item.id)) ?? current);
                void removeMessage(row.key, ids)
                  .then(() => {
                    for (const item of ids) onDeleted(item);
                  })
                  .catch((err) => onToast(humanize(err)));
              }}
            >
              確認刪除
            </button>
          ) : (
            <Tiny icon={<Trash2 className="size-4" />} label="刪除" onClick={() => setConfirmDelete(true)} />
          )}
        </div>
      ) : null}
      {returnTo ? (
        <button type="button" className="flex h-11 w-full items-center gap-2 border-t border-line bg-panel px-4 text-left text-sm text-mint" onClick={onReturn}>
          <ChevronLeft className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">返回 {returnTo.title}</span>
        </button>
      ) : null}
      <ChatComposer
        chatKey={row.key}
        reply={reply}
        focusNonce={focusNonce}
        onClearReply={clearReply}
        onSent={handleSent}
        onToast={onToast}
      />
      {forwardIds != null ? (
        <BottomSheet title="轉發到" onClose={() => { setForwardIds(null); setPickedIds([]); }}>
          <div className="max-h-80 overflow-y-auto">
            {targets.length === 0 ? <p className="py-6 text-center text-sm text-muted">沒有可轉發的對話</p> : null}
            {targets.map((target) => (
              <button
                key={target.key}
                type="button"
                className="flex h-14 w-full items-center gap-3 text-left"
                onClick={() => {
                  const ids = forwardIds ?? [];
                  setForwardIds(null);
                  setPickedIds([]);
                  void forwardMessage(row.key, ids, target.key)
                    .then(() => onToast(ids.length > 1 ? `已轉發 ${ids.length} 則到${target.title}` : `已轉發到${target.title}`))
                    .catch((err) => onToast(humanize(err)));
                }}
              >
                <Avatar name={target.title} size="sm" />
                <span className="truncate font-medium">{target.title}</span>
              </button>
            ))}
          </div>
        </BottomSheet>
      ) : null}
      {pictureId != null ? (
        <PicturePage
          chatKey={row.key}
          items={shown.filter((item) => item.visual === "photo" || item.visual === "video")}
          currentId={pictureId}
          onCurrent={setPictureId}
          onClose={() => setPictureId(null)}
        />
      ) : null}
    </div>
  );
});

function Tiny({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-10 w-full items-center gap-2 px-3 text-left text-sm text-ivory">
      <span className="text-mint">{icon}</span>
      {label}
    </button>
  );
}

function Scrim({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="mist-fade fixed inset-0 z-sheet">
      <button type="button" aria-label="關閉" className="absolute inset-0 bg-scrim" onClick={onClose} />
      {children}
    </div>
  );
}

function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Scrim onClose={onClose}>
      <div className="mist-sheet absolute inset-x-0 bottom-0 max-h-[80dvh] rounded-t-3xl bg-panel px-4 pt-2 pb-safe">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line" />
        <h2 className="mb-2 truncate text-base font-semibold">{title}</h2>
        {children}
      </div>
    </Scrim>
  );
}

function MenuButton({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-12 w-full items-center gap-3 text-left text-base">
      <span className="text-mint">{icon}</span>
      {label}
    </button>
  );
}

const mediaScrollCache = new WeakMap<HTMLElement, boolean>();
const mediaObservers = new WeakMap<Element, { obs: IntersectionObserver; handlers: Map<Element, () => void> }>();

function findScrollRoot(node: HTMLElement): HTMLElement | null {
  let el = node.parentElement;
  while (el && el !== document.documentElement) {
    let ok = mediaScrollCache.get(el);
    if (ok === undefined) {
      const overflow = getComputedStyle(el).overflowY;
      ok = overflow === "auto" || overflow === "scroll" || overflow === "overlay";
      mediaScrollCache.set(el, ok);
    }
    if (ok) return el;
    el = el.parentElement;
  }
  return null;
}

function observeMediaOnce(node: HTMLElement, onShow: () => void) {
  if (typeof IntersectionObserver !== "function") {
    onShow();
    return () => {};
  }
  const root = findScrollRoot(node);
  const key = root || document.documentElement;
  let bucket = mediaObservers.get(key);
  if (!bucket) {
    const handlers = new Map<Element, () => void>();
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting && entry.intersectionRatio <= 0) continue;
          const fn = handlers.get(entry.target);
          if (fn) {
            handlers.delete(entry.target);
            obs.unobserve(entry.target);
            fn();
          }
        }
      },
      { root, rootMargin: "280px" },
    );
    bucket = { obs, handlers };
    mediaObservers.set(key, bucket);
  }
  bucket.handlers.set(node, onShow);
  bucket.obs.observe(node);
  return () => {
    bucket.handlers.delete(node);
    bucket.obs.unobserve(node);
  };
}

const MediaFrame = memo(function MediaFrame({ chatKey, msg, album = false, picked = false, onOpen, onSelect }: { chatKey: string; msg: LiveMsg; album?: boolean; picked?: boolean; onOpen?: () => void; onSelect?: (point: { x: number; y: number }, additive: boolean) => void }) {
  const initialImage = msg.visual === "photo" ? (peekMediaUrl(chatKey, msg.id, "thumb") || peekMediaUrl(chatKey, msg.id, "image")) : "";
  const initialPoster = msg.visual === "video" ? peekMediaUrl(chatKey, msg.id, "poster") : "";
  const initialClip = msg.visual === "animation" ? peekMediaUrl(chatKey, msg.id, "video") : "";
  const [visible, setVisible] = useState(Boolean(initialImage || initialPoster || initialClip));
  const [image, setImage] = useState(initialImage);
  const [clip, setClip] = useState(initialClip);
  const [poster, setPoster] = useState(initialPoster);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ratio, setRatio] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [playerNote, setPlayerNote] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const photoUrl = msg.visual === "photo" ? (peekMediaUrl(chatKey, msg.id, "thumb") || peekMediaUrl(chatKey, msg.id, "image")) : "";
    const posterUrl = msg.visual === "video" ? peekMediaUrl(chatKey, msg.id, "poster") : "";
    const clipUrl = msg.visual === "animation" ? peekMediaUrl(chatKey, msg.id, "video") : "";
    setImage(photoUrl);
    setPoster(posterUrl);
    setClip(clipUrl);
    setFailed(false);
    if (photoUrl || posterUrl || clipUrl) setVisible(true);
  }, [chatKey, msg.id, msg.visual]);

  useEffect(() => {
    if (visible) return;
    const el = box.current;
    if (!el) return;
    return observeMediaOnce(el, () => setVisible(true));
  }, [visible]);

  useEffect(() => {
    if (!visible || msg.visual === "video") return;
    const mode = msg.visual === "photo" ? "thumb" : "video";
    const cached = msg.visual === "photo"
      ? (peekMediaUrl(chatKey, msg.id, "thumb") || peekMediaUrl(chatKey, msg.id, "image"))
      : peekMediaUrl(chatKey, msg.id, "video");
    if (cached) {
      if (msg.visual === "photo") setImage(cached);
      else setClip(cached);
      return;
    }
    let dead = false;
    const ctrl = new AbortController();
    setFailed(false);
    void mediaObjectUrl(chatKey, msg.id, mode, undefined, ctrl.signal)
      .then((url) => {
        if (dead || ctrl.signal.aborted) return;
        if (!url) {
          setFailed(true);
          return;
        }
        if (msg.visual === "photo") setImage(url);
        else setClip(url);
      })
      .catch(() => {
        if (!dead && !ctrl.signal.aborted) setFailed(true);
      });
    return () => {
      dead = true;
      ctrl.abort();
    };
  }, [visible, attempt, chatKey, msg.id, msg.visual]);

  useEffect(() => {
    if (!visible || msg.visual !== "video") return;
    const cached = peekMediaUrl(chatKey, msg.id, "poster");
    if (cached) {
      setPoster(cached);
      return;
    }
    let dead = false;
    const ctrl = new AbortController();
    void mediaObjectUrl(chatKey, msg.id, "poster", undefined, ctrl.signal)
      .then((url) => {
        if (!dead && !ctrl.signal.aborted && url) setPoster(url);
      })
      .catch(() => undefined);
    return () => {
      dead = true;
      ctrl.abort();
    };
  }, [visible, chatKey, msg.id, msg.visual]);

  useEffect(() => {
    const keys: string[] = [];
    if (image) {
      keys.push(mediaCacheKey(chatKey, msg.id, "thumb"));
      keys.push(mediaCacheKey(chatKey, msg.id, "image"));
    }
    if (poster) keys.push(mediaCacheKey(chatKey, msg.id, "poster"));
    if (clip) keys.push(mediaCacheKey(chatKey, msg.id, "video"));
    for (const k of keys) holdTgMedia(k);
    return () => {
      for (const k of keys) releaseTgMedia(k);
    };
  }, [chatKey, msg.id, image, poster, clip]);

  const play = () => {
    if (clip) return;
    if (busy) {
      cancelVideoDownload(chatKey, msg.id);
      setBusy(false);
      setRatio(0);
      setPlayerNote("");
      return;
    }
    const signal = beginVideoDownload(chatKey, msg.id);
    signal.addEventListener(
      "abort",
      () => {
        setBusy(false);
        setRatio(0);
        setPlayerNote("");
      },
      { once: true },
    );
    setBusy(true);
    setFailed(false);
    setPlayerNote("");
    setRatio(0);
    void mediaObjectUrl(chatKey, msg.id, "video", (next) => {
      if (!signal.aborted) setRatio(next);
    }, signal)
      .then(async (url) => {
        if (signal.aborted) return;
        if (!url) {
          setFailed(true);
          return;
        }
        const onDesktop = Boolean(desktopBridge()?.playLocalFinish);
        const opened = onDesktop
          ? await desktopPlayBlob(url, msg.media || "Telegram", {
              theme: useShelf.getState().theme,
              ...picturePayload(),
            })
          : null;
        if (signal.aborted) return;
        if (onDesktop) {
          if (opened?.ok) setPlayerNote([opened.dlss, opened.hdr].filter(Boolean).join(" ") || opened.message || "已用 MPV 打開");
          else setPlayerNote(opened?.message || "MPV 沒有打開");
          return;
        }
        setClip(url);
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
  };

  return (
    <div
      ref={box}
      data-media=""
      data-mid={msg.id}
      className={cn("relative", picked && "z-[1]")}
      onKeyDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        if (!onSelect) return;
        event.preventDefault();
        event.stopPropagation();
        onSelect({ x: event.clientX, y: event.clientY }, event.ctrlKey || event.metaKey);
      }}
    >
      {image ? (
        <div
          role="button"
          tabIndex={0}
          className="block w-full"
          aria-label="放大相片"
          onPointerDown={(event) => {
            const side = event.button === 3 || event.button === 4 || event.button > 4;
            event.currentTarget.dataset.left = event.button === 0 && !sideClickBlocked() ? "1" : "";
            if (side) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          onPointerUp={(event) => {
            const left = event.currentTarget.dataset.left === "1" && event.button === 0 && !sideClickBlocked();
            event.currentTarget.dataset.left = "";
            if (!left) return;
            event.preventDefault();
            event.stopPropagation();
            onOpen?.();
          }}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onAuxClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            onOpen?.();
          }}
        >
          <img src={image} alt="相片" decoding="async" draggable={false} className={album ? "pointer-events-none aspect-square w-full object-cover" : "pointer-events-none max-h-80 w-full rounded-2xl object-contain"} />
        </div>
      ) : null}
      {clip ? (
        <video
          src={clip}
          poster={poster || undefined}
          controls
          playsInline
          autoPlay={msg.visual === "animation"}
          muted={msg.visual === "animation"}
          loop={msg.visual === "animation"}
          className={album ? "aspect-square w-full bg-mist object-cover" : "max-h-80 w-full rounded-2xl bg-mist"}
        />
      ) : null}
      {!image && !clip && !failed && msg.visual === "photo" ? (
        <span className={cn("grid place-items-center bg-mist text-xs text-muted", album ? "aspect-square" : "h-36 rounded-2xl")}>載入相片…</span>
      ) : null}
      {!clip && msg.visual !== "photo" && !failed ? (
        <button
          type="button"
          className="relative block w-full"
          aria-label={busy ? "取消下載" : "播放影片"}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            play();
          }}
        >
          {poster ? <img src={poster} alt="" decoding="async" draggable={false} className={cn("pointer-events-none", album ? "aspect-square w-full object-cover" : "max-h-80 w-full rounded-2xl object-contain")} /> : <span className={cn("grid place-items-center bg-mist text-xs text-muted", album ? "aspect-square" : "h-36 rounded-2xl")}>{msg.media || "影片"}</span>}
          <span className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="grid size-12 place-items-center rounded-full bg-brass text-on-mint">
              {busy ? <X className="size-5" /> : <Play className="size-5 fill-current" />}
            </span>
          </span>
          <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-ink px-2 py-0.5 text-[11px] text-panel">
            {playerNote || (busy ? (ratio > 0 ? `${Math.round(ratio * 100)}%` : "下載中") : msg.seconds ? formatDuration(msg.seconds) : "播放")}
          </span>
        </button>
      ) : null}
      {failed ? (
        <button type="button" className={cn("grid w-full place-items-center bg-mist px-3 text-xs text-muted", album ? "aspect-square" : "h-24 rounded-2xl")} onClick={() => (msg.visual === "video" ? play() : setAttempt((n) => n + 1))}>
          無法載入，再試一次
        </button>
      ) : null}
      {picked ? <span className={cn("pointer-events-none absolute inset-0 z-10 ring-2 ring-inset ring-mint", album ? "" : "rounded-2xl")} /> : null}
    </div>
  );
});

function PicturePage({
  chatKey,
  items,
  currentId,
  onCurrent,
  onClose,
}: {
  chatKey: string;
  items: LiveMsg[];
  currentId: number;
  onCurrent: (id: number) => void;
  onClose: () => void;
}) {
  const index = items.findIndex((item) => item.id === currentId);
  const msg = index >= 0 ? items[index] : undefined;
  const [url, setUrl] = useState("");
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);

  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    if (!msg) {
      setUrl("");
      return;
    }
    const instant = msg.visual === "photo"
      ? (peekMediaUrl(chatKey, msg.id, "image") || peekMediaUrl(chatKey, msg.id, "thumb"))
      : peekMediaUrl(chatKey, msg.id, "poster");
    setUrl(instant);
  }, [chatKey, msg?.id, msg?.visual]);

  useEffect(() => {
    if (!msg) return;
    const mode = msg.visual === "photo" ? "image" : "poster";
    const keys = [mediaCacheKey(chatKey, msg.id, mode)];
    if (msg.visual === "photo") keys.push(mediaCacheKey(chatKey, msg.id, "thumb"));
    for (const k of keys) holdTgMedia(k);
    let dead = false;
    const ctrl = new AbortController();
    void mediaObjectUrl(chatKey, msg.id, mode, undefined, ctrl.signal).then((next) => {
      if (!dead && !ctrl.signal.aborted && next) setUrl(next);
    }).catch(() => undefined);
    return () => {
      dead = true;
      ctrl.abort();
      for (const k of keys) releaseTgMedia(k);
    };
  }, [chatKey, msg]);

  useEffect(() => {
    const block = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    const zoom = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const cx = event.clientX - window.innerWidth / 2;
      const cy = event.clientY - window.innerHeight / 2;
      setScale((value) => {
        const next = Math.min(4, Math.max(1, value + (event.deltaY < 0 ? 0.25 : -0.25)));
        const ratio = next / value;
        setOffset((point) => ({
          x: cx - (cx - point.x) * ratio,
          y: cy - (cy - point.y) * ratio,
        }));
        return next;
      });
    };
    window.addEventListener("wheel", zoom, { capture: true, passive: false });
    window.addEventListener("keydown", block, true);
    window.addEventListener("contextmenu", block, true);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("wheel", zoom, true);
      window.removeEventListener("keydown", block, true);
      window.removeEventListener("contextmenu", block, true);
      document.body.style.overflow = previous;
    };
  }, []);

  if (!msg) return null;
  return (
    <div
      className="fixed inset-0 z-[100] cursor-grab active:cursor-grabbing"
      role="dialog"
      aria-modal="true"
      aria-label="圖片"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        if ((event.target as HTMLElement).closest("button")) return;
        drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (Math.hypot(dx, dy) > 4) start.moved = true;
        setOffset({ x: start.ox + dx, y: start.oy + dy });
      }}
      onPointerUp={(event) => {
        const start = drag.current;
        drag.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        if (!start?.moved && !(event.target as HTMLElement).closest("button, img")) onClose();
      }}
    >
      <button type="button" className="absolute top-4 right-4 z-10 grid size-11 place-items-center rounded-full bg-ink/80 text-panel" aria-label="關閉" onClick={onClose}>
        <X className="size-5" />
      </button>
      {url ? (
        <img
          src={url}
          alt=""
          draggable={false}
          className="pointer-events-none absolute top-1/2 left-1/2 max-h-[92dvh] max-w-[92vw] object-contain select-none"
          style={{ transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${scale})` }}
        />
      ) : (
        <p className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-sm text-ivory">載入圖片…</p>
      )}
    </div>
  );
}

function CommentThread({
  chatKey,
  open,
  count,
  busy,
  items,
  onToggle,
  onLink,
  onTag,
}: {
  chatKey: string;
  open: boolean;
  count: number;
  busy: boolean;
  items: LiveMsg[];
  onToggle: () => void;
  onLink: (url: string) => void;
  onTag: (name: string) => void;
}) {
  const mediaKey = `${chatKey}:reply`;
  return (
    <span className="mt-2 block" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        className="flex w-full items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-left text-sm text-ivory"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onToggle();
        }}
      >
        <MessageCircle className="size-4 shrink-0 text-brass" />
        <span className="min-w-0 flex-1">{open ? "收起留言" : count > 0 ? `${count} 則留言` : "留言"}</span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <span className="mt-1.5 block space-y-1.5">
          {busy ? <span className="block px-1 text-xs text-muted">正在載入留言…</span> : null}
          {!busy && items.length === 0 ? <span className="block px-1 text-xs text-muted">還沒有留言。</span> : null}
          {items.map((item) => (
            <span key={item.id} className="block rounded-xl bg-panel px-3 py-2 text-left">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-xs font-medium text-brass">{item.from || "留言"}</span>
                {item.date ? <span className="shrink-0 text-[11px] tabular-nums text-faint">{clock(item.date)}</span> : null}
              </span>
              {item.visual ? <span className="mt-1.5 block"><MediaFrame chatKey={mediaKey} msg={item} /></span> : null}
              {item.text ? (
                <span className="mt-0.5 block text-sm leading-relaxed break-words whitespace-pre-wrap text-ivory">
                  <MessageText text={item.text} links={item.links} onTag={onTag} onMagnet={onLink} onShare={onLink} onLink={onLink} />
                </span>
              ) : null}
              {!item.visual && (item.fileName || item.media === "檔案" || item.media === "Torrent" || item.media === "語音訊息" || item.media === "貼圖" || item.media === "附件") ? (
                <button
                  type="button"
                  className="mt-1.5 flex w-full min-w-0 items-center gap-2 rounded-lg bg-soft px-2 py-1.5 text-left text-sm text-ivory"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    void originalFile(mediaKey, item.id).then((file) => {
                      if (!file) return;
                      const url = URL.createObjectURL(file);
                      const link = document.createElement("a");
                      link.href = url;
                      link.download = file.name;
                      link.click();
                      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
                    });
                  }}
                >
                  <Paperclip className="size-4 shrink-0 text-brass" />
                  <span className="min-w-0 flex-1 truncate">{item.fileName || item.media}</span>
                  {item.fileSize ? <span className="shrink-0 text-xs text-muted">{item.fileSize}</span> : null}
                </button>
              ) : null}
            </span>
          ))}
        </span>
      ) : null}
    </span>
  );
}

function PageCard({ page, onOpen }: { page: { url: string; title: string; description: string; site: string }; onOpen: () => void }) {
  return (
    <button type="button" className="mt-2 block w-full min-w-0 overflow-hidden rounded-xl border border-line bg-panel px-3 py-2 text-left text-ivory" onClick={(event) => { event.stopPropagation(); onOpen(); }}>
      {page.site ? <span className="block truncate text-xs text-brass">{page.site}</span> : null}
      {page.title ? <span className="mt-0.5 block text-sm font-medium break-words text-ivory">{page.title}</span> : null}
      {page.description ? <span className="mt-1 block text-xs leading-relaxed break-words whitespace-pre-wrap text-muted">{page.description}</span> : null}
      {page.url ? <span className="mt-1 block truncate text-xs text-brass">{page.url}</span> : null}
    </button>
  );
}

function openLink(url: string, onToast: (text: string) => void, onOpenChat?: (row: LiveRow, messageId?: number) => void) {
  const clean = url.trim();
  if (!clean) return;
  if (/mypikpak\.(?:com|net)\/s\//i.test(clean)) {
    useMagnetQueue.getState().pushShare(clean);
    return;
  }
  if (clean.startsWith("magnet:") || /\.torrent(?:$|[?#])/i.test(clean)) {
    if (!useShelf.getState().creds) {
      onToast("請先在 Phoenix 登入 PikPak");
      return;
    }
    useMagnetQueue.getState().push(clean);
    return;
  }
  if (isTelegramLink(clean)) {
    void openTelegramLink(clean)
      .then((found) => onOpenChat?.(found.row, found.messageId))
      .catch((err) => onToast(humanize(err)));
    return;
  }
  window.open(clean, "_blank", "noopener,noreferrer");
}

function MessageText({
  text,
  links,
  onTag,
  onMagnet,
  onShare,
  onLink,
}: {
  text: string;
  links: { start: number; end: number; url: string }[];
  onTag: (name: string) => void;
  onMagnet: (url: string) => void;
  onShare: (url: string) => void;
  onLink: (url: string) => void;
}) {
  const marks = [...(links ?? [])].filter((link) => link.end > link.start).sort((a, b) => a.start - b.start);
  if (!marks.length) return <Hashtags text={text} onTag={onTag} onMagnet={onMagnet} onShare={onShare} onLink={onLink} />;
  const parts: ReactNode[] = [];
  let cursor = 0;
  marks.forEach((link, index) => {
    if (link.start < cursor) return;
    if (link.start > cursor) parts.push(<Hashtags key={`t${cursor}`} text={text.slice(cursor, link.start)} onTag={onTag} onMagnet={onMagnet} onShare={onShare} onLink={onLink} />);
    const label = text.slice(link.start, link.end) || link.url;
    parts.push(
      <button key={`l${index}`} type="button" className="break-all text-left text-brass underline decoration-brass/50 underline-offset-2" onClick={(event) => { event.preventDefault(); event.stopPropagation(); onLink(link.url); }}>
        {label}
      </button>,
    );
    cursor = Math.max(cursor, link.end);
  });
  if (cursor < text.length) parts.push(<Hashtags key={`t${cursor}`} text={text.slice(cursor)} onTag={onTag} onMagnet={onMagnet} onShare={onShare} onLink={onLink} />);
  return <>{parts}</>;
}

function Hashtags({ text, onTag, onMagnet, onShare, onLink }: { text: string; onTag: (name: string) => void; onMagnet: (url: string) => void; onShare: (url: string) => void; onLink: (url: string) => void }) {
  const parts: ReactNode[] = [];
  const re = /magnet:\?[^\s]+|https?:\/\/(?:[\w.-]+\.)?mypikpak\.(?:com|net)\/s\/[^\s]+|https?:\/\/\S+?\.torrent\b|https?:\/\/[^\s]+|tg:\/\/[^\s]+|#([\p{L}\p{N}_]{1,64})/gu;
  let last = 0;
  for (const match of text.matchAll(re)) {
    const index = match.index ?? 0;
    if (index > last) parts.push(text.slice(last, index));
    const raw = match[0].replace(/[),，。]+$/u, "");
    if (raw.startsWith("magnet:")) {
      parts.push(
        <button
          key={`${index}-magnet`}
          type="button"
          className="magnet-link break-all text-left"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onMagnet(raw);
          }}
        >
          {raw}
        </button>,
      );
    } else if (raw.includes("mypikpak.")) {
      parts.push(
        <button
          key={`${index}-share`}
          type="button"
          className="magnet-link break-all text-left"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onShare(raw);
          }}
        >
          {raw}
        </button>,
      );
    } else if (/\.torrent$/i.test(raw)) {
      parts.push(
        <button
          key={`${index}-torrent`}
          type="button"
          className="magnet-link break-all text-left"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onMagnet(raw);
          }}
        >
          {raw}
        </button>,
      );
    } else if (/^(https?:|tg:)/i.test(raw)) {
      parts.push(
        <button
          key={`${index}-link`}
          type="button"
          className="break-all text-left text-brass underline decoration-brass/50 underline-offset-2"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onLink(raw);
          }}
        >
          {raw}
        </button>,
      );
    } else {
      const name = match[1] ?? "";
      parts.push(
        <button
          key={`${index}-${name}`}
          type="button"
          className="text-mint underline decoration-mint/40 underline-offset-2"
          onClick={(event) => {
            event.stopPropagation();
            onTag(name);
          }}
        >
          #{name}
        </button>,
      );
    }
    last = index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
