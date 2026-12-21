// Grain mismatch check: what is compared when grain moves from one container into
// another, and how a batch's "process done" is worded. A mismatch is a warning the
// operator may go past; it never stops a movement.
import { PROCESS_STEPS, processKey, processLabel, type ProcessStep } from "./processes";

export type MismatchKind = "variety" | "process" | "process_done";
export const MISMATCH_KINDS: MismatchKind[] = ["variety", "process", "process_done"];
export const MISMATCH_LABELS: Record<MismatchKind, string> = {
  variety: "Variety",
  process: "Process",
  process_done: "Process done",
};

/** One run of drying, boiling or steaming, or several in a row of the same kind. */
export type DoneRun = { step: ProcessStep; seconds: number };

const STEP_DONE: Record<ProcessStep, string> = { dry: "Dried", boil: "Boiled", steam: "Cooked" };

type HistoryStage = {
  depth: number;
  started_at: string | null;
  runs: Array<{ process_done: string; started_at?: string | null; seconds?: number | string | null }>;
};

/**
 * What a batch has been through, oldest first, from its `batch_history` stages.
 * Runs of the same kind that follow each other are joined and their time added up.
 */
export function doneSequence(stages: HistoryStage[]): DoneRun[] {
  const time = (value: string | null | undefined) => (value ? new Date(value).getTime() : 0);
  const sequence: DoneRun[] = [];
  [...stages]
    .sort((a, b) => time(a.started_at) - time(b.started_at) || b.depth - a.depth)
    .forEach((stage) => {
      [...stage.runs]
        .sort((a, b) => time(a.started_at) - time(b.started_at))
        .forEach((run) => {
          if (!PROCESS_STEPS.includes(run.process_done as ProcessStep)) return;
          const step = run.process_done as ProcessStep;
          const seconds = Math.max(0, Number(run.seconds) || 0);
          const last = sequence[sequence.length - 1];
          if (last && last.step === step) last.seconds += seconds;
          else sequence.push({ step, seconds });
        });
    });
  return sequence;
}

