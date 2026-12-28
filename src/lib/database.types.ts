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
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          archived: boolean
          created_at: string
          id: string
          initial_balance_cents: number
          last_four: string[]
          name: string
          statement_day: number | null
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          created_at?: string
          id?: string
          initial_balance_cents?: number
          last_four?: string[]
          name: string
          statement_day?: number | null
          type: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived?: boolean
          created_at?: string
          id?: string
          initial_balance_cents?: number
          last_four?: string[]
          name?: string
          statement_day?: number | null
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      api_tokens: {
        Row: {
          created_at: string
          id: string
          label: string
          last_used_at: string | null
          revoked_at: string | null
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      budget_category_limits: {
        Row: {
          category_id: string
          created_at: string
          id: string
          limit_cents: number
          month: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          limit_cents: number
          month: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          limit_cents?: number
          month?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_category_limits_category_fk"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "budget_category_limits_month_fk"
            columns: ["user_id", "month"]
            isOneToOne: false
            referencedRelation: "budget_months"
            referencedColumns: ["user_id", "month"]
          },
        ]
      }
      budget_income_sources: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          month: string
          name: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          month: string
          name: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          month?: string
          name?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_income_sources_month_fk"
            columns: ["user_id", "month"]
            isOneToOne: false
            referencedRelation: "budget_months"
            referencedColumns: ["user_id", "month"]
          },
        ]
      }
      budget_months: {
        Row: {
          created_at: string
          id: string
          month: string
          savings_pct: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          month: string
          savings_pct?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          month?: string
          savings_pct?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          archived: boolean
          color: string
          created_at: string
          icon: string
          id: string
          is_fixed: boolean
          is_refund: boolean
          kind: string
          name: string
          role: string | null
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          color?: string
          created_at?: string
          icon?: string
          id?: string
          is_fixed?: boolean
          is_refund?: boolean
          kind: string
          name: string
          role?: string | null
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived?: boolean
          color?: string
          created_at?: string
          icon?: string
          id?: string
          is_fixed?: boolean
          is_refund?: boolean
          kind?: string
          name?: string
          role?: string | null
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      debt_payments: {
        Row: {
          amount_cents: number
          created_at: string
          debt_id: string
          id: string
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          debt_id: string
          id?: string
          transaction_id: string
          user_id?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          debt_id?: string
          id?: string
          transaction_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "debt_payments_debt_fk"
            columns: ["debt_id", "user_id"]
            isOneToOne: false
            referencedRelation: "debt_balances"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "debt_payments_debt_fk"
            columns: ["debt_id", "user_id"]
            isOneToOne: false
            referencedRelation: "debts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "debt_payments_transaction_fk"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      debts: {
        Row: {
          amount_cents: number
          category_id: string | null
          created_at: string
          description: string | null
          direction: string
          i_owe_kind: string | null
          id: string
          occurred_on: string
          person_id: string
          transaction_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          category_id?: string | null
          created_at?: string
          description?: string | null
          direction: string
          i_owe_kind?: string | null
          id?: string
          occurred_on?: string
          person_id: string
          transaction_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount_cents?: number
          category_id?: string | null
          created_at?: string
          description?: string | null
          direction?: string
          i_owe_kind?: string | null
          id?: string
          occurred_on?: string
          person_id?: string
          transaction_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "debts_category_fk"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "debts_person_fk"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "debts_person_fk"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "person_balances"
            referencedColumns: ["person_id", "user_id"]
          },
          {
            foreignKeyName: "debts_transaction_fk"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      email_imports: {
        Row: {
          body: string | null
          created_at: string
          error: string | null
          id: string
          message_id: string
          received_at: string | null
          resolved: boolean
          status: string
          subject: string | null
          transaction_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          error?: string | null
          id?: string
          message_id: string
          received_at?: string | null
          resolved?: boolean
          status: string
          subject?: string | null
          transaction_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          error?: string | null
          id?: string
          message_id?: string
          received_at?: string | null
          resolved?: boolean
          status?: string
          subject?: string | null
          transaction_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_imports_transaction_fk"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      ingest_events: {
        Row: {
          amount_cents: number | null
          card: string | null
          error: string | null
          id: string
          merchant: string | null
          occurred_at: string | null
          raw: Json | null
          received_at: string
          source: string | null
          status: string
          text: string | null
          token_id: string | null
          transaction_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          card?: string | null
          error?: string | null
          id?: string
          merchant?: string | null
          occurred_at?: string | null
          raw?: Json | null
          received_at?: string
          source?: string | null
          status: string
          text?: string | null
          token_id?: string | null
          transaction_id?: string | null
          user_id: string
        }
        Update: {
          amount_cents?: number | null
          card?: string | null
          error?: string | null
          id?: string
          merchant?: string | null
          occurred_at?: string | null
          raw?: Json | null
          received_at?: string
          source?: string | null
          status?: string
          text?: string | null
          token_id?: string | null
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ingest_events_token_fk"
            columns: ["token_id", "user_id"]
            isOneToOne: false
            referencedRelation: "api_tokens"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "ingest_events_transaction_fk"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      notification_log: {
        Row: {
          id: string
          kind: string
          period_key: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          period_key: string
          sent_at?: string
          user_id: string
        }
        Update: {
          id?: string
          kind?: string
          period_key?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          budget: boolean
          card: boolean
          created_at: string
          hide_amounts: boolean
          month_start: boolean
          new_review: boolean
          unrecognized_email: boolean
          updated_at: string
          user_id: string
          weekly: boolean
        }
        ComputedFields: never
        Insert: {
          budget?: boolean
          card?: boolean
          created_at?: string
          hide_amounts?: boolean
          month_start?: boolean
          new_review?: boolean
          unrecognized_email?: boolean
          updated_at?: string
          user_id?: string
          weekly?: boolean
        }
        Update: {
          budget?: boolean
          card?: boolean
          created_at?: string
          hide_amounts?: boolean
          month_start?: boolean
          new_review?: boolean
          unrecognized_email?: boolean
          updated_at?: string
          user_id?: string
          weekly?: boolean
        }
        Relationships: []
      }
      people: {
        Row: {
          archived: boolean
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived?: boolean
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      person_senders: {
        Row: {
          created_at: string
          person_id: string
          sender_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          person_id: string
          sender_key: string
          user_id?: string
        }
        Update: {
          created_at?: string
          person_id?: string
          sender_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_senders_person_fk"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "person_senders_person_fk"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "person_balances"
            referencedColumns: ["person_id", "user_id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          device: string | null
          endpoint: string
          id: string
          last_seen_at: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          device?: string | null
          endpoint: string
          id?: string
          last_seen_at?: string
          p256dh: string
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          device?: string | null
          endpoint?: string
          id?: string
          last_seen_at?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          account_id: string | null
          amount_cents: number | null
          budget_month: string | null
          category_id: string | null
          concept: string | null
          created_at: string
          description: string | null
          email_message_id: string | null
          id: string
          income_parts: NonNullable<Json>
          merchant: string | null
          note: string | null
          occurred_on: string
          possible_duplicate_of: string | null
          refund_splits: NonNullable<Json>
          source: string
          sources: string[]
          status: string
          to_account_id: string | null
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount_cents?: number | null
          budget_month?: string | null
          category_id?: string | null
          concept?: string | null
          created_at?: string
          description?: string | null
          email_message_id?: string | null
          id?: string
          income_parts?: NonNullable<Json>
          merchant?: string | null
          note?: string | null
          occurred_on?: string
          possible_duplicate_of?: string | null
          refund_splits?: NonNullable<Json>
          source?: string
          sources?: string[]
          status?: string
          to_account_id?: string | null
          type: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          account_id?: string | null
          amount_cents?: number | null
          budget_month?: string | null
          category_id?: string | null
          concept?: string | null
          created_at?: string
          description?: string | null
          email_message_id?: string | null
          id?: string
          income_parts?: NonNullable<Json>
          merchant?: string | null
          note?: string | null
          occurred_on?: string
          possible_duplicate_of?: string | null
          refund_splits?: NonNullable<Json>
          source?: string
          sources?: string[]
          status?: string
          to_account_id?: string | null
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_fk"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "transactions_account_fk"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_category_fk"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_possible_duplicate_fk"
            columns: ["possible_duplicate_of", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_to_account_fk"
            columns: ["to_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "transactions_to_account_fk"
            columns: ["to_account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      wallet_cards: {
        Row: {
          account_id: string
          card_key: string | null
          card_name: string
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          card_key?: never
          card_name: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          account_id?: string
          card_key?: never
          card_name?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_cards_account_fk"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id", "user_id"]
          },
          {
            foreignKeyName: "wallet_cards_account_fk"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      account_balances: {
        Row: {
          account_id: string | null
          balance_cents: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      debt_balances: {
        Row: {
          amount_cents: number | null
          category_id: string | null
          created_at: string | null
          description: string | null
          direction: string | null
          i_owe_kind: string | null
          id: string | null
          occurred_on: string | null
          paid_cents: number | null
          pending_cents: number | null
          person_id: string | null
          transaction_amount_cents: number | null
          transaction_category_id: string | null
          transaction_description: string | null
          transaction_id: string | null
          transaction_merchant: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "debts_category_fk"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "debts_person_fk"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "debts_person_fk"
            columns: ["person_id", "user_id"]
            isOneToOne: false
            referencedRelation: "person_balances"
            referencedColumns: ["person_id", "user_id"]
          },
          {
            foreignKeyName: "debts_transaction_fk"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      monthly_totals: {
        Row: {
          account_id: string | null
          category_id: string | null
          month: string | null
          total_cents: number | null
          type: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      person_balances: {
        Row: {
          archived: boolean | null
          i_owe_cents: number | null
          name: string | null
          open_debts: number | null
          owed_to_me_cents: number | null
          person_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      check_debt_paid_total: { Args: { p_debt_id: string }; Returns: undefined }
      check_debt_payment: {
        Args: { p_debt_id: string; p_transaction_id: string }
        Returns: undefined
      }
      check_transaction_debt_totals: {
        Args: { p_transaction_id: string }
        Returns: undefined
      }
      create_api_token: { Args: { p_label: string }; Returns: string }
      create_default_categories: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      effective_budget_month: {
        Args: {
          p_budget_month: string
          p_is_refund: boolean
          p_occurred_on: string
          p_type: string
        }
        Returns: string
      }
      ensure_budget_month: { Args: { p_month: string }; Returns: boolean }
      ensure_budget_month_for_user: {
        Args: { p_month: string; p_user: string }
        Returns: boolean
      }
      ensure_system_categories: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      income_parts_total: { Args: { p_parts: Json }; Returns: number }
      ingest_transaction: {
        Args: { p_source: string; p_tx: Json; p_user_id: string }
        Returns: {
          outcome: string
          possible_duplicate_of: string
          transaction_id: string
        }[]
      }
      notify_hourly: { Args: Record<PropertyKey, never>; Returns: undefined }
      save_budget_month: {
        Args: {
          p_limits: Json
          p_month: string
          p_savings_pct: number
          p_sources: Json
        }
        Returns: undefined
      }
      save_transaction: {
        Args: {
          p_from_status?: string
          p_id: string
          p_income_parts?: Json
          p_payments?: Json
          p_remember_sender?: boolean
          p_shares?: Json
          p_tx: Json
        }
        Returns: string
      }
      sender_other_movements: {
        Args: { p_exclude?: string; p_sender_key: string }
        Returns: number
      }
      use_api_token: {
        Args: { p_hash: string }
        Returns: {
          token_id: string
          user_id: string
        }[]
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
