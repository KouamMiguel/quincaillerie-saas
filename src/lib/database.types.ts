// Généré depuis le schéma Supabase (ne pas modifier à la main).
// Regénérer après chaque migration.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          company_id: string | null
          created_at: string
          details: Json | null
          entity: string | null
          entity_id: string | null
          id: number
        }
        Insert: {
          action: string
          actor_id?: string | null
          company_id?: string | null
          created_at?: string
          details?: Json | null
          entity?: string | null
          entity_id?: string | null
          id?: never
        }
        Update: {
          action?: string
          actor_id?: string | null
          company_id?: string | null
          created_at?: string
          details?: Json | null
          entity?: string | null
          entity_id?: string | null
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          business_type: string | null
          city: string | null
          country: string
          created_at: string
          currency: string
          email: string | null
          id: string
          logo_path: string | null
          name: string
          niu: string | null
          owner_id: string
          phone: string | null
          receipt_footer: string | null
          sector: string
          tax_regime: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          business_type?: string | null
          city?: string | null
          country?: string
          created_at?: string
          currency?: string
          email?: string | null
          id?: string
          logo_path?: string | null
          name: string
          niu?: string | null
          owner_id: string
          phone?: string | null
          receipt_footer?: string | null
          sector?: string
          tax_regime?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          business_type?: string | null
          city?: string | null
          country?: string
          created_at?: string
          currency?: string
          email?: string | null
          id?: string
          logo_path?: string | null
          name?: string
          niu?: string | null
          owner_id?: string
          phone?: string | null
          receipt_footer?: string | null
          sector?: string
          tax_regime?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      company_members: {
        Row: {
          company_id: string
          created_at: string
          id: string
          is_active: boolean
          role: string
          store_ids: string[] | null
          updated_at: string
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          role: string
          store_ids?: string[] | null
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          role?: string
          store_ids?: string[] | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          ai_monthly_quota: number
          billing_period_days: number
          code: string
          created_at: string
          description: string | null
          features: Json
          grace_days: number
          id: string
          is_active: boolean
          is_public: boolean
          is_trial: boolean
          max_products: number | null
          max_stores: number | null
          max_users: number | null
          name: string
          price_xaf: number
          sort_order: number
          storage_mb: number | null
          trial_days: number
          updated_at: string
        }
        Insert: {
          ai_monthly_quota?: number
          billing_period_days?: number
          code: string
          created_at?: string
          description?: string | null
          features?: Json
          grace_days?: number
          id?: string
          is_active?: boolean
          is_public?: boolean
          is_trial?: boolean
          max_products?: number | null
          max_stores?: number | null
          max_users?: number | null
          name: string
          price_xaf?: number
          sort_order?: number
          storage_mb?: number | null
          trial_days?: number
          updated_at?: string
        }
        Update: {
          ai_monthly_quota?: number
          billing_period_days?: number
          code?: string
          created_at?: string
          description?: string | null
          features?: Json
          grace_days?: number
          id?: string
          is_active?: boolean
          is_public?: boolean
          is_trial?: boolean
          max_products?: number | null
          max_stores?: number | null
          max_users?: number | null
          name?: string
          price_xaf?: number
          sort_order?: number
          storage_mb?: number | null
          trial_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_admin_emails: {
        Row: { email: string }
        Insert: { email: string }
        Update: { email?: string }
        Relationships: []
      }
      platform_admins: {
        Row: { created_at: string; user_id: string }
        Insert: { created_at?: string; user_id: string }
        Update: { created_at?: string; user_id?: string }
        Relationships: []
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: { permission: string; role: string }
        Insert: { permission: string; role: string }
        Update: { permission?: string; role?: string }
        Relationships: []
      }
      stores: {
        Row: {
          address: string | null
          city: string | null
          company_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          city?: string | null
          company_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          company_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stores_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_events: {
        Row: {
          actor_id: string | null
          company_id: string
          created_at: string
          from_status: string | null
          id: string
          period_end_after: string | null
          period_end_before: string | null
          reason: string | null
          to_status: string | null
          type: string
        }
        Insert: {
          actor_id?: string | null
          company_id: string
          created_at?: string
          from_status?: string | null
          id?: string
          period_end_after?: string | null
          period_end_before?: string | null
          reason?: string | null
          to_status?: string | null
          type: string
        }
        Update: {
          actor_id?: string | null
          company_id?: string
          created_at?: string
          from_status?: string | null
          id?: string
          period_end_after?: string | null
          period_end_before?: string | null
          reason?: string | null
          to_status?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_payments: {
        Row: {
          amount_xaf: number
          company_id: string
          created_at: string
          id: string
          method: string
          notes: string | null
          paid_at: string
          period_days: number | null
          plan_id: string | null
          recorded_by: string | null
          reference: string | null
          status: string
        }
        Insert: {
          amount_xaf: number
          company_id: string
          created_at?: string
          id?: string
          method: string
          notes?: string | null
          paid_at?: string
          period_days?: number | null
          plan_id?: string | null
          recorded_by?: string | null
          reference?: string | null
          status?: string
        }
        Update: {
          amount_xaf?: number
          company_id?: string
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          paid_at?: string
          period_days?: number | null
          plan_id?: string | null
          recorded_by?: string | null
          reference?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_payments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          company_id: string
          created_at: string
          current_period_end: string
          current_period_start: string
          plan_id: string
          status: string
          suspended_until: string | null
          suspension_reason: string | null
          trial_used: boolean
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          current_period_end: string
          current_period_start?: string
          plan_id: string
          status: string
          suspended_until?: string | null
          suspension_reason?: string | null
          trial_used?: boolean
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          current_period_end?: string
          current_period_start?: string
          plan_id?: string
          status?: string
          suspended_until?: string | null
          suspension_reason?: string | null
          trial_used?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      admin_cancel_payment: {
        Args: { p_payment: string; p_reason: string }
        Returns: undefined
      }
      admin_extend_subscription: {
        Args: { p_company: string; p_days?: number; p_plan_id?: string; p_reason?: string }
        Returns: string
      }
      admin_list_companies: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string | null
          created_at: string
          current_period_end: string | null
          id: string
          last_sign_in_at: string | null
          members_count: number
          name: string
          owner_email: string | null
          owner_name: string | null
          owner_phone: string | null
          phone: string | null
          plan_id: string | null
          plan_name: string | null
          plan_price_xaf: number | null
          state: string
          stores_count: number
          suspended_until: string | null
          suspension_reason: string | null
          total_paid_xaf: number
        }[]
      }
      admin_reactivate_company: {
        Args: { p_company: string; p_reason?: string }
        Returns: undefined
      }
      admin_record_payment: {
        Args: {
          p_amount_xaf: number
          p_company: string
          p_extend?: boolean
          p_method: string
          p_notes?: string
          p_paid_at?: string
          p_period_days?: number
          p_plan_id: string
          p_reference: string
        }
        Returns: string
      }
      admin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_suspend_company: {
        Args: { p_company: string; p_days?: number; p_reason?: string }
        Returns: undefined
      }
      company_can_write: { Args: { p_company: string }; Returns: boolean }
      company_role: { Args: { p_company: string }; Returns: string }
      create_company: {
        Args: {
          p_address?: string
          p_business_type?: string
          p_city?: string
          p_full_name?: string
          p_name: string
          p_phone?: string
        }
        Returns: string
      }
      has_permission: { Args: { p_company: string; p_permission: string }; Returns: boolean }
      is_company_member: { Args: { p_company: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      subscription_state: { Args: { p_company: string }; Returns: string }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicSchema = Database["public"]
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
