# "First drying matters" switch for grain mismatch

## What you get

A new Owner-only switch, **First drying matters**, in Settings → Grain mismatch alerts, next to the "Does the time spent matter?" switches.

- **On (how it starts, and how the app behaves today):** `Cook → Dry → Boil` going in with `Dry → Cook → Dry → Boil` shows the warning and alerts the Owner.
- **Off:** a drying done at the very start by only one of the two batches is ignored. The two batches above count as the same, so there is no warning and no alert.

Everything else still warns when the switch is off:

- A different step anywhere after the start (`Cook → Boil` against `Dry → Cook → Dry`).
- A batch that has had nothing done to it ("Fresh") against a batch that was only dried. Fresh paddy and dried paddy are really different, so the switch does not hide that.
- Time differences, when the time switches are on. They are compared on the steps that remain after the first drying is left out.
- Variety and process mismatches, which this switch does not touch.

The warning stays a warning the operator can go past; nothing is ever blocked.

## Steps

1. Add the setting to the mill's settings, on by default, so nothing changes until the Owner switches it off.
2. Change the comparison rule: when the switch is off and exactly one of the two batches begins with a drying, and the other batch has at least one step, leave that first drying out before comparing steps and times.
3. Add the switch to the Grain mismatch alerts card in Settings, with a one-line explanation and the example above. Owner-only, like the other switches.
4. Read the switch wherever grain moves (the same single check every screen already uses), so it applies to dryers, cookers, boilers, silos and production at once.
5. Tests:
   - your example: quiet when off, warns when on;
   - `Cook → Boil` against `Dry → Cook → Dry` still warns when off;
   - Fresh against Dried still warns when off;
   - with a time switch on, the remaining steps are still compared by time.
6. Check in the running app that the switch saves and stays after a refresh.

## Technical details

- Migration: `ALTER TABLE public.mill_settings ADD COLUMN first_dry_matters boolean NOT NULL DEFAULT true`. Existing owner-only update policy already covers it.
- `src/lib/grain-mismatch.ts`: extend the rules passed to `findMismatches` / `timeGaps` / `timeGapNotes` with `firstDryMatters` (default `true` in `NO_TIME_RULES`, read in `timeRulesFromSettings`). Add a helper that returns the pair of sequences to compare, dropping the leading `dry` run from the one side that has it when the other side is non-empty and does not start with `dry`; `doneDiffers`, `timeGaps` and `timeGapNotes` use it.
- `src/lib/use-done-sequences.ts`: add `first_dry_matters` to the `timeRulesQuery` select.
- `src/routes/_authenticated/settings.tsx`: add the column to the settings select and type, and one more switch row in the Grain mismatch alerts card.
- `src/test/grain-mismatch.test.ts` and `grain-mismatch-guard.test.tsx`: the cases in step 5.
- Displayed text (dialog, cards, alerts) keeps showing each batch's full journey, first drying included.
