export type SessionLanguage =
  | "python"
  | "javascript"
  | "typescript"
  | "java"
  | "cpp";

export const SESSION_LANGUAGES: ReadonlyArray<{
  value: SessionLanguage;
  label: string;
  extension: string;
}> = [
  { value: "javascript", label: "JavaScript", extension: ".js" },
  { value: "typescript", label: "TypeScript", extension: ".ts" },
  { value: "python", label: "Python", extension: ".py" },
  { value: "java", label: "Java", extension: ".java" },
  { value: "cpp", label: "C++", extension: ".cpp" },
];

export function isSessionLanguage(value: string): value is SessionLanguage {
  return SESSION_LANGUAGES.some((lang) => lang.value === value);
}

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          avatar_url: string | null;
          plan_tier: "beta_free" | "pro";
          ai_reviews_today: number;
          ai_reviews_reset_at: string;
          created_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          avatar_url?: string | null;
          plan_tier?: "beta_free" | "pro";
          ai_reviews_today?: number;
          ai_reviews_reset_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          avatar_url?: string | null;
          plan_tier?: "beta_free" | "pro";
          ai_reviews_today?: number;
          ai_reviews_reset_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      sessions: {
        Row: {
          id: string;
          short_code: string;
          title: string;
          language: SessionLanguage;
          host_id: string;
          is_active: boolean;
          last_activity_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          short_code: string;
          title: string;
          language?: SessionLanguage;
          host_id: string;
          is_active?: boolean;
          last_activity_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          short_code?: string;
          title?: string;
          language?: SessionLanguage;
          host_id?: string;
          is_active?: boolean;
          last_activity_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sessions_host_id_fkey";
            columns: ["host_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      session_participants: {
        Row: {
          session_id: string;
          user_id: string;
          role: "host" | "editor" | "viewer";
          joined_at: string;
        };
        Insert: {
          session_id: string;
          user_id: string;
          role?: "host" | "editor" | "viewer";
          joined_at?: string;
        };
        Update: {
          session_id?: string;
          user_id?: string;
          role?: "host" | "editor" | "viewer";
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_participants_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_participants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      code_snapshots: {
        Row: {
          id: string;
          session_id: string;
          content: string;
          yjs_state: string | null;
          saved_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          content?: string;
          yjs_state?: string | null;
          saved_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          content?: string;
          yjs_state?: string | null;
          saved_by?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "code_snapshots_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "code_snapshots_saved_by_fkey";
            columns: ["saved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_messages: {
        Row: {
          id: string;
          session_id: string;
          user_id: string;
          content: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          user_id: string;
          content: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          user_id?: string;
          content?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_messages_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chat_messages_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_host_invite_codes: {
        Args: {
          p_session_ids?: string[] | null;
        };
        Returns: {
          session_id: string;
          short_code: string;
        }[];
      };
      join_session: {
        Args: {
          p_short_code: string;
        };
        Returns: {
          session_id: string;
          title: string;
          language: SessionLanguage;
        }[];
      };
      get_ai_review_quota: {
        Args: {
          p_daily_limit?: number;
        };
        Returns: {
          used_today: number;
          remaining_quota: number;
          daily_limit: number;
          plan_tier: string;
          reset_at: string;
        }[];
      };
      consume_ai_review_quota: {
        Args: {
          p_daily_limit?: number;
        };
        Returns: {
          allowed: boolean;
          used_today: number;
          remaining_quota: number;
          daily_limit: number;
          plan_tier: string;
          reset_at: string;
        }[];
      };
    };
  };
}
