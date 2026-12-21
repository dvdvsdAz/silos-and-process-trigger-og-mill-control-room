import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PROCESSES,
  addProcess,
  canSwitchOff,
  defaultProcessKey,
  processKey,
  processLabel,
  processNeedsCooking,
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
    expect(processNeedsCooking("boiled")).toBe(true);
    expect(processNeedsCooking("raw rice")).toBe(false);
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

  it("adds a custom process and uses its cooker setting", () => {
    const added = addProcess(DEFAULT_PROCESSES, "  Usna  ", true);
    if (!added.ok) throw new Error(added.error);
    expect(added.process.key).toBe("usna");
    setProcesses([...DEFAULT_PROCESSES, added.process]);
    expect(processNeedsCooking("Usna")).toBe(true);
    expect(processOptions().at(-1)).toEqual({ value: "usna", label: "Usna" });
  });

  it("refuses a name that is empty or already used", () => {
    expect(addProcess(DEFAULT_PROCESSES, " ", false).ok).toBe(false);
    expect(addProcess(DEFAULT_PROCESSES, "raw-rice", false).ok).toBe(false);
    expect(renameProcess(DEFAULT_PROCESSES, "boiled", "Raw rice").ok).toBe(false);
  });

  it("hides a switched-off process from pickers but still names old records", () => {
    setProcesses(DEFAULT_PROCESSES.map((p) => (p.key === "raw rice" ? { ...p, active: false } : p)));
    expect(processOptions().some((o) => o.value === "raw rice")).toBe(false);
    expect(defaultProcessKey()).toBe("steam rice");
    expect(processLabel("raw rice")).toBe("Raw rice");
  });

  it("always keeps one process in use", () => {
    const one = DEFAULT_PROCESSES.map((p) => ({ ...p, active: p.key === "boiled" }));
    expect(canSwitchOff(one, "boiled")).toBe(false);
    expect(canSwitchOff(DEFAULT_PROCESSES, "boiled")).toBe(true);
  });
});
