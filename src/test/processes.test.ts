import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PROCESSES,
  addProcess,
  canSwitchOff,
  deleteProcess,
  defaultProcessKey,
  processKey,
  processLabel,
  routeNotice,
  routeProgress,
  processOptions,
  renameProcess,
  setProcesses,
} from "@/lib/processes";
import { sentenceCaseProcess } from "@/lib/format";

afterEach(() => setProcesses(DEFAULT_PROCESSES));

describe("mill processes", () => {
  it("keeps existing records working with the starting list", () => {
    expect(processKey("Steam-Rice")).toBe("steam rice");
    expect(processKey("halfboiled")).toBe("half boiled");
    expect(processKey("")).toBe("raw rice");
    expect(sentenceCaseProcess("raw")).toBe("Raw rice");
    expect(processLabel("")).toBe("—");
  });

  it("shows a custom name everywhere while old records keep their saved value", () => {
    const renamed = renameProcess(DEFAULT_PROCESSES, "steam rice", "Sella");
    if (!renamed.ok) throw new Error(renamed.error);
    setProcesses(DEFAULT_PROCESSES.map((p) => (p.key === "steam rice" ? renamed.process : p)));
    expect(sentenceCaseProcess("steam rice")).toBe("Sella");
    expect(processKey("Sella")).toBe("steam rice");
    expect(processKey("Steam rice")).toBe("steam rice");
    expect(processOptions().find((o) => o.value === "steam rice")?.label).toBe("Sella");
  });

  it("adds a custom process with no planned route", () => {
    const added = addProcess(DEFAULT_PROCESSES, "  Usna  ");
    if (!added.ok) throw new Error(added.error);
    expect(added.process.key).toBe("usna");
    setProcesses([...DEFAULT_PROCESSES, added.process]);
    expect(added.process.route).toEqual([]);
    expect(processOptions().at(-1)).toEqual({ value: "usna", label: "Usna" });
  });

  it("refuses a name that is empty or already used", () => {
    expect(addProcess(DEFAULT_PROCESSES, " ").ok).toBe(false);
    expect(addProcess(DEFAULT_PROCESSES, "raw-rice").ok).toBe(false);
    expect(renameProcess(DEFAULT_PROCESSES, "boiled", "Raw rice").ok).toBe(false);
  });

  it("hides a switched-off process from pickers but still names old records", () => {
    setProcesses(DEFAULT_PROCESSES.map((p) => (p.key === "raw rice" ? { ...p, active: false } : p)));
    expect(processOptions().some((o) => o.value === "raw rice")).toBe(false);
    expect(defaultProcessKey()).toBe("steam rice");
    expect(processLabel("raw rice")).toBe("Raw rice");
  });

  it("fixes the name of a process once a record carries it, and frees it when none does", () => {
    expect(renameProcess(DEFAULT_PROCESSES, "boiled", "Usna", 1).ok).toBe(false);
    expect(renameProcess(DEFAULT_PROCESSES, "boiled", "Usna", 0).ok).toBe(true);
  });

  it("deletes a process only when nothing is recorded against it", () => {
    expect(deleteProcess(DEFAULT_PROCESSES, "boiled", 3).ok).toBe(false);
    expect(deleteProcess(DEFAULT_PROCESSES, "boiled", 0).ok).toBe(true);
    expect(deleteProcess(DEFAULT_PROCESSES.slice(0, 1), "raw rice", 0).ok).toBe(false);
  });

  it("always keeps one process in use", () => {
    const one = DEFAULT_PROCESSES.map((p) => ({ ...p, active: p.key === "boiled" }));
    expect(canSwitchOff(one, "boiled")).toBe(false);
    expect(canSwitchOff(DEFAULT_PROCESSES, "boiled")).toBe(true);
  });

  it("never raises a notice when a process has no planned route", () => {
    expect(routeNotice([], ["steam", "steam"], "steam")).toBeNull();
  });

  it("raises a notice, not a block, when a batch goes to the cooker again", () => {
    const route = ["dry", "boil", "steam", "dry"] as const;
    expect(routeNotice([...route], ["dry", "boil"], "steam")).toBeNull();
    expect(routeNotice([...route], ["dry", "boil", "steam"], "steam")).toEqual({
      kind: "extra",
      done: 1,
      planned: 1,
    });
    expect(routeNotice([...route], ["dry"], "steam")).toEqual({ kind: "out-of-order", expected: "boil" });
  });

  it("marks only the steps outside the plan when comparing planned with done", () => {
    expect(routeProgress(["dry", "boil", "steam", "dry"], ["dry", "boil", "steam", "steam", "dry"])).toEqual([
      { step: "dry", extra: false },
      { step: "boil", extra: false },
      { step: "steam", extra: false },
      { step: "steam", extra: true },
      { step: "dry", extra: false },
    ]);
  });
});
