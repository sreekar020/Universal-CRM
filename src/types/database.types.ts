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
      crm_revisions: {
        Row: {workspace_id:string; changed_at:string}
        Insert: {workspace_id:string; changed_at?:string}
        Update: {workspace_id?:string; changed_at?:string}
        Relationships: [{foreignKeyName:"crm_revisions_workspace_id_fkey";columns:["workspace_id"];isOneToOne:true;referencedRelation:"workspaces";referencedColumns:["id"]}]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
          workspace_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
          workspace_id?: string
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
            foreignKeyName: "audit_logs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_niches: {
        Row: {
          created_at: string
          default_custom_fields: NonNullable<Json>
          default_pipeline_stages: NonNullable<Json>
          description: string
          id: string
          is_active: boolean
          pipeline_label: string
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_custom_fields: NonNullable<Json>
          default_pipeline_stages: NonNullable<Json>
          description: string
          id: string
          is_active?: boolean
          pipeline_label: string
          sort_order: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_custom_fields?: NonNullable<Json>
          default_pipeline_stages?: NonNullable<Json>
          description?: string
          id?: string
          is_active?: boolean
          pipeline_label?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      contacts: {
        Row: {
          avatar_url: string | null
          birthday: string | null
          company: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          email: string | null
          id: string
          location: string | null
          name: string
          notes: string | null
          phone: string
          role_label: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          birthday?: string | null
          company?: string | null
          created_at?: string
          created_by: string
          deleted_at?: string | null
          email?: string | null
          id?: string
          location?: string | null
          name: string
          notes?: string | null
          phone: string
          role_label?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          avatar_url?: string | null
          birthday?: string | null
          company?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          email?: string | null
          id?: string
          location?: string | null
          name?: string
          notes?: string | null
          phone?: string
          role_label?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_field_definitions: {
        Row: {
          created_at: string
          field_key: string
          field_type: Database["public"]["Enums"]["custom_field_type"]
          id: string
          is_active: boolean
          is_required: boolean
          is_sensitive: boolean
          label: string
          options: NonNullable<Json>
          position: number
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          field_key: string
          field_type: Database["public"]["Enums"]["custom_field_type"]
          id?: string
          is_active?: boolean
          is_required?: boolean
          is_sensitive?: boolean
          label: string
          options?: NonNullable<Json>
          position: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          field_key?: string
          field_type?: Database["public"]["Enums"]["custom_field_type"]
          id?: string
          is_active?: boolean
          is_required?: boolean
          is_sensitive?: boolean
          label?: string
          options?: NonNullable<Json>
          position?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_field_definitions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      document_line_items: {
        Row: {
          created_at: string
          description: string
          discount: number
          document_id: string
          id: string
          position: number
          quantity: number
          tax_percent: number
          unit_price: number
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          discount?: number
          document_id: string
          id?: string
          position: number
          quantity: number
          tax_percent?: number
          unit_price: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          description?: string
          discount?: number
          document_id?: string
          id?: string
          position?: number
          quantity?: number
          tax_percent?: number
          unit_price?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_line_items_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_doc_items_document_same_ws"
            columns: ["workspace_id", "document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      document_sequences: {
        Row: {
          created_at: string
          document_type: Database["public"]["Enums"]["document_type"]
          id: string
          next_number: number
          padding: number
          period_key: string
          prefix: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_type: Database["public"]["Enums"]["document_type"]
          id?: string
          next_number?: number
          padding?: number
          period_key?: string
          prefix: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          document_type?: Database["public"]["Enums"]["document_type"]
          id?: string
          next_number?: number
          padding?: number
          period_key?: string
          prefix?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_sequences_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          business_snapshot: NonNullable<Json>
          contact_id: string | null
          created_at: string
          created_by: string
          currency: string
          customer_snapshot: NonNullable<Json>
          discount: number
          document_number: string | null
          due_date: string | null
          id: string
          issue_date: string
          lead_id: string | null
          notes: string | null
          pdf_storage_path: string | null
          status: Database["public"]["Enums"]["document_status"]
          subtotal: number
          tax_amount: number
          tax_percent: number
          total: number
          type: Database["public"]["Enums"]["document_type"]
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          business_snapshot?: NonNullable<Json>
          contact_id?: string | null
          created_at?: string
          created_by: string
          currency?: string
          customer_snapshot?: NonNullable<Json>
          discount?: number
          document_number?: string | null
          due_date?: string | null
          id?: string
          issue_date?: string
          lead_id?: string | null
          notes?: string | null
          pdf_storage_path?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          subtotal?: number
          tax_amount?: number
          tax_percent?: number
          total?: number
          type: Database["public"]["Enums"]["document_type"]
          updated_at?: string
          workspace_id: string
        }
        Update: {
          business_snapshot?: NonNullable<Json>
          contact_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          customer_snapshot?: NonNullable<Json>
          discount?: number
          document_number?: string | null
          due_date?: string | null
          id?: string
          issue_date?: string
          lead_id?: string | null
          notes?: string | null
          pdf_storage_path?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          subtotal?: number
          tax_amount?: number
          tax_percent?: number
          total?: number
          type?: Database["public"]["Enums"]["document_type"]
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_documents_contact_same_ws"
            columns: ["workspace_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "fk_documents_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "lead_financials"
            referencedColumns: ["workspace_id", "lead_id"]
          },
          {
            foreignKeyName: "fk_documents_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["workspace_id", "id"]
          },
        ]
      }
      lead_activities: {
        Row: {
          actor_id: string
          body: string | null
          created_at: string
          id: string
          lead_id: string
          metadata: NonNullable<Json>
          title: string
          type: Database["public"]["Enums"]["activity_type"]
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          body?: string | null
          created_at?: string
          id?: string
          lead_id: string
          metadata?: NonNullable<Json>
          title: string
          type: Database["public"]["Enums"]["activity_type"]
          workspace_id: string
        }
        Update: {
          actor_id?: string
          body?: string | null
          created_at?: string
          id?: string
          lead_id?: string
          metadata?: NonNullable<Json>
          title?: string
          type?: Database["public"]["Enums"]["activity_type"]
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_lead_activities_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "lead_financials"
            referencedColumns: ["workspace_id", "lead_id"]
          },
          {
            foreignKeyName: "fk_lead_activities_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "lead_activities_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activities_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_contacts: {
        Row: {
          contact_id: string
          created_at: string
          lead_id: string
          relationship_label: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          created_at?: string
          lead_id: string
          relationship_label?: string | null
          workspace_id: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          lead_id?: string
          relationship_label?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_lead_contacts_contact_same_ws"
            columns: ["workspace_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "fk_lead_contacts_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "lead_financials"
            referencedColumns: ["workspace_id", "lead_id"]
          },
          {
            foreignKeyName: "fk_lead_contacts_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "lead_contacts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_tags: {
        Row: {
          created_at: string
          lead_id: string
          tag_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          lead_id: string
          tag_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          lead_id?: string
          tag_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_lead_tags_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "lead_financials"
            referencedColumns: ["workspace_id", "lead_id"]
          },
          {
            foreignKeyName: "fk_lead_tags_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "fk_lead_tags_tag_same_ws"
            columns: ["workspace_id", "tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "lead_tags_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string
          custom_fields: NonNullable<Json>
          deleted_at: string | null
          email: string | null
          estimated_value: number | null
          follow_up_at: string | null
          id: string
          name: string
          notes: string | null
          phone: string
          pipeline_stage_id: string
          priority: Database["public"]["Enums"]["lead_priority"]
          source: Database["public"]["Enums"]["lead_source"]
          status: Database["public"]["Enums"]["lead_status"]
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by: string
          custom_fields?: NonNullable<Json>
          deleted_at?: string | null
          email?: string | null
          estimated_value?: number | null
          follow_up_at?: string | null
          id?: string
          name: string
          notes?: string | null
          phone: string
          pipeline_stage_id: string
          priority?: Database["public"]["Enums"]["lead_priority"]
          source?: Database["public"]["Enums"]["lead_source"]
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
          workspace_id: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string
          custom_fields?: NonNullable<Json>
          deleted_at?: string | null
          email?: string | null
          estimated_value?: number | null
          follow_up_at?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string
          pipeline_stage_id?: string
          priority?: Database["public"]["Enums"]["lead_priority"]
          source?: Database["public"]["Enums"]["lead_source"]
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_leads_assignee_same_ws"
            columns: ["workspace_id", "assigned_to"]
            isOneToOne: false
            referencedRelation: "workspace_members"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "fk_leads_stage_same_ws"
            columns: ["workspace_id", "pipeline_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "leads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          message: string
          read_at: string | null
          recipient_user_id: string
          related_entity_id: string | null
          related_entity_type: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          read_at?: string | null
          recipient_user_id: string
          related_entity_id?: string | null
          related_entity_type?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          read_at?: string | null
          recipient_user_id?: string
          related_entity_id?: string | null
          related_entity_type?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_user_id_fkey"
            columns: ["recipient_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          color: string | null
          created_at: string
          id: string
          is_active: boolean
          is_won_stage: boolean
          label: string
          position: number
          stage_key: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_won_stage?: boolean
          label: string
          position: number
          stage_key: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_won_stage?: boolean
          label?: string
          position?: number
          stage_key?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tags: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          normalized_name: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          normalized_name?: never
          updated_at?: string
          workspace_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          normalized_name?: never
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          contact_id: string | null
          created_at: string
          created_by: string
          description: string | null
          due_at: string
          id: string
          lead_id: string | null
          priority: Database["public"]["Enums"]["task_priority"]
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_at: string
          id?: string
          lead_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_at?: string
          id?: string
          lead_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_tasks_assignee_same_ws"
            columns: ["workspace_id", "assigned_to"]
            isOneToOne: false
            referencedRelation: "workspace_members"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "fk_tasks_contact_same_ws"
            columns: ["workspace_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "fk_tasks_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "lead_financials"
            referencedColumns: ["workspace_id", "lead_id"]
          },
          {
            foreignKeyName: "fk_tasks_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      team_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          expires_at: string
          id: string
          invited_by: string
          invited_email: string
          normalized_email: string | null
          role: Database["public"]["Enums"]["workspace_role"]
          status: Database["public"]["Enums"]["invitation_status"]
          token_hash: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          invited_by: string
          invited_email: string
          normalized_email?: never
          role: Database["public"]["Enums"]["workspace_role"]
          status?: Database["public"]["Enums"]["invitation_status"]
          token_hash: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          invited_by?: string
          invited_email?: string
          normalized_email?: never
          role?: Database["public"]["Enums"]["workspace_role"]
          status?: Database["public"]["Enums"]["invitation_status"]
          token_hash?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_invitations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          created_at: string
          email_notifications_enabled: boolean
          follow_up_reminders_enabled: boolean
          language: string
          push_notifications_enabled: boolean
          updated_at: string
          user_id: string
          whatsapp_sync_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_notifications_enabled?: boolean
          follow_up_reminders_enabled?: boolean
          language?: string
          push_notifications_enabled?: boolean
          updated_at?: string
          user_id: string
          whatsapp_sync_enabled?: boolean
        }
        Update: {
          created_at?: string
          email_notifications_enabled?: boolean
          follow_up_reminders_enabled?: boolean
          language?: string
          push_notifications_enabled?: boolean
          updated_at?: string
          user_id?: string
          whatsapp_sync_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "user_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          id: string
          joined_at: string | null
          role: Database["public"]["Enums"]["workspace_role"]
          status: Database["public"]["Enums"]["membership_status"]
          updated_at: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          joined_at?: string | null
          role?: Database["public"]["Enums"]["workspace_role"]
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          joined_at?: string | null
          role?: Database["public"]["Enums"]["workspace_role"]
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          address: string | null
          created_at: string
          created_by: string
          currency: string
          email: string
          id: string
          logo_url: string | null
          name: string
          niche_id: string
          phone: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          created_by: string
          currency?: string
          email: string
          id?: string
          logo_url?: string | null
          name: string
          niche_id: string
          phone: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          email?: string
          id?: string
          logo_url?: string | null
          name?: string
          niche_id?: string
          phone?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_workspaces_niche"
            columns: ["niche_id"]
            isOneToOne: false
            referencedRelation: "business_niches"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      lead_financials: {
        Row: {
          estimated_value: number | null
          lead_id: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          estimated_value?: number | null
          lead_id?: string | null
          workspace_id?: string | null
        }
        Update: {
          estimated_value?: number | null
          lead_id?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks_with_status: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          contact_id: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          display_status: string | null
          due_at: string | null
          id: string | null
          is_overdue: boolean | null
          lead_id: string | null
          priority: Database["public"]["Enums"]["task_priority"] | null
          status: Database["public"]["Enums"]["task_status"] | null
          title: string | null
          updated_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          display_status?: never
          due_at?: string | null
          id?: string | null
          is_overdue?: never
          lead_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"] | null
          status?: Database["public"]["Enums"]["task_status"] | null
          title?: string | null
          updated_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          display_status?: never
          due_at?: string | null
          id?: string | null
          is_overdue?: never
          lead_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"] | null
          status?: Database["public"]["Enums"]["task_status"] | null
          title?: string | null
          updated_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_tasks_assignee_same_ws"
            columns: ["workspace_id", "assigned_to"]
            isOneToOne: false
            referencedRelation: "workspace_members"
            referencedColumns: ["workspace_id", "user_id"]
          },
          {
            foreignKeyName: "fk_tasks_contact_same_ws"
            columns: ["workspace_id", "contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "fk_tasks_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "lead_financials"
            referencedColumns: ["workspace_id", "lead_id"]
          },
          {
            foreignKeyName: "fk_tasks_lead_same_ws"
            columns: ["workspace_id", "lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      invite_teammate: { Args: { p_workspace:string; p_email:string; p_role: Database['public']['Enums']['workspace_role'] }; Returns:string }
      join_workspace: { Args: { p_token:string }; Returns:string }
      archive_crm_record: { Args: { p_workspace:string; p_id:string; p_kind:string }; Returns:undefined }
      create_crm_document: { Args: { p_workspace:string; p_contact:string; p_type:Database['public']['Enums']['document_type']; p_items:Json; p_discount:number; p_tax:number; p_due?:string; p_notes?:string }; Returns:string }
      can_access_contact: {
        Args: { p_contact_id: string; p_workspace_id: string }
        Returns: boolean
      }
      can_access_lead: {
        Args: { p_lead_id: string; p_workspace_id: string }
        Returns: boolean
      }
      complete_workspace_setup: {
        Args: {
          p_address: string
          p_email: string
          p_name: string
          p_niche: string
          p_phone: string
        }
        Returns: string
      }
      get_workspace_role: {
        Args: { p_workspace_id: string }
        Returns: Database["public"]["Enums"]["workspace_role"]
      }
      has_workspace_role: {
        Args: {
          p_roles: Database["public"]["Enums"]["workspace_role"][]
          p_workspace_id: string
        }
        Returns: boolean
      }
      is_valid_custom_field_templates: {
        Args: { p_fields: Json }
        Returns: boolean
      }
      is_valid_iso_date: { Args: { p_value: string }; Returns: boolean }
      is_valid_stage_templates: { Args: { p_stages: Json }; Returns: boolean }
      is_workspace_member: {
        Args: { p_workspace_id: string }
        Returns: boolean
      }
      is_workspace_owner: { Args: { p_workspace_id: string }; Returns: boolean }
      set_lead_estimated_value: {
        Args: { p_estimated_value: number; p_lead_id: string }
        Returns: undefined
      }
    }
    Enums: {
      activity_type:
        | "note"
        | "call"
        | "email"
        | "stage-change"
        | "follow-up"
        | "task-completed"
      custom_field_type:
        | "text"
        | "number"
        | "currency"
        | "date"
        | "select"
        | "boolean"
        | "textarea"
      document_status: "draft" | "sent" | "accepted" | "paid" | "void"
      document_type: "quote" | "invoice"
      invitation_status:
        | "pending"
        | "accepted"
        | "declined"
        | "revoked"
        | "expired"
      lead_priority: "low" | "medium" | "high" | "hot"
      lead_source:
        | "website"
        | "referral"
        | "social-media"
        | "walk-in"
        | "phone-call"
        | "email"
        | "other"
      lead_status: "open" | "won" | "lost" | "archived"
      membership_status: "active" | "inactive" | "suspended"
      notification_type: "lead" | "reminder" | "team" | "system"
      task_priority: "low" | "medium" | "high"
      task_status: "pending" | "completed" | "cancelled"
      workspace_role: "owner" | "closer" | "caller"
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
    Enums: {
      activity_type: [
        "note",
        "call",
        "email",
        "stage-change",
        "follow-up",
        "task-completed",
      ],
      custom_field_type: [
        "text",
        "number",
        "currency",
        "date",
        "select",
        "boolean",
        "textarea",
      ],
      document_status: ["draft", "sent", "accepted", "paid", "void"],
      document_type: ["quote", "invoice"],
      invitation_status: [
        "pending",
        "accepted",
        "declined",
        "revoked",
        "expired",
      ],
      lead_priority: ["low", "medium", "high", "hot"],
      lead_source: [
        "website",
        "referral",
        "social-media",
        "walk-in",
        "phone-call",
        "email",
        "other",
      ],
      lead_status: ["open", "won", "lost", "archived"],
      membership_status: ["active", "inactive", "suspended"],
      notification_type: ["lead", "reminder", "team", "system"],
      task_priority: ["low", "medium", "high"],
      task_status: ["pending", "completed", "cancelled"],
      workspace_role: ["owner", "closer", "caller"],
    },
  },
} as const
