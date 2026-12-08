-- =============================================================================
-- WireCut OS — Migration 025: Atomic Operation ID Rename RPC
-- Replaces non-transactional client-side multi-table updates with a single
-- atomic PL/pgSQL transaction covering all operation_id foreign keys.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rename_operation_id(
  p_old_id bigint,
  p_new_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old public.operations%ROWTYPE;
BEGIN
  IF p_old_id IS NULL OR p_new_id IS NULL OR p_old_id <= 0 OR p_new_id <= 0 THEN
    RAISE EXCEPTION 'Operation IDs must be positive integers.';
  END IF;

  IF p_old_id = p_new_id THEN
    RETURN;
  END IF;

  SELECT * INTO v_old FROM public.operations WHERE id = p_old_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Original Operation #% could not be found.', p_old_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.operations WHERE id = p_new_id) THEN
    RAISE EXCEPTION 'Operation #% already exists. Please choose an unused Operation ID.', p_new_id;
  END IF;

  INSERT INTO public.operations (
    id, machine_code, started_at, ended_at, status,
    total_loops, notes, batch_id, created_batch_id,
    abort_reason, created_at
  ) VALUES (
    p_new_id, v_old.machine_code, v_old.started_at, v_old.ended_at, v_old.status,
    v_old.total_loops, v_old.notes, v_old.batch_id, v_old.created_batch_id,
    v_old.abort_reason, v_old.created_at
  );

  UPDATE public.operation_details SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.operation_wire SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.operation_stones SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.operation_steps SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.data_checks SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.machine_jobs SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.telemetry SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.downtime_reasons SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.work_orders SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.order_allocations SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.quality_records SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.operation_stops SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.operator_shift_logs SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.operation_telemetry_summary SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.block_yard_slabs SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.lean_kaizen_cards SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.wire_guard_events SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.wire_guard_live_state SET operation_id = p_new_id WHERE operation_id = p_old_id;
  UPDATE public.andon_calls SET operation_id = p_new_id WHERE operation_id = p_old_id;

  UPDATE public.inventory_movements SET reference_op_id = p_new_id WHERE reference_op_id = p_old_id;
  UPDATE public.roller_groove_logs SET worn_at_operation_id = p_new_id WHERE worn_at_operation_id = p_old_id;
  UPDATE public.lean_smed_changeovers SET prev_operation_id = p_new_id WHERE prev_operation_id = p_old_id;
  UPDATE public.lean_smed_changeovers SET next_operation_id = p_new_id WHERE next_operation_id = p_old_id;

  DELETE FROM public.operations WHERE id = p_old_id;

  PERFORM setval(
    'public.operations_id_seq',
    GREATEST((SELECT COALESCE(MAX(id), 1) FROM public.operations), p_new_id),
    true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rename_operation_id(bigint, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rename_operation_id(bigint, bigint) TO service_role;
