import { useEffect, useState } from "react";
import { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import { AuthGate } from "./components/AuthGate";
import { StepOneProfileUpload } from "./components/StepOneProfileUpload";
import { StepTwoAssistant } from "./components/StepTwoAssistant";
import { UtensilsCrossed, LogOut, Trash2 } from "lucide-react";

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
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-stone-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-stone-900 leading-tight">Mom&apos;s Menu</h1>
              <p className="text-[11px] text-stone-500">{user.email}</p>
            </div>
          </div>

          <nav className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                step === 1 ? "bg-amber-600 text-white" : "bg-stone-100 text-stone-700"
              }`}
            >
              Step 1: Profile &amp; Upload
            </button>
            <button
              type="button"
              onClick={() => setStep(2)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                step === 2 ? "bg-amber-600 text-white" : "bg-stone-100 text-stone-700"
              }`}
            >
              Step 2: Assistant &amp; Menu
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDeleteAllData}
              disabled={deleting}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-red-700 bg-red-50 hover:bg-red-100"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deleting ? "Deleting..." : "Delete All Data"}
            </button>
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-stone-600 hover:bg-stone-100"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 py-6 flex-1">
        {step === 1 ? (
          <StepOneProfileUpload userId={user.id} onNextStep={() => setStep(2)} />
        ) : (
          <StepTwoAssistant userId={user.id} />
        )}
      </main>
    </div>
  );
}

export default App;
