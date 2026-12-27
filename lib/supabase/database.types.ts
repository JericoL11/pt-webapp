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
      audit_logs: {
        Row: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_id: string | null
          actor_name: string | null
          actor_role: Database["public"]["Enums"]["app_role"] | null
          changed_fields: string[] | null
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          parent_id: string | null
          parent_table: string | null
          record_id: string
          remarks: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: Database["public"]["Enums"]["audit_action"]
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          changed_fields?: string[] | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          parent_id?: string | null
          parent_table?: string | null
          record_id: string
          remarks?: string | null
          table_name: string
        }
        Update: {
          action?: Database["public"]["Enums"]["audit_action"]
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          changed_fields?: string[] | null
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          parent_id?: string | null
          parent_table?: string | null
          record_id?: string
          remarks?: string | null
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_contacts: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string
          deleted_at: string | null
          id: string
          is_main: boolean
          name: string
          phone: string | null
          position: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id: string
          deleted_at?: string | null
          id?: string
          is_main?: boolean
          name: string
          phone?: string | null
          position?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string
          deleted_at?: string | null
          id?: string
          is_main?: boolean
          name?: string
          phone?: string | null
          position?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_contacts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_contacts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_contacts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_contacts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_revenue"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_contacts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_contacts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          contact_person: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          email: string | null
          id: string
          is_vip: boolean
          name: string
          phone: string | null
          tin: string | null
          updated_at: string
          updated_by: string | null
          vip_updated_at: string | null
          vip_updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          email?: string | null
          id?: string
          is_vip?: boolean
          name: string
          phone?: string | null
          tin?: string | null
          updated_at?: string
          updated_by?: string | null
          vip_updated_at?: string | null
          vip_updated_by?: string | null
        }
        Update: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          email?: string | null
          id?: string
          is_vip?: boolean
          name?: string
          phone?: string | null
          tin?: string | null
          updated_at?: string
          updated_by?: string | null
          vip_updated_at?: string | null
          vip_updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_vip_updated_by_fkey"
            columns: ["vip_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_vip_updated_by_fkey"
            columns: ["vip_updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"]
          created_at: string
          created_by: string | null
          daily_rate: number | null
          deleted_at: string | null
          email: string | null
          employee_no: string
          employee_type: Database["public"]["Enums"]["employee_type"]
          field_position: Database["public"]["Enums"]["field_position"] | null
          first_name: string
          hire_date: string | null
          id: string
          is_active: boolean
          job_title: string | null
          last_name: string
          phone: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_type?: Database["public"]["Enums"]["account_type"]
          created_at?: string
          created_by?: string | null
          daily_rate?: number | null
          deleted_at?: string | null
          email?: string | null
          employee_no: string
          employee_type: Database["public"]["Enums"]["employee_type"]
          field_position?: Database["public"]["Enums"]["field_position"] | null
          first_name: string
          hire_date?: string | null
          id?: string
          is_active?: boolean
          job_title?: string | null
          last_name: string
          phone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_type?: Database["public"]["Enums"]["account_type"]
          created_at?: string
          created_by?: string | null
          daily_rate?: number | null
          deleted_at?: string | null
          email?: string | null
          employee_no?: string
          employee_type?: Database["public"]["Enums"]["employee_type"]
          field_position?: Database["public"]["Enums"]["field_position"] | null
          first_name?: string
          hire_date?: string | null
          id?: string
          is_active?: boolean
          job_title?: string | null
          last_name?: string
          phone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_attachments: {
        Row: {
          content_type: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          expense_id: string
          file_name: string
          id: string
          size_bytes: number
          storage_path: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          content_type: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          expense_id: string
          file_name: string
          id?: string
          size_bytes: number
          storage_path: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content_type?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          expense_id?: string
          file_name?: string
          id?: string
          size_bytes?: number
          storage_path?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_attachments_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_attachments_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "v_expense_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_attachments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_attachments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_daily_rate: {
        Row: {
          created_at: string
          created_by: string | null
          daily_rate: number
          day_hours: number | null
          expense_id: string
          hours: number | null
          hours_override: number | null
          id: string
          orders: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          daily_rate: number
          day_hours?: number | null
          expense_id: string
          hours?: number | null
          hours_override?: number | null
          id?: string
          orders: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          daily_rate?: number
          day_hours?: number | null
          expense_id?: string
          hours?: number | null
          hours_override?: number | null
          id?: string
          orders?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_daily_rate_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_daily_rate_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_daily_rate_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_daily_rate_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "v_expense_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_daily_rate_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_daily_rate_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_overtime: {
        Row: {
          created_at: string
          created_by: string | null
          daily_rate: number
          deleted_at: string | null
          expense_id: string
          hours: number
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          daily_rate: number
          deleted_at?: string | null
          expense_id: string
          hours: number
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          daily_rate?: number
          deleted_at?: string | null
          expense_id?: string
          hours?: number
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_overtime_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_overtime_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_overtime_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_overtime_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "v_expense_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_overtime_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_overtime_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at: string
          created_by: string | null
          deleted_at: string | null
          description: string | null
          expense_date: string
          id: string
          mechanic_id: string | null
          repair_order_id: string | null
          status: Database["public"]["Enums"]["workflow_status"]
          summary_note: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          expense_date?: string
          id?: string
          mechanic_id?: string | null
          repair_order_id?: string | null
          status?: Database["public"]["Enums"]["workflow_status"]
          summary_note?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          expense_date?: string
          id?: string
          mechanic_id?: string | null
          repair_order_id?: string | null
          status?: Database["public"]["Enums"]["workflow_status"]
          summary_note?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_mechanic_id_fkey"
            columns: ["mechanic_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_collectibles"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "expenses_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_totals"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "expenses_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      password_reset_requests: {
        Row: {
          client_ip: string | null
          created_at: string
          finished_at: string | null
          id: string
          outcome: Database["public"]["Enums"]["password_reset_outcome"]
          user_id: string | null
          username: string
        }
        ComputedFields: never
        Insert: {
          client_ip?: string | null
          created_at?: string
          finished_at?: string | null
          id?: string
          outcome: Database["public"]["Enums"]["password_reset_outcome"]
          user_id?: string | null
          username: string
        }
        Update: {
          client_ip?: string | null
          created_at?: string
          finished_at?: string | null
          id?: string
          outcome?: Database["public"]["Enums"]["password_reset_outcome"]
          user_id?: string | null
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "password_reset_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "password_reset_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          deleted_at: string | null
          id: string
          notes: string | null
          paid_on: string
          reference: string | null
          repair_order_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          notes?: string | null
          paid_on?: string
          reference?: string | null
          repair_order_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          notes?: string | null
          paid_on?: string
          reference?: string | null
          repair_order_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_collectibles"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "payments_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_totals"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "payments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          employee_id: string
          id: string
          is_active: boolean
          must_change_password: boolean
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          updated_by: string | null
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          employee_id: string
          id: string
          is_active?: boolean
          must_change_password?: boolean
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
          username: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          employee_id?: string
          id?: string
          is_active?: boolean
          must_change_password?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_order_labor: {
        Row: {
          amount: number
          charge_type: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          description: string
          id: string
          quantity: number
          repair_order_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          charge_type?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description: string
          id?: string
          quantity?: number
          repair_order_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number
          charge_type?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string
          id?: string
          quantity?: number
          repair_order_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repair_order_labor_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_labor_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_labor_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_labor_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_collectibles"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "repair_order_labor_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_labor_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_totals"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "repair_order_labor_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_labor_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_order_mechanics: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          employee_id: string
          id: string
          repair_order_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          employee_id: string
          id?: string
          repair_order_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          employee_id?: string
          id?: string
          repair_order_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repair_order_mechanics_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_mechanics_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_mechanics_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_mechanics_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_mechanics_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_collectibles"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "repair_order_mechanics_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_mechanics_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_totals"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "repair_order_mechanics_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_order_mechanics_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_order_transaction_counters: {
        Row: {
          last_no: number
          year: number
        }
        ComputedFields: never
        Insert: {
          last_no: number
          year: number
        }
        Update: {
          last_no?: number
          year?: number
        }
        Relationships: []
      }
      repair_orders: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string
          deleted_at: string | null
          discount_amount: number | null
          discount_percent: number
          doc_no: string | null
          id: string
          is_warranty: boolean
          labor_charge: number
          mechanic_overtime: number
          miscellaneous: number
          mobilization: number
          parts_charge: number
          payment_status: Database["public"]["Enums"]["payment_status"]
          remarks: string | null
          reported_problem: string | null
          ro_date: string
          ro_no: string
          scope_of_repair: string | null
          status: Database["public"]["Enums"]["workflow_status"]
          total_quotation: number | null
          transaction_no: string
          updated_at: string
          updated_by: string | null
          vat_amount: number | null
          vat_enabled: boolean
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id: string
          deleted_at?: string | null
          discount_amount?: never
          discount_percent?: number
          doc_no?: string | null
          id?: string
          is_warranty?: boolean
          labor_charge?: number
          mechanic_overtime?: number
          miscellaneous?: number
          mobilization?: number
          parts_charge?: number
          payment_status?: Database["public"]["Enums"]["payment_status"]
          remarks?: string | null
          reported_problem?: string | null
          ro_date?: string
          ro_no: string
          scope_of_repair?: string | null
          status?: Database["public"]["Enums"]["workflow_status"]
          total_quotation?: never
          transaction_no?: string
          updated_at?: string
          updated_by?: string | null
          vat_amount?: never
          vat_enabled?: boolean
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string
          deleted_at?: string | null
          discount_amount?: never
          discount_percent?: number
          doc_no?: string | null
          id?: string
          is_warranty?: boolean
          labor_charge?: number
          mechanic_overtime?: number
          miscellaneous?: number
          mobilization?: number
          parts_charge?: number
          payment_status?: Database["public"]["Enums"]["payment_status"]
          remarks?: string | null
          reported_problem?: string | null
          ro_date?: string
          ro_no?: string
          scope_of_repair?: string | null
          status?: Database["public"]["Enums"]["workflow_status"]
          total_quotation?: never
          transaction_no?: string
          updated_at?: string
          updated_by?: string | null
          vat_amount?: never
          vat_enabled?: boolean
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repair_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_revenue"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "repair_orders_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_orders_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_orders_vehicle_customer_fkey"
            columns: ["vehicle_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id", "customer_id"]
          },
        ]
      }
      schedule_tasks: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string | null
          deleted_at: string | null
          employee_id: string
          end_time: string | null
          id: string
          location: string | null
          notes: string | null
          repair_order_id: string | null
          service_note: string | null
          start_time: string | null
          status: Database["public"]["Enums"]["workflow_status"]
          task_date: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          deleted_at?: string | null
          employee_id: string
          end_time?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          repair_order_id?: string | null
          service_note?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["workflow_status"]
          task_date: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          deleted_at?: string | null
          employee_id?: string
          end_time?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          repair_order_id?: string | null
          service_note?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["workflow_status"]
          task_date?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "schedule_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_tasks_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_tasks_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_revenue"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "schedule_tasks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_tasks_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_tasks_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_collectibles"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "schedule_tasks_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_tasks_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_totals"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "schedule_tasks_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_tasks_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_brands: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_brands_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_brands_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_brands_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_brands_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_types: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_types_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_types_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_types_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_types_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          brand_id: string | null
          chassis_no: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          deleted_at: string | null
          engine_no: string | null
          id: string
          make_model: string | null
          notes: string | null
          plate_no: string | null
          purchase_date: string | null
          serial_no: string | null
          under_warranty: boolean
          unit_type: string | null
          updated_at: string
          updated_by: string | null
          vehicle_type_id: string | null
          warranty_months: number | null
          warranty_until: string | null
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          chassis_no?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          deleted_at?: string | null
          engine_no?: string | null
          id?: string
          make_model?: string | null
          notes?: string | null
          plate_no?: string | null
          purchase_date?: string | null
          serial_no?: string | null
          under_warranty?: boolean
          unit_type?: string | null
          updated_at?: string
          updated_by?: string | null
          vehicle_type_id?: string | null
          warranty_months?: number | null
          warranty_until?: string | null
        }
        Update: {
          brand_id?: string | null
          chassis_no?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          deleted_at?: string | null
          engine_no?: string | null
          id?: string
          make_model?: string | null
          notes?: string | null
          plate_no?: string | null
          purchase_date?: string | null
          serial_no?: string | null
          under_warranty?: boolean
          unit_type?: string | null
          updated_at?: string
          updated_by?: string | null
          vehicle_type_id?: string | null
          warranty_months?: number | null
          warranty_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "vehicle_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_revenue"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "vehicles_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_vehicle_type_id_fkey"
            columns: ["vehicle_type_id"]
            isOneToOne: false
            referencedRelation: "vehicle_types"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_audit_log_list: {
        Row: {
          action: Database["public"]["Enums"]["audit_action"] | null
          action_label: string | null
          actor_name: string | null
          actor_role: Database["public"]["Enums"]["app_role"] | null
          changed_fields: string[] | null
          created_at: string | null
          id: number | null
          module_label: string | null
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          record_label: string | null
          remarks: string | null
          search_text: string | null
          table_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_collectibles: {
        Row: {
          amount_paid: number | null
          balance: number | null
          customer_id: string | null
          customer_name: string | null
          days_outstanding: number | null
          payment_status: Database["public"]["Enums"]["payment_status"] | null
          repair_order_id: string | null
          ro_date: string | null
          ro_no: string | null
          total_quotation: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "repair_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_revenue"
            referencedColumns: ["customer_id"]
          },
        ]
      }
      v_customer_revenue: {
        Row: {
          amount_paid: number | null
          balance: number | null
          customer_id: string | null
          customer_name: string | null
          is_vip: boolean | null
          profit: number | null
          ro_count: number | null
          total_quotation: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_expense_list: {
        Row: {
          amount: number | null
          category: Database["public"]["Enums"]["expense_category"] | null
          category_label: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          entered_by: string | null
          expense_date: string | null
          id: string | null
          mechanic_name: string | null
          repair_order_id: string | null
          ro_no: string | null
          search_text: string | null
          status: Database["public"]["Enums"]["workflow_status"] | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "repair_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_collectibles"
            referencedColumns: ["repair_order_id"]
          },
          {
            foreignKeyName: "expenses_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_repair_order_id_fkey"
            columns: ["repair_order_id"]
            isOneToOne: false
            referencedRelation: "v_repair_order_totals"
            referencedColumns: ["repair_order_id"]
          },
        ]
      }
      v_mechanic_jobs: {
        Row: {
          employee_id: string | null
          employee_no: string | null
          field_position: Database["public"]["Enums"]["field_position"] | null
          jobs: number | null
          mechanic_name: string | null
          month: string | null
          revenue: number | null
          tasks: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "schedule_tasks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      v_monthly_pnl: {
        Row: {
          actual_expense: number | null
          mechanic_overtime: number | null
          month: string | null
          net_profit: number | null
          overhead_expense: number | null
          profit: number | null
          ro_count: number | null
          total_quotation: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_repair_order_list: {
        Row: {
          chassis_no: string | null
          created_at: string | null
          customer_name: string | null
          id: string | null
          is_warranty: boolean | null
          payment_status: Database["public"]["Enums"]["payment_status"] | null
          ro_date: string | null
          ro_no: string | null
          search_text: string | null
          status: Database["public"]["Enums"]["workflow_status"] | null
          total_quotation: number | null
          transaction_no: string | null
          vehicle_label: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_repair_order_totals: {
        Row: {
          actual_expense: number | null
          amount_paid: number | null
          balance: number | null
          customer_id: string | null
          mechanic_overtime: number | null
          payment_status: Database["public"]["Enums"]["payment_status"] | null
          profit: number | null
          repair_order_id: string | null
          ro_no: string | null
          status: Database["public"]["Enums"]["workflow_status"] | null
          total_quotation: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "repair_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_revenue"
            referencedColumns: ["customer_id"]
          },
        ]
      }
      v_user_names: {
        Row: {
          full_name: string | null
          id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_warranty_summary: {
        Row: {
          month: string | null
          non_warranty_jobs: number | null
          non_warranty_quotation: number | null
          total_jobs: number | null
          warranty_jobs: number | null
          warranty_quotation: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_workflow_history: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          actor_role: Database["public"]["Enums"]["app_role"] | null
          created_at: string | null
          from_status: string | null
          id: number | null
          parent_id: string | null
          parent_table: string | null
          record_id: string | null
          remarks: string | null
          table_name: string | null
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          created_at?: string | null
          from_status?: never
          id?: number | null
          parent_id?: string | null
          parent_table?: string | null
          record_id?: string | null
          remarks?: string | null
          table_name?: string | null
          to_status?: never
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          created_at?: string | null
          from_status?: never
          id?: number | null
          parent_id?: string | null
          parent_table?: string | null
          record_id?: string | null
          remarks?: string | null
          table_name?: string | null
          to_status?: never
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      auth_employee_id: { Args: Record<PropertyKey, never>; Returns: string }
      auth_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      begin_password_reset: {
        Args: { p_client_ip: string; p_email: string }
        Returns: {
          email: string
          first_name: string
          outcome: string
          request_id: string
          user_id: string
          username: string
        }[]
      }
      bootstrap_admin: {
        Args: {
          p_first_name: string
          p_last_name: string
          p_user_id: string
          p_username: string
        }
        Returns: string
      }
      can_manage_employee: {
        Args: { p_type: Database["public"]["Enums"]["employee_type"] }
        Returns: boolean
      }
      daily_rate_notes: {
        Args: { p_date: string; p_mechanics: string[] }
        Returns: {
          has_rate: boolean
          mechanic_name: string
          orders: number
        }[]
      }
      field_daily_rates: {
        Args: { p_employee_id?: string }
        Returns: {
          daily_rate: number
          employee_id: string
        }[]
      }
      finish_password_change: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      finish_password_reset: {
        Args: { p_request_id: string; p_sent: boolean }
        Returns: undefined
      }
      is_back_office: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_signed_in: { Args: Record<PropertyKey, never>; Returns: boolean }
      order_total: {
        Args: {
          p_discount_percent: number
          p_labor: number
          p_misc: number
          p_mobilization: number
        }
        Returns: number
      }
      order_vat: {
        Args: {
          p_charges: number
          p_discount_percent: number
          p_enabled: boolean
        }
        Returns: number
      }
      register_office_employee: {
        Args: {
          p_daily_rate?: number
          p_email?: string
          p_first_name: string
          p_hire_date?: string
          p_job_title?: string
          p_last_name: string
          p_must_change_password?: boolean
          p_phone?: string
          p_role?: Database["public"]["Enums"]["app_role"]
          p_user_id?: string
          p_username?: string
        }
        Returns: {
          out_employee_id: string
          out_employee_no: string
        }[]
      }
      save_customer: {
        Args: {
          p_address?: string
          p_contacts: Json
          p_email?: string
          p_id?: string
          p_is_vip?: boolean
          p_name: string
          p_phone?: string
          p_tin?: string
        }
        Returns: string
      }
      save_overtime_expense: {
        Args: {
          p_description?: string
          p_expense_date: string
          p_hours: number
          p_id?: string
          p_mechanic_id: string
          p_repair_order_id?: string
        }
        Returns: string
      }
      set_daily_rate_hours: {
        Args: { p_expense_id: string; p_hours?: number }
        Returns: undefined
      }
      set_repair_order_mechanics: {
        Args: { p_employee_ids: string[]; p_repair_order_id: string }
        Returns: undefined
      }
      sync_daily_rate: {
        Args: { p_date: string; p_mechanic: string }
        Returns: undefined
      }
      task_order_refs: {
        Args: { p_ids: string[] }
        Returns: {
          id: string
          ro_no: string
          status: Database["public"]["Enums"]["workflow_status"]
        }[]
      }
      transition_status: {
        Args: {
          p_entity: string
          p_id: string
          p_remarks?: string
          p_to: Database["public"]["Enums"]["workflow_status"]
        }
        Returns: undefined
      }
      update_expense_summary_note: {
        Args: { p_id: string; p_note: string }
        Returns: undefined
      }
      update_task_service_note: {
        Args: { p_id: string; p_note: string }
        Returns: undefined
      }
    }
    Enums: {
      account_type: "user" | "system"
      app_role: "admin" | "manager" | "service_admin" | "staff" | "mechanic"
      audit_action: "create" | "update" | "delete" | "status_change"
      employee_type: "office" | "field"
      expense_category:
        | "parts"
        | "fuel"
        | "meals"
        | "transportation"
        | "tools"
        | "outsourced"
        | "overtime"
        | "daily_rate"
        | "other"
      field_position: "mechanic" | "senior_mechanic" | "helper"
      password_reset_outcome:
        | "pending"
        | "sent"
        | "send_failed"
        | "no_account"
        | "no_email"
        | "ambiguous"
      payment_status: "unpaid" | "partial" | "paid"
      workflow_status: "pending" | "completed" | "cancelled"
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
    Enums: {
      account_type: ["user", "system"],
      app_role: ["admin", "manager", "service_admin", "staff", "mechanic"],
      audit_action: ["create", "update", "delete", "status_change"],
      employee_type: ["office", "field"],
      expense_category: [
        "parts",
        "fuel",
        "meals",
        "transportation",
        "tools",
        "outsourced",
        "overtime",
        "daily_rate",
        "other",
      ],
      field_position: ["mechanic", "senior_mechanic", "helper"],
      password_reset_outcome: [
        "pending",
        "sent",
        "send_failed",
        "no_account",
        "no_email",
        "ambiguous",
      ],
      payment_status: ["unpaid", "partial", "paid"],
      workflow_status: ["pending", "completed", "cancelled"],
    },
  },
} as const
