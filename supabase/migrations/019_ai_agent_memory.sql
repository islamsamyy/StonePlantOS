-- =============================================================================
-- WireCut OS — Migration 019: AI Agent Module (Supabase Memory & Chat History)
-- Adds manager-only, RLS-protected tables for persistent AI conversations,
-- structured analytical messages/evidence, and long-term factory memory notes.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. AI Conversations (`public.ai_conversations`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New Analysis',
  locale text NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'ar')),
  machine_code text REFERENCES public.machines(code) ON UPDATE CASCADE ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_updated
  ON public.ai_conversations (user_id, updated_at DESC);

-- -----------------------------------------------------------------------------
-- 2. AI Messages (`public.ai_messages`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id bigserial PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  mode text NOT NULL DEFAULT 'deterministic' CHECK (mode IN ('llm', 'deterministic')),
  provider text,
  tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_messages_conv_created
  ON public.ai_messages (conversation_id, created_at ASC);

-- -----------------------------------------------------------------------------
-- 3. Persistent Factory Memory Notes (`public.ai_memory_notes`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_memory_notes (
  id bigserial PRIMARY KEY,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  scope text NOT NULL DEFAULT 'plant' CHECK (scope IN ('plant', 'personal')),
  category text NOT NULL DEFAULT 'general'
    CHECK (category IN ('general', 'wire', 'groove', 'stone', 'costing', 'downtime', 'machine', 'order', 'shift')),
  title text NOT NULL,
  content text NOT NULL,
  machine_code text REFERENCES public.machines(code) ON UPDATE CASCADE ON DELETE SET NULL,
  source_conversation_id uuid REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  is_pinned boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_memory_notes_active_pinned
  ON public.ai_memory_notes (is_active, is_pinned DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_memory_notes_category
  ON public.ai_memory_notes (category)
  WHERE is_active = true;

-- -----------------------------------------------------------------------------
-- 4. Row Level Security & Grants (Manager Roles Only)
-- -----------------------------------------------------------------------------
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_memory_notes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_conversations TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.ai_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_memory_notes TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.ai_messages_id_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.ai_memory_notes_id_seq TO authenticated;

-- ai_conversations policies
DROP POLICY IF EXISTS "ai_conversations_select_own_mgr" ON public.ai_conversations;
CREATE POLICY "ai_conversations_select_own_mgr" ON public.ai_conversations
  FOR SELECT TO authenticated
  USING (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND user_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "ai_conversations_insert_own_mgr" ON public.ai_conversations;
CREATE POLICY "ai_conversations_insert_own_mgr" ON public.ai_conversations
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND user_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "ai_conversations_update_own_mgr" ON public.ai_conversations;
CREATE POLICY "ai_conversations_update_own_mgr" ON public.ai_conversations
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND user_id = (SELECT auth.uid())
  )
  WITH CHECK (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND user_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "ai_conversations_delete_own_mgr" ON public.ai_conversations;
CREATE POLICY "ai_conversations_delete_own_mgr" ON public.ai_conversations
  FOR DELETE TO authenticated
  USING (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND user_id = (SELECT auth.uid())
  );

-- ai_messages policies
DROP POLICY IF EXISTS "ai_messages_select_own_mgr" ON public.ai_messages;
CREATE POLICY "ai_messages_select_own_mgr" ON public.ai_messages
  FOR SELECT TO authenticated
  USING (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = ai_messages.conversation_id
        AND c.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "ai_messages_insert_own_mgr" ON public.ai_messages;
CREATE POLICY "ai_messages_insert_own_mgr" ON public.ai_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = ai_messages.conversation_id
        AND c.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "ai_messages_delete_own_mgr" ON public.ai_messages;
CREATE POLICY "ai_messages_delete_own_mgr" ON public.ai_messages
  FOR DELETE TO authenticated
  USING (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = ai_messages.conversation_id
        AND c.user_id = (SELECT auth.uid())
    )
  );

-- ai_memory_notes policies
DROP POLICY IF EXISTS "ai_memory_notes_select_mgr" ON public.ai_memory_notes;
CREATE POLICY "ai_memory_notes_select_mgr" ON public.ai_memory_notes
  FOR SELECT TO authenticated
  USING (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND is_active = true
    AND (
      scope = 'plant'
      OR created_by = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "ai_memory_notes_insert_mgr" ON public.ai_memory_notes;
CREATE POLICY "ai_memory_notes_insert_mgr" ON public.ai_memory_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "ai_memory_notes_update_mgr" ON public.ai_memory_notes;
CREATE POLICY "ai_memory_notes_update_mgr" ON public.ai_memory_notes
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND (
      created_by = (SELECT auth.uid())
      OR ((SELECT public.get_my_role()) = 'admin' AND scope = 'plant')
    )
  )
  WITH CHECK (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND (
      created_by = (SELECT auth.uid())
      OR ((SELECT public.get_my_role()) = 'admin' AND scope = 'plant')
    )
  );

DROP POLICY IF EXISTS "ai_memory_notes_delete_mgr" ON public.ai_memory_notes;
CREATE POLICY "ai_memory_notes_delete_mgr" ON public.ai_memory_notes
  FOR DELETE TO authenticated
  USING (
    (SELECT public.get_my_role()) IN ('admin', 'supervisor', 'accountant')
    AND (
      created_by = (SELECT auth.uid())
      OR ((SELECT public.get_my_role()) = 'admin' AND scope = 'plant')
    )
  );
