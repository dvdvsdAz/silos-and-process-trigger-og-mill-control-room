import { useQueries } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { doneSequence, type DoneRun } from "./grain-mismatch";

type Stages = Parameters<typeof doneSequence>[0];

/** The stages of one batch; shares its cache with the batch history shown on cards. */
export function batchHistoryQuery(batchId: string) {
  return {
    queryKey: ["batch-history", batchId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("batch_history", { p_batch_id: batchId });
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as unknown[];
    },
  };
}

/** What each of these batches has been through so far; a batch still loading is left out. */
export function useDoneSequences(batchIds: string[]): Map<string, DoneRun[]> {
  const ids = Array.from(new Set(batchIds)).sort();
  const results = useQueries({
    queries: ids.map((id) => ({ ...batchHistoryQuery(id), refetchInterval: 15000 })),
  });
  const map = new Map<string, DoneRun[]>();
  ids.forEach((id, index) => {
    const data = results[index]?.data;
    if (data) map.set(id, doneSequence(data as Stages));
  });
  return map;
}
