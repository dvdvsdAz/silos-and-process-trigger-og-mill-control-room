import { supabase } from "@/integrations/supabase/client";
import {
  doneRuns,
  processLabel,
  processPlan,
  routeNotice,
  routeNoticeText,
  routeTimeNotes,
  type ProcessStep,
} from "./processes";

export type RouteSource = { batchId: string | null | undefined; process: unknown };

/**
 * The notices to show before sending these batches to `next`: one sentence for each
 * batch whose process has a planned route that this step departs from. Empty when
 * no process has a route. A finished step that ran outside its planned time adds a
 * sentence too. A check that fails returns nothing, so it can never hold
 * a batch back.
 */
export async function routeNoticesFor(sources: RouteSource[], next: ProcessStep): Promise<string[]> {
  const seen = new Set<string>();
  const messages: string[] = [];
  for (const source of sources) {
    const plan = processPlan(source.process);
    if (plan.route.length === 0) continue;
    const id = `${source.batchId ?? ""}|${processLabel(source.process)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    try {
      let stages: Parameters<typeof doneRuns>[0] = [];
      if (source.batchId) {
        const { data, error } = await supabase.rpc("batch_history", { p_batch_id: source.batchId });
        if (error) throw error;
        stages = (Array.isArray(data) ? data : []) as unknown as Parameters<typeof doneRuns>[0];
      }
      const runs = doneRuns(stages);
      const name = processLabel(source.process);
      const notice = routeNotice(
        plan.route,
        runs.map((run) => run.step),
        next,
        plan.firstDryOptional,
      );
      const texts = [
        ...(notice ? [routeNoticeText(name, notice, next)] : []),
        ...routeTimeNotes(name, plan, runs),
      ];
      for (const text of texts) if (!messages.includes(text)) messages.push(text);
    } catch {
      // The plan is only a heads-up; a failed look-up must not get in the way.
    }
  }
  return messages;
}
