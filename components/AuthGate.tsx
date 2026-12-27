import { useState, FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { Sprout, ShieldCheck } from "lucide-react";

export function AuthGate() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    if (isSignUp) {
      const { error: signUpErr } = await supabase.auth.signUp({ email, password });
      if (signUpErr) {
        setError(signUpErr.message);
      } else {
        setMessage("Account created! You can now sign in if not redirected automatically.");
      }
    } else {
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signInErr) {
        setError(signInErr.message);
      }
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#FAF7F2]">
      <div className="w-full max-w-md bg-[#FFFDF9] rounded-2xl shadow-sm border border-[#E8DFD1] p-7 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#EEF4EE] text-[#2F5D46] border border-[#D8E5D8] flex items-center justify-center">
            <Sprout className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-serif text-xl font-semibold text-[#26231F]">Mom&rsquo;s Menu</h1>
            <p className="text-[11px] tracking-[0.12em] uppercase text-[#6E655B]">
              Nourishing families, every day
            </p>
          </div>
        </div>

        <p className="font-serif text-lg text-[#26231F] leading-snug">
          A little planning. <em className="text-[#2F5D46]">A lot of nourishment.</em>
        </p>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#574F47] mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="mother@family.in"
              className="w-full rounded-lg border border-[#DCD2C3] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2F5D46]/40"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#574F47] mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-[#DCD2C3] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2F5D46]/40"
            />
          </div>

          {error && <p className="text-xs text-[#9A3412] bg-[#FDF2EE] p-2.5 rounded-lg">{error}</p>}
          {message && (
            <p className="text-xs text-[#2F5D46] bg-[#EEF4EE] p-2.5 rounded-lg">{message}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-[#2F5D46] hover:bg-[#254B38] text-white font-medium text-sm transition disabled:opacity-50"
          >
            {loading ? "Please wait..." : isSignUp ? "Create Account" : "Sign In"}
          </button>
        </form>

        <div className="text-center">
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setError(null);
              setMessage(null);
            }}
            className="text-xs font-medium text-[#2F5D46] hover:underline"
          >
            {isSignUp ? "Already have an account? Sign in" : "New to Mom's Menu? Create an account"}
          </button>
        </div>

        <div className="flex items-start gap-2.5 text-xs text-[#6E655B] bg-[#F5EFE4] p-3.5 rounded-xl">
          <ShieldCheck className="w-4 h-4 text-[#2F5D46] shrink-0 mt-0.5" />
          <span>
            Your health reports and grocery lists are stored privately under your account and used
            only for general nutrition &amp; meal planning—never for medical diagnosis.
          </span>
        </div>
      </div>
    </div>
  );
}
