import { describe, expect, it } from "vitest";
import {
  DESTINATION_TYPES,
  TRANSFER_SOURCES,
  isMovable,
  destinationsForAll,
  sourcesIntoAny,
  allowedDestinations,
  allowedSources,
  isDestinationAllowed,
  resolveTransferRules,
  setDestinationType,
  setDestinationUnit,
} from "@/lib/transfer-rules";

const places = [
  { id: "p1", type: "paddy_silo" },
  { id: "p2", type: "paddy_silo" },
  { id: "m1", type: "mill_paddy_silo" },
  { id: "d1", type: "dryer" },
  { id: "c1", type: "cooker" },
  { id: "g1", type: "godown_silos" },
];
const ids = (list: Array<{ id: string }>) => list.map((place) => place.id);

describe("allowed destinations", () => {
  it("keeps today's destinations until Settings changes them", () => {
    const rules = resolveTransferRules([]);
    expect(ids(allowedDestinations(rules, "paddy_silo", places))).toEqual(["d1", "c1"]);
    expect(ids(allowedDestinations(rules, "dryer", places))).toEqual(["p1", "p2", "m1", "c1", "g1"]);
    expect(ids(allowedDestinations(rules, "cooker", places))).toEqual(["p1", "p2", "m1", "c1", "g1"]);
  });

  it("allows a dryer to go to Paddy silo 1 but not Paddy silo 2", () => {
    const rules = resolveTransferRules([
      { source_type: "dryer", destination_types: ["paddy_silo"], excluded_ids: ["p2"] },
    ]);
    expect(ids(allowedDestinations(rules, "dryer", places))).toEqual(["p1"]);
    expect(isDestinationAllowed(rules, "dryer", { id: "p2", type: "paddy_silo" })).toBe(false);
  });

  it("selects every unit when a kind is picked, and lets single units be removed", () => {
    const start = { types: [] as string[], excluded: [] as string[] };
    const picked = setDestinationType(start, "paddy_silo", true, ["p1", "p2"]);
    expect(picked).toEqual({ types: ["paddy_silo"], excluded: [] });
    const without = setDestinationUnit(picked, "p2", false);
    expect(without.excluded).toEqual(["p2"]);
    expect(setDestinationUnit(without, "p2", true).excluded).toEqual([]);
    expect(setDestinationType(without, "paddy_silo", false, ["p1", "p2"])).toEqual({ types: [], excluded: [] });
  });

  it("shows only the sources that may go into the chosen machine", () => {
    const rules = resolveTransferRules([
      { source_type: "mill_paddy_silo", destination_types: [], excluded_ids: [] },
      { source_type: "paddy_silo", destination_types: ["cooker", "dryer"], excluded_ids: ["c1"] },
    ]);
    expect(ids(allowedSources(rules, { id: "c1", type: "cooker" }, places.slice(0, 3)))).toEqual([]);
    expect(ids(allowedSources(rules, { id: "d1", type: "dryer" }, places.slice(0, 3)))).toEqual(["p1", "p2"]);
  });

  it("lets every kind of container be picked as a destination for every other", () => {
    const rules = resolveTransferRules([
      { source_type: "rice_silo", destination_types: ["dryer", "paddy_silo", "not_a_place"], excluded_ids: null },
      { source_type: "godown_silos", destination_types: ["final_rice_silo"], excluded_ids: null },
    ]);
    expect(rules.rice_silo.types).toEqual(["paddy_silo", "dryer"]);
    expect(isDestinationAllowed(rules, "rice_silo", { id: "p1", type: "paddy_silo" })).toBe(true);
    expect(rules.godown_silos.types).toEqual(["final_rice_silo"]);
    for (const source of TRANSFER_SOURCES) {
      let rule = { types: [] as string[], excluded: [] as string[] };
      for (const type of DESTINATION_TYPES) rule = setDestinationType(rule, type, true, []);
      expect(rule.types).toHaveLength(8);
      expect(source.destinations.every((type) => isMovable(source.key, type))).toBe(true);
    }
  });

  it("allows nothing out of godown and final rice silos until Settings says so", () => {
    const rules = resolveTransferRules([]);
    expect(allowedDestinations(rules, "godown_silos", places)).toEqual([]);
    expect(allowedDestinations(rules, "final_rice_silo", places)).toEqual([]);
    expect(isMovable("rice_silo", "paddy_silo")).toBe(false);
    expect(isMovable("rice_silo", "final_rice_silo")).toBe(true);
  });
});

describe("mill paddy silos into dryers", () => {
  const silos = places.slice(0, 3);
  const dryers = [
    { id: "d1", type: "dryer" },
    { id: "d2", type: "dryer" },
  ];

  it("keeps mill paddy silos out of Issue to Dryer until Settings switches Dryers on", () => {
    expect(ids(sourcesIntoAny(resolveTransferRules([]), silos, dryers))).toEqual(["p1", "p2"]);
    expect(isMovable("mill_paddy_silo", "dryer")).toBe(true);
  });

  it("lists mill paddy silos once Dryers is switched on for them", () => {
    const rules = resolveTransferRules([
      { source_type: "mill_paddy_silo", destination_types: ["cooker", "dryer"], excluded_ids: ["d2"] },
    ]);
    expect(ids(sourcesIntoAny(rules, silos, dryers))).toEqual(["p1", "p2", "m1"]);
    // Only the dryers every selected silo may go into are offered.
    expect(ids(destinationsForAll(rules, [silos[0]!, silos[2]!], dryers))).toEqual(["d1"]);
    expect(ids(destinationsForAll(rules, [silos[0]!], dryers))).toEqual(["d1", "d2"]);
  });
});
