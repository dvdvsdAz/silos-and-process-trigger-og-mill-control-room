import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useLanguage } from "@/lib/language";
import {
  PLACE_TYPE_LABELS,
  TRANSFER_SOURCES,
  isDefaultTransferRule,
  setDestinationType,
  setDestinationUnit,
  type TransferRule,
  type TransferSource,
} from "@/lib/transfer-rules";
import { TRANSFER_RULES_QUERY_KEY, useTransferRules } from "@/lib/use-transfer-rules";

type Unit = { id: string; name: string; type: string };

/** Settings: where grain may be moved to from each kind of container. */
export function TransferRulesCards() {
  const { t } = useLanguage();
  const rules = useTransferRules();
  const { data: units = [] } = useQuery({
    queryKey: ["transfer-rule-units"],
    staleTime: 30_000,
    queryFn: async (): Promise<Unit[]> => {
      const { data, error } = await supabase
        .from("storage_places")
        .select("id, name, type")
        .in("type", Object.keys(PLACE_TYPE_LABELS))
        .order("name");
      if (error) throw error;
      return (data ?? []).map((row) => ({ id: String(row.id), name: String(row.name), type: String(row.type) }));
    },
  });

  return (
    <section aria-labelledby="transfer-rules-heading">
      <h2 id="transfer-rules-heading" className="mb-1 mt-8 text-lg font-semibold">
        {t("Allowed destinations")}
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        {t(
          "Choose where grain may be moved to from each kind of container. Only these show as choices in Silos and Plant.",
        )}
      </p>
      <div className="grid gap-4">
        {TRANSFER_SOURCES.map((source) => (
          <SourceCard key={source.key} source={source} rule={rules[source.key]} units={units} />
        ))}
      </div>
    </section>
  );
}

function SourceCard({ source, rule, units }: { source: TransferSource; rule: TransferRule; units: Unit[] }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const usual = isDefaultTransferRule(source.key, rule);

  const save = useMutation({
    mutationFn: async (next: TransferRule | null) => {
      if (next === null) {
        const { error } = await supabase
          .from("transfer_destination_rules")
          .delete()
          .eq("source_type", source.key);
        if (error) throw error;
        return;
      }
      const { data: session } = await supabase.auth.getUser();
      const { data: saved, error } = await supabase
        .from("transfer_destination_rules")
        .upsert({
          source_type: source.key,
          destination_types: next.types,
          excluded_ids: next.excluded,
          updated_by: session.user?.id ?? null,
          updated_at: new Date().toISOString(),
        })
        .select("source_type");
      if (error) throw error;
      if (!saved || saved.length === 0) throw new Error("not saved");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: TRANSFER_RULES_QUERY_KEY });
      toast.success(t("Destinations saved"));
    },
    onError: () =>
      toast.error(t("Could not save the destinations. Check that you have the Settings tab.")),
  });

  return (
    <Card className="p-4" data-testid={`transfer-source-${source.key}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold">
            {t("From")} {t(source.title)}
          </h3>
          <p className="text-sm text-muted-foreground">
            {t("Used in")}: {t(source.where)}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          disabled={usual || save.isPending}
          onClick={() => save.mutate(null)}
        >
          {t("Reset")}
        </Button>
      </div>

      <ul className="mt-3 grid gap-3">
        {source.destinations.map((type) => {
          const typeUnits = units.filter((unit) => unit.type === type);
          const on = rule.types.includes(type);
          const label = t(PLACE_TYPE_LABELS[type] ?? type);
          const switchId = `transfer-${source.key}-${type}`;
          return (
            <li key={type} className="rounded-md border border-border p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <label htmlFor={switchId} className="min-w-0 font-medium">
                  {label}
                </label>
                <Switch
                  id={switchId}
                  checked={on}
                  disabled={save.isPending}
                  onCheckedChange={(checked) =>
                    save.mutate(
                      setDestinationType(
                        rule,
                        type,
                        checked,
                        typeUnits.map((unit) => unit.id),
                      ),
                    )
                  }
                />
              </div>
              {on && typeUnits.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={label}>
                  {typeUnits.map((unit) => {
                    const included = !rule.excluded.includes(unit.id);
                    return (
                      <Button
                        key={unit.id}
                        type="button"
                        size="sm"
                        variant={included ? "secondary" : "outline"}
                        aria-pressed={included}
                        disabled={save.isPending}
                        className={included ? "" : "text-muted-foreground line-through"}
                        onClick={() => save.mutate(setDestinationUnit(rule, unit.id, !included))}
                      >
                        {unit.name}
                      </Button>
                    );
                  })}
                </div>
              )}
              {on && typeUnits.length === 0 && (
                <p className="mt-1 text-sm text-muted-foreground">{t("None set up yet.")}</p>
              )}
            </li>
          );
        })}
      </ul>
      {rule.types.length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          {t("Nothing is allowed, so no destination will show for these.")}
        </p>
      )}
    </Card>
  );
}

