// Generated from the REPHOLD Supabase project. Regenerate after schema changes.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      body_weights: {
        Row: {
          created_at: string;
          date: string;
          id: string;
          user_id: string;
          weight_kg: number;
        };
        Insert: {
          created_at?: string;
          date: string;
          id?: string;
          user_id?: string;
          weight_kg: number;
        };
        Update: {
          created_at?: string;
          date?: string;
          id?: string;
          user_id?: string;
          weight_kg?: number;
        };
        Relationships: [];
      };
      custom_exercises: {
        Row: {
          bodyweight: boolean;
          created_at: string;
          equipment: string;
          id: string;
          muscle: string;
          name: string;
          timed: boolean;
          user_id: string;
        };
        Insert: {
          bodyweight?: boolean;
          created_at?: string;
          equipment: string;
          id?: string;
          muscle: string;
          name: string;
          timed?: boolean;
          user_id?: string;
        };
        Update: {
          bodyweight?: boolean;
          created_at?: string;
          equipment?: string;
          id?: string;
          muscle?: string;
          name?: string;
          timed?: boolean;
          user_id?: string;
        };
        Relationships: [];
      };
      day_status: {
        Row: {
          ate_well: boolean | null;
          complete: boolean;
          date: string;
          freeze_used: boolean;
          user_id: string;
        };
        Insert: {
          ate_well?: boolean | null;
          complete?: boolean;
          date: string;
          freeze_used?: boolean;
          user_id?: string;
        };
        Update: {
          ate_well?: boolean | null;
          complete?: boolean;
          date?: string;
          freeze_used?: boolean;
          user_id?: string;
        };
        Relationships: [];
      };
      feedback: {
        Row: {
          context: string | null;
          created_at: string;
          id: string;
          message: string;
          user_id: string;
        };
        Insert: {
          context?: string | null;
          created_at?: string;
          id?: string;
          message: string;
          user_id?: string;
        };
        Update: {
          context?: string | null;
          created_at?: string;
          id?: string;
          message?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      coach_asks: {
        Row: {
          created_at: string;
          id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      food_scans: {
        Row: {
          created_at: string;
          id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      habit_logs: {
        Row: {
          amount: number | null;
          created_at: string;
          date: string;
          habit_id: string;
          id: string;
          user_id: string;
        };
        Insert: {
          amount?: number | null;
          created_at?: string;
          date: string;
          habit_id: string;
          id?: string;
          user_id?: string;
        };
        Update: {
          amount?: number | null;
          created_at?: string;
          date?: string;
          habit_id?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "habit_logs_habit_id_user_id_fkey";
            columns: ["habit_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "habits";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      habits: {
        Row: {
          active: boolean;
          created_at: string;
          dose: string | null;
          id: string;
          kind: string;
          name: string;
          position: number;
          start_date: string;
          step: number | null;
          target: number | null;
          time_of_day: string;
          unit: string | null;
          user_id: string;
          weekdays: number[];
        };
        Insert: {
          active?: boolean;
          dose?: string | null;
          start_date?: string;
          step?: number | null;
          target?: number | null;
          unit?: string | null;
          weekdays?: number[];
          created_at?: string;
          id?: string;
          kind: string;
          name: string;
          position?: number;
          time_of_day?: string;
          user_id?: string;
        };
        Update: {
          active?: boolean;
          dose?: string | null;
          start_date?: string;
          step?: number | null;
          target?: number | null;
          unit?: string | null;
          weekdays?: number[];
          created_at?: string;
          id?: string;
          kind?: string;
          name?: string;
          position?: number;
          time_of_day?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar: string | null;
          unit: string;
          calorie_target: number | null;
          carbs_target_g: number | null;
          created_at: string;
          display_name: string | null;
          fat_target_g: number | null;
          first_day: string | null;
          goal_date: string | null;
          goal_weight_kg: number | null;
          id: string;
          onboarding_complete: boolean;
          protein_target_g: number;
          run_goal_km: number | null;
          supplements_first: boolean;
        };
        Insert: {
          avatar?: string | null;
          unit?: string;
          calorie_target?: number | null;
          carbs_target_g?: number | null;
          created_at?: string;
          display_name?: string | null;
          fat_target_g?: number | null;
          first_day?: string | null;
          goal_date?: string | null;
          goal_weight_kg?: number | null;
          id: string;
          onboarding_complete?: boolean;
          protein_target_g?: number;
          run_goal_km?: number | null;
          supplements_first?: boolean;
        };
        Update: {
          avatar?: string | null;
          unit?: string;
          calorie_target?: number | null;
          carbs_target_g?: number | null;
          created_at?: string;
          display_name?: string | null;
          fat_target_g?: number | null;
          first_day?: string | null;
          goal_date?: string | null;
          goal_weight_kg?: number | null;
          id?: string;
          onboarding_complete?: boolean;
          protein_target_g?: number;
          run_goal_km?: number | null;
          supplements_first?: boolean;
        };
        Relationships: [];
      };
      progress_photos: {
        Row: {
          created_at: string;
          date: string;
          id: string;
          path: string;
          session_id: string | null;
          thumb: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          date: string;
          id?: string;
          path: string;
          session_id?: string | null;
          thumb: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          date?: string;
          id?: string;
          path?: string;
          session_id?: string | null;
          thumb?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "progress_photos_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "workout_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      protein_logs: {
        Row: {
          calories: number | null;
          carbs_g: number | null;
          created_at: string;
          date: string;
          facts: Json | null;
          fat_g: number | null;
          grams: number;
          id: string;
          label: string | null;
          thumb: string | null;
          user_id: string;
        };
        Insert: {
          calories?: number | null;
          carbs_g?: number | null;
          created_at?: string;
          date: string;
          facts?: Json | null;
          fat_g?: number | null;
          grams: number;
          id?: string;
          label?: string | null;
          thumb?: string | null;
          user_id?: string;
        };
        Update: {
          calories?: number | null;
          carbs_g?: number | null;
          created_at?: string;
          date?: string;
          facts?: Json | null;
          fat_g?: number | null;
          grams?: number;
          id?: string;
          label?: string | null;
          thumb?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      run_plans: {
        Row: {
          created_at: string;
          distance_km: number;
          id: string;
          kind: string;
          user_id: string;
          weekdays: number[];
        };
        Insert: {
          created_at?: string;
          distance_km: number;
          id?: string;
          kind: string;
          user_id?: string;
          weekdays?: number[];
        };
        Update: {
          created_at?: string;
          distance_km?: number;
          id?: string;
          kind?: string;
          user_id?: string;
          weekdays?: number[];
        };
        Relationships: [];
      };
      runs: {
        Row: {
          climb_m: number | null;
          completed_at: string;
          created_at: string;
          date: string;
          distance_m: number;
          duration_s: number;
          effort: number | null;
          goal_km: number | null;
          goal_seconds: number | null;
          id: string;
          name: string;
          note: string | null;
          paused_s: number;
          plan_id: string | null;
          route: Json | null;
          source: string;
          splits: Json;
          started_at: string;
          treadmill: boolean;
          user_id: string;
        };
        Insert: {
          climb_m?: number | null;
          completed_at: string;
          created_at?: string;
          date: string;
          distance_m: number;
          duration_s: number;
          effort?: number | null;
          goal_km?: number | null;
          goal_seconds?: number | null;
          id?: string;
          name: string;
          note?: string | null;
          paused_s?: number;
          plan_id?: string | null;
          route?: Json | null;
          source?: string;
          splits?: Json;
          started_at: string;
          treadmill?: boolean;
          user_id?: string;
        };
        Update: {
          climb_m?: number | null;
          completed_at?: string;
          created_at?: string;
          date?: string;
          distance_m?: number;
          duration_s?: number;
          effort?: number | null;
          goal_km?: number | null;
          goal_seconds?: number | null;
          id?: string;
          name?: string;
          note?: string | null;
          paused_s?: number;
          plan_id?: string | null;
          route?: Json | null;
          source?: string;
          splits?: Json;
          started_at?: string;
          treadmill?: boolean;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "runs_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "run_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      saved_meals: {
        Row: {
          calories: number | null;
          carbs_g: number | null;
          created_at: string;
          facts: Json | null;
          fat_g: number | null;
          grams: number;
          id: string;
          name: string;
          thumb: string | null;
          user_id: string;
        };
        Insert: {
          calories?: number | null;
          carbs_g?: number | null;
          created_at?: string;
          facts?: Json | null;
          fat_g?: number | null;
          grams: number;
          id?: string;
          name: string;
          thumb?: string | null;
          user_id?: string;
        };
        Update: {
          calories?: number | null;
          carbs_g?: number | null;
          created_at?: string;
          facts?: Json | null;
          fat_g?: number | null;
          grams?: number;
          id?: string;
          name?: string;
          thumb?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      set_logs: {
        Row: {
          band: number | null;
          created_at: string;
          exercise_name: string;
          id: string;
          reps: number;
          session_id: string;
          set_number: number;
          user_id: string;
          weight_kg: number;
        };
        Insert: {
          band?: number | null;
          created_at?: string;
          exercise_name: string;
          id?: string;
          reps: number;
          session_id: string;
          set_number: number;
          user_id?: string;
          weight_kg?: number;
        };
        Update: {
          band?: number | null;
          created_at?: string;
          exercise_name?: string;
          id?: string;
          reps?: number;
          session_id?: string;
          set_number?: number;
          user_id?: string;
          weight_kg?: number;
        };
        Relationships: [
          {
            foreignKeyName: "set_logs_session_id_user_id_fkey";
            columns: ["session_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "workout_sessions";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      waitlist: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          source: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          id?: string;
          source?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          source?: string;
        };
        Relationships: [];
      };
      workout_exercises: {
        Row: {
          bodyweight: boolean;
          rest_seconds: number;
          id: string;
          name: string;
          position: number;
          target_reps: number;
          target_sets: number;
          user_id: string;
          workout_id: string;
        };
        Insert: {
          bodyweight?: boolean;
          rest_seconds?: number;
          id?: string;
          name: string;
          position?: number;
          target_reps?: number;
          target_sets?: number;
          user_id?: string;
          workout_id: string;
        };
        Update: {
          bodyweight?: boolean;
          rest_seconds?: number;
          id?: string;
          name?: string;
          position?: number;
          target_reps?: number;
          target_sets?: number;
          user_id?: string;
          workout_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workout_exercises_workout_id_user_id_fkey";
            columns: ["workout_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "workouts";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      workout_moves: {
        Row: {
          created_at: string;
          from_date: string;
          id: string;
          to_date: string | null;
          user_id: string;
          workout_id: string;
        };
        Insert: {
          created_at?: string;
          from_date: string;
          id?: string;
          to_date?: string | null;
          user_id?: string;
          workout_id: string;
        };
        Update: {
          created_at?: string;
          from_date?: string;
          id?: string;
          to_date?: string | null;
          user_id?: string;
          workout_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workout_moves_workout_id_user_id_fkey";
            columns: ["workout_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "workouts";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      workout_sessions: {
        Row: {
          plan: Json | null;
          completed_at: string | null;
          date: string;
          id: string;
          started_at: string;
          user_id: string;
          workout_id: string | null;
          workout_name: string;
        };
        Insert: {
          plan?: Json | null;
          completed_at?: string | null;
          date: string;
          id?: string;
          started_at?: string;
          user_id?: string;
          workout_id?: string | null;
          workout_name: string;
        };
        Update: {
          plan?: Json | null;
          completed_at?: string | null;
          date?: string;
          id?: string;
          started_at?: string;
          user_id?: string;
          workout_id?: string | null;
          workout_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workout_sessions_workout_id_user_id_fkey";
            columns: ["workout_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "workouts";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      workouts: {
        Row: {
          position: number;
          created_at: string;
          id: string;
          name: string;
          user_id: string;
          weekdays: number[];
        };
        Insert: {
          position?: number;
          created_at?: string;
          id?: string;
          name: string;
          user_id?: string;
          weekdays?: number[];
        };
        Update: {
          position?: number;
          created_at?: string;
          id?: string;
          name?: string;
          user_id?: string;
          weekdays?: number[];
        };
        Relationships: [];
      };
    };
    Views: {
      exercise_records: {
        Row: {
          best_est_1rm_kg: number | null;
          exercise_name: string | null;
          last_logged_at: string | null;
          max_reps: number | null;
          max_weight_kg: number | null;
          total_sets: number | null;
          user_id: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      create_group: { Args: { p_name: string }; Returns: string };
      group_invite: { Args: { p_group: string }; Returns: string };
      group_table: {
        Args: { p_group: string; p_today: string };
        Returns: {
          avatar: string | null;
          days_counted: number;
          days_due: number;
          me: boolean;
          name: string | null;
          streak: number;
          user_id: string;
          workouts: number;
        }[];
      };
      join_group: { Args: { p_code: string }; Returns: string | null };
      leave_group: { Args: { p_group: string }; Returns: undefined };
      my_groups: { Args: never; Returns: { id: string; members: number; name: string }[] };
      join_partner: { Args: { p_code: string }; Returns: boolean };
      leave_partner: { Args: never; Returns: undefined };
      partner_invite: { Args: never; Returns: string };
      partner_view: {
        Args: { p_today: string };
        Returns: {
          avatar: string | null;
          calorie_target: number | null;
          calories: number;
          fat: number;
          fat_target: number | null;
          lifted_kg: number;
          me: boolean;
          name: string | null;
          planned_today: string | null;
          protein: number;
          protein_target: number;
          session_today: string | null;
          streak: number;
          trained_today: boolean;
          user_id: string;
          week: string[];
          weights: Json;
        }[];
      };
      delete_my_account: {
        Args: never;
        Returns: undefined;
      };
      exercise_bests_before: {
        Args: { p_session: string };
        Returns: {
          best_est_1rm_kg: number;
          exercise_name: string;
          max_reps: number;
          max_weight_kg: number;
        }[];
      };
      coach_open: { Args: never; Returns: boolean };
      food_scans_open: { Args: never; Returns: boolean };
      food_by_day: {
        Args: { p_from: string; p_to: string };
        Returns: {
          calories: number;
          carbs_g: number;
          date: string;
          entries: number;
          fat_g: number;
          protein_g: number;
          with_calories: number;
        }[];
      };
      get_streak: { Args: { p_today: string }; Returns: number };
      recompute_day: { Args: { p_date: string }; Returns: boolean };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicTables = Database["public"]["Tables"];

export type Row<T extends keyof PublicTables> = PublicTables[T]["Row"];
export type Insert<T extends keyof PublicTables> = PublicTables[T]["Insert"];
export type Update<T extends keyof PublicTables> = PublicTables[T]["Update"];
