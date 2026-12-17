export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_conversations: {
        Row: {
          created_at: string
          id: string
          locale: string
          machine_code: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          locale?: string
          machine_code?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          locale?: string
          machine_code?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversations_machine_code_fkey"
            columns: ["machine_code"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "ai_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_memory_notes: {
        Row: {
          category: string
          content: string
          created_at: string
          created_by: string | null
          id: number
          is_active: boolean
          is_pinned: boolean
          machine_code: string | null
          scope: string
          source_conversation_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          category?: string
          content: string
          created_at?: string
          created_by?: string | null
          id?: number
          is_active?: boolean
          is_pinned?: boolean
          machine_code?: string | null
          scope?: string
          source_conversation_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          content?: string
          created_at?: string
          created_by?: string | null
          id?: number
          is_active?: boolean
          is_pinned?: boolean
          machine_code?: string | null
          scope?: string
          source_conversation_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_memory_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_memory_notes_machine_code_fkey"
            columns: ["machine_code"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "ai_memory_notes_source_conversation_id_fkey"
            columns: ["source_conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          evidence: Json
          id: number
          mode: string
          provider: string | null
          role: string
          tool_calls: Json
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          evidence?: Json
          id?: number
          mode?: string
          provider?: string | null
          role: string
          tool_calls?: Json
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          evidence?: Json
          id?: number
          mode?: string
          provider?: string | null
          role?: string
          tool_calls?: Json
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          row_id: string | null
          table_name: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: number
          new_data?: Json | null
          old_data?: Json | null
          row_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: number
          new_data?: Json | null
          old_data?: Json | null
          row_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      cost_inputs: {
        Row: {
          depreciation_per_h: number
          electricity_price_per_kwh: number
          id: number
          labour_rate_per_h: number
          selling_price_per_m2: number
          stone_id: number | null
          updated_at: string
          updated_by: string | null
          wire_price_per_m: number
        }
        Insert: {
          depreciation_per_h?: number
          electricity_price_per_kwh?: number
          id?: number
          labour_rate_per_h?: number
          selling_price_per_m2?: number
          stone_id?: number | null
          updated_at?: string
          updated_by?: string | null
          wire_price_per_m?: number
        }
        Update: {
          depreciation_per_h?: number
          electricity_price_per_kwh?: number
          id?: number
          labour_rate_per_h?: number
          selling_price_per_m2?: number
          stone_id?: number | null
          updated_at?: string
          updated_by?: string | null
          wire_price_per_m?: number
        }
        Relationships: [
          {
            foreignKeyName: "cost_inputs_stone_id_fkey"
            columns: ["stone_id"]
            isOneToOne: true
            referencedRelation: "stones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_inputs_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          code: string
          contact_name: string | null
          country: string | null
          created_at: string
          email: string | null
          id: number
          name: string
          phone: string | null
        }
        Insert: {
          code: string
          contact_name?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          id?: number
          name: string
          phone?: string | null
        }
        Update: {
          code?: string
          contact_name?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          id?: number
          name?: string
          phone?: string | null
        }
        Relationships: []
      }
      data_checks: {
        Row: {
          batch_id: string | null
          created_at: string
          field: string
          id: number
          message: string
          operation_id: number | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          status: string
          tenant_id: string
          value: string | null
        }
        Insert: {
          batch_id?: string | null
          created_at?: string
          field: string
          id?: number
          message: string
          operation_id?: number | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity: string
          status?: string
          tenant_id?: string
          value?: string | null
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          field?: string
          id?: number
          message?: string
          operation_id?: number | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          status?: string
          tenant_id?: string
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "data_checks_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "upload_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_checks_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "data_checks_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "data_checks_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "data_checks_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      downtime_reasons: {
        Row: {
          category: string
          operation_id: number
          reason: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category?: string
          operation_id: number
          reason?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          operation_id?: number
          reason?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "downtime_reasons_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "downtime_reasons_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "downtime_reasons_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "downtime_reasons_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "downtime_reasons_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          category: string
          id: number
          location_id: number | null
          min_level: number
          name: string
          qty_on_hand: number
          sku: string
          unit: string
          unit_cost: number
          updated_at: string
          wire_serial: string | null
        }
        Insert: {
          category: string
          id?: number
          location_id?: number | null
          min_level?: number
          name: string
          qty_on_hand?: number
          sku: string
          unit?: string
          unit_cost?: number
          updated_at?: string
          wire_serial?: string | null
        }
        Update: {
          category?: string
          id?: number
          location_id?: number | null
          min_level?: number
          name?: string
          qty_on_hand?: number
          sku?: string
          unit?: string
          unit_cost?: number
          updated_at?: string
          wire_serial?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "inventory_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_wire_serial_fkey"
            columns: ["wire_serial"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["wire_serial"]
          },
          {
            foreignKeyName: "inventory_items_wire_serial_fkey"
            columns: ["wire_serial"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["wire_serial"]
          },
          {
            foreignKeyName: "inventory_items_wire_serial_fkey"
            columns: ["wire_serial"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["wire_serial"]
          },
          {
            foreignKeyName: "inventory_items_wire_serial_fkey"
            columns: ["wire_serial"]
            isOneToOne: false
            referencedRelation: "wire_kpis"
            referencedColumns: ["wire_serial"]
          },
          {
            foreignKeyName: "inventory_items_wire_serial_fkey"
            columns: ["wire_serial"]
            isOneToOne: false
            referencedRelation: "wires"
            referencedColumns: ["serial"]
          },
        ]
      }
      inventory_locations: {
        Row: {
          code: string
          created_at: string
          id: number
          name: string
          zone_type: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: number
          name: string
          zone_type?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: number
          name?: string
          zone_type?: string
        }
        Relationships: []
      }
      inventory_movements: {
        Row: {
          created_at: string
          created_by: string | null
          id: number
          item_id: number
          movement_type: string
          notes: string | null
          qty: number
          reference_op_id: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: number
          item_id: number
          movement_type: string
          notes?: string | null
          qty: number
          reference_op_id?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: number
          item_id?: number
          movement_type?: string
          notes?: string | null
          qty?: number
          reference_op_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_reference_op_id_fkey"
            columns: ["reference_op_id"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "inventory_movements_reference_op_id_fkey"
            columns: ["reference_op_id"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "inventory_movements_reference_op_id_fkey"
            columns: ["reference_op_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "inventory_movements_reference_op_id_fkey"
            columns: ["reference_op_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      machine_alert_rules: {
        Row: {
          crit_threshold: number
          enabled: boolean
          id: number
          label: string
          metric_key: string
          unit: string
          updated_at: string
          warn_threshold: number
        }
        Insert: {
          crit_threshold: number
          enabled?: boolean
          id?: number
          label: string
          metric_key: string
          unit: string
          updated_at?: string
          warn_threshold: number
        }
        Update: {
          crit_threshold?: number
          enabled?: boolean
          id?: number
          label?: string
          metric_key?: string
          unit?: string
          updated_at?: string
          warn_threshold?: number
        }
        Relationships: []
      }
      machine_jobs: {
        Row: {
          acc_time_s: number | null
          created_at: string
          cutting_number: string | null
          cutting_start_time: string | null
          end_pos_mm: number | null
          extra_cycle: number | null
          jerk_time_s: number | null
          line_length_a1_m: number | null
          line_length_a2_m: number | null
          line_length_b1_m: number | null
          line_length_b2_m: number | null
          marble_hardness: number | null
          marble_height_mm: number | null
          marble_length_mm: number | null
          marble_width_mm: number | null
          max_slices: number | null
          operation_id: number
          planned_area_m2: number | null
          planned_line_cost_avg_m_m2: number | null
          planned_line_cost_m: number | null
          planned_minutes: number | null
          start_pos_mm: number | null
          web_length_m: number | null
        }
        Insert: {
          acc_time_s?: number | null
          created_at?: string
          cutting_number?: string | null
          cutting_start_time?: string | null
          end_pos_mm?: number | null
          extra_cycle?: number | null
          jerk_time_s?: number | null
          line_length_a1_m?: number | null
          line_length_a2_m?: number | null
          line_length_b1_m?: number | null
          line_length_b2_m?: number | null
          marble_hardness?: number | null
          marble_height_mm?: number | null
          marble_length_mm?: number | null
          marble_width_mm?: number | null
          max_slices?: number | null
          operation_id: number
          planned_area_m2?: number | null
          planned_line_cost_avg_m_m2?: number | null
          planned_line_cost_m?: number | null
          planned_minutes?: number | null
          start_pos_mm?: number | null
          web_length_m?: number | null
        }
        Update: {
          acc_time_s?: number | null
          created_at?: string
          cutting_number?: string | null
          cutting_start_time?: string | null
          end_pos_mm?: number | null
          extra_cycle?: number | null
          jerk_time_s?: number | null
          line_length_a1_m?: number | null
          line_length_a2_m?: number | null
          line_length_b1_m?: number | null
          line_length_b2_m?: number | null
          marble_hardness?: number | null
          marble_height_mm?: number | null
          marble_length_mm?: number | null
          marble_width_mm?: number | null
          max_slices?: number | null
          operation_id?: number
          planned_area_m2?: number | null
          planned_line_cost_avg_m_m2?: number | null
          planned_line_cost_m?: number | null
          planned_minutes?: number | null
          start_pos_mm?: number | null
          web_length_m?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "machine_jobs_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "machine_jobs_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "machine_jobs_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "machine_jobs_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_tasks: {
        Row: {
          code: string
          created_at: string
          id: number
          interval_value: number
          last_completed_area_m2: number
          last_completed_at: string | null
          last_completed_hours: number
          machine_code: string
          status: string
          title: string
          trigger_type: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: number
          interval_value: number
          last_completed_area_m2?: number
          last_completed_at?: string | null
          last_completed_hours?: number
          machine_code?: string
          status?: string
          title: string
          trigger_type: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: number
          interval_value?: number
          last_completed_area_m2?: number
          last_completed_at?: string | null
          last_completed_hours?: number
          machine_code?: string
          status?: string
          title?: string
          trigger_type?: string
        }
        Relationships: []
      }
      operation_details: {
        Row: {
          a1_length_end_m: number | null
          a1_length_m: number | null
          a2_length_end_m: number | null
          a2_length_m: number | null
          cabin_pulleys_condition: string | null
          cut_straightness: string | null
          cutting_direction: string | null
          groove_set: number | null
          groove_set_id: number | null
          groove_use_no: number | null
          notes: string | null
          operation_id: number
          operator_end: string | null
          operator_start: string | null
          power_after: number | null
          power_before: number | null
          roller_condition: string | null
          roller_diameter_mm: number | null
          roller_drum_id: number | null
          spool_a1_condition: string | null
          spool_a2_condition: string | null
          tables_condition: string | null
          total_loops: number | null
          wire_diameter_mm: number | null
          wire_on_spools_m: number | null
          wire_state: string | null
        }
        Insert: {
          a1_length_end_m?: number | null
          a1_length_m?: number | null
          a2_length_end_m?: number | null
          a2_length_m?: number | null
          cabin_pulleys_condition?: string | null
          cut_straightness?: string | null
          cutting_direction?: string | null
          groove_set?: number | null
          groove_set_id?: number | null
          groove_use_no?: number | null
          notes?: string | null
          operation_id: number
          operator_end?: string | null
          operator_start?: string | null
          power_after?: number | null
          power_before?: number | null
          roller_condition?: string | null
          roller_diameter_mm?: number | null
          roller_drum_id?: number | null
          spool_a1_condition?: string | null
          spool_a2_condition?: string | null
          tables_condition?: string | null
          total_loops?: number | null
          wire_diameter_mm?: number | null
          wire_on_spools_m?: number | null
          wire_state?: string | null
        }
        Update: {
          a1_length_end_m?: number | null
          a1_length_m?: number | null
          a2_length_end_m?: number | null
          a2_length_m?: number | null
          cabin_pulleys_condition?: string | null
          cut_straightness?: string | null
          cutting_direction?: string | null
          groove_set?: number | null
          groove_set_id?: number | null
          groove_use_no?: number | null
          notes?: string | null
          operation_id?: number
          operator_end?: string | null
          operator_start?: string | null
          power_after?: number | null
          power_before?: number | null
          roller_condition?: string | null
          roller_diameter_mm?: number | null
          roller_drum_id?: number | null
          spool_a1_condition?: string | null
          spool_a2_condition?: string | null
          tables_condition?: string | null
          total_loops?: number | null
          wire_diameter_mm?: number | null
          wire_on_spools_m?: number | null
          wire_state?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "operation_details_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_details_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_details_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_details_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_steps: {
        Row: {
          a1_tension_n: number | null
          a2_tension_n: number | null
          b1_tension_n: number | null
          b2_tension_n: number | null
          back_length_m: number
          cut_status: string | null
          feed_pos_mm: number
          feed_vel_mm_min: number
          for_length_m: number
          id: number
          line_vel_m_s: number
          machine_avg_line_m_min: number | null
          machine_cost_line_m: number | null
          machine_cost_time_min: number | null
          operation_id: number
          recorded_avg_line_m: number | null
          recorded_cost_line_m: number | null
          recorded_cost_time_min: number | null
          recorder_name: string | null
          step_no: number
          swing_angle_d: number | null
          swing_velo_d_min: number | null
        }
        Insert: {
          a1_tension_n?: number | null
          a2_tension_n?: number | null
          b1_tension_n?: number | null
          b2_tension_n?: number | null
          back_length_m: number
          cut_status?: string | null
          feed_pos_mm: number
          feed_vel_mm_min: number
          for_length_m: number
          id?: number
          line_vel_m_s: number
          machine_avg_line_m_min?: number | null
          machine_cost_line_m?: number | null
          machine_cost_time_min?: number | null
          operation_id: number
          recorded_avg_line_m?: number | null
          recorded_cost_line_m?: number | null
          recorded_cost_time_min?: number | null
          recorder_name?: string | null
          step_no: number
          swing_angle_d?: number | null
          swing_velo_d_min?: number | null
        }
        Update: {
          a1_tension_n?: number | null
          a2_tension_n?: number | null
          b1_tension_n?: number | null
          b2_tension_n?: number | null
          back_length_m?: number
          cut_status?: string | null
          feed_pos_mm?: number
          feed_vel_mm_min?: number
          for_length_m?: number
          id?: number
          line_vel_m_s?: number
          machine_avg_line_m_min?: number | null
          machine_cost_line_m?: number | null
          machine_cost_time_min?: number | null
          operation_id?: number
          recorded_avg_line_m?: number | null
          recorded_cost_line_m?: number | null
          recorded_cost_time_min?: number | null
          recorder_name?: string | null
          step_no?: number
          swing_angle_d?: number | null
          swing_velo_d_min?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "operation_steps_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_steps_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_steps_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_steps_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_stones: {
        Row: {
          area_m2: number | null
          block_no: string | null
          block_owner: string | null
          height_mm: number | null
          id: number
          length_mm: number | null
          operation_id: number
          slab_factor: number
          slabs: number | null
          stone_id: number | null
          stone_name: string
          width_mm: number | null
        }
        Insert: {
          area_m2?: number | null
          block_no?: string | null
          block_owner?: string | null
          height_mm?: number | null
          id?: number
          length_mm?: number | null
          operation_id: number
          slab_factor?: number
          slabs?: number | null
          stone_id?: number | null
          stone_name: string
          width_mm?: number | null
        }
        Update: {
          area_m2?: number | null
          block_no?: string | null
          block_owner?: string | null
          height_mm?: number | null
          id?: number
          length_mm?: number | null
          operation_id?: number
          slab_factor?: number
          slabs?: number | null
          stone_id?: number | null
          stone_name?: string
          width_mm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "operation_stones_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_stones_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_stones_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_stones_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operation_stones_stone_id_fkey"
            columns: ["stone_id"]
            isOneToOne: false
            referencedRelation: "stones"
            referencedColumns: ["id"]
          },
        ]
      }
      andon_calls: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          call_type: string
          created_at: string
          created_by: string | null
          id: number
          machine_code: string
          notes: string | null
          operation_id: number | null
          raised_by: string | null
          resolution_min: number | null
          resolved_at: string | null
          resolved_by: string | null
          response_min: number | null
          severity: string
          status: string
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          call_type: string
          created_at?: string
          created_by?: string | null
          id?: number
          machine_code?: string
          notes?: string | null
          operation_id?: number | null
          raised_by?: string | null
          resolution_min?: number | null
          resolved_at?: string | null
          resolved_by?: string | null
          response_min?: number | null
          severity?: string
          status?: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          call_type?: string
          created_at?: string
          created_by?: string | null
          id?: number
          machine_code?: string
          notes?: string | null
          operation_id?: number | null
          raised_by?: string | null
          resolution_min?: number | null
          resolved_at?: string | null
          resolved_by?: string | null
          response_min?: number | null
          severity?: string
          status?: string
        }
        Relationships: []
      }
      five_s_audits: {
        Row: {
          auditor_name: string | null
          created_at: string
          created_by: string | null
          id: number
          notes: string | null
          set_in_order_score: number
          shine_score: number
          sort_score: number
          standardize_score: number
          sustain_score: number
          total_score: number | null
          zone: string
        }
        Insert: {
          auditor_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: number
          notes?: string | null
          set_in_order_score: number
          shine_score: number
          sort_score: number
          standardize_score: number
          sustain_score: number
          zone: string
        }
        Update: {
          auditor_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: number
          notes?: string | null
          set_in_order_score?: number
          shine_score?: number
          sort_score?: number
          standardize_score?: number
          sustain_score?: number
          zone?: string
        }
        Relationships: []
      }
      kaizen_actions: {
        Row: {
          after_kpi: string | null
          before_kpi: string | null
          category: string
          countermeasure: string | null
          created_at: string
          created_by: string | null
          due_date: string | null
          fishbone_cause: string
          id: number
          owner_name: string | null
          root_cause: string | null
          status: string
          title: string
          updated_at: string
          why_1: string | null
          why_2: string | null
          why_3: string | null
          why_4: string | null
          why_5: string | null
        }
        Insert: {
          after_kpi?: string | null
          before_kpi?: string | null
          category?: string
          countermeasure?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          fishbone_cause?: string
          id?: number
          owner_name?: string | null
          root_cause?: string | null
          status?: string
          title: string
          updated_at?: string
          why_1?: string | null
          why_2?: string | null
          why_3?: string | null
          why_4?: string | null
          why_5?: string | null
        }
        Update: {
          after_kpi?: string | null
          before_kpi?: string | null
          category?: string
          countermeasure?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          fishbone_cause?: string
          id?: number
          owner_name?: string | null
          root_cause?: string | null
          status?: string
          title?: string
          updated_at?: string
          why_1?: string | null
          why_2?: string | null
          why_3?: string | null
          why_4?: string | null
          why_5?: string | null
        }
        Relationships: []
      }
      smed_changeovers: {
        Row: {
          created_at: string
          created_by: string | null
          external_min: number
          id: number
          internal_min: number
          machine_code: string
          next_operation_id: number | null
          notes: string | null
          operator_name: string | null
          prev_operation_id: number | null
          steps_json: Json
          target_min: number
          total_min: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          external_min?: number
          id?: number
          internal_min?: number
          machine_code?: string
          next_operation_id?: number | null
          notes?: string | null
          operator_name?: string | null
          prev_operation_id?: number | null
          steps_json?: Json
          target_min?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          external_min?: number
          id?: number
          internal_min?: number
          machine_code?: string
          next_operation_id?: number | null
          notes?: string | null
          operator_name?: string | null
          prev_operation_id?: number | null
          steps_json?: Json
          target_min?: number
        }
        Relationships: []
      }
      memberships: {
        Row: {
          created_at: string
          id: string
          ingest_api_key: string | null
          is_active: boolean
          role: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          ingest_api_key?: string | null
          is_active?: boolean
          role: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          ingest_api_key?: string | null
          is_active?: boolean
          role?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offline_sync_receipts: {
        Row: {
          client_id: string
          created_at: string
          mutation_type: string
          result_json: Json | null
          user_id: string | null
        }
        Insert: {
          client_id: string
          created_at?: string
          mutation_type: string
          result_json?: Json | null
          user_id?: string | null
        }
        Update: {
          client_id?: string
          created_at?: string
          mutation_type?: string
          result_json?: Json | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "offline_sync_receipts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_operator_shifts: {
        Row: {
          created_at: string
          created_by: string | null
          cut_depth_mm: number | null
          ended_at: string | null
          handover_notes: string | null
          hours_worked: number | null
          id: number
          machine_condition: string | null
          operation_id: number
          operator_id: number | null
          operator_name: string
          power_reading_end: number | null
          power_reading_start: number | null
          shift_code: string | null
          source: string
          started_at: string
          stone_condition: string | null
          updated_at: string
          wire_a1_end_m: number | null
          wire_a2_end_m: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          cut_depth_mm?: number | null
          ended_at?: string | null
          handover_notes?: string | null
          hours_worked?: never
          id?: number
          machine_condition?: string | null
          operation_id: number
          operator_id?: number | null
          operator_name: string
          power_reading_end?: number | null
          power_reading_start?: number | null
          shift_code?: string | null
          source?: string
          started_at: string
          stone_condition?: string | null
          updated_at?: string
          wire_a1_end_m?: number | null
          wire_a2_end_m?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          cut_depth_mm?: number | null
          ended_at?: string | null
          handover_notes?: string | null
          hours_worked?: never
          id?: number
          machine_condition?: string | null
          operation_id?: number
          operator_id?: number | null
          operator_name?: string
          power_reading_end?: number | null
          power_reading_start?: number | null
          shift_code?: string | null
          source?: string
          started_at?: string
          stone_condition?: string | null
          updated_at?: string
          wire_a1_end_m?: number | null
          wire_a2_end_m?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "operation_operator_shifts_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operation_operator_shifts_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "operators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operation_operator_shifts_shift_code_fkey"
            columns: ["shift_code"]
            isOneToOne: false
            referencedRelation: "work_shifts"
            referencedColumns: ["code"]
          },
        ]
      }
      operation_stops: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          duration_min: number
          feed_pos_mm: number | null
          id: number
          operation_id: number
          reason: string | null
          resumed_at: string
          source: string
          stop_no: number
          stopped_at: string
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          duration_min?: number
          feed_pos_mm?: number | null
          id?: number
          operation_id: number
          reason?: string | null
          resumed_at: string
          source?: string
          stop_no: number
          stopped_at: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          duration_min?: number
          feed_pos_mm?: number | null
          id?: number
          operation_id?: number
          reason?: string | null
          resumed_at?: string
          source?: string
          stop_no?: number
          stopped_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "operation_stops_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_wire: {
        Row: {
          operation_id: number
          wire_id: number
        }
        Insert: {
          operation_id: number
          wire_id: number
        }
        Update: {
          operation_id?: number
          wire_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "operation_wire_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_wire_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_wire_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_wire_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operation_wire_wire_id_fkey"
            columns: ["wire_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["wire_id"]
          },
          {
            foreignKeyName: "operation_wire_wire_id_fkey"
            columns: ["wire_id"]
            isOneToOne: false
            referencedRelation: "wire_kpis"
            referencedColumns: ["wire_id"]
          },
          {
            foreignKeyName: "operation_wire_wire_id_fkey"
            columns: ["wire_id"]
            isOneToOne: false
            referencedRelation: "wires"
            referencedColumns: ["id"]
          },
        ]
      }
      operations: {
        Row: {
          abort_reason: string | null
          batch_id: string | null
          created_at: string
          created_batch_id: string | null
          ended_at: string | null
          id: number
          machine_code: string
          started_at: string
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          abort_reason?: string | null
          batch_id?: string | null
          created_at?: string
          created_batch_id?: string | null
          ended_at?: string | null
          id: number
          machine_code?: string
          started_at: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          abort_reason?: string | null
          batch_id?: string | null
          created_at?: string
          created_batch_id?: string | null
          ended_at?: string | null
          id?: number
          machine_code?: string
          started_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "operations_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "upload_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      order_allocations: {
        Row: {
          allocated_area_m2: number
          allocated_at: string
          allocated_by: string | null
          allocated_slabs: number
          id: number
          operation_id: number
          order_line_id: number
        }
        Insert: {
          allocated_area_m2: number
          allocated_at?: string
          allocated_by?: string | null
          allocated_slabs?: number
          id?: number
          operation_id: number
          order_line_id: number
        }
        Update: {
          allocated_area_m2?: number
          allocated_at?: string
          allocated_by?: string | null
          allocated_slabs?: number
          id?: number
          operation_id?: number
          order_line_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_allocations_allocated_by_fkey"
            columns: ["allocated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_allocations_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "order_allocations_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "order_allocations_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "order_allocations_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_allocations_order_line_id_fkey"
            columns: ["order_line_id"]
            isOneToOne: false
            referencedRelation: "order_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      order_lines: {
        Row: {
          id: number
          order_id: number
          required_area_m2: number
          required_slabs: number | null
          stone_id: number | null
          stone_name: string
          thickness_mm: number
          unit_price_per_m2: number
        }
        Insert: {
          id?: number
          order_id: number
          required_area_m2: number
          required_slabs?: number | null
          stone_id?: number | null
          stone_name: string
          thickness_mm?: number
          unit_price_per_m2?: number
        }
        Update: {
          id?: number
          order_id?: number
          required_area_m2?: number
          required_slabs?: number | null
          stone_id?: number | null
          stone_name?: string
          thickness_mm?: number
          unit_price_per_m2?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_lines_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_lines_stone_id_fkey"
            columns: ["stone_id"]
            isOneToOne: false
            referencedRelation: "stones"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: number
          due_date: string | null
          id: number
          notes: string | null
          order_number: string
          status: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id: number
          due_date?: string | null
          id?: number
          notes?: string | null
          order_number: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: number
          due_date?: string | null
          id?: number
          notes?: string | null
          order_number?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          ingest_api_key: string | null
          is_active: boolean
          role: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          is_active?: boolean
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          ingest_api_key?: string | null
          is_active?: boolean
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      quality_records: {
        Row: {
          bow_deflection_mm: number | null
          created_at: string
          id: number
          inspector: string | null
          measured_max_mm: number
          measured_min_mm: number
          operation_id: number
          reject_cause: string | null
          rejected_slabs: number
          status: string
          stone_name: string | null
          target_thickness_mm: number
        }
        Insert: {
          bow_deflection_mm?: number | null
          created_at?: string
          id?: number
          inspector?: string | null
          measured_max_mm: number
          measured_min_mm: number
          operation_id: number
          reject_cause?: string | null
          rejected_slabs?: number
          status?: string
          stone_name?: string | null
          target_thickness_mm?: number
        }
        Update: {
          bow_deflection_mm?: number | null
          created_at?: string
          id?: number
          inspector?: string | null
          measured_max_mm?: number
          measured_min_mm?: number
          operation_id?: number
          reject_cause?: string | null
          rejected_slabs?: number
          status?: string
          stone_name?: string | null
          target_thickness_mm?: number
        }
        Relationships: [
          {
            foreignKeyName: "quality_records_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "quality_records_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "quality_records_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "quality_records_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      roller_drum_units: {
        Row: {
          assembly_drum_id: number
          created_at: string
          current_diameter_mm: number | null
          id: number
          label: string
          notes: string | null
          position: string
          set1_start_groove: number
          status: string
          unit_serial: string | null
          updated_at: string
        }
        Insert: {
          assembly_drum_id: number
          created_at?: string
          current_diameter_mm?: number | null
          id?: number
          label: string
          notes?: string | null
          position: string
          set1_start_groove: number
          status?: string
          unit_serial?: string | null
          updated_at?: string
        }
        Update: {
          assembly_drum_id?: number
          created_at?: string
          current_diameter_mm?: number | null
          id?: number
          label?: string
          notes?: string | null
          position?: string
          set1_start_groove?: number
          status?: string
          unit_serial?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roller_drum_units_assembly_drum_id_fkey"
            columns: ["assembly_drum_id"]
            isOneToOne: false
            referencedRelation: "roller_drums"
            referencedColumns: ["id"]
          },
        ]
      }
      roller_drums: {
        Row: {
          coating_material: string
          core_diameter_mm: number
          created_at: string
          current_diameter_mm: number
          drawing_no: string | null
          groove_angle_deg: number
          groove_depth_mm: number
          groove_radius_mm: number
          groove_sets_count: number
          id: number
          initial_diameter_mm: number
          installed_at: string
          manufacturer: string | null
          min_diameter_mm: number
          mounted_at: string | null
          mounted_machine_code: string | null
          name: string
          notes: string | null
          purchase_cost: number
          regroove_depth_loss_mm: number
          roller_position: string
          serial: string
          set_pieces_count: number
          slot_pitch_mm: number
          status: string
          total_grooves: number
          updated_at: string
        }
        Insert: {
          coating_material?: string
          core_diameter_mm?: number
          created_at?: string
          current_diameter_mm?: number
          drawing_no?: string | null
          groove_angle_deg?: number
          groove_depth_mm?: number
          groove_radius_mm?: number
          groove_sets_count?: number
          id?: number
          initial_diameter_mm?: number
          installed_at?: string
          manufacturer?: string | null
          min_diameter_mm?: number
          mounted_at?: string | null
          mounted_machine_code?: string | null
          name: string
          notes?: string | null
          purchase_cost?: number
          regroove_depth_loss_mm?: number
          roller_position?: string
          serial: string
          set_pieces_count?: number
          slot_pitch_mm?: number
          status?: string
          total_grooves?: number
          updated_at?: string
        }
        Update: {
          coating_material?: string
          core_diameter_mm?: number
          created_at?: string
          current_diameter_mm?: number
          drawing_no?: string | null
          groove_angle_deg?: number
          groove_depth_mm?: number
          groove_radius_mm?: number
          groove_sets_count?: number
          id?: number
          initial_diameter_mm?: number
          installed_at?: string
          manufacturer?: string | null
          min_diameter_mm?: number
          mounted_at?: string | null
          mounted_machine_code?: string | null
          name?: string
          notes?: string | null
          purchase_cost?: number
          regroove_depth_loss_mm?: number
          roller_position?: string
          serial?: string
          set_pieces_count?: number
          slot_pitch_mm?: number
          status?: string
          total_grooves?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roller_drums_mounted_machine_code_fkey"
            columns: ["mounted_machine_code"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["code"]
          },
        ]
      }
      roller_groove_states: {
        Row: {
          drum_unit_id: number
          groove_no: number
          id: number
          last_operation_id: number | null
          measured_depth_mm: number | null
          notes: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          drum_unit_id: number
          groove_no: number
          id?: number
          last_operation_id?: number | null
          measured_depth_mm?: number | null
          notes?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          drum_unit_id?: number
          groove_no?: number
          id?: number
          last_operation_id?: number | null
          measured_depth_mm?: number | null
          notes?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "roller_groove_states_drum_unit_id_fkey"
            columns: ["drum_unit_id"]
            isOneToOne: false
            referencedRelation: "roller_drum_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roller_groove_states_last_operation_id_fkey"
            columns: ["last_operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      roller_groove_events: {
        Row: {
          condition: string | null
          cost: number
          created_at: string
          created_by: string | null
          diameter_after_mm: number | null
          diameter_before_mm: number | null
          drum_id: number
          event_type: string
          groove_depth_mm: number | null
          groove_set_id: number | null
          id: number
          machine_code: string | null
          notes: string | null
          performed_at: string
          performed_by: string | null
          qc_metadata: Json | null
          vendor: string | null
          work_order_id: number | null
        }
        Insert: {
          condition?: string | null
          cost?: number
          created_at?: string
          created_by?: string | null
          diameter_after_mm?: number | null
          diameter_before_mm?: number | null
          drum_id: number
          event_type: string
          groove_depth_mm?: number | null
          groove_set_id?: number | null
          id?: number
          machine_code?: string | null
          notes?: string | null
          performed_at?: string
          performed_by?: string | null
          qc_metadata?: Json | null
          vendor?: string | null
          work_order_id?: number | null
        }
        Update: {
          condition?: string | null
          cost?: number
          created_at?: string
          created_by?: string | null
          diameter_after_mm?: number | null
          diameter_before_mm?: number | null
          drum_id?: number
          event_type?: string
          groove_depth_mm?: number | null
          groove_set_id?: number | null
          id?: number
          machine_code?: string | null
          notes?: string | null
          performed_at?: string
          performed_by?: string | null
          qc_metadata?: Json | null
          vendor?: string | null
          work_order_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "roller_groove_events_drum_id_fkey"
            columns: ["drum_id"]
            isOneToOne: false
            referencedRelation: "roller_drums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roller_groove_events_groove_set_id_fkey"
            columns: ["groove_set_id"]
            isOneToOne: false
            referencedRelation: "roller_groove_sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roller_groove_events_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      roller_groove_sets: {
        Row: {
          drum_id: number
          groove_set: number
          id: number
          last_inspected_at: string | null
          last_regrooved_at: string | null
          manual_offset_uses: number
          max_uses: number
          notes: string | null
          pitch_mm: number
          regroove_count: number
          status: string
          target_slab_thickness_mm: number
          updated_at: string
          wire_diameter_mm: number | null
          worn_at: string | null
          worn_at_operation_id: number | null
          worn_by: string | null
        }
        Insert: {
          drum_id: number
          groove_set: number
          id?: number
          last_inspected_at?: string | null
          last_regrooved_at?: string | null
          manual_offset_uses?: number
          max_uses?: number
          notes?: string | null
          pitch_mm?: number
          regroove_count?: number
          status?: string
          target_slab_thickness_mm?: number
          updated_at?: string
          wire_diameter_mm?: number | null
          worn_at?: string | null
          worn_at_operation_id?: number | null
          worn_by?: string | null
        }
        Update: {
          drum_id?: number
          groove_set?: number
          id?: number
          last_inspected_at?: string | null
          last_regrooved_at?: string | null
          manual_offset_uses?: number
          max_uses?: number
          notes?: string | null
          pitch_mm?: number
          regroove_count?: number
          status?: string
          target_slab_thickness_mm?: number
          updated_at?: string
          wire_diameter_mm?: number | null
          worn_at?: string | null
          worn_at_operation_id?: number | null
          worn_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "roller_groove_sets_drum_id_fkey"
            columns: ["drum_id"]
            isOneToOne: false
            referencedRelation: "roller_drums"
            referencedColumns: ["id"]
          },
        ]
      }
      roller_grooves: {
        Row: {
          groove_set: number
          last_inspected_at: string | null
          manual_offset_uses: number
          max_uses: number
          notes: string | null
          status: string
        }
        Insert: {
          groove_set: number
          last_inspected_at?: string | null
          manual_offset_uses?: number
          max_uses?: number
          notes?: string | null
          status?: string
        }
        Update: {
          groove_set?: number
          last_inspected_at?: string | null
          manual_offset_uses?: number
          max_uses?: number
          notes?: string | null
          status?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          appearance_config: Json
          company_meta: Json
          company_name: string
          erp_config: Json
          favicon_url: string | null
          feature_flags: Json
          id: number
          integrations_config: Json
          kpi_config: Json
          localization_config: Json
          logo_url: string
          lookups_config: Json
          plant_name: string
          platform_subtitle: string
          platform_title: string
          reversal_overhead_min: number
          schedule_config: Json
          slab_factor: number
          telemetry_sampling_sec: number
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          appearance_config?: Json
          company_meta?: Json
          company_name?: string
          erp_config?: Json
          favicon_url?: string | null
          feature_flags?: Json
          id?: number
          integrations_config?: Json
          kpi_config?: Json
          localization_config?: Json
          logo_url?: string
          lookups_config?: Json
          plant_name?: string
          platform_subtitle?: string
          platform_title?: string
          reversal_overhead_min?: number
          schedule_config?: Json
          slab_factor?: number
          telemetry_sampling_sec?: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          appearance_config?: Json
          company_meta?: Json
          company_name?: string
          erp_config?: Json
          favicon_url?: string | null
          feature_flags?: Json
          id?: number
          integrations_config?: Json
          kpi_config?: Json
          localization_config?: Json
          logo_url?: string
          lookups_config?: Json
          plant_name?: string
          platform_subtitle?: string
          platform_title?: string
          reversal_overhead_min?: number
          schedule_config?: Json
          slab_factor?: number
          telemetry_sampling_sec?: number
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      machines: {
        Row: {
          code: string
          created_at: string
          groove_sets_count: number
          is_default: boolean
          manufacturer: string | null
          max_block_h_mm: number | null
          max_block_l_mm: number | null
          max_block_w_mm: number | null
          model: string | null
          name: string
          notes: string | null
          power_rating_kw: number | null
          status: string
          tenant_id: string
          updated_at: string
          wire_count: number | null
          wire_guard_config: Json | null
        }
        Insert: {
          code: string
          created_at?: string
          groove_sets_count?: number
          is_default?: boolean
          manufacturer?: string | null
          max_block_h_mm?: number | null
          max_block_l_mm?: number | null
          max_block_w_mm?: number | null
          model?: string | null
          name: string
          notes?: string | null
          power_rating_kw?: number | null
          status?: string
          tenant_id?: string
          updated_at?: string
          wire_count?: number | null
          wire_guard_config?: Json | null
        }
        Update: {
          code?: string
          created_at?: string
          groove_sets_count?: number
          is_default?: boolean
          manufacturer?: string | null
          max_block_h_mm?: number | null
          max_block_l_mm?: number | null
          max_block_w_mm?: number | null
          model?: string | null
          name?: string
          notes?: string | null
          power_rating_kw?: number | null
          status?: string
          tenant_id?: string
          updated_at?: string
          wire_count?: number | null
          wire_guard_config?: Json | null
        }
        Relationships: []
      }
      plant_holidays: {
        Row: {
          created_at: string
          end_date: string
          id: number
          is_active: boolean
          machine_code: string | null
          name: string
          notes: string | null
          start_date: string
        }
        Insert: {
          created_at?: string
          end_date: string
          id?: number
          is_active?: boolean
          machine_code?: string | null
          name: string
          notes?: string | null
          start_date: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: number
          is_active?: boolean
          machine_code?: string | null
          name?: string
          notes?: string | null
          start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "plant_holidays_machine_code_fkey"
            columns: ["machine_code"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["code"]
          },
        ]
      }
      operation_telemetry_summary: {
        Row: {
          active_cutting_minutes: number
          adherence_pct: number | null
          avg_line_speed_m_s: number | null
          computed_at: string
          direction_changed: boolean
          elapsed_minutes: number
          in_op_stops: Json
          in_operation_stop_minutes: number
          motor_peaks: Json
          operation_id: number
          recipe_line_speed_m_s: number | null
          retraction_minutes: number
          spool_a1_end_m: number | null
          spool_a2_end_m: number | null
          spool_wire_used_m: number | null
          stop_count: number
          telemetry_points_count: number
          wire_stability: Json
        }
        Insert: {
          active_cutting_minutes?: number
          adherence_pct?: number | null
          avg_line_speed_m_s?: number | null
          computed_at?: string
          direction_changed?: boolean
          elapsed_minutes?: number
          in_op_stops?: Json
          in_operation_stop_minutes?: number
          motor_peaks?: Json
          operation_id: number
          recipe_line_speed_m_s?: number | null
          retraction_minutes?: number
          spool_a1_end_m?: number | null
          spool_a2_end_m?: number | null
          spool_wire_used_m?: number | null
          stop_count?: number
          telemetry_points_count?: number
          wire_stability?: Json
        }
        Update: {
          active_cutting_minutes?: number
          adherence_pct?: number | null
          avg_line_speed_m_s?: number | null
          computed_at?: string
          direction_changed?: boolean
          elapsed_minutes?: number
          in_op_stops?: Json
          in_operation_stop_minutes?: number
          motor_peaks?: Json
          operation_id?: number
          recipe_line_speed_m_s?: number | null
          retraction_minutes?: number
          spool_a1_end_m?: number | null
          spool_a2_end_m?: number | null
          spool_wire_used_m?: number | null
          stop_count?: number
          telemetry_points_count?: number
          wire_stability?: Json
        }
        Relationships: [
          {
            foreignKeyName: "operation_telemetry_summary_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      live_telemetry_buffer: {
        Row: {
          channels: Json
          created_at: string
          id: number
          machine_code: string
          operation_id: number
          ts: string
        }
        Insert: {
          channels?: Json
          created_at?: string
          id?: number
          machine_code?: string
          operation_id: number
          ts: string
        }
        Update: {
          channels?: Json
          created_at?: string
          id?: number
          machine_code?: string
          operation_id?: number
          ts?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_telemetry_buffer_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      wire_guard_live_state: {
        Row: {
          consecutive_crit_windows: number
          consecutive_extreme_windows: number
          consecutive_multi_crit_windows: number
          last_andon_at: string | null
          last_risk_level: string
          last_risk_score: number
          last_sample_ts: string | null
          last_signals_json: Json
          machine_code: string
          operation_id: number
          updated_at: string
        }
        Insert: {
          consecutive_crit_windows?: number
          consecutive_extreme_windows?: number
          consecutive_multi_crit_windows?: number
          last_andon_at?: string | null
          last_risk_level?: string
          last_risk_score?: number
          last_sample_ts?: string | null
          last_signals_json?: Json
          machine_code?: string
          operation_id: number
          updated_at?: string
        }
        Update: {
          consecutive_crit_windows?: number
          consecutive_extreme_windows?: number
          consecutive_multi_crit_windows?: number
          last_andon_at?: string | null
          last_risk_level?: string
          last_risk_score?: number
          last_sample_ts?: string | null
          last_signals_json?: Json
          machine_code?: string
          operation_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wire_guard_live_state_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      wire_guard_events: {
        Row: {
          andon_call_id: number | null
          created_at: string
          depth_mm: number | null
          id: number
          machine_code: string
          operation_id: number | null
          reasons_ar: string[]
          reasons_en: string[]
          recommended_action_ar: string | null
          recommended_action_en: string | null
          risk_level: string
          risk_score: number
          signals_json: Json
          source: string
          triggered_at: string
        }
        Insert: {
          andon_call_id?: number | null
          created_at?: string
          depth_mm?: number | null
          id?: number
          machine_code?: string
          operation_id?: number | null
          reasons_ar?: string[]
          reasons_en?: string[]
          recommended_action_ar?: string | null
          recommended_action_en?: string | null
          risk_level: string
          risk_score: number
          signals_json?: Json
          source: string
          triggered_at?: string
        }
        Update: {
          andon_call_id?: number | null
          created_at?: string
          depth_mm?: number | null
          id?: number
          machine_code?: string
          operation_id?: number | null
          reasons_ar?: string[]
          reasons_en?: string[]
          recommended_action_ar?: string | null
          recommended_action_en?: string | null
          risk_level?: string
          risk_score?: number
          signals_json?: Json
          source?: string
          triggered_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wire_guard_events_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wire_guard_events_andon_call_id_fkey"
            columns: ["andon_call_id"]
            isOneToOne: false
            referencedRelation: "andon_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      raw_blocks: {
        Row: {
          block_code: string
          created_at: string
          height_mm: number
          id: number
          length_mm: number
          location: string | null
          notes: string | null
          purchase_cost: number
          quarry: string | null
          received_at: string
          status: string
          stone_id: number | null
          stone_name: string
          supplier: string | null
          updated_at: string
          volume_m3: number | null
          weight_tons: number | null
          width_mm: number
        }
        Insert: {
          block_code: string
          created_at?: string
          height_mm: number
          id?: number
          length_mm: number
          location?: string | null
          notes?: string | null
          purchase_cost?: number
          quarry?: string | null
          received_at?: string
          status?: string
          stone_id?: number | null
          stone_name: string
          supplier?: string | null
          updated_at?: string
          weight_tons?: number | null
          width_mm: number
        }
        Update: {
          block_code?: string
          created_at?: string
          height_mm?: number
          id?: number
          length_mm?: number
          location?: string | null
          notes?: string | null
          purchase_cost?: number
          quarry?: string | null
          received_at?: string
          status?: string
          stone_id?: number | null
          stone_name?: string
          supplier?: string | null
          updated_at?: string
          weight_tons?: number | null
          width_mm?: number
        }
        Relationships: []
      }
      slab_bundles: {
        Row: {
          area_m2: number
          bundle_code: string
          created_at: string
          grade: string
          id: number
          location: string | null
          notes: string | null
          operation_id: number | null
          produced_at: string
          raw_block_id: number | null
          slab_count: number
          status: string
          stone_id: number | null
          stone_name: string
          thickness_mm: number
          updated_at: string
        }
        Insert: {
          area_m2?: number
          bundle_code: string
          created_at?: string
          grade?: string
          id?: number
          location?: string | null
          notes?: string | null
          operation_id?: number | null
          produced_at?: string
          raw_block_id?: number | null
          slab_count?: number
          status?: string
          stone_id?: number | null
          stone_name: string
          thickness_mm?: number
          updated_at?: string
        }
        Update: {
          area_m2?: number
          bundle_code?: string
          created_at?: string
          grade?: string
          id?: number
          location?: string | null
          notes?: string | null
          operation_id?: number | null
          produced_at?: string
          raw_block_id?: number | null
          slab_count?: number
          status?: string
          stone_id?: number | null
          stone_name?: string
          thickness_mm?: number
          updated_at?: string
        }
        Relationships: []
      }
      or_runs: {
        Row: {
          created_at: string
          created_by: string | null
          id: number
          inputs_json: Json
          module_key: string
          outputs_json: Json
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: number
          inputs_json?: Json
          module_key: string
          outputs_json?: Json
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: number
          inputs_json?: Json
          module_key?: string
          outputs_json?: Json
        }
        Relationships: []
      }
      stones: {
        Row: {
          aliases: string[]
          created_at: string
          hardness: number | null
          id: number
          name: string
        }
        Insert: {
          aliases?: string[]
          created_at?: string
          hardness?: number | null
          id?: number
          name: string
        }
        Update: {
          aliases?: string[]
          created_at?: string
          hardness?: number | null
          id?: number
          name?: string
        }
        Relationships: []
      }
      telemetry: {
        Row: {
          channels: Json
          id: number
          operation_id: number
          tenant_id: string
          ts: string
        }
        Insert: {
          channels?: Json
          id?: number
          operation_id: number
          tenant_id?: string
          ts: string
        }
        Update: {
          channels?: Json
          id?: number
          operation_id?: number
          tenant_id?: string
          ts?: string
        }
        Relationships: [
          {
            foreignKeyName: "telemetry_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "telemetry_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "telemetry_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "telemetry_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          created_at: string
          custom_domain: string | null
          id: string
          ingest_api_key: string | null
          is_active: boolean
          limits: Json
          name: string
          plan: string
          slug: string
          stripe_customer_id: string | null
          subscription_status: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          custom_domain?: string | null
          id?: string
          ingest_api_key?: string | null
          is_active?: boolean
          limits?: Json
          name: string
          plan?: string
          slug: string
          stripe_customer_id?: string | null
          subscription_status?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          custom_domain?: string | null
          id?: string
          ingest_api_key?: string | null
          is_active?: boolean
          limits?: Json
          name?: string
          plan?: string
          slug?: string
          stripe_customer_id?: string | null
          subscription_status?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      upload_batches: {
        Row: {
          checks_raised: number
          created_at: string
          filename: string
          id: string
          kind: string
          rows_accepted: number
          rows_read: number
          rows_rejected: number
          storage_path: string | null
          tenant_id: string
          uploaded_by: string | null
        }
        Insert: {
          checks_raised?: number
          created_at?: string
          filename: string
          id?: string
          kind: string
          rows_accepted?: number
          rows_read?: number
          rows_rejected?: number
          storage_path?: string | null
          tenant_id?: string
          uploaded_by?: string | null
        }
        Update: {
          checks_raised?: number
          created_at?: string
          filename?: string
          id?: string
          kind?: string
          rows_accepted?: number
          rows_read?: number
          rows_rejected?: number
          storage_path?: string | null
          tenant_id?: string
          uploaded_by?: string | null
        }
        Relationships: []
      }
      wires: {
        Row: {
          bead_diameter_initial_mm: number
          bead_diameter_min_mm: number
          created_at: string
          id: number
          initial_length_m: number | null
          serial: string
          status: string
        }
        Insert: {
          bead_diameter_initial_mm?: number
          bead_diameter_min_mm?: number
          created_at?: string
          id?: number
          initial_length_m?: number | null
          serial: string
          status?: string
        }
        Update: {
          bead_diameter_initial_mm?: number
          bead_diameter_min_mm?: number
          created_at?: string
          id?: number
          initial_length_m?: number | null
          serial?: string
          status?: string
        }
        Relationships: []
      }
      work_orders: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: number
          machine_code: string
          operation_id: number | null
          priority: string
          status: string
          task_id: number | null
          title: string
          wo_number: string
        }
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: number
          machine_code?: string
          operation_id?: number | null
          priority?: string
          status?: string
          task_id?: number | null
          title: string
          wo_number: string
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: number
          machine_code?: string
          operation_id?: number | null
          priority?: string
          status?: string
          task_id?: number | null
          title?: string
          wo_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "work_orders_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "work_orders_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "work_orders_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "maintenance_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      operators: {
        Row: {
          created_at: string
          default_shift_code: string | null
          employee_code: string | null
          id: number
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          default_shift_code?: string | null
          employee_code?: string | null
          id?: number
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_shift_code?: string | null
          employee_code?: string | null
          id?: number
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "operators_default_shift_code_fkey"
            columns: ["default_shift_code"]
            isOneToOne: false
            referencedRelation: "work_shifts"
            referencedColumns: ["code"]
          },
        ]
      }
      work_shifts: {
        Row: {
          code: string
          end_time: string
          id: number
          is_active: boolean
          name: string
          sort_order: number
          start_time: string
          updated_at: string
        }
        Insert: {
          code: string
          end_time: string
          id?: number
          is_active?: boolean
          name: string
          sort_order?: number
          start_time: string
          updated_at?: string
        }
        Update: {
          code?: string
          end_time?: string
          id?: number
          is_active?: boolean
          name?: string
          sort_order?: number
          start_time?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      daily_kpis: {
        Row: {
          cut_date: string | null
          downtime_hours: number | null
          operations_count: number | null
          power_used_kwh: number | null
          rate_m2_h: number | null
          total_area_m2: number | null
          total_hours: number | null
          total_slabs: number | null
          wire_used_m: number | null
        }
        Relationships: []
      }
      data_quality_score: {
        Row: {
          confirmed_count: number | null
          fixed_count: number | null
          ignored_count: number | null
          open_checks: number | null
          open_errors: number | null
          open_infos: number | null
          score_pct: number | null
          total_checks: number | null
          total_operations: number | null
        }
        Relationships: []
      }
      downtime_gaps: {
        Row: {
          category: string | null
          gap_end: string | null
          gap_hours: number | null
          gap_start: string | null
          groove_set: number | null
          is_overlap: boolean | null
          operation_id: number | null
          operator_start: string | null
          prev_operation_id: number | null
          raw_gap_hours: number | null
          reason: string | null
          reason_updated_at: string | null
          weekend_excluded_h: number | null
          wire_serial: string | null
        }
        Relationships: []
      }
      machine_health_kpis: {
        Row: {
          dancer_a1_amplitude: number | null
          dancer_a2_amplitude: number | null
          machine_code: string | null
          max_bearing_temp_c: number | null
          max_motor_temp_c: number | null
          mean_main1_torque: number | null
          mean_main2_torque: number | null
          mean_main3_torque: number | null
          mean_main4_torque: number | null
          operation_id: number | null
          started_at: string | null
          status: string | null
          telemetry_buckets: number | null
          tension_a1_deviation_n: number | null
          tension_a2_deviation_n: number | null
        }
        Relationships: [
          {
            foreignKeyName: "telemetry_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "telemetry_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "telemetry_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "telemetry_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_cost_kpis: {
        Row: {
          area_m2: number | null
          cost_per_m2: number | null
          depreciation_cost: number | null
          estimated_revenue: number | null
          hours: number | null
          labour_cost: number | null
          line_m: number | null
          operation_id: number | null
          power_cost: number | null
          power_used_kwh: number | null
          started_at: string | null
          status: string | null
          stone_names: string | null
          total_cost: number | null
          wire_cost: number | null
          wire_serial: string | null
        }
        Relationships: []
      }
      operation_kpis: {
        Row: {
          a1_length_m: number | null
          a2_length_m: number | null
          area_m2: number | null
          batch_id: string | null
          block_nos: string | null
          calc_time_min: number | null
          cutting_direction: string | null
          downtime_before_h: number | null
          ended_at: string | null
          groove_set: number | null
          groove_set_id: number | null
          groove_use_no: number | null
          hours: number | null
          line_m: number | null
          line_per_m2: number | null
          loops_diff: number | null
          machine_code: string | null
          next_power_before: number | null
          open_checks: number | null
          open_errors: number | null
          open_infos: number | null
          operation_id: number | null
          operator_end: string | null
          operator_start: string | null
          power_before: number | null
          power_meter_reset: boolean | null
          power_per_m2_kwh: number | null
          power_used_kwh: number | null
          prev_ended_at: string | null
          prev_operation_id: number | null
          rate_m2_h: number | null
          raw_gap_before_h: number | null
          roller_drum_id: number | null
          slabs: number | null
          started_at: string | null
          status: string | null
          step_count: number | null
          stone_names: string | null
          stone_rows_count: number | null
          total_loops: number | null
          weekend_excluded_h: number | null
          wire_id: number | null
          wire_on_spools_m: number | null
          wire_serial: string | null
          wire_state: string | null
        }
        Relationships: [
          {
            foreignKeyName: "operations_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "upload_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      operation_steps_calc: {
        Row: {
          a1_tension_n: number | null
          a2_tension_n: number | null
          avg_line_m: number | null
          b1_tension_n: number | null
          b2_tension_n: number | null
          back_length_m: number | null
          cost_line_m: number | null
          cost_time_min: number | null
          feed_pos_mm: number | null
          feed_vel_mm_min: number | null
          for_length_m: number | null
          id: number | null
          length_suspect: boolean | null
          line_vel_m_s: number | null
          machine_avg_line_m_min: number | null
          machine_cost_line_m: number | null
          machine_cost_time_min: number | null
          operation_id: number | null
          recorded_avg_line_m: number | null
          recorded_cost_line_m: number | null
          recorded_cost_time_min: number | null
          step_no: number | null
          swing_angle_d: number | null
          swing_velo_d_min: number | null
        }
        Relationships: [
          {
            foreignKeyName: "operation_steps_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_steps_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_steps_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "operation_steps_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      operator_kpis: {
        Row: {
          avg_downtime_before_h: number | null
          avg_rate_m2_h: number | null
          logged_shifts_count: number | null
          loop_mismatch_count: number | null
          operations_count: number | null
          operator_name: string | null
          total_area_m2: number | null
          total_downtime_before_h: number | null
          total_hours: number | null
          total_slabs: number | null
        }
        Relationships: []
      }
      plan_vs_actual: {
        Row: {
          actual_area_m2: number | null
          actual_hours: number | null
          actual_line_cost_m: number | null
          actual_line_per_m2: number | null
          cutting_number: string | null
          cutting_start_time: string | null
          larger_spool_m: number | null
          line_length_a1_m: number | null
          line_length_a2_m: number | null
          marble_hardness: number | null
          marble_height_mm: number | null
          marble_length_mm: number | null
          marble_width_mm: number | null
          max_slices: number | null
          operation_id: number | null
          planned_area_m2: number | null
          planned_hours: number | null
          planned_line_cost_avg_m_m2: number | null
          planned_line_cost_m: number | null
          planned_minutes: number | null
          reversal_needed: boolean | null
          status: string | null
          time_pct: number | null
          wire_coverage_pct: number | null
          wire_pct: number | null
        }
        Relationships: [
          {
            foreignKeyName: "machine_jobs_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "downtime_gaps"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "machine_jobs_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operation_cost_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "machine_jobs_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operation_kpis"
            referencedColumns: ["operation_id"]
          },
          {
            foreignKeyName: "machine_jobs_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: true
            referencedRelation: "operations"
            referencedColumns: ["id"]
          },
        ]
      }
      roller_drum_kpis: {
        Row: {
          active_sets_count: number | null
          coating_life_pct: number | null
          coating_material: string | null
          coating_remaining_mm: number | null
          cost_per_m2: number | null
          current_diameter_mm: number | null
          drum_id: number | null
          estimated_regrooves_left: number | null
          groove_sets_count: number | null
          initial_diameter_mm: number | null
          installed_at: string | null
          last_inspected_at: string | null
          last_used_at: string | null
          manufacturer: string | null
          min_diameter_mm: number | null
          mounted_at: string | null
          mounted_machine_code: string | null
          name: string | null
          notes: string | null
          purchase_cost: number | null
          recoat_events_count: number | null
          regroove_depth_loss_mm: number | null
          regroove_events_count: number | null
          roller_position: string | null
          serial: string | null
          status: string | null
          total_area_m2: number | null
          total_hours: number | null
          total_lifecycle_cost: number | null
          total_operations: number | null
          total_service_cost: number | null
          worn_sets_count: number | null
          drawing_no: string | null
          core_diameter_mm: number | null
          slot_pitch_mm: number | null
          total_grooves: number | null
          groove_depth_mm: number | null
          set_pieces_count: number | null
        }
        Relationships: []
      }
      roller_groove_kpis: {
        Row: {
          current_diameter_mm: number | null
          current_uses: number | null
          drum_id: number | null
          drum_name: string | null
          drum_serial: string | null
          groove_set: number | null
          groove_set_id: number | null
          last_inspected_at: string | null
          last_regrooved_at: string | null
          last_used_at: string | null
          logged_operations: number | null
          machine_code: string | null
          manual_offset_uses: number | null
          max_uses: number | null
          min_diameter_mm: number | null
          notes: string | null
          pitch_mm: number | null
          regroove_count: number | null
          status: string | null
          target_slab_thickness_mm: number | null
          total_area_m2: number | null
          total_hours: number | null
          worn_at: string | null
          worn_at_operation_id: number | null
          worn_by: string | null
        }
        Relationships: []
      }
      roller_groove_set_kpis: {
        Row: {
          current_diameter_mm: number | null
          current_uses: number | null
          drum_id: number | null
          drum_name: string | null
          drum_serial: string | null
          drum_status: string | null
          groove_set: number | null
          groove_set_id: number | null
          last_inspected_at: string | null
          last_regrooved_at: string | null
          last_used_at: string | null
          logged_operations: number | null
          machine_code: string | null
          manual_offset_uses: number | null
          max_uses: number | null
          min_diameter_mm: number | null
          notes: string | null
          pitch_mm: number | null
          regroove_count: number | null
          status: string | null
          target_slab_thickness_mm: number | null
          total_area_m2: number | null
          total_hours: number | null
          wire_diameter_mm: number | null
          worn_at: string | null
          worn_at_operation_id: number | null
          worn_by: string | null
        }
        Relationships: []
      }
      stone_kpis: {
        Row: {
          allocated_hours: number | null
          line_per_m2: number | null
          operations_count: number | null
          power_per_m2_kwh: number | null
          speed_m2_h: number | null
          stone_id: number | null
          stone_name: string | null
          total_area_m2: number | null
          total_slabs: number | null
        }
        Relationships: [
          {
            foreignKeyName: "operation_stones_stone_id_fkey"
            columns: ["stone_id"]
            isOneToOne: false
            referencedRelation: "stones"
            referencedColumns: ["id"]
          },
        ]
      }
      wire_kpis: {
        Row: {
          bead_diameter_initial_mm: number | null
          bead_diameter_min_mm: number | null
          estimated_bead_diameter_mm: number | null
          first_use_at: string | null
          initial_length_m: number | null
          last_use_at: string | null
          line_per_m2: number | null
          operations_count: number | null
          total_area_m2: number | null
          total_hours: number | null
          total_line_used_m: number | null
          wire_id: number | null
          wire_serial: string | null
          wire_status: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      create_order_with_line: {
        Args: {
          p_customer_id: number
          p_due_date: string | null
          p_order_number: string
          p_requested_area_m2: number
          p_stone_id: number | null
          p_thickness_mm: number
          p_unit_price_per_m2: number
        }
        Returns: number
      }
      get_my_role: { Args: never; Returns: string }
      import_log_payload: { Args: { p_payload: Json }; Returns: Json }
      update_roller_drum_units_diameters: {
        Args: {
          p_assembly_drum_id: number
          p_units: Json
        }
        Returns: Json
      }
      upsert_roller_groove_states: {
        Args: {
          p_drum_unit_id: number
          p_groove_nos: number[]
          p_measured_depth_mm?: number | null
          p_notes?: string | null
          p_performed_by?: string | null
          p_status: string
        }
        Returns: Json
      }
      log_roller_groove_event: {
        Args: {
          p_condition?: string | null
          p_cost?: number
          p_diameter_after_mm?: number | null
          p_drum_id: number
          p_event_type?: string
          p_groove_depth_mm?: number | null
          p_groove_set_id?: number | null
          p_notes?: string | null
          p_performed_at?: string
          p_performed_by?: string | null
          p_qc_metadata?: Json | null
          p_vendor?: string | null
          p_work_order_id?: number | null
        }
        Returns: Json
      }
      mark_groove_set_worn: {
        Args: {
          p_groove_set_id: number
          p_notes?: string | null
          p_operation_id?: number | null
          p_performed_by?: string | null
        }
        Returns: Json
      }
      mount_roller_drum: {
        Args: {
          p_drum_id: number
          p_notes?: string | null
          p_performed_at?: string
          p_performed_by?: string | null
          p_target_machine_code?: string | null
        }
        Returns: Json
      }
      reopen_groove_set: {
        Args: {
          p_groove_set_id: number
          p_notes?: string | null
          p_performed_by?: string | null
        }
        Returns: Json
      }
      next_operation_id: { Args: never; Returns: number }
      rename_operation_id: {
        Args: { p_new_id: number; p_old_id: number }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
