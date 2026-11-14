-- =============================================================================
-- WireCut OS — Migration 001: Core Schema & KPI Views
-- Source of Truth: AGENTS22.md (§5, §6)
-- =============================================================================

-- 1. Settings (singleton configuration row)
CREATE TABLE IF NOT EXISTS public.settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  reversal_overhead_min numeric NOT NULL DEFAULT 0.2,
  slab_factor numeric NOT NULL DEFAULT 53,
  telemetry_sampling_sec integer NOT NULL DEFAULT 60,
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

INSERT INTO public.settings (id, reversal_overhead_min, slab_factor, telemetry_sampling_sec)
VALUES (1, 0.2, 53, 60)
ON CONFLICT (id) DO NOTHING;

-- 2. Upload Batches (one row per uploaded file)
CREATE TABLE IF NOT EXISTS public.upload_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  filename text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('operations', 'steps', 'machine_log')),
  storage_path text,
  rows_read integer NOT NULL DEFAULT 0,
  rows_accepted integer NOT NULL DEFAULT 0,
  rows_rejected integer NOT NULL DEFAULT 0,
  checks_raised integer NOT NULL DEFAULT 0,
  uploaded_by uuid,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- 3. Master Lists: Stones & Wires
CREATE TABLE IF NOT EXISTS public.stones (
  id bigserial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  aliases text[] NOT NULL DEFAULT '{}',
  hardness numeric,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.wires (
  id bigserial PRIMARY KEY,
  serial text NOT NULL UNIQUE CHECK (serial = upper(serial)),
  bead_diameter_initial_mm numeric NOT NULL DEFAULT 7.3,
  bead_diameter_min_mm numeric NOT NULL DEFAULT 6.1,
  initial_length_m numeric,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'warning', 'retired')),
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- 4. Operations (one saw run on one or more blocks)
CREATE TABLE IF NOT EXISTS public.operations (
  id bigint PRIMARY KEY,
  machine_code text NOT NULL DEFAULT 'MWS-01',
  started_at timestamp without time zone NOT NULL,
  ended_at timestamp without time zone,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('running', 'completed')),
  batch_id uuid REFERENCES public.upload_batches(id) ON DELETE SET NULL,
  created_at timestamp without time zone NOT NULL DEFAULT now(),
  updated_at timestamp without time zone NOT NULL DEFAULT now()
);

-- 5. Operation Details (1:1 extension for operator note fields)
CREATE TABLE IF NOT EXISTS public.operation_details (
  operation_id bigint PRIMARY KEY REFERENCES public.operations(id) ON DELETE CASCADE,
  operator_start text,
  operator_end text,
  groove_set smallint CHECK (groove_set IS NULL OR (groove_set >= 1 AND groove_set <= 6)),
  groove_use_no integer,
  wire_state text CHECK (wire_state IS NULL OR wire_state IN ('First use', 'Second use')),
  cutting_direction text CHECK (cutting_direction IS NULL OR cutting_direction IN ('From A1 to A2', 'From A2 to A1')),
  a1_length_m numeric,
  a2_length_m numeric,
  wire_on_spools_m numeric,
  power_before numeric,
  total_loops integer,
  notes text
);

-- 6. Operation -> Wire mapping
CREATE TABLE IF NOT EXISTS public.operation_wire (
  operation_id bigint PRIMARY KEY REFERENCES public.operations(id) ON DELETE CASCADE,
  wire_id bigint NOT NULL REFERENCES public.wires(id) ON DELETE RESTRICT
);

-- 7. Operation Stones (one row per block/stone cut inside an operation)
CREATE TABLE IF NOT EXISTS public.operation_stones (
  id bigserial PRIMARY KEY,
  operation_id bigint NOT NULL REFERENCES public.operations(id) ON DELETE CASCADE,
  stone_id bigint REFERENCES public.stones(id) ON DELETE RESTRICT,
  stone_name text NOT NULL,
  block_no text,
  length_mm numeric,
  width_mm numeric,
  height_mm numeric,
  slabs integer,
  slab_factor numeric NOT NULL DEFAULT 53,
  area_m2 numeric GENERATED ALWAYS AS (
    CASE
      WHEN length_mm IS NOT NULL AND width_mm IS NOT NULL AND height_mm IS NOT NULL
           AND length_mm > 0 AND width_mm > 0 AND height_mm > 0
      THEN (length_mm * width_mm * height_mm * slab_factor) / 1000000000.0
      ELSE NULL
    END
  ) STORED
);

-- 8. Operation Steps (cutting recipe rows)
CREATE TABLE IF NOT EXISTS public.operation_steps (
  id bigserial PRIMARY KEY,
  operation_id bigint NOT NULL REFERENCES public.operations(id) ON DELETE CASCADE,
  step_no integer NOT NULL,
  feed_pos_mm numeric NOT NULL,
  feed_vel_mm_min numeric NOT NULL,
  line_vel_m_s numeric NOT NULL,
  for_length_m numeric NOT NULL,
  back_length_m numeric NOT NULL,
  a1_tension_n numeric,
  a2_tension_n numeric,
  recorded_cost_time_min numeric,
  recorded_cost_line_m numeric,
  recorded_avg_line_m numeric,
  UNIQUE (operation_id, step_no)
);

-- 9. Data Quality Checks
CREATE TABLE IF NOT EXISTS public.data_checks (
  id bigserial PRIMARY KEY,
  operation_id bigint REFERENCES public.operations(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES public.upload_batches(id) ON DELETE CASCADE,
  severity text NOT NULL CHECK (severity IN ('Error', 'Check', 'Info')),
  field text NOT NULL,
  value text,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Confirmed', 'Fixed', 'Ignored')),
  resolved_by uuid,
  resolved_at timestamp without time zone,
  created_at timestamp without time zone NOT NULL DEFAULT now()
);

-- Enable RLS on all core tables
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upload_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wires ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operation_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operation_wire ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operation_stones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operation_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_checks ENABLE ROW LEVEL SECURITY;

-- Grant table access to authenticated role (RLS policies added in 003)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

