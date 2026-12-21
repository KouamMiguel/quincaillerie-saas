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
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      ai_analyses: {
        Row: {
          company_id: string
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          input_tokens: number | null
          model: string
          month: string
          output_tokens: number | null
          store_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          content: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          input_tokens?: number | null
          model: string
          month: string
          output_tokens?: number | null
          store_id?: string | null
        }
        Update: {
          company_id?: string
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          input_tokens?: number | null
          model?: string
          month?: string
          output_tokens?: number | null
          store_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_analyses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_analyses_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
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
        ComputedFields: never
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
      cash_movements: {
        Row: {
          amount: number
          client_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          reason: string
          sale_id: string | null
          session_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          reason: string
          sale_id?: string | null
          session_id: string
          type: string
        }
        Update: {
          amount?: number
          client_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          reason?: string
          sale_id?: string | null
          session_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_movements_sale_fk"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_movements_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_sessions: {
        Row: {
          close_note: string | null
          closed_at: string | null
          closed_by: string | null
          company_id: string
          counted_amount: number | null
          difference: number | null
          expected_amount: number | null
          id: string
          opened_at: string
          opening_amount: number
          status: string
          store_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          close_note?: string | null
          closed_at?: string | null
          closed_by?: string | null
          company_id: string
          counted_amount?: number | null
          difference?: number | null
          expected_amount?: number | null
          id?: string
          opened_at?: string
          opening_amount: number
          status?: string
          store_id: string
          user_id: string
        }
        Update: {
          close_note?: string | null
          closed_at?: string | null
          closed_by?: string | null
          company_id?: string
          counted_amount?: number | null
          difference?: number | null
          expected_amount?: number | null
          id?: string
          opened_at?: string
          opening_amount?: number
          status?: string
          store_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_sessions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_sessions_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_company_id_fkey"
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
        ComputedFields: never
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
      company_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          company_id: string
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          role: string
          status: string
          store_ids: string[] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          company_id: string
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role: string
          status?: string
          store_ids?: string[] | null
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          company_id?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: string
          status?: string
          store_ids?: string[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_invitations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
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
        ComputedFields: never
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
      customer_payments: {
        Row: {
          amount: number
          cash_session_id: string | null
          checked_at: string | null
          checked_by: string | null
          client_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          method: string
          note: string | null
          reference: string | null
          status: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          cash_session_id?: string | null
          checked_at?: string | null
          checked_by?: string | null
          client_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          method: string
          note?: string | null
          reference?: string | null
          status: string
          store_id: string
        }
        Update: {
          amount?: number
          cash_session_id?: string | null
          checked_at?: string | null
          checked_by?: string | null
          client_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          method?: string
          note?: string | null
          reference?: string | null
          status?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_payments_cash_session_id_fkey"
            columns: ["cash_session_id"]
            isOneToOne: false
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_payments_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          note: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          note?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          note?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      document_sequences: {
        Row: {
          company_id: string
          doc_type: string
          last_number: number
          year: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          doc_type: string
          last_number?: number
          year: number
        }
        Update: {
          company_id?: string
          doc_type?: string
          last_number?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_sequences_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cash_session_id: string | null
          category: string
          client_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          description: string
          expense_date: string
          id: string
          method: string
          reference: string | null
          status: string
          store_id: string
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cash_session_id?: string | null
          category: string
          client_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          description: string
          expense_date: string
          id?: string
          method: string
          reference?: string | null
          status?: string
          store_id: string
          supplier_id?: string | null
        }
        Update: {
          amount?: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cash_session_id?: string | null
          category?: string
          client_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string
          expense_date?: string
          id?: string
          method?: string
          reference?: string | null
          status?: string
          store_id?: string
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_cash_session_id_fkey"
            columns: ["cash_session_id"]
            isOneToOne: false
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      inventories: {
        Row: {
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
        ComputedFields: never
        Insert: {
          category_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          note?: string | null
          status?: string
          store_id: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Update: {
          category_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          note?: string | null
          status?: string
          store_id?: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventories_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventories_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_lines: {
        Row: {
          company_id: string
          counted_at: string
          counted_by: string | null
          counted_quantity: number
          expected_quantity: number | null
          inventory_id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          counted_at?: string
          counted_by?: string | null
          counted_quantity: number
          expected_quantity?: number | null
          inventory_id: string
          product_id: string
        }
        Update: {
          company_id?: string
          counted_at?: string
          counted_by?: string | null
          counted_quantity?: number
          expected_quantity?: number | null
          inventory_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_lines_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_lines_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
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
          features: NonNullable<Json>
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
        ComputedFields: never
        Insert: {
          ai_monthly_quota?: number
          billing_period_days?: number
          code: string
          created_at?: string
          description?: string | null
          features?: NonNullable<Json>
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
          features?: NonNullable<Json>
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
        Row: {
          email: string
        }
        ComputedFields: never
        Insert: {
          email: string
        }
        Update: {
          email?: string
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      product_changes: {
        Row: {
          action: string
          actor_id: string | null
          changes: Json | null
          company_id: string
          created_at: string
          id: number
          product_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          changes?: Json | null
          company_id: string
          created_at?: string
          id?: never
          product_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          changes?: Json | null
          company_id?: string
          created_at?: string
          id?: never
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_changes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_changes_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_units: {
        Row: {
          barcode: string | null
          company_id: string
          created_at: string
          factor: number
          id: string
          product_id: string
          sale_price: number | null
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          company_id: string
          created_at?: string
          factor: number
          id?: string
          product_id: string
          sale_price?: number | null
          unit_id: string
        }
        Update: {
          barcode?: string | null
          company_id?: string
          created_at?: string
          factor?: number
          id?: string
          product_id?: string
          sale_price?: number | null
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_units_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_units_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_units_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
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
        ComputedFields: never
        Insert: {
          alert_threshold?: number | null
          barcode?: string | null
          brand?: string | null
          category_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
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
          updated_at?: string
        }
        Update: {
          alert_threshold?: number | null
          barcode?: string | null
          brand?: string | null
          category_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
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
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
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
        Row: {
          permission: string
          role: string
        }
        ComputedFields: never
        Insert: {
          permission: string
          role: string
        }
        Update: {
          permission?: string
          role?: string
        }
        Relationships: []
      }
      sale_items: {
        Row: {
          base_quantity: number
          catalog_price: number | null
          company_id: string
          discount: number
          id: string
          line_total: number
          position: number
          product_id: string
          product_name: string
          quantity: number
          sale_id: string
          unit_cost: number | null
          unit_factor: number
          unit_id: string
          unit_price: number
          unit_symbol: string
        }
        ComputedFields: never
        Insert: {
          base_quantity: number
          catalog_price?: number | null
          company_id: string
          discount?: number
          id?: string
          line_total: number
          position?: number
          product_id: string
          product_name: string
          quantity: number
          sale_id: string
          unit_cost?: number | null
          unit_factor: number
          unit_id: string
          unit_price: number
          unit_symbol: string
        }
        Update: {
          base_quantity?: number
          catalog_price?: number | null
          company_id?: string
          discount?: number
          id?: string
          line_total?: number
          position?: number
          product_id?: string
          product_name?: string
          quantity?: number
          sale_id?: string
          unit_cost?: number | null
          unit_factor?: number
          unit_id?: string
          unit_price?: number
          unit_symbol?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_payments: {
        Row: {
          amount: number
          check_note: string | null
          checked_at: string | null
          checked_by: string | null
          company_id: string
          created_at: string
          id: string
          method: string
          reference: string | null
          sale_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          check_note?: string | null
          checked_at?: string | null
          checked_by?: string | null
          company_id: string
          created_at?: string
          id?: string
          method: string
          reference?: string | null
          sale_id: string
          status: string
        }
        Update: {
          amount?: number
          check_note?: string | null
          checked_at?: string | null
          checked_by?: string | null
          company_id?: string
          created_at?: string
          id?: string
          method?: string
          reference?: string | null
          sale_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          anomalies: string[]
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cash_session_id: string | null
          company_id: string
          created_at: string
          credit_amount: number
          customer_id: string | null
          device_created_at: string | null
          discount_total: number
          id: string
          note: string | null
          number: string
          paid_amount: number
          seller_id: string
          status: string
          store_id: string
          subtotal: number
          total: number
        }
        ComputedFields: never
        Insert: {
          anomalies?: string[]
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cash_session_id?: string | null
          company_id: string
          created_at?: string
          credit_amount?: number
          customer_id?: string | null
          device_created_at?: string | null
          discount_total?: number
          id: string
          note?: string | null
          number: string
          paid_amount?: number
          seller_id: string
          status?: string
          store_id: string
          subtotal: number
          total: number
        }
        Update: {
          anomalies?: string[]
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cash_session_id?: string | null
          company_id?: string
          created_at?: string
          credit_amount?: number
          customer_id?: string | null
          device_created_at?: string | null
          discount_total?: number
          id?: string
          note?: string | null
          number?: string
          paid_amount?: number
          seller_id?: string
          status?: string
          store_id?: string
          subtotal?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_cash_session_id_fkey"
            columns: ["cash_session_id"]
            isOneToOne: false
            referencedRelation: "cash_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_levels: {
        Row: {
          company_id: string
          product_id: string
          quantity: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          product_id: string
          quantity?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          product_id?: string
          quantity?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_levels_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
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
        ComputedFields: never
        Insert: {
          client_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          entered_quantity?: number | null
          entered_unit_id?: string | null
          group_id?: string | null
          id?: string
          new_quantity: number
          old_quantity: number
          product_id: string
          quantity: number
          reason?: string | null
          reference?: string | null
          reversed_by?: string | null
          reverses_id?: string | null
          store_id: string
          type: string
          unit_cost?: number | null
          unit_factor?: number | null
        }
        Update: {
          client_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          entered_quantity?: number | null
          entered_unit_id?: string | null
          group_id?: string | null
          id?: string
          new_quantity?: number
          old_quantity?: number
          product_id?: string
          quantity?: number
          reason?: string | null
          reference?: string | null
          reversed_by?: string | null
          reverses_id?: string | null
          store_id?: string
          type?: string
          unit_cost?: number | null
          unit_factor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_entered_unit_id_fkey"
            columns: ["entered_unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reversed_by_fkey"
            columns: ["reversed_by"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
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
        ComputedFields: never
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
        ComputedFields: never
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
          checkout_url: string | null
          company_id: string
          created_at: string
          id: string
          method: string
          notes: string | null
          paid_at: string
          period_days: number | null
          plan_id: string | null
          provider_session_id: string | null
          provider_status: string | null
          provider_transaction_id: string | null
          recorded_by: string | null
          reference: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_xaf: number
          checkout_url?: string | null
          company_id: string
          created_at?: string
          id?: string
          method: string
          notes?: string | null
          paid_at?: string
          period_days?: number | null
          plan_id?: string | null
          provider_session_id?: string | null
          provider_status?: string | null
          provider_transaction_id?: string | null
          recorded_by?: string | null
          reference?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_xaf?: number
          checkout_url?: string | null
          company_id?: string
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          paid_at?: string
          period_days?: number | null
          plan_id?: string | null
          provider_session_id?: string | null
          provider_status?: string | null
          provider_transaction_id?: string | null
          recorded_by?: string | null
          reference?: string | null
          status?: string
          updated_at?: string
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
        ComputedFields: never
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
      suppliers: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          note: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          note?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          note?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      units: {
        Row: {
          allow_decimal: boolean
          company_id: string | null
          created_at: string
          id: string
          name: string
          sort_order: number
          symbol: string
        }
        ComputedFields: never
        Insert: {
          allow_decimal?: boolean
          company_id?: string | null
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          symbol: string
        }
        Update: {
          allow_decimal?: boolean
          company_id?: string | null
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          symbol?: string
        }
        Relationships: [
          {
            foreignKeyName: "units_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _ai_api_key: { Args: Record<PropertyKey, never>; Returns: string }
      _apply_stock_movement: {
        Args: {
          p_allow_negative: boolean
          p_client_id: string
          p_company: string
          p_entered_quantity: number
          p_entered_unit: string
          p_factor: number
          p_group: string
          p_product: string
          p_quantity: number
          p_reason: string
          p_reference: string
          p_reverses: string
          p_store: string
          p_type: string
          p_unit_cost: number
        }
        Returns: {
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
        SetofOptions: {
          from: "*"
          to: "stock_movements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _assert_inventory_draft: {
        Args: { p_inventory: string }
        Returns: {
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
        SetofOptions: {
          from: "*"
          to: "inventories"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _assert_session_owner: {
        Args: { p_require_open: boolean; p_session: string }
        Returns: {
          close_note: string | null
          closed_at: string | null
          closed_by: string | null
          company_id: string
          counted_amount: number | null
          difference: number | null
          expected_amount: number | null
          id: string
          opened_at: string
          opening_amount: number
          status: string
          store_id: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "cash_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _assert_stock_context: {
        Args: { p_permission: string; p_product: string; p_store: string }
        Returns: {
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
        SetofOptions: {
          from: "*"
          to: "products"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _assert_user_slot: {
        Args: { p_company: string; p_exclude_invitation?: string }
        Returns: undefined
      }
      _cash_summary: { Args: { p_session: string }; Returns: Json }
      _check_decimals: {
        Args: {
          p_base_qty: number
          p_product: Omit<
            Database["public"]["Tables"]["products"]["Row"],
            Database["public"]["Tables"]["products"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      _check_member_args: {
        Args: { p_company: string; p_role: string; p_store_ids: string[] }
        Returns: undefined
      }
      _extend_subscription: {
        Args: {
          p_actor: string
          p_company: string
          p_days: number
          p_plan: string
          p_reason: string
        }
        Returns: string
      }
      _my_confirmed_email: { Args: Record<PropertyKey, never>; Returns: string }
      _next_number: {
        Args: { p_company: string; p_prefix: string; p_type: string }
        Returns: string
      }
      _saspay_apply: {
        Args: {
          p_amount: number
          p_currency: string
          p_payment: string
          p_status: string
          p_transaction_id: string
          p_transaction_ref: string
        }
        Returns: string
      }
      _saspay_attach_session: {
        Args: {
          p_checkout_url: string
          p_payment: string
          p_session_id: string
        }
        Returns: undefined
      }
      _saspay_config: { Args: Record<PropertyKey, never>; Returns: Json }
      _unit_factor: {
        Args: {
          p_product: Omit<
            Database["public"]["Tables"]["products"]["Row"],
            Database["public"]["Tables"]["products"]["ComputedFields"]
          >
          p_unit: string
        }
        Returns: number
      }
      accept_invitation: { Args: { p_invitation: string }; Returns: string }
      add_cash_movement: {
        Args: {
          p_amount: number
          p_client_id?: string
          p_reason: string
          p_session: string
          p_type: string
        }
        Returns: {
          amount: number
          client_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          reason: string
          sale_id: string | null
          session_id: string
          type: string
        }
        SetofOptions: {
          from: "*"
          to: "cash_movements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_ai_key_status: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_cancel_payment: {
        Args: { p_payment: string; p_reason: string }
        Returns: undefined
      }
      admin_extend_subscription: {
        Args: {
          p_company: string
          p_days?: number
          p_plan_id?: string
          p_reason?: string
        }
        Returns: string
      }
      admin_list_companies: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          created_at: string
          current_period_end: string
          id: string
          last_sign_in_at: string
          members_count: number
          name: string
          owner_email: string
          owner_name: string
          owner_phone: string
          phone: string
          plan_id: string
          plan_name: string
          plan_price_xaf: number
          state: string
          stores_count: number
          suspended_until: string
          suspension_reason: string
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
      admin_saspay_status: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_set_ai_key: { Args: { p_key: string }; Returns: Json }
      admin_set_saspay: {
        Args: {
          p_mode: string
          p_secret_key?: string
          p_webhook_secret?: string
        }
        Returns: Json
      }
      admin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_suspend_company: {
        Args: { p_company: string; p_days?: number; p_reason?: string }
        Returns: undefined
      }
      ai_quota_status: { Args: { p_company: string }; Returns: Json }
      assert_platform_admin: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      can_access_store: { Args: { p_store: string }; Returns: boolean }
      cancel_expense: {
        Args: { p_expense: string; p_reason: string }
        Returns: undefined
      }
      cancel_inventory: { Args: { p_inventory: string }; Returns: undefined }
      cancel_sale: {
        Args: { p_reason: string; p_sale: string }
        Returns: undefined
      }
      cash_session_summary: { Args: { p_session: string }; Returns: Json }
      check_customer_payment: {
        Args: { p_confirm: boolean; p_payment: string }
        Returns: undefined
      }
      check_sale_payment: {
        Args: { p_confirm: boolean; p_note?: string; p_payment: string }
        Returns: undefined
      }
      close_cash_session: {
        Args: { p_counted: number; p_note?: string; p_session: string }
        Returns: {
          close_note: string | null
          closed_at: string | null
          closed_by: string | null
          company_id: string
          counted_amount: number | null
          difference: number | null
          expected_amount: number | null
          id: string
          opened_at: string
          opening_amount: number
          status: string
          store_id: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "cash_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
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
      create_inventory: {
        Args: { p_category?: string; p_name: string; p_store: string }
        Returns: {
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
        SetofOptions: {
          from: "*"
          to: "inventories"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      customer_balances: {
        Args: { p_company: string }
        Returns: {
          balance: number
          credit_total: number
          customer_id: string
          last_activity: string
          paid_total: number
          pending_total: number
        }[]
      }
      has_permission: {
        Args: { p_company: string; p_permission: string }
        Returns: boolean
      }
      inventory_set_count: {
        Args: { p_counted: number; p_inventory: string; p_product: string }
        Returns: undefined
      }
      invite_member: {
        Args: {
          p_company: string
          p_email: string
          p_role: string
          p_store_ids?: string[]
        }
        Returns: Json
      }
      is_company_member: { Args: { p_company: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      monthly_result: {
        Args: { p_company: string; p_month: string; p_store?: string }
        Returns: Json
      }
      my_invitations: { Args: Record<PropertyKey, never>; Returns: Json }
      open_cash_session: {
        Args: { p_opening: number; p_store: string }
        Returns: {
          close_note: string | null
          closed_at: string | null
          closed_by: string | null
          company_id: string
          counted_amount: number | null
          difference: number | null
          expected_amount: number | null
          id: string
          opened_at: string
          opening_amount: number
          status: string
          store_id: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "cash_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_customer_payment: {
        Args: {
          p_amount: number
          p_client_id?: string
          p_customer: string
          p_method: string
          p_note?: string
          p_reference?: string
          p_store: string
        }
        Returns: {
          amount: number
          cash_session_id: string | null
          checked_at: string | null
          checked_by: string | null
          client_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          method: string
          note: string | null
          reference: string | null
          status: string
          store_id: string
        }
        SetofOptions: {
          from: "*"
          to: "customer_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_expense: {
        Args: {
          p_amount: number
          p_category: string
          p_client_id?: string
          p_description: string
          p_expense_date?: string
          p_from_cash?: boolean
          p_method: string
          p_reference?: string
          p_store: string
          p_supplier?: string
        }
        Returns: {
          amount: number
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cash_session_id: string | null
          category: string
          client_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          description: string
          expense_date: string
          id: string
          method: string
          reference: string | null
          status: string
          store_id: string
          supplier_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "expenses"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_sale: { Args: { p_sale: Json }; Returns: Json }
      record_stock_movement: {
        Args: {
          p_client_id?: string
          p_product: string
          p_quantity: number
          p_reason?: string
          p_reference?: string
          p_store: string
          p_type: string
          p_unit_cost?: number
          p_unit_id?: string
        }
        Returns: {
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
        SetofOptions: {
          from: "*"
          to: "stock_movements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reverse_stock_movement: {
        Args: { p_movement: string; p_reason: string }
        Returns: {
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
        SetofOptions: {
          from: "*"
          to: "stock_movements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      revoke_invitation: { Args: { p_invitation: string }; Returns: undefined }
      saspay_enabled: { Args: Record<PropertyKey, never>; Returns: Json }
      start_subscription_checkout: {
        Args: { p_company: string; p_plan: string }
        Returns: Json
      }
      subscription_state: { Args: { p_company: string }; Returns: string }
      team_list: { Args: { p_company: string }; Returns: Json }
      transfer_stock: {
        Args: {
          p_client_id?: string
          p_from_store: string
          p_product: string
          p_quantity: number
          p_reason?: string
          p_to_store: string
          p_unit_id?: string
        }
        Returns: string
      }
      update_member: {
        Args: {
          p_active: boolean
          p_member: string
          p_role: string
          p_store_ids: string[]
        }
        Returns: undefined
      }
      validate_inventory: { Args: { p_inventory: string }; Returns: Json }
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
