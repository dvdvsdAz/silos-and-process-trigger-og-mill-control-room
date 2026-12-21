import { useQuery } from "@tanstack/react-query";
import { processRoute, type ProcessStep } from "./processes";
import { routeNoticesFor, type RouteSource } from "./route-check";
import { useProcesses } from "./use-processes";

/**
 * The heads-up sentences for sending these batches to `next`. Empty while it loads,
 * when no process has a planned route, and when the step fits the plan. It is only
 * ever shown beside the action; it never disables it.
 */
export function useRouteNotices(sources: RouteSource[], next: ProcessStep): string[] {
  const { processes } = useProcesses();
  const planned = sources.filter((source) => processRoute(source.process).length > 0);
  const sourceKey = planned
    .map((source) => `${source.batchId ?? ""}|${String(source.process ?? "")}`)
    .sort()
    .join(",");
  const routeKey = processes
    .map(
      (process) =>
        `${process.key}:${process.route.join(">")}:${JSON.stringify(process.routeTimes)}:${process.firstDryOptional}`,
    )
    .join(",");
  const { data } = useQuery({
    queryKey: ["route-notices", next, sourceKey, routeKey],
    enabled: planned.length > 0,
    queryFn: () => routeNoticesFor(planned, next),
    refetchInterval: 15000,
  });
  return planned.length > 0 ? (data ?? []) : [];
}