/** "1h 30m", "45m", "2h"; under a minute reads "under 1m". */
export function shortDuration(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  if (minutes < 1) return "under 1m";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** "Dried (1h 30m) → Cooked (45m)"; "Fresh" when nothing has been done yet. */
export function doneText(sequence: DoneRun[]): string {
  if (sequence.length === 0) return "Fresh";
  return sequence.map((run) => `${STEP_DONE[run.step]} (${shortDuration(run.seconds)})`).join(" → ");
}

/** The short form for a long history: "Dried 2x (3h), Cooked 1x (45m)". */
export function doneTotalsText(sequence: DoneRun[]): string {
  if (sequence.length === 0) return "Fresh";
  return PROCESS_STEPS.filter((step) => sequence.some((run) => run.step === step))
    .map((step) => {
      const runs = sequence.filter((run) => run.step === step);
      const seconds = runs.reduce((sum, run) => sum + run.seconds, 0);
      return `${STEP_DONE[step]} ${runs.length}x (${shortDuration(seconds)})`;
    })
    .join(", ");
}

/** Two batches have the same process done when they went through the same steps in the same order. */
export function doneSignature(sequence: DoneRun[]): string {
  return sequence.map((run) => run.step).join(">");
}

/** A batch of grain as the check sees it. `done` is null when its history is not known. */
export type GrainLot = {
  variety?: unknown;
  process?: unknown;
  done: DoneRun[] | null;
};

function varietyToken(value: unknown): string {
  const text = String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return text === "—" || text === "-" ? "" : text;
}

function processValue(value: unknown): string {
  const text = String(value ?? "").trim();
  return text === "—" || text === "-" ? "" : text;
}

function distinct(values: string[]): string[] {
  return Array.from(new Set(values));
}

function differs(inside: string[], incoming: string[]): boolean {
  return inside.some((value) => incoming.some((other) => other !== value));
}

/**
 * The ways the grain coming in differs from the grain already inside. Empty when the
 * container is empty or everything matches. A value that is not recorded on one side
 * is never counted as a mismatch.
 */
export function findMismatches(inside: GrainLot[], incoming: GrainLot[]): MismatchKind[] {
  if (inside.length === 0 || incoming.length === 0) return [];
  const kinds: MismatchKind[] = [];
  const varieties = (lots: GrainLot[]) => distinct(lots.map((lot) => varietyToken(lot.variety)).filter(Boolean));
  const processes = (lots: GrainLot[]) =>
    distinct(lots.map((lot) => processValue(lot.process)).filter(Boolean).map((value) => processKey(value)));
  const done = (lots: GrainLot[]) =>
    distinct(lots.filter((lot) => lot.done !== null).map((lot) => doneSignature(lot.done ?? [])));
  if (differs(varieties(inside), varieties(incoming))) kinds.push("variety");
  if (differs(processes(inside), processes(incoming))) kinds.push("process");
  if (differs(done(inside), done(incoming))) kinds.push("process_done");
  return kinds;
}

/** "BPT 5204 · Steam rice · Dried (1h) → Cooked (2h)" for each different lot, without repeats. */
export function describeLots(lots: GrainLot[]): string[] {
  return distinct(
    lots.map((lot) =>
      [
        varietyToken(lot.variety) ? String(lot.variety).trim() : "Variety not recorded",
        processValue(lot.process) ? processLabel(lot.process) : "Process not recorded",
        lot.done === null ? "Process done not known" : doneText(lot.done),
      ].join(" · "),
    ),
  );
}

function sideValues(lots: GrainLot[], kind: MismatchKind, short: boolean): string {
  const values =
    kind === "variety"
      ? distinct(lots.filter((lot) => varietyToken(lot.variety)).map((lot) => String(lot.variety).trim()))
      : kind === "process"
        ? distinct(lots.filter((lot) => processValue(lot.process)).map((lot) => processLabel(lot.process)))
        : distinct(
            lots
              .filter((lot) => lot.done !== null)
              .map((lot) => (short ? doneTotalsText(lot.done ?? []) : doneText(lot.done ?? []))),
          );
  return values.join(" + ") || "—";
}

/** "Variety: BPT 5204 vs Sona Masoori | Process done: [Dried (1h) → Cooked (2h)] vs [Fresh]". */
export function mismatchSummary(
  kinds: MismatchKind[],
  inside: GrainLot[],
  incoming: GrainLot[],
  short = false,
): string {
  return kinds
    .map((kind) => {
      const wrap = (text: string) => (kind === "process_done" ? `[${text}]` : text);
      return `${MISMATCH_LABELS[kind]}: ${wrap(sideValues(inside, kind, short))} vs ${wrap(sideValues(incoming, kind, short))}`;
    })
    .join(" | ");
}

export const ALERT_BODY_MAX = 180;

/**
 * The alert sent to the owner for the kinds that are switched on. Null when none of
 * the kinds found is switched on. A long history is shortened to totals so the
 * message is never cut off.
 */
export function mismatchAlertBody(input: {
  operator: string;
  destination: string;
  kinds: MismatchKind[];
  enabled: Record<MismatchKind, boolean>;
  inside: GrainLot[];
  incoming: GrainLot[];
}): string | null {
  const kinds = input.kinds.filter((kind) => input.enabled[kind]);
  if (kinds.length === 0) return null;
  const head = `${input.operator || "Someone"} moved grain into ${input.destination}. `;
  const full = head + mismatchSummary(kinds, input.inside, input.incoming);
  if (full.length <= ALERT_BODY_MAX) return full;
  const short = head + mismatchSummary(kinds, input.inside, input.incoming, true);
  return short.length <= ALERT_BODY_MAX ? short : `${short.slice(0, ALERT_BODY_MAX - 1)}…`;
}
