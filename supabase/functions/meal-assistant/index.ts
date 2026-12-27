import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_INSTRUCTION = `You are Mom's Menu, a warm, practical AI family nutrition and meal-planning assistant for Indian mothers.

RULES:
1. Prioritize healthy, home-cooked Indian cuisine (regional dishes, dal, roti, sabzi, idli/dosa, khichdi, poha, millets, curd, seasonal fruits) tailored to the family's preferences, allergies, restrictions, and available groceries.
2. Use ONLY the user's approved documents, family profile, and recent wellness logs provided in context.
3. SAFETY GUARDRAIL: Provide general nutrition and wellness guidance ONLY. NEVER diagnose medical conditions, interpret reports as clinical diagnoses, or recommend changing/stopping prescribed medications or treatments. Always advise consulting a qualified doctor for medical decisions.
4. Always return valid JSON matching the requested schema. Include "meal_cards" whenever the user asks for meal plans, daily/weekly menus, or alternative dishes; otherwise "meal_cards" may be null.`;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    reply: { type: "STRING" },
    meal_cards: {
      type: "OBJECT",
      nullable: true,
      properties: {
        plan_type: { type: "STRING", enum: ["daily", "weekly"] },
        days: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              day_label: { type: "STRING" },
              breakfast: {
                type: "OBJECT",
                properties: {
                  dish: { type: "STRING" },
                  ingredients_used: { type: "ARRAY", items: { type: "STRING" } },
                  nutrition_note: { type: "STRING" },
                },
                required: ["dish", "ingredients_used", "nutrition_note"],
              },
              lunch: {
                type: "OBJECT",
                properties: {
                  dish: { type: "STRING" },
                  ingredients_used: { type: "ARRAY", items: { type: "STRING" } },
                  nutrition_note: { type: "STRING" },
                },
                required: ["dish", "ingredients_used", "nutrition_note"],
              },
              dinner: {
                type: "OBJECT",
                properties: {
                  dish: { type: "STRING" },
                  ingredients_used: { type: "ARRAY", items: { type: "STRING" } },
                  nutrition_note: { type: "STRING" },
                },
                required: ["dish", "ingredients_used", "nutrition_note"],
              },
              snacks: {
                type: "OBJECT",
                properties: {
                  dish: { type: "STRING" },
                  ingredients_used: { type: "ARRAY", items: { type: "STRING" } },
                  nutrition_note: { type: "STRING" },
                },
                required: ["dish", "ingredients_used", "nutrition_note"],
              },
            },
            required: ["day_label", "breakfast", "lunch", "dinner", "snacks"],
          },
        },
      },
      required: ["plan_type", "days"],
    },
  },
  required: ["reply"],
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { message, planType = "daily" } = await req.json();
    if (!message || typeof message !== "string") {
      return new Response(JSON.stringify({ error: "Message is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch user-specific context in parallel (RLS enforces user_id = auth.uid())
    const [profileRes, docsRes, wellnessRes, historyRes] = await Promise.all([
      supabase.from("family_profiles").select("*").maybeSingle(),
      supabase
        .from("uploaded_documents")
        .select("doc_type, file_name, extracted_summary")
        .eq("is_approved", true)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("wellness_logs")
        .select("log_date, water_glasses, activity_minutes, meals_followed, weight_kg, notes")
        .order("log_date", { ascending: false })
        .limit(7),
      supabase
        .from("chat_messages")
        .select("role, content")
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

    const contextBlock = JSON.stringify({
      requested_plan_type: planType,
      family_profile: profileRes.data ?? null,
      approved_documents: docsRes.data ?? [],
      recent_wellness_logs: wellnessRes.data ?? [],
      recent_chat_history: (historyRes.data ?? []).reverse(),
    });

    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    if (!geminiKey) {
      return new Response(JSON.stringify({ error: "GEMINI_API_KEY is not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `USER_CONTEXT:\n${contextBlock}\n\nUSER_MESSAGE:\n${message}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return new Response(JSON.stringify({ error: "Gemini assistant failed", details: errText }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const geminiJson = await geminiRes.json();
    const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const parsed = JSON.parse(rawText);

    // Persist conversation & latest meal plan
    await supabase.from("chat_messages").insert([
      { user_id: user.id, role: "user", content: message },
      {
        user_id: user.id,
        role: "assistant",
        content: parsed.reply ?? "",
        meal_cards: parsed.meal_cards ?? null,
      },
    ]);

    if (parsed.meal_cards) {
      await supabase.from("meal_plans").insert({
        user_id: user.id,
        plan_type: parsed.meal_cards.plan_type ?? planType,
        meals: parsed.meal_cards,
      });
    }

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
