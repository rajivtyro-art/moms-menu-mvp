import { useEffect, useState } from "react";
import { supabase, DocType, FamilyMember, FamilyProfile, UploadedDocument } from "../lib/supabase";
import { Upload, CheckCircle2, Trash2, Plus, ArrowRight, FileText, Loader2 } from "lucide-react";

interface Props {
  userId: string;
  onNextStep: () => void;
}

const DEFAULT_PROFILE: FamilyProfile = {
  consent_accepted_at: null,
  members: [{ name: "Self", age: "35" }],
  dietary_preferences: { diet_type: "Vegetarian", regional_cuisine: "Pan-Indian" },
  allergies: [],
  restrictions: "",
  wellness_goal: "",
};

export function StepOneProfileUpload({ userId, onNextStep }: Props) {
  const [profile, setProfile] = useState<FamilyProfile>(DEFAULT_PROFILE);
  const [allergiesText, setAllergiesText] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [docType, setDocType] = useState<DocType>("grocery_list");
  const [uploading, setUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    loadInitialData();
  }, [userId]);

  async function loadInitialData() {
    const [profRes, docsRes] = await Promise.all([
      supabase.from("family_profiles").select("*").maybeSingle(),
      supabase.from("uploaded_documents").select("*").order("created_at", { ascending: false }),
    ]);

    if (profRes.data) {
      const p = profRes.data as FamilyProfile;
      setProfile(p);
      setAllergiesText((p.allergies ?? []).join(", "));
      setConsentChecked(Boolean(p.consent_accepted_at));
    }
    if (docsRes.data) {
      setDocs(docsRes.data as UploadedDocument[]);
    }
  }

  async function handleSaveProfile() {
    if (!consentChecked) {
      setStatusMsg("Please accept the privacy & non-diagnosis consent checkbox first.");
      return;
    }
    setSavingProfile(true);
    setStatusMsg(null);

    const payload = {
      user_id: userId,
      consent_accepted_at: profile.consent_accepted_at ?? new Date().toISOString(),
      members: profile.members,
      dietary_preferences: profile.dietary_preferences,
      allergies: allergiesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      restrictions: profile.restrictions,
      wellness_goal: profile.wellness_goal,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("family_profiles")
      .upsert(payload, { onConflict: "user_id" });

    setSavingProfile(false);
    setStatusMsg(error ? `Error: ${error.message}` : "Family profile saved.");
  }

  async function handleFileUpload(file: File | undefined) {
    if (!file) return;
    if (!consentChecked) {
      setStatusMsg("Please accept the privacy consent checkbox before uploading health documents.");
      return;
    }
    setUploading(true);
    setStatusMsg("Uploading & extracting text with AI...");

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath = `${userId}/${Date.now()}_${safeName}`;

    const { error: uploadErr } = await supabase.storage
      .from("health-docs")
      .upload(filePath, file, { contentType: file.type });

    if (uploadErr) {
      setUploading(false);
      setStatusMsg(`Upload failed: ${uploadErr.message}`);
      return;
    }

    const { data: fnData, error: fnErr } = await supabase.functions.invoke("extract-document", {
      body: { filePath, docType, mimeType: file.type || "application/pdf" },
    });

    const extracted = fnErr
      ? "Extraction failed. Please type key details manually."
      : (fnData?.extracted_summary ?? "");

    const { data: inserted, error: dbErr } = await supabase
      .from("uploaded_documents")
      .insert({
        user_id: userId,
        doc_type: docType,
        file_name: file.name,
        file_path: filePath,
        mime_type: file.type || "application/pdf",
        extracted_summary: extracted,
        is_approved: false,
      })
      .select()
      .single();

    setUploading(false);
    if (dbErr) {
      setStatusMsg(`Saved file but DB insert failed: ${dbErr.message}`);
      return;
    }

    setDocs((prev) => [inserted as UploadedDocument, ...prev]);
    setStatusMsg("Extracted! Please review, edit if needed, and click Approve.");
  }

  async function handleApproveDoc(doc: UploadedDocument) {
    const { error } = await supabase
      .from("uploaded_documents")
      .update({
        extracted_summary: doc.extracted_summary,
        is_approved: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", doc.id);

    if (!error) {
      setDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, is_approved: true } : d)));
      setStatusMsg(`Approved "${doc.file_name}" for meal planning.`);
    }
  }

  async function handleDeleteDoc(doc: UploadedDocument) {
    await supabase.storage.from("health-docs").remove([doc.file_path]);
    await supabase.from("uploaded_documents").delete().eq("id", doc.id);
    setDocs((prev) => prev.filter((d) => d.id !== doc.id));
  }

  function updateMember(index: number, field: keyof FamilyMember, value: string) {
    const updated = [...profile.members];
    updated[index] = { ...updated[index], [field]: value };
    setProfile({ ...profile, members: updated });
  }

  return (
    <div className="space-y-6">
      {/* Consent Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
        <label className="flex items-start gap-3 cursor-pointer text-sm text-stone-700">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => setConsentChecked(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
          />
          <span>
            <strong>Privacy &amp; Wellness Consent:</strong> I consent to storing my family profile,
            grocery lists, and health reports privately in my account for personalized Indian meal
            planning. I understand Mom&apos;s Menu provides general nutrition guidance only, not
            medical diagnosis or treatment.
          </span>
        </label>
      </div>

      {statusMsg && (
        <div className="text-sm bg-white border border-amber-300 text-stone-800 px-4 py-2.5 rounded-xl">
          {statusMsg}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Family Profile Card */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
          <h2 className="text-lg font-semibold text-stone-900">1A. Family Profile &amp; Preferences</h2>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-stone-700">Family Members</span>
              <button
                type="button"
                onClick={() =>
                  setProfile({ ...profile, members: [...profile.members, { name: "", age: "" }] })
                }
                className="inline-flex items-center gap-1 text-xs text-amber-700 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Member
              </button>
            </div>
            {profile.members.map((m, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Name / Relation (e.g., Son)"
                  value={m.name}
                  onChange={(e) => updateMember(idx, "name", e.target.value)}
                  className="flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Age"
                  value={m.age}
                  onChange={(e) => updateMember(idx, "age", e.target.value)}
                  className="w-20 rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Diet Type</label>
              <select
                value={profile.dietary_preferences.diet_type}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    dietary_preferences: { ...profile.dietary_preferences, diet_type: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
              >
                <option>Vegetarian</option>
                <option>Eggetarian</option>
                <option>Jain</option>
                <option>Non-Vegetarian</option>
                <option>Vegan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Regional Cuisine</label>
              <select
                value={profile.dietary_preferences.regional_cuisine}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    dietary_preferences: {
                      ...profile.dietary_preferences,
                      regional_cuisine: e.target.value,
                    },
                  })
                }
                className="w-full rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
              >
                <option>Pan-Indian</option>
                <option>North Indian</option>
                <option>South Indian</option>
                <option>West Indian (Gujarati/Maharashtrian)</option>
                <option>East Indian (Bengali/Odia)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Allergies (comma-separated)
            </label>
            <input
              type="text"
              placeholder="e.g., peanuts, lactose, gluten"
              value={allergiesText}
              onChange={(e) => setAllergiesText(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Food Restrictions &amp; Notes
            </label>
            <input
              type="text"
              placeholder="e.g., low sugar, less oil, no onion/garlic on Tuesdays"
              value={profile.restrictions}
              onChange={(e) => setProfile({ ...profile, restrictions: e.target.value })}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Family Wellness Goal
            </label>
            <input
              type="text"
              placeholder="e.g., iron-rich meals for kids, balanced energy"
              value={profile.wellness_goal}
              onChange={(e) => setProfile({ ...profile, wellness_goal: e.target.value })}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="button"
            onClick={handleSaveProfile}
            disabled={savingProfile}
            className="w-full py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-sm font-medium transition disabled:opacity-50"
          >
            {savingProfile ? "Saving..." : "Save Family Profile"}
          </button>
        </section>

        {/* Document & Grocery Upload Card */}
        <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
          <h2 className="text-lg font-semibold text-stone-900">1B. Upload Reports &amp; Groceries</h2>

          <div className="flex gap-2">
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocType)}
              className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
            >
              <option value="grocery_list">Grocery List</option>
              <option value="medical_report">Medical / Health Report</option>
              <option value="other">Other Health Info</option>
            </select>

            <label className="flex-1 flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-amber-300 bg-amber-50/50 hover:bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 cursor-pointer">
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Extracting...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" /> Upload PDF or Image
                </>
              )}
              <input
                type="file"
                accept=".pdf,image/*"
                disabled={uploading}
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {docs.length === 0 && (
              <p className="text-sm text-stone-500 text-center py-8">
                No documents uploaded yet. Upload a grocery list or health report to extract details.
              </p>
            )}
            {docs.map((doc) => (
              <div key={doc.id} className="border border-stone-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="text-sm font-medium truncate">{doc.file_name}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                      {doc.doc_type.replace("_", " ")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc(doc)}
                    className="text-stone-400 hover:text-red-600"
                    title="Delete document"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={doc.extracted_summary}
                  onChange={(e) =>
                    setDocs((prev) =>
                      prev.map((d) =>
                        d.id === doc.id ? { ...d, extracted_summary: e.target.value, is_approved: false } : d
                      )
                    )
                  }
                  className="w-full rounded-lg border border-stone-200 p-2 text-xs text-stone-700"
                />

                <div className="flex items-center justify-between">
                  <span className={`text-xs ${doc.is_approved ? "text-emerald-700" : "text-amber-700"}`}>
                    {doc.is_approved ? "Approved for AI context" : "Review & approve before use"}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleApproveDoc(doc)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {doc.is_approved ? "Update Approved" : "Approve"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onNextStep}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-medium text-sm shadow-sm"
        >
          Continue to Step 2: AI Health Assistant &amp; Meal Planner
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
