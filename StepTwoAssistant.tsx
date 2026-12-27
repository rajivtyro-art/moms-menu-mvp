import { useEffect, useState, FormEvent } from "react";
import { supabase, ChatMessage, MealCardsPayload, WellnessLog } from "../lib/supabase";
import { Send, RefreshCw, Droplets, Activity, Scale, AlertCircle, Sparkles } from "lucide-react";

interface Props {
  userId: string;
}

const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "snacks"] as const;

export function StepTwoAssistant({ userId }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [planType, setPlanType] = useState<"daily" | "weekly">("daily");
  const [mealCards, setMealCards] = useState<MealCardsPayload | null>(null);
  const [loadingChat, setLoadingChat] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const [wellness, setWellness] = useState<WellnessLog>({
    log_date: today,
    water_glasses: 0,
    activity_minutes: 0,
    meals_followed: [],
    weight_kg: null,
    notes: "",
  });
  const [savingWellness, setSavingWellness] = useState(false);

  useEffect(() => {
    loadStepTwoData();
  }, [userId]);

  async function loadStepTwoData() {
    const [chatRes, planRes, wellRes] = await Promise.all([
      supabase.from("chat_messages").select("*").order("created_at", { ascending: true }).limit(30),
      supabase
        .from("meal_plans")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from("wellness_logs").select("*").eq("log_date", today).maybeSingle(),
    ]);

    if (chatRes.data) setMessages(chatRes.data as ChatMessage[]);
    if (planRes.data?.meals) setMealCards(planRes.data.meals as MealCardsPayload);
    if (wellRes.data) setWellness(wellRes.data as WellnessLog);
  }

  async function sendPrompt(promptText: string, requestedPlanType: "daily" | "weekly" = planType) {
    if (!promptText.trim() || loadingChat) return;
    setLoadingChat(true);
    setMessages((prev) => [...prev, { role: "user", content: promptText }]);

    const { data, error } = await supabase.functions.invoke("meal-assistant", {
      body: { message: promptText, planType: requestedPlanType },
    });

    setLoadingChat(false);
    if (error) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Sorry, I couldn't reach the assistant: ${error.message}` },
      ]);
      return;
    }

    setMessages((prev) => [
      ...prev,
      { role: "assistant", content: data?.reply ?? "", meal_cards: data?.meal_cards ?? null },
    ]);
    if (data?.meal_cards) {
      setMealCards(data.meal_cards as MealCardsPayload);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    const text = input;
    setInput("");
    sendPrompt(text);
  }

  async function saveWellnessLog(updated: WellnessLog) {
    setSavingWellness(true);
    setWellness(updated);
    await supabase.from("wellness_logs").upsert(
      {
        user_id: userId,
        log_date: updated.log_date,
        water_glasses: updated.water_glasses,
        activity_minutes: updated.activity_minutes,
        meals_followed: updated.meals_followed,
        weight_kg: updated.weight_kg,
        notes: updated.notes,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,log_date" }
    );
    setSavingWellness(false);
  }

  function toggleMealFollowed(slot: string) {
    const exists = wellness.meals_followed.includes(slot);
    const next = exists
      ? wellness.meals_followed.filter((s) => s !== slot)
      : [...wellness.meals_followed, slot];
    saveWellnessLog({ ...wellness, meals_followed: next });
  }

  return (
    <div className="space-y-6">
      <section className="space-y-1.5">
        <div className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] uppercase text-[#2F5D46]">
          <span className="w-5 h-px bg-[#2F5D46]" /> YOUR DAILY NOURISHMENT
        </div>
        <h1 className="font-serif text-3xl font-medium text-[#26231F]">
          Thoughtful meals, <em className="text-[#2F5D46]">made for today.</em>
        </h1>
      </section>

      {/* Non-Medical-Advice Disclaimer */}
      <div className="flex items-center gap-2.5 text-xs text-[#574F47] bg-[#F3EDE2] border border-[#E5DAC8] px-4 py-2.5 rounded-xl">
        <AlertCircle className="w-4 h-4 text-[#C26D3D] shrink-0" />
        <span>
          Mom&rsquo;s Menu provides general nutrition and wellness guidance only. It does not
          diagnose medical conditions or replace professional medical advice.
        </span>
      </div>

      {/* Compact Today's Wellness Bar */}
      <section className="bg-[#FFFDF9] rounded-2xl border border-[#E8DFD1] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-sm font-semibold text-[#26231F]">
            Today&rsquo;s Wellness ({today})
          </h2>
          {savingWellness && <span className="text-xs text-[#6E655B]">Saving...</span>}
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="flex items-center justify-between bg-[#EFF6F8] rounded-xl px-3 py-2 border border-[#D9E8EE]">
            <div className="flex items-center gap-2 text-sm text-[#1E4E5F]">
              <Droplets className="w-4 h-4 text-[#2B7A94]" />
              <span>{wellness.water_glasses} glasses</span>
            </div>
            <button
              type="button"
              onClick={() =>
                saveWellnessLog({ ...wellness, water_glasses: wellness.water_glasses + 1 })
              }
              className="px-2 py-0.5 rounded bg-[#2B7A94] text-white text-xs font-medium"
            >
              +1
            </button>
          </div>

          <div className="flex items-center gap-2 bg-[#EEF4EE] rounded-xl px-3 py-2 border border-[#D8E5D8]">
            <Activity className="w-4 h-4 text-[#2F5D46] shrink-0" />
            <input
              type="number"
              min={0}
              value={wellness.activity_minutes}
              onChange={(e) =>
                setWellness({ ...wellness, activity_minutes: Number(e.target.value) || 0 })
              }
              onBlur={() => saveWellnessLog(wellness)}
              className="w-16 bg-white rounded border border-[#D8E5D8] px-2 py-0.5 text-sm"
            />
            <span className="text-xs text-[#2F5D46]">mins active</span>
          </div>

          <div className="flex items-center gap-2 bg-[#FAF7F2] rounded-xl px-3 py-2 border border-[#E8DFD1]">
            <Scale className="w-4 h-4 text-[#6E655B] shrink-0" />
            <input
              type="number"
              step="0.1"
              placeholder="Weight (kg)"
              value={wellness.weight_kg ?? ""}
              onChange={(e) =>
                setWellness({
                  ...wellness,
                  weight_kg: e.target.value ? Number(e.target.value) : null,
                })
              }
              onBlur={() => saveWellnessLog(wellness)}
              className="w-full bg-white rounded border border-[#DCD2C3] px-2 py-0.5 text-sm"
            />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {MEAL_SLOTS.map((slot) => (
              <label key={slot} className="inline-flex items-center gap-1 text-xs capitalize">
                <input
                  type="checkbox"
                  checked={wellness.meals_followed.includes(slot)}
                  onChange={() => toggleMealFollowed(slot)}
                  className="rounded text-[#2F5D46]"
                />
                {slot}
              </label>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* A. AI Health Assistant Chat */}
        <section className="lg:col-span-5 bg-[#FFFDF9] rounded-2xl border border-[#E8DFD1] flex flex-col h-[560px]">
          <div className="p-4 border-b border-[#EDE5D8] flex items-center justify-between">
            <h2 className="font-serif font-semibold text-[#26231F]">Nutrition Assistant</h2>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() =>
                  sendPrompt(
                    "Generate a personalized daily Indian meal plan using my groceries and profile.",
                    "daily"
                  )
                }
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-[#EEF4EE] text-[#2F5D46] hover:bg-[#E1ECE1] font-medium"
              >
                <Sparkles className="w-3 h-3" /> Daily Menu
              </button>
              <button
                type="button"
                onClick={() =>
                  sendPrompt(
                    "Generate a personalized 7-day weekly Indian meal plan using my groceries and profile.",
                    "weekly"
                  )
                }
                className="text-xs px-2.5 py-1 rounded-lg bg-[#F3EDE2] text-[#574F47] hover:bg-[#E8DFD1] font-medium"
              >
                Weekly
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <p className="text-sm text-[#6E655B] text-center mt-12">
                Ask about healthy Indian meals, nutritional benefits, or click{" "}
                <strong>Daily Menu</strong> above to start.
              </p>
            )}
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-[#2F5D46] text-white ml-8"
                    : "bg-[#F3EDE2] text-[#26231F] mr-6"
                }`}
              >
                {m.content}
              </div>
            ))}
            {loadingChat && (
              <div className="bg-[#F3EDE2] text-[#6E655B] rounded-xl px-3.5 py-2.5 text-sm mr-6">
                Thinking...
              </div>
            )}
          </div>

          <form onSubmit={handleFormSubmit} className="p-3 border-t border-[#EDE5D8] flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about meals, groceries, or wellness..."
              className="flex-1 rounded-lg border border-[#DCD2C3] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2F5D46]/40"
            />
            <button
              type="submit"
              disabled={loadingChat}
              className="px-3.5 py-2 rounded-lg bg-[#2F5D46] hover:bg-[#254B38] text-white disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* B. Personalized Indian Meal Menu Cards */}
        <section className="lg:col-span-7 bg-[#FFFDF9] rounded-2xl border border-[#E8DFD1] p-5 space-y-4 overflow-y-auto max-h-[560px]">
          <div className="flex items-center justify-between">
            <h2 className="font-serif font-semibold text-[#26231F]">
              Personalized Indian Meal Menu
            </h2>
            <div className="inline-flex rounded-lg border border-[#E5DAC8] p-0.5 text-xs bg-[#FAF7F2]">
              {(["daily", "weekly"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setPlanType(t)}
                  className={`px-3 py-1 rounded-md capitalize ${
                    planType === t ? "bg-[#2F5D46] text-white" : "text-[#6E655B]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {!mealCards || mealCards.days.length === 0 ? (
            <div className="text-center py-16 text-sm text-[#6E655B]">
              No menu generated yet. Click <strong>Daily Menu</strong> or <strong>Weekly</strong> in
              the assistant to create your personalized Indian meal cards.
            </div>
          ) : (
            <div className="space-y-5">
              {mealCards.days.map((day, dIdx) => (
                <div key={dIdx} className="space-y-3">
                  <h3 className="font-serif text-sm font-semibold text-[#2F5D46] border-b border-[#E8DFD1] pb-1">
                    {day.day_label}
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {MEAL_SLOTS.map((slot) => {
                      const item = day[slot];
                      return (
                        <div
                          key={slot}
                          className="rounded-xl border border-[#E8DFD1] p-3.5 space-y-2 bg-[#FAF7F2]/80"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C26D3D]">
                              {slot}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                sendPrompt(
                                  `Please suggest an Indian alternative for ${day.day_label} ${slot} instead of "${item.dish}", using my available groceries and preferences.`
                                )
                              }
                              className="inline-flex items-center gap-1 text-[11px] text-[#6E655B] hover:text-[#2F5D46]"
                            >
                              <RefreshCw className="w-3 h-3" /> Alternative
                            </button>
                          </div>
                          <p className="font-serif font-medium text-sm text-[#26231F]">
                            {item.dish}
                          </p>
                          <p className="text-xs text-[#574F47]">{item.nutrition_note}</p>
                          <div className="flex flex-wrap gap-1">
                            {item.ingredients_used.map((ing, i) => (
                              <span
                                key={i}
                                className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#E5DAC8] text-[#574F47]"
                              >
                                {ing}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
