import { useEffect, useState } from "react";
import { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import { AuthGate } from "./components/AuthGate";
import { StepOneProfileUpload } from "./components/StepOneProfileUpload";
import { StepTwoAssistant } from "./components/StepTwoAssistant";
import { Sprout, LogOut, Trash2, ChevronRight, ShieldCheck } from "lucide-react";

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => subscription.unsubscribe();
  }, []);

  if (!session) {
    return <AuthGate />;
  }

  const user = session.user;

  async function handleDeleteAllData() {
    const confirmed = window.confirm(
      "This will permanently delete all your uploaded medical reports, grocery lists, family profile, meal plans, and wellness logs. Continue?"
    );
    if (!confirmed) return;

    setDeleting(true);
    const { data: files } = await supabase.storage.from("health-docs").list(user.id);
    if (files && files.length > 0) {
      const paths = files.map((f) => `${user.id}/${f.name}`);
      await supabase.storage.from("health-docs").remove(paths);
    }
    await supabase.rpc("delete_all_user_data");
    setDeleting(false);
    setStep(1);
    window.location.reload();
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#26231F]">
      <header className="bg-[#FFFDF9]/95 backdrop-blur border-b border-[#E8DFD1] sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setStep(1)}
            className="flex items-center gap-3 text-left"
          >
            <span className="w-10 h-10 rounded-full bg-[#E6EFE7] text-[#2D5A3F] flex items-center justify-center">
              <Sprout className="w-5 h-5" />
            </span>
            <span>
              <span className="block font-serif text-lg font-semibold leading-tight text-[#26231F]">
                Mom&rsquo;s Menu
              </span>
              <small className="block text-[10px] tracking-[0.14em] uppercase text-[#6E655B] font-medium">
                Nourishing families, every day
              </small>
            </span>
          </button>

          <nav aria-label="Planning steps" className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl transition text-left ${
                step === 1
                  ? "bg-[#E3EDE4] text-[#26231F]"
                  : "bg-transparent text-[#6E655B] hover:bg-[#F3EDE2]"
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center ${
                  step === 1
                    ? "bg-[#2D5A3F] text-white"
                    : "border border-[#DCD2C3] bg-white text-[#6E655B]"
                }`}
              >
                1
              </span>
              <span className="leading-tight">
                <span className="block text-xs font-semibold">Your family</span>
                <small className="block text-[11px] text-[#5C6B5E]">Profile &amp; documents</small>
              </span>
            </button>

            <ChevronRight className="w-4 h-4 text-[#B5AAA0]" />

            <button
              type="button"
              onClick={() => setStep(2)}
              className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl transition text-left ${
                step === 2
                  ? "bg-[#E3EDE4] text-[#26231F]"
                  : "bg-transparent text-[#6E655B] hover:bg-[#F3EDE2]"
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center ${
                  step === 2
                    ? "bg-[#2D5A3F] text-white"
                    : "border border-[#DCD2C3] bg-white text-[#6E655B]"
                }`}
              >
                2
              </span>
              <span className="leading-tight">
                <span className="block text-xs font-semibold">Your daily nourishment</span>
                <small className="block text-[11px] text-[#6E655B]">Menu &amp; wellness</small>
              </span>
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDeleteAllData}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#9A3412] hover:bg-[#FDF2EE] transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deleting ? "Deleting..." : "Delete all data"}</span>
            </button>
            <span className="h-4 w-px bg-[#E8DFD1]" />
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#574F47] hover:bg-[#F3EDE2] transition"
              title={user.email ?? "Sign out"}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 py-8 flex-1">
        {step === 1 ? (
          <StepOneProfileUpload userId={user.id} onNextStep={() => setStep(2)} />
        ) : (
          <StepTwoAssistant userId={user.id} />
        )}
      </main>

      <footer className="border-t border-[#E8DFD1] bg-[#FFFDF9]/70 mt-10">
        <div className="max-w-6xl mx-auto px-4 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6E655B]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#2F5D46]">
            <Sprout className="w-4 h-4" /> Nourishment begins at home.
          </span>
          <p>Made for the people you love.</p>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#2F5D46]" /> Privacy &amp; wellness
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
