import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type DocType = "medical_report" | "grocery_list" | "other";

export interface FamilyMember {
  name: string;
  age: string;
}

export interface FamilyProfile {
  id?: string;
  user_id?: string;
  consent_accepted_at: string | null;
  members: FamilyMember[];
  dietary_preferences: {
    diet_type: string;
    regional_cuisine: string;
  };
  allergies: string[];
  restrictions: string;
  wellness_goal: string;
}

export interface UploadedDocument {
  id: string;
  user_id: string;
  doc_type: DocType;
  file_name: string;
  file_path: string;
  mime_type: string;
  extracted_summary: string;
  is_approved: boolean;
  created_at: string;
}

export interface MealSlot {
  dish: string;
  ingredients_used: string[];
  nutrition_note: string;
}

export interface DayMenu {
  day_label: string;
  breakfast: MealSlot;
  lunch: MealSlot;
  dinner: MealSlot;
  snacks: MealSlot;
}

export interface MealCardsPayload {
  plan_type: "daily" | "weekly";
  days: DayMenu[];
}

export interface ChatMessage {
  id?: string;
  role: "user" | "assistant";
  content: string;
  meal_cards?: MealCardsPayload | null;
}

export interface WellnessLog {
  id?: string;
  log_date: string;
  water_glasses: number;
  activity_minutes: number;
  meals_followed: string[];
  weight_kg: number | null;
  notes: string;
}
