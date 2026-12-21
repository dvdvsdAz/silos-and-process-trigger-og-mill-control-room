CREATE OR REPLACE FUNCTION public.prod_apply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  b RECORD;
  existing_used_qtl NUMERIC(18,3);
  requested_remaining NUMERIC(18,3);
  issue_qty NUMERIC(18,3);
  issue_used NUMERIC(18,3);
BEGIN
  SELECT * INTO b FROM public.paddy_batches WHERE id = NEW.batch_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Batch not found: %', NEW.batch_id;
  END IF;

  IF NEW.paddy_issued_for_production_id IS NOT NULL THEN
    -- The paddy left the batch when it was issued to the Production Manager,
    -- so the limit is what is still unused on that input batch.
    SELECT issued_qty INTO issue_qty
    FROM public.paddy_issued_for_production
    WHERE id = NEW.paddy_issued_for_production_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Input batch not found: %', NEW.paddy_issued_for_production_id;
    END IF;

    SELECT COALESCE(SUM(paddy_used_qtl), 0) INTO issue_used
    FROM public.production_runs
    WHERE paddy_issued_for_production_id = NEW.paddy_issued_for_production_id
      AND id <> NEW.id;

    IF NEW.paddy_used_qtl > COALESCE(issue_qty, 0) - issue_used THEN
      RAISE EXCEPTION 'Used quantity (%) exceeds what is left on the input batch (%)',
        NEW.paddy_used_qtl, COALESCE(issue_qty, 0) - issue_used;
    END IF;
  ELSIF COALESCE(b.production_request_quantity, 0) > 0 THEN
    SELECT COALESCE(SUM(paddy_used_qtl), 0) INTO existing_used_qtl
    FROM public.production_runs
    WHERE batch_id = NEW.batch_id;

    requested_remaining := COALESCE(b.production_request_quantity, 0) - existing_used_qtl;
    IF NEW.paddy_used_qtl > requested_remaining THEN
      RAISE EXCEPTION 'Used quantity (%) exceeds issued remaining (%)', NEW.paddy_used_qtl, requested_remaining;
    END IF;

    UPDATE public.paddy_batches
    SET production_request_remaining = COALESCE(b.production_request_quantity, 0) - existing_used_qtl,
        status = CASE
      WHEN requested_remaining - NEW.paddy_used_qtl > 0 THEN 'in_production'::batch_status
      WHEN COALESCE(remaining_qtl, 0) > 0 THEN 'available'::batch_status
      ELSE 'consumed'::batch_status
    END
    WHERE id = NEW.batch_id;
  ELSE
    IF NEW.paddy_used_qtl > b.remaining_qtl THEN
      RAISE EXCEPTION 'Used quantity (%) exceeds batch remaining (%)', NEW.paddy_used_qtl, b.remaining_qtl;
    END IF;

    UPDATE public.paddy_batches
      SET remaining_qtl = remaining_qtl - NEW.paddy_used_qtl,
          status = CASE WHEN remaining_qtl - NEW.paddy_used_qtl <= 0 THEN 'consumed'::batch_status ELSE 'in_production'::batch_status END
      WHERE id = NEW.batch_id;
  END IF;

  IF b.storage_choice <> 'direct_production' THEN
    UPDATE public.inventory SET quantity_qtl = quantity_qtl - NEW.paddy_used_qtl, updated_at = now() WHERE product = 'paddy';
  END IF;

  UPDATE public.inventory SET quantity_qtl = quantity_qtl + NEW.rice_qtl, updated_at = now() WHERE product = 'rice';
  UPDATE public.inventory SET quantity_qtl = quantity_qtl + NEW.bran_qtl, updated_at = now() WHERE product = 'bran';
  UPDATE public.inventory SET quantity_qtl = quantity_qtl + NEW.broken_rice_qtl, updated_at = now() WHERE product = 'broken_rice';
  UPDATE public.inventory SET quantity_qtl = quantity_qtl + NEW.husk_qtl, updated_at = now() WHERE product = 'husk';

  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.prod_apply() FROM PUBLIC, anon, authenticated;