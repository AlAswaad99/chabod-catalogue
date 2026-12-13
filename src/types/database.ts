export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      allowed_users: {
        Row: {
          created_at: string;
          display_name: string | null;
          id: string;
          phone_number: string;
          role: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          display_name?: string | null;
          id?: string;
          phone_number: string;
          role: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          id?: string;
          phone_number?: string;
          role?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      app_settings: {
        Row: {
          key: string;
          updated_at: string;
          value: Json;
        };
        Insert: {
          key: string;
          updated_at?: string;
          value: Json;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: Json;
        };
        Relationships: [];
      };
      metadata_field_definitions: {
        Row: {
          collection: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          is_default: boolean;
          name: string;
          options: NonNullable<Json>;
          sort_order: number | null;
          type: string;
          updated_at: string;
        };
        Insert: {
          collection?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          name: string;
          options?: NonNullable<Json>;
          sort_order?: number | null;
          type: string;
          updated_at?: string;
        };
        Update: {
          collection?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          name?: string;
          options?: NonNullable<Json>;
          sort_order?: number | null;
          type?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      song_attachments: {
        Row: {
          created_at: string;
          filename: string;
          id: string;
          mime_type: string | null;
          part: string;
          song_id: string;
          storage_path: string;
          uploaded_by: string | null;
        };
        Insert: {
          created_at?: string;
          filename: string;
          id?: string;
          mime_type?: string | null;
          part?: string;
          song_id: string;
          storage_path: string;
          uploaded_by?: string | null;
        };
        Update: {
          created_at?: string;
          filename?: string;
          id?: string;
          mime_type?: string | null;
          part?: string;
          song_id?: string;
          storage_path?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "song_attachments_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
      set_lists: {
        Row: {
          kind: string;
          linked_song_ids: string[];
          song_extras: Json;
          announced_at: string | null;
          created_at: string;
          created_by: string | null;
          deck_id: string | null;
          id: string;
          service_date: string | null;
          shared: boolean;
          song_ids: string[];
          title: string;
          updated_at: string;
        };
        Insert: {
          kind?: string;
          linked_song_ids?: string[];
          song_extras?: Json;
          announced_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          deck_id?: string | null;
          id?: string;
          service_date?: string | null;
          shared?: boolean;
          song_ids?: string[];
          title?: string;
          updated_at?: string;
        };
        Update: {
          kind?: string;
          linked_song_ids?: string[];
          song_extras?: Json;
          announced_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          deck_id?: string | null;
          id?: string;
          service_date?: string | null;
          shared?: boolean;
          song_ids?: string[];
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      slide_decks: {
        Row: {
          created_at: string;
          created_by: string | null;
          doc: Json;
          id: string;
          service_date: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          doc: Json;
          id?: string;
          service_date?: string | null;
          title?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          doc?: Json;
          id?: string;
          service_date?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      songs: {
        Row: {
          collection: string;
          created_at: string;
          created_by: string | null;
          id: string;
          lyrics: NonNullable<Json>;
          metadata: NonNullable<Json>;
          number: number;
          search_vector: unknown;
          title: string;
          updated_at: string;
        };
        Insert: {
          collection?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          lyrics?: NonNullable<Json>;
          metadata?: NonNullable<Json>;
          number?: number;
          search_vector?: unknown;
          title: string;
          updated_at?: string;
        };
        Update: {
          collection?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          lyrics?: NonNullable<Json>;
          metadata?: NonNullable<Json>;
          number?: number;
          search_vector?: unknown;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      telegram_links: {
        Row: {
          announcements: boolean;
          linked_at: string;
          phone_number: string;
          telegram_chat_id: number;
          telegram_username: string | null;
        };
        Insert: {
          announcements?: boolean;
          linked_at?: string;
          phone_number: string;
          telegram_chat_id: number;
          telegram_username?: string | null;
        };
        Update: {
          announcements?: boolean;
          linked_at?: string;
          phone_number?: string;
          telegram_chat_id?: number;
          telegram_username?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "telegram_links_phone_number_fkey";
            columns: ["phone_number"];
            isOneToOne: true;
            referencedRelation: "allowed_users";
            referencedColumns: ["phone_number"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      before_user_created_hook: { Args: { event: Json }; Returns: Json };
      jwt_phone: { Args: Record<PropertyKey, never>; Returns: string };
      jwt_role: { Args: Record<PropertyKey, never>; Returns: string };
      normalize_phone: { Args: { p: string }; Returns: string };
      set_song_number: {
        Args: { p_song_id: string; p_new_number: number };
        Returns: Json;
      };
      shift_song_numbers: {
        Args: { p_from: number; p_to: number; p_delta: number };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
