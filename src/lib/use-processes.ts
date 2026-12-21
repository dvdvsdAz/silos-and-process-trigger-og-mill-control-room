import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getProcesses, processesFromRows, setProcesses, type MillProcess } from "./processes";

export const PROCESSES_QUERY_KEY = ["mill-processes"] as const;

/**
 * The processes set in Settings. Calling this on a screen also makes it redraw
 * when the list changes, so names shown through `sentenceCaseProcess` stay current.
 */
export function useProcesses(): { processes: MillProcess[]; loaded: boolean } {
  const { data, isPending } = useQuery({
    queryKey: PROCESSES_QUERY_KEY,
    staleTime: 60_000,
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("mill_processes")
        .select("process_key, name, needs_cooking, sort_order, is_active, aliases")
        .order("sort_order");
      if (error) throw error;
      const list = processesFromRows(rows);
      setProcesses(list);
      return list;
    },
  });
  return { processes: data ?? getProcesses(), loaded: !isPending };
}
