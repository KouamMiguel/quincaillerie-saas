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
      units: {
        Row: { allow_decimal: boolean; company_id: string | null; created_at: string; id: string; name: string; sort_order: number; symbol: string }
        Insert: { allow_decimal?: boolean; company_id?: string | null; created_at?: string; id?: string; name: string; sort_order?: number; symbol: string }
        Update: { allow_decimal?: boolean; name?: string; sort_order?: number; symbol?: string }
        Relationships: []
      }
      categories: {
        Row: { company_id: string; created_at: string; id: string; name: string }
        Insert: { company_id: string; created_at?: string; id?: string; name: string }
        Update: { name?: string }
        Relationships: []
      }
      products: {
        Row: {
          alert_threshold: number | null
          barcode: string | null
          brand: string | null
          category_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          location: string | null
          max_stock: number | null
          min_stock: number | null
          name: string
          photo_path: string | null
          purchase_price: number | null
          sale_price: number | null
          sku: string | null
          status: string
          supplier_name: string | null
          unit_id: string
          updated_at: string
        }
        Insert: {
          alert_threshold?: number | null
          barcode?: string | null
          brand?: string | null
          category_id?: string | null
          company_id: string
          description?: string | null
          id?: string
          location?: string | null
          max_stock?: number | null
          min_stock?: number | null
          name: string
          photo_path?: string | null
          purchase_price?: number | null
          sale_price?: number | null
          sku?: string | null
          status?: string
          supplier_name?: string | null
          unit_id: string
        }
        Update: {
          alert_threshold?: number | null
          barcode?: string | null
          brand?: string | null
          category_id?: string | null
          description?: string | null
          location?: string | null
          max_stock?: number | null
          min_stock?: number | null
          name?: string
          photo_path?: string | null
          purchase_price?: number | null
          sale_price?: number | null
          sku?: string | null
          status?: string
          supplier_name?: string | null
          unit_id?: string
        }
        Relationships: [
          { foreignKeyName: "products_category_id_fkey"; columns: ["category_id"]; isOneToOne: false; referencedRelation: "categories"; referencedColumns: ["id"] },
          { foreignKeyName: "products_unit_id_fkey"; columns: ["unit_id"]; isOneToOne: false; referencedRelation: "units"; referencedColumns: ["id"] },
        ]
      }
      product_units: {
        Row: { barcode: string | null; company_id: string; created_at: string; factor: number; id: string; product_id: string; sale_price: number | null; unit_id: string }
        Insert: { barcode?: string | null; company_id: string; factor: number; id?: string; product_id: string; sale_price?: number | null; unit_id: string }
        Update: { barcode?: string | null; factor?: number; sale_price?: number | null }
        Relationships: [
          { foreignKeyName: "product_units_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
          { foreignKeyName: "product_units_unit_id_fkey"; columns: ["unit_id"]; isOneToOne: false; referencedRelation: "units"; referencedColumns: ["id"] },
        ]
      }
      product_changes: {
        Row: { action: string; actor_id: string | null; changes: Json | null; company_id: string; created_at: string; id: number; product_id: string }
        Insert: never
        Update: never
        Relationships: []
      }
      stock_levels: {
        Row: { company_id: string; product_id: string; quantity: number; store_id: string; updated_at: string }
        Insert: never
        Update: never
        Relationships: [
          { foreignKeyName: "stock_levels_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
          { foreignKeyName: "stock_levels_store_id_fkey"; columns: ["store_id"]; isOneToOne: false; referencedRelation: "stores"; referencedColumns: ["id"] },
        ]
      }
      stock_movements: {
        Row: StockMovementRow
        Insert: never
        Update: never
        Relationships: [
          { foreignKeyName: "stock_movements_entered_unit_id_fkey"; columns: ["entered_unit_id"]; isOneToOne: false; referencedRelation: "units"; referencedColumns: ["id"] },
          { foreignKeyName: "stock_movements_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
          { foreignKeyName: "stock_movements_store_id_fkey"; columns: ["store_id"]; isOneToOne: false; referencedRelation: "stores"; referencedColumns: ["id"] },
        ]
      }
      inventories: {
        Row: InventoryRow
        Insert: never
        Update: never
        Relationships: [
          { foreignKeyName: "inventories_category_id_fkey"; columns: ["category_id"]; isOneToOne: false; referencedRelation: "categories"; referencedColumns: ["id"] },
          { foreignKeyName: "inventories_store_id_fkey"; columns: ["store_id"]; isOneToOne: false; referencedRelation: "stores"; referencedColumns: ["id"] },
        ]
      }
      inventory_lines: {
        Row: { company_id: string; counted_at: string; counted_by: string | null; counted_quantity: number; expected_quantity: number | null; inventory_id: string; product_id: string }
        Insert: never
        Update: never
        Relationships: [
          { foreignKeyName: "inventory_lines_inventory_id_fkey"; columns: ["inventory_id"]; isOneToOne: false; referencedRelation: "inventories"; referencedColumns: ["id"] },
          { foreignKeyName: "inventory_lines_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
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
      can_access_store: { Args: { p_store: string }; Returns: boolean }
      record_stock_movement: {
        Args: {
          p_store: string
          p_product: string
          p_type: string
          p_quantity: number
          p_unit_id?: string
          p_reason?: string
          p_reference?: string
          p_unit_cost?: number
          p_client_id?: string
        }
        Returns: StockMovementRow
      }
      transfer_stock: {
        Args: {
          p_from_store: string
          p_to_store: string
          p_product: string
          p_quantity: number
          p_unit_id?: string
          p_reason?: string
          p_client_id?: string
        }
        Returns: string
      }
      reverse_stock_movement: { Args: { p_movement: string; p_reason: string }; Returns: StockMovementRow }
      create_inventory: { Args: { p_store: string; p_name: string; p_category?: string }; Returns: InventoryRow }
      inventory_set_count: { Args: { p_inventory: string; p_product: string; p_counted: number | null }; Returns: undefined }
      validate_inventory: { Args: { p_inventory: string }; Returns: Json }
      cancel_inventory: { Args: { p_inventory: string }; Returns: undefined }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

type StockMovementRow = {
  client_id: string | null
  company_id: string
  created_at: string
  created_by: string | null
  entered_quantity: number | null
  entered_unit_id: string | null
  group_id: string | null
  id: string
  new_quantity: number
  old_quantity: number
  product_id: string
  quantity: number
  reason: string | null
  reference: string | null
  reversed_by: string | null
  reverses_id: string | null
  store_id: string
  type: string
  unit_cost: number | null
  unit_factor: number | null
}

type InventoryRow = {
  category_id: string | null
  company_id: string
  created_at: string
  created_by: string | null
  id: string
  name: string
  note: string | null
  status: string
  store_id: string
  updated_at: string
  validated_at: string | null
  validated_by: string | null
}

type PublicSchema = Database["public"]
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
