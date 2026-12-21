// The mill's paddy processes (raw rice, steam rice, ...). The list is edited in
// Settings and saved in `mill_processes`; every screen reads names, order and
// "goes through the cooker" from here instead of hard-coding them.
//
// A process has a `key` (the text saved on records, never changed) and a `name`
// (what staff see, free to rename). Earlier names are kept as aliases so old
// records still find their process.

export type MillProcess = {
  key: string;
  name: string;
  needsCooking: boolean;
  sortOrder: number;
  active: boolean;
  aliases: string[];
};

export const PROCESS_LIMIT = 12;
export const PROCESS_NAME_MAX = 30;

export const DEFAULT_PROCESSES: MillProcess[] = [
  { key: "raw rice", name: "Raw rice", needsCooking: false, sortOrder: 1, active: true, aliases: ["raw"] },
  { key: "steam rice", name: "Steam rice", needsCooking: true, sortOrder: 2, active: true, aliases: ["steam"] },
  { key: "boiled", name: "Boiled", needsCooking: true, sortOrder: 3, active: true, aliases: ["full boiled"] },
  { key: "half boiled", name: "Half boiled", needsCooking: true, sortOrder: 4, active: true, aliases: [] },
  { key: "double boiled", name: "Double boiled", needsCooking: true, sortOrder: 5, active: true, aliases: [] },
];

/** "Half-Boiled", "half_boiled" and " half  boiled " are the same text. */
export function processToken(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s\-_]+/g, " ");
}

function compact(token: string): string {
  return token.replace(/ /g, "");
}

function sortProcesses(list: MillProcess[]): MillProcess[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

function buildIndex(list: MillProcess[]): Map<string, MillProcess> {
  const index = new Map<string, MillProcess>();
  const put = (text: string, process: MillProcess) => {
    const token = processToken(text);
    if (!token) return;
    if (!index.has(token)) index.set(token, process);
    if (!index.has(compact(token))) index.set(compact(token), process);
  };
  // Keys and current names win over old names.
  for (const process of list) put(process.key, process);
  for (const process of list) put(process.name, process);
  for (const process of list) for (const alias of process.aliases) put(alias, process);
  return index;
}

/** The process a saved value, a name or an old name belongs to; null when none does. */
export function findProcess(list: MillProcess[], value: unknown): MillProcess | null {
  const token = processToken(value);
  if (!token) return null;
  const index = list === current.list ? current.index : buildIndex(list);
  return index.get(token) ?? index.get(compact(token)) ?? null;
}

let current = { list: sortProcesses(DEFAULT_PROCESSES), index: buildIndex(DEFAULT_PROCESSES) };

/** Replaces the list every screen reads; called when the saved list loads or changes. */
export function setProcesses(list: MillProcess[]): void {
  const sorted = sortProcesses(list.length > 0 ? list : DEFAULT_PROCESSES);
  current = { list: sorted, index: buildIndex(sorted) };
}

export function getProcesses(): MillProcess[] {
  return current.list;
}

/** Processes offered when entering new records, in the order set in Settings. */
export function activeProcesses(list: MillProcess[] = current.list): MillProcess[] {
  const active = list.filter((process) => process.active);
  return active.length > 0 ? active : list.slice(0, 1);
}

export function processOptions(list: MillProcess[] = current.list): Array<{ value: string; label: string }> {
  return activeProcesses(list).map((process) => ({ value: process.key, label: process.name }));
}

/** The process used when a record does not say which one: the first in the list. */
export function defaultProcessKey(list: MillProcess[] = current.list): string {
  return activeProcesses(list)[0]?.key ?? "raw rice";
}

/**
 * The value to save or group by. An empty value becomes `fallback` (the default
 * process unless given); a value no process matches is kept as typed, lower-cased.
 */
export function processKey(value: unknown, fallback?: string): string {
  const token = processToken(value);
  if (!token || token === "—") return fallback ?? defaultProcessKey();
  return findProcess(current.list, token)?.key ?? token;
}

/** The name staff see for a saved value; "—" when there is none. */
export function processLabel(value: unknown): string {
  const token = processToken(value);
  if (!token || token === "—") return "—";
  const match = findProcess(current.list, token);
  if (match) return match.name;
  return token
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** True when paddy of this process is steamed or boiled before it is dried. */
export function processNeedsCooking(value: unknown): boolean {
  return findProcess(current.list, value)?.needsCooking ?? false;
}

export type ProcessEditResult =
  | { ok: true; process: MillProcess }
  | { ok: false; error: string };

function cleanName(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

/** A new process typed in Settings; refuses an empty, too long or already used name. */
export function addProcess(list: MillProcess[], input: string, needsCooking: boolean): ProcessEditResult {
  const name = cleanName(input);
  if (!name) return { ok: false, error: "Type a name for the process." };
  if (name.length > PROCESS_NAME_MAX) return { ok: false, error: "Use a shorter name (30 letters at most)." };
  if (list.length >= PROCESS_LIMIT) return { ok: false, error: "Only 12 processes fit. Rename one you no longer use." };
  if (findProcess(list, name)) return { ok: false, error: "A process with this name already exists." };
  const sortOrder = list.reduce((max, process) => Math.max(max, process.sortOrder), 0) + 1;
  return {
    ok: true,
    process: { key: processToken(name), name, needsCooking, sortOrder, active: true, aliases: [] },
  };
}

/** Renames a process; its saved value stays, and the old name still finds it. */
export function renameProcess(list: MillProcess[], key: string, input: string): ProcessEditResult {
  const process = list.find((entry) => entry.key === key);
  if (!process) return { ok: false, error: "This process no longer exists." };
  const name = cleanName(input);
  if (!name) return { ok: false, error: "Type a name for the process." };
  if (name.length > PROCESS_NAME_MAX) return { ok: false, error: "Use a shorter name (30 letters at most)." };
  const clash = findProcess(list, name);
  if (clash && clash.key !== key) return { ok: false, error: "A process with this name already exists." };
  const oldToken = processToken(process.name);
  const aliases =
    oldToken === processToken(name) || oldToken === process.key || process.aliases.includes(oldToken)
      ? process.aliases
      : [...process.aliases, oldToken];
  return { ok: true, process: { ...process, name, aliases } };
}

/** True when this process may be switched off: one process must stay in use. */
export function canSwitchOff(list: MillProcess[], key: string): boolean {
  return list.some((process) => process.active && process.key !== key);
}

type ProcessRow = {
  process_key: string;
  name: string;
  needs_cooking: boolean;
  sort_order: number;
  is_active: boolean;
  aliases: string[] | null;
};

export function processesFromRows(rows: ProcessRow[] | null | undefined): MillProcess[] {
  const list = (rows ?? []).map((row) => ({
    key: row.process_key,
    name: row.name,
    needsCooking: row.needs_cooking,
    sortOrder: row.sort_order,
    active: row.is_active,
    aliases: row.aliases ?? [],
  }));
  return sortProcesses(list.length > 0 ? list : DEFAULT_PROCESSES);
}
