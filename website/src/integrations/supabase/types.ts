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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      ai_error_log: {
        Row: {
          created_at: string
          detail: string | null
          error_code: string
          function_name: string
          id: string
          provider: string | null
          provider_status: number | null
          user_id: string
          user_message: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          error_code: string
          function_name: string
          id?: string
          provider?: string | null
          provider_status?: number | null
          user_id: string
          user_message: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          error_code?: string
          function_name?: string
          id?: string
          provider?: string | null
          provider_status?: number | null
          user_id?: string
          user_message?: string
        }
        Relationships: []
      }
      api_usage: {
        Row: {
          created_at: string
          function_name: string
          id: string
          tokens_used: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          function_name: string
          id?: string
          tokens_used?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          function_name?: string
          id?: string
          tokens_used?: number | null
          user_id?: string
        }
        Relationships: []
      }
      applications: {
        Row: {
          applied_at: string | null
          created_at: string | null
          email_sent: boolean | null
          email_sent_at: string | null
          id: string
          job_id: string
          referral_contacts: string[] | null
          referral_email: string | null
          status: Database["public"]["Enums"]["application_status"] | null
          tailored_cover_letter: string | null
          tailored_resume: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          created_at?: string | null
          email_sent?: boolean | null
          email_sent_at?: string | null
          id?: string
          job_id: string
          referral_contacts?: string[] | null
          referral_email?: string | null
          status?: Database["public"]["Enums"]["application_status"] | null
          tailored_cover_letter?: string | null
          tailored_resume?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          applied_at?: string | null
          created_at?: string | null
          email_sent?: boolean | null
          email_sent_at?: string | null
          id?: string
          job_id?: string
          referral_contacts?: string[] | null
          referral_email?: string | null
          status?: Database["public"]["Enums"]["application_status"] | null
          tailored_cover_letter?: string | null
          tailored_resume?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_settings: {
        Row: {
          api_delay_ms: number | null
          apply_within_minutes: number | null
          auto_apply_enabled: boolean | null
          background_apply_count: number | null
          background_apply_enabled: boolean | null
          created_at: string | null
          id: string
          min_match_score: number | null
          openai_tier: string | null
          platforms: string[] | null
          send_referral_emails: boolean | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          api_delay_ms?: number | null
          apply_within_minutes?: number | null
          auto_apply_enabled?: boolean | null
          background_apply_count?: number | null
          background_apply_enabled?: boolean | null
          created_at?: string | null
          id?: string
          min_match_score?: number | null
          openai_tier?: string | null
          platforms?: string[] | null
          send_referral_emails?: boolean | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          api_delay_ms?: number | null
          apply_within_minutes?: number | null
          auto_apply_enabled?: boolean | null
          background_apply_count?: number | null
          background_apply_enabled?: boolean | null
          created_at?: string | null
          id?: string
          min_match_score?: number | null
          openai_tier?: string | null
          platforms?: string[] | null
          send_referral_emails?: boolean | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      board_names: {
        Row: {
          fetched_at: string
          name: string | null
          provider: string
          token: string
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          name?: string | null
          provider: string
          token: string
        }
        Update: {
          fetched_at?: string
          name?: string | null
          provider?: string
          token?: string
        }
        Relationships: []
      }
      broken_link_reports: {
        Row: {
          created_at: string
          id: string
          job_id: string | null
          report_reason: string | null
          status: string
          updated_at: string
          url: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          job_id?: string | null
          report_reason?: string | null
          status?: string
          updated_at?: string
          url: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string | null
          report_reason?: string | null
          status?: string
          updated_at?: string
          url?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "broken_link_reports_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      email_detections: {
        Row: {
          application_id: string | null
          created_at: string | null
          detected_at: string | null
          detection_type: Database["public"]["Enums"]["email_detection_type"]
          email_body: string | null
          email_from: string
          email_subject: string
          id: string
          is_read: boolean | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          created_at?: string | null
          detected_at?: string | null
          detection_type: Database["public"]["Enums"]["email_detection_type"]
          email_body?: string | null
          email_from: string
          email_subject: string
          id?: string
          is_read?: boolean | null
          user_id: string
        }
        Update: {
          application_id?: string | null
          created_at?: string | null
          detected_at?: string | null
          detection_type?: Database["public"]["Enums"]["email_detection_type"]
          email_body?: string | null
          email_from?: string
          email_subject?: string
          id?: string
          is_read?: boolean | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_detections_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      email_integrations: {
        Row: {
          access_token: string | null
          created_at: string | null
          email: string
          id: string
          is_connected: boolean | null
          refresh_token: string | null
          token_expiry: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          created_at?: string | null
          email: string
          id?: string
          is_connected?: boolean | null
          refresh_token?: string | null
          token_expiry?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          access_token?: string | null
          created_at?: string | null
          email?: string
          id?: string
          is_connected?: boolean | null
          refresh_token?: string | null
          token_expiry?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      ett_postings: {
        Row: {
          company: string | null
          country: string | null
          first_seen_at: string
          id: string
          job_id: number
          job_page: string | null
          location: string | null
          pay: string | null
          posted_date: string | null
          relocation: string | null
          seniority: string | null
          title: string | null
          user_id: string
          visa: string | null
          workplace: string | null
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          country?: string | null
          first_seen_at?: string
          id?: string
          job_id: number
          job_page?: string | null
          location?: string | null
          pay?: string | null
          posted_date?: string | null
          relocation?: string | null
          seniority?: string | null
          title?: string | null
          user_id: string
          visa?: string | null
          workplace?: string | null
        }
        Update: {
          company?: string | null
          country?: string | null
          first_seen_at?: string
          id?: string
          job_id?: number
          job_page?: string | null
          location?: string | null
          pay?: string | null
          posted_date?: string | null
          relocation?: string | null
          seniority?: string | null
          title?: string | null
          user_id?: string
          visa?: string | null
          workplace?: string | null
        }
        Relationships: []
      }
      ingest_state: {
        Row: {
          job_name: string
          last_error: string | null
          last_run_at: string | null
          lease_until: string | null
          stats: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          job_name: string
          last_error?: string | null
          last_run_at?: string | null
          lease_until?: string | null
          stats?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          job_name?: string
          last_error?: string | null
          last_run_at?: string | null
          lease_until?: string | null
          stats?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      job_companies: {
        Row: {
          board: string
          created_at: string
          id: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          board: string
          created_at?: string
          id?: string
          token: string
          user_id: string
        }
        Update: {
          board?: string
          created_at?: string
          id?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      job_contacts: {
        Row: {
          checked_at: string
          company: string | null
          contact_identity: string | null
          contact_page_url: string | null
          contact_type: string
          created_at: string
          discovery_method: string | null
          email: string | null
          first_seen_at: string
          id: string
          job_id: string | null
          job_key: string
          last_seen_at: string
          mailbox_verified: boolean
          name: string | null
          profile_url: string | null
          removed_at: string | null
          requires_review: boolean
          source_context: string | null
          source_url: string | null
          title: string | null
          updated_at: string
          user_id: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          company?: string | null
          contact_identity?: never
          contact_page_url?: string | null
          contact_type?: string
          created_at?: string
          discovery_method?: string | null
          email?: string | null
          first_seen_at?: string
          id?: string
          job_id?: string | null
          job_key: string
          last_seen_at?: string
          mailbox_verified?: boolean
          name?: string | null
          profile_url?: string | null
          removed_at?: string | null
          requires_review?: boolean
          source_context?: string | null
          source_url?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
          verification_status?: string
        }
        Update: {
          checked_at?: string
          company?: string | null
          contact_identity?: never
          contact_page_url?: string | null
          contact_type?: string
          created_at?: string
          discovery_method?: string | null
          email?: string | null
          first_seen_at?: string
          id?: string
          job_id?: string | null
          job_key?: string
          last_seen_at?: string
          mailbox_verified?: boolean
          name?: string | null
          profile_url?: string | null
          removed_at?: string | null
          requires_review?: boolean
          source_context?: string | null
          source_url?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_contacts_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_pool: {
        Row: {
          city: string | null
          company: string
          content_hash: string | null
          country_code: string | null
          dedupe_key: string | null
          department: string | null
          description: string | null
          duplicate_of: string | null
          employer_direct: boolean
          employment_type: string | null
          external_id: string
          first_seen_at: string
          id: string
          is_canonical: boolean
          last_seen_in_feed_at: string | null
          link_checked_at: string | null
          link_http_status: number | null
          link_note: string | null
          link_status: string
          location: string | null
          posted_at: string
          posted_at_known: boolean
          provider: string
          remote_region: string | null
          requisition_id: string | null
          resolved_url: string | null
          risk_flags: string[]
          salary: string | null
          search_tsv: unknown
          seniority: string | null
          source_id: string | null
          title: string
          updated_at: string
          url: string
          workplace_type: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          company: string
          content_hash?: string | null
          country_code?: string | null
          dedupe_key?: string | null
          department?: string | null
          description?: string | null
          duplicate_of?: string | null
          employer_direct?: boolean
          employment_type?: string | null
          external_id: string
          first_seen_at?: string
          id?: string
          is_canonical?: boolean
          last_seen_in_feed_at?: string | null
          link_checked_at?: string | null
          link_http_status?: number | null
          link_note?: string | null
          link_status?: string
          location?: string | null
          posted_at?: string
          posted_at_known?: boolean
          provider: string
          remote_region?: string | null
          requisition_id?: string | null
          resolved_url?: string | null
          risk_flags?: string[]
          salary?: string | null
          search_tsv?: never
          seniority?: string | null
          source_id?: string | null
          title: string
          updated_at?: string
          url: string
          workplace_type?: string | null
        }
        Update: {
          city?: string | null
          company?: string
          content_hash?: string | null
          country_code?: string | null
          dedupe_key?: string | null
          department?: string | null
          description?: string | null
          duplicate_of?: string | null
          employer_direct?: boolean
          employment_type?: string | null
          external_id?: string
          first_seen_at?: string
          id?: string
          is_canonical?: boolean
          last_seen_in_feed_at?: string | null
          link_checked_at?: string | null
          link_http_status?: number | null
          link_note?: string | null
          link_status?: string
          location?: string | null
          posted_at?: string
          posted_at_known?: boolean
          provider?: string
          remote_region?: string | null
          requisition_id?: string | null
          resolved_url?: string | null
          risk_flags?: string[]
          salary?: string | null
          search_tsv?: never
          seniority?: string | null
          source_id?: string | null
          title?: string
          updated_at?: string
          url?: string
          workplace_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "job_pool_duplicate_of_fkey"
            columns: ["duplicate_of"]
            isOneToOne: false
            referencedRelation: "job_pool"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_pool_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "job_source_health"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_pool_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "job_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      job_postings: {
        Row: {
          board: string | null
          body: string | null
          company: string | null
          department: string | null
          exported_at: string | null
          first_seen_at: string
          id: string
          location: string | null
          posted_at: string | null
          remote: boolean | null
          title: string | null
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          board?: string | null
          body?: string | null
          company?: string | null
          department?: string | null
          exported_at?: string | null
          first_seen_at?: string
          id?: string
          location?: string | null
          posted_at?: string | null
          remote?: boolean | null
          title?: string | null
          url: string
          user_id: string
        }
        Update: {
          board?: string | null
          body?: string | null
          company?: string | null
          department?: string | null
          exported_at?: string | null
          first_seen_at?: string
          id?: string
          location?: string | null
          posted_at?: string | null
          remote?: boolean | null
          title?: string | null
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      job_sources: {
        Row: {
          board_token: string
          company_name: string
          consecutive_failures: number
          created_at: string
          enabled: boolean
          id: string
          last_error: string | null
          last_fetched_at: string | null
          last_success_at: string | null
          provider: string
        }
        ComputedFields: never
        Insert: {
          board_token: string
          company_name: string
          consecutive_failures?: number
          created_at?: string
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_fetched_at?: string | null
          last_success_at?: string | null
          provider: string
        }
        Update: {
          board_token?: string
          company_name?: string
          consecutive_failures?: number
          created_at?: string
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_fetched_at?: string | null
          last_success_at?: string | null
          provider?: string
        }
        Relationships: []
      }
      jobs: {
        Row: {
          ai_extracted: boolean | null
          applied_at: string | null
          category: string | null
          company: string
          company_logo_url: string | null
          company_website: string | null
          created_at: string | null
          description: string | null
          employer_type: string | null
          employment_type: string | null
          experience_min_years: number | null
          id: string
          language: string | null
          location: string
          match_score: number | null
          needs_you_at: string | null
          needs_you_reason: string | null
          platform: string | null
          posted_date: string | null
          report_count: number | null
          requirements: string[] | null
          requirements_summary: string | null
          salary: string | null
          salary_currency: string | null
          salary_frequency: string | null
          salary_max: number | null
          salary_min: number | null
          skills: string[] | null
          source_name: string | null
          status: Database["public"]["Enums"]["application_status"] | null
          title: string
          updated_at: string | null
          url: string | null
          url_last_checked: string | null
          url_status: string | null
          user_id: string
          workplace_type: string | null
        }
        ComputedFields: never
        Insert: {
          ai_extracted?: boolean | null
          applied_at?: string | null
          category?: string | null
          company: string
          company_logo_url?: string | null
          company_website?: string | null
          created_at?: string | null
          description?: string | null
          employer_type?: string | null
          employment_type?: string | null
          experience_min_years?: number | null
          id?: string
          language?: string | null
          location: string
          match_score?: number | null
          needs_you_at?: string | null
          needs_you_reason?: string | null
          platform?: string | null
          posted_date?: string | null
          report_count?: number | null
          requirements?: string[] | null
          requirements_summary?: string | null
          salary?: string | null
          salary_currency?: string | null
          salary_frequency?: string | null
          salary_max?: number | null
          salary_min?: number | null
          skills?: string[] | null
          source_name?: string | null
          status?: Database["public"]["Enums"]["application_status"] | null
          title: string
          updated_at?: string | null
          url?: string | null
          url_last_checked?: string | null
          url_status?: string | null
          user_id: string
          workplace_type?: string | null
        }
        Update: {
          ai_extracted?: boolean | null
          applied_at?: string | null
          category?: string | null
          company?: string
          company_logo_url?: string | null
          company_website?: string | null
          created_at?: string | null
          description?: string | null
          employer_type?: string | null
          employment_type?: string | null
          experience_min_years?: number | null
          id?: string
          language?: string | null
          location?: string
          match_score?: number | null
          needs_you_at?: string | null
          needs_you_reason?: string | null
          platform?: string | null
          posted_date?: string | null
          report_count?: number | null
          requirements?: string[] | null
          requirements_summary?: string | null
          salary?: string | null
          salary_currency?: string | null
          salary_frequency?: string | null
          salary_max?: number | null
          salary_min?: number | null
          skills?: string[] | null
          source_name?: string | null
          status?: Database["public"]["Enums"]["application_status"] | null
          title?: string
          updated_at?: string | null
          url?: string | null
          url_last_checked?: string | null
          url_status?: string | null
          user_id?: string
          workplace_type?: string | null
        }
        Relationships: []
      }
      keyword_monitors: {
        Row: {
          auto_apply: boolean | null
          created_at: string | null
          enabled: boolean | null
          id: string
          keywords: string[]
          locations: string[] | null
          min_match_score: number | null
          name: string
          roles: string[] | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_apply?: boolean | null
          created_at?: string | null
          enabled?: boolean | null
          id?: string
          keywords: string[]
          locations?: string[] | null
          min_match_score?: number | null
          name: string
          roles?: string[] | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          auto_apply?: boolean | null
          created_at?: string | null
          enabled?: boolean | null
          id?: string
          keywords?: string[]
          locations?: string[] | null
          min_match_score?: number | null
          name?: string
          roles?: string[] | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          achievements: Json | null
          address: string | null
          ats_strategy: string | null
          authorized_countries: string[] | null
          certifications: string[] | null
          certifications_excluded: string[]
          certifications_hidden: boolean
          citizenship: string | null
          city: string | null
          country: string | null
          cover_letter: string | null
          cover_letter_style: Json | null
          created_at: string | null
          criminal_record: boolean | null
          current_salary: string | null
          cv_file_name: string | null
          cv_file_path: string | null
          cv_uploaded_at: string | null
          disability: boolean | null
          driving_license: boolean | null
          education: Json | null
          email: string | null
          excluded_companies: string[] | null
          excluded_keywords: NonNullable<Json>
          expected_salary: string | null
          first_name: string | null
          gender: string | null
          github: string | null
          highest_education: string | null
          hispanic_latino: boolean | null
          how_heard: string | null
          id: string
          kimi_api_key: string | null
          kimi_enabled: boolean | null
          languages: Json | null
          last_name: string | null
          learned_preferences: Json | null
          linkedin: string | null
          middle_name: string | null
          needs_accommodation: boolean | null
          notice_period: string | null
          openai_api_key: string | null
          openai_enabled: boolean | null
          over_18: boolean | null
          phone: string | null
          phone_type: string | null
          portfolio: string | null
          preferred_ai_provider: string | null
          professional_experience: Json | null
          provider_enrichment_enabled: boolean
          race_ethnicity: string | null
          relevant_projects: Json | null
          security_clearance: boolean | null
          skills: Json | null
          state: string | null
          total_experience: string | null
          updated_at: string | null
          user_id: string
          veteran_status: boolean | null
          visa_required: boolean | null
          was_referred: boolean | null
          willing_to_relocate: boolean | null
          willing_to_travel: boolean | null
          work_authorized_countries: string[]
          worked_here_before: boolean | null
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          achievements?: Json | null
          address?: string | null
          ats_strategy?: string | null
          authorized_countries?: string[] | null
          certifications?: string[] | null
          certifications_excluded?: string[]
          certifications_hidden?: boolean
          citizenship?: string | null
          city?: string | null
          country?: string | null
          cover_letter?: string | null
          cover_letter_style?: Json | null
          created_at?: string | null
          criminal_record?: boolean | null
          current_salary?: string | null
          cv_file_name?: string | null
          cv_file_path?: string | null
          cv_uploaded_at?: string | null
          disability?: boolean | null
          driving_license?: boolean | null
          education?: Json | null
          email?: string | null
          excluded_companies?: string[] | null
          excluded_keywords?: NonNullable<Json>
          expected_salary?: string | null
          first_name?: string | null
          gender?: string | null
          github?: string | null
          highest_education?: string | null
          hispanic_latino?: boolean | null
          how_heard?: string | null
          id?: string
          kimi_api_key?: string | null
          kimi_enabled?: boolean | null
          languages?: Json | null
          last_name?: string | null
          learned_preferences?: Json | null
          linkedin?: string | null
          middle_name?: string | null
          needs_accommodation?: boolean | null
          notice_period?: string | null
          openai_api_key?: string | null
          openai_enabled?: boolean | null
          over_18?: boolean | null
          phone?: string | null
          phone_type?: string | null
          portfolio?: string | null
          preferred_ai_provider?: string | null
          professional_experience?: Json | null
          provider_enrichment_enabled?: boolean
          race_ethnicity?: string | null
          relevant_projects?: Json | null
          security_clearance?: boolean | null
          skills?: Json | null
          state?: string | null
          total_experience?: string | null
          updated_at?: string | null
          user_id: string
          veteran_status?: boolean | null
          visa_required?: boolean | null
          was_referred?: boolean | null
          willing_to_relocate?: boolean | null
          willing_to_travel?: boolean | null
          work_authorized_countries?: string[]
          worked_here_before?: boolean | null
          zip_code?: string | null
        }
        Update: {
          achievements?: Json | null
          address?: string | null
          ats_strategy?: string | null
          authorized_countries?: string[] | null
          certifications?: string[] | null
          certifications_excluded?: string[]
          certifications_hidden?: boolean
          citizenship?: string | null
          city?: string | null
          country?: string | null
          cover_letter?: string | null
          cover_letter_style?: Json | null
          created_at?: string | null
          criminal_record?: boolean | null
          current_salary?: string | null
          cv_file_name?: string | null
          cv_file_path?: string | null
          cv_uploaded_at?: string | null
          disability?: boolean | null
          driving_license?: boolean | null
          education?: Json | null
          email?: string | null
          excluded_companies?: string[] | null
          excluded_keywords?: NonNullable<Json>
          expected_salary?: string | null
          first_name?: string | null
          gender?: string | null
          github?: string | null
          highest_education?: string | null
          hispanic_latino?: boolean | null
          how_heard?: string | null
          id?: string
          kimi_api_key?: string | null
          kimi_enabled?: boolean | null
          languages?: Json | null
          last_name?: string | null
          learned_preferences?: Json | null
          linkedin?: string | null
          middle_name?: string | null
          needs_accommodation?: boolean | null
          notice_period?: string | null
          openai_api_key?: string | null
          openai_enabled?: boolean | null
          over_18?: boolean | null
          phone?: string | null
          phone_type?: string | null
          portfolio?: string | null
          preferred_ai_provider?: string | null
          professional_experience?: Json | null
          provider_enrichment_enabled?: boolean
          race_ethnicity?: string | null
          relevant_projects?: Json | null
          security_clearance?: boolean | null
          skills?: Json | null
          state?: string | null
          total_experience?: string | null
          updated_at?: string | null
          user_id?: string
          veteran_status?: boolean | null
          visa_required?: boolean | null
          was_referred?: boolean | null
          willing_to_relocate?: boolean | null
          willing_to_travel?: boolean | null
          work_authorized_countries?: string[]
          worked_here_before?: boolean | null
          zip_code?: string | null
        }
        Relationships: []
      }
      sent_emails: {
        Row: {
          application_id: string | null
          body: string
          created_at: string | null
          delivered: boolean | null
          email_type: Database["public"]["Enums"]["email_type"]
          id: string
          recipient: string
          sent_at: string | null
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          body: string
          created_at?: string | null
          delivered?: boolean | null
          email_type: Database["public"]["Enums"]["email_type"]
          id?: string
          recipient: string
          sent_at?: string | null
          subject: string
          user_id: string
        }
        Update: {
          application_id?: string | null
          body?: string
          created_at?: string | null
          delivered?: boolean | null
          email_type?: Database["public"]["Enums"]["email_type"]
          id?: string
          recipient?: string
          sent_at?: string | null
          subject?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sent_emails_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      user_api_keys: {
        Row: {
          created_at: string
          id: string
          kimi_api_key: string | null
          openai_api_key: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kimi_api_key?: string | null
          openai_api_key?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kimi_api_key?: string | null
          openai_api_key?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_integration_keys: {
        Row: {
          api_key: string
          provider: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          api_key: string
          provider: string
          updated_at?: string
          user_id: string
        }
        Update: {
          api_key?: string
          provider?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_memories: {
        Row: {
          answer: NonNullable<Json>
          ats_score: number | null
          confidence: string
          context: Json | null
          created_at: string
          id: string
          last_used_at: string
          query_hash: string
          question_keywords: string[]
          question_normalized: string
          updated_at: string
          used_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer: NonNullable<Json>
          ats_score?: number | null
          confidence?: string
          context?: Json | null
          created_at?: string
          id?: string
          last_used_at?: string
          query_hash: string
          question_keywords?: string[]
          question_normalized: string
          updated_at?: string
          used_count?: number
          user_id: string
        }
        Update: {
          answer?: NonNullable<Json>
          ats_score?: number | null
          confidence?: string
          context?: Json | null
          created_at?: string
          id?: string
          last_used_at?: string
          query_hash?: string
          question_keywords?: string[]
          question_normalized?: string
          updated_at?: string
          used_count?: number
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      job_source_health: {
        Row: {
          company_name: string | null
          consecutive_failures: number | null
          enabled: boolean | null
          id: string | null
          last_error: string | null
          last_fetched_at: string | null
          last_success_at: string | null
          live_jobs: number | null
          provider: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      job_pool_mark_canonical: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      jp_add_job_source: {
        Args: { p_company: string; p_provider: string; p_token: string }
        Returns: undefined
      }
      jp_board_source: {
        Args: { p_url: string }
        Returns: {
          provider: string
          token: string
        }[]
      }
      jp_norm_location: { Args: { v: string }; Returns: string }
      jp_norm_text: { Args: { v: string }; Returns: string }
      jp_norm_title: { Args: { v: string }; Returns: string }
      jp_phrase_query: { Args: { p_term: string }; Returns: unknown }
      jp_requisition_id: {
        Args: { p_external_id: string; p_url: string }
        Returns: string
      }
      jp_seniority: { Args: { v: string }; Returns: string }
      prune_old_ett_postings: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      prune_old_job_postings: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      search_job_pool: {
        Args: {
          p_company?: string
          p_country_code?: string
          p_employment?: string[]
          p_include_unverified?: boolean
          p_limit?: number
          p_location_terms?: string[]
          p_max_age_hours?: number
          p_offset?: number
          p_remote_regions?: string[]
          p_require_known_date?: boolean
          p_seen_after?: string
          p_seniority?: string[]
          p_skills?: string[]
          p_sort?: string
          p_terms?: string[]
          p_workplace?: string[]
        }
        Returns: {
          city: string
          company: string
          country_code: string
          department: string
          description: string
          duplicate_count: number
          employer_direct: boolean
          employment_type: string
          first_seen_at: string
          id: string
          link_checked_at: string
          link_http_status: number
          link_note: string
          link_status: string
          location: string
          new_count: number
          posted_at: string
          posted_at_known: boolean
          provider: string
          relevance: number
          remote_region: string
          requisition_id: string
          resolved_url: string
          risk_flags: string[]
          salary: string
          seniority: string
          title: string
          title_match: boolean
          total_count: number
          url: string
          workplace_type: string
        }[]
      }
    }
    Enums: {
      application_status:
        | "pending"
        | "applied"
        | "interviewing"
        | "offered"
        | "rejected"
        | "needs_you"
      email_detection_type: "interview" | "rejection" | "offer" | "follow_up"
      email_type: "application" | "referral" | "follow_up"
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
      application_status: [
        "pending",
        "applied",
        "interviewing",
        "offered",
        "rejected",
        "needs_you",
      ],
      email_detection_type: ["interview", "rejection", "offer", "follow_up"],
      email_type: ["application", "referral", "follow_up"],
    },
  },
} as const
