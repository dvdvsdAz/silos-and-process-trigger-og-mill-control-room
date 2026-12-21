import { describe, expect, it } from "vitest";
import {
  ALERT_BODY_MAX,
  doneSequence,
  doneText,
  findMismatches,
  mismatchAlertBody,
  shortDuration,
  type GrainLot,
} from "@/lib/grain-mismatch";

const run = (step: string, seconds: number, at: string) => ({ process_done: step, seconds, started_at: at });
const dried: GrainLot["done"] = [{ step: "dry", seconds: 3600 }];
const driedCookedDried: GrainLot["done"] = [
  { step: "dry", seconds: 3600 },
  { step: "steam", seconds: 7200 },
  { step: "dry", seconds: 3600 },
];

describe("process done wording", () => {
  it("lists the steps in the order they happened, with their time", () => {
    const stages = [
      { depth: 0, started_at: "2026-01-03T00:00:00Z", runs: [run("dry", 3600, "2026-01-03T00:00:00Z")] },
      { depth: 1, started_at: "2026-01-02T00:00:00Z", runs: [run("steam", 7200, "2026-01-02T00:00:00Z")] },
      { depth: 2, started_at: "2026-01-01T00:00:00Z", runs: [run("dry", 3600, "2026-01-01T00:00:00Z")] },
    ];
    expect(doneText(doneSequence(stages))).toBe("Dried (1h) → Cooked (2h) → Dried (1h)");
  });
  it("joins runs of the same kind that follow each other", () => {
    const stages = [
      {
        depth: 0,
        started_at: "2026-01-01T00:00:00Z",
        runs: [run("dry", 1800, "2026-01-01T00:00:00Z"), run("dry", 3600, "2026-01-01T02:00:00Z")],
      },
    ];
    expect(doneText(doneSequence(stages))).toBe("Dried (1h 30m)");
  });
  it("says Fresh when nothing has been done", () => {
    expect(doneText(doneSequence([]))).toBe("Fresh");
  });
  it("writes short times", () => {
    expect(shortDuration(45 * 60)).toBe("45m");
    expect(shortDuration(2 * 3600 + 600)).toBe("2h 10m");
  });
});

describe("findMismatches", () => {
  it("finds nothing when the container is empty", () => {
    expect(findMismatches([], [{ variety: "BPT 5204", process: "steam rice", done: [] }])).toEqual([]);
  });
  it("finds nothing when variety, process and process done all match", () => {
    expect(
      findMismatches(
        [{ variety: "BPT 5204", process: "Steam Rice", done: dried }],
        [{ variety: " bpt 5204 ", process: "steam rice", done: [{ step: "dry", seconds: 60 }] }],
      ),
    ).toEqual([]);
  });
  it("flags a different variety", () => {
    expect(
      findMismatches(
        [{ variety: "BPT 5204", process: "steam rice", done: [] }],
        [{ variety: "Sona Masoori", process: "steam rice", done: [] }],
      ),
    ).toEqual(["variety"]);
  });
  it("flags a different process", () => {
    expect(
      findMismatches(
        [{ variety: "BPT 5204", process: "steam rice", done: [] }],
        [{ variety: "BPT 5204", process: "raw rice", done: [] }],
      ),
    ).toEqual(["process"]);
  });
  it("flags a batch dried, cooked and dried again going in with a batch only dried", () => {
    expect(
      findMismatches(
        [{ variety: "BPT 5204", process: "steam rice", done: dried }],
        [{ variety: "BPT 5204", process: "steam rice", done: driedCookedDried }],
      ),
    ).toEqual(["process_done"]);
  });
  it("does not count a value that is not recorded", () => {
    expect(
      findMismatches(
        [{ variety: "—", process: "", done: null }],
        [{ variety: "Sona Masoori", process: "raw rice", done: dried }],
      ),
    ).toEqual([]);
  });
});

describe("mismatchAlertBody", () => {
  const inside: GrainLot[] = [{ variety: "BPT 5204", process: "steam rice", done: dried }];
  const incoming: GrainLot[] = [{ variety: "Sona Masoori", process: "steam rice", done: driedCookedDried }];
  const all = { variety: true, process: true, process_done: true };

  it("sends only the kinds that are switched on", () => {
    const body = mismatchAlertBody({
      operator: "Jagan",
      destination: "Cooker 1",
      kinds: ["variety", "process_done"],
      enabled: { ...all, variety: false },
      inside,
      incoming,
    });
    expect(body).toBe(
      "Jagan moved grain into Cooker 1. Process done: [Dried (1h)] vs [Dried (1h) → Cooked (2h) → Dried (1h)]",
    );
  });
  it("sends every selected kind that happened", () => {
    const body = mismatchAlertBody({
      operator: "Jagan",
      destination: "Cooker 1",
      kinds: ["variety", "process_done"],
      enabled: all,
      inside,
      incoming,
    });
    expect(body).toContain("Variety: BPT 5204 vs Sona Masoori");
    expect(body).toContain("Process done:");
  });
  it("sends nothing when the kinds found are all switched off", () => {
    expect(
      mismatchAlertBody({
        operator: "Jagan",
        destination: "Cooker 1",
        kinds: ["variety"],
        enabled: { ...all, variety: false },
        inside,
        incoming,
      }),
    ).toBeNull();
  });
  it("never runs past the length a notification shows", () => {
    const long: GrainLot["done"] = Array.from({ length: 12 }, (_, index) => ({
      step: index % 2 === 0 ? ("dry" as const) : ("steam" as const),
      seconds: 5400,
    }));
    const body = mismatchAlertBody({
      operator: "Jagan",
      destination: "Cooker 1",
      kinds: ["process_done"],
      enabled: all,
      inside,
      incoming: [{ variety: "BPT 5204", process: "steam rice", done: long }],
    });
    expect(body).toContain("Dried 6x (9h)");
    expect((body ?? "").length).toBeLessThanOrEqual(ALERT_BODY_MAX);
  });
});
