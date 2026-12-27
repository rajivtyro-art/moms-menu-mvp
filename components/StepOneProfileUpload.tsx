import { useEffect, useState } from "react";
import { supabase, DocType, FamilyMember, FamilyProfile, UploadedDocument } from "../lib/supabase";
import {
  CloudUpload,
  CheckCircle2,
  Trash2,
  Plus,
  ArrowRight,
  FileText,
  Loader2,
  ShieldCheck,
  Users,
  Leaf,
  Heart,
  Sprout,
  LockKeyhole,
  X,
} from "lucide-react";

interface Props {
  userId: string;
  onNextStep: () => void;
}

const DEFAULT_PROFILE: FamilyProfile = {
  consent_accepted_at: null,
  members: [{ name: "Me / Mother", age: "" }],
  dietary_preferences: { diet_type: "Vegetarian", regional_cuisine: "Pan-Indian" },
  allergies: [],
  restrictions: "",
  wellness_goal: "Balanced family nutrition",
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
      setStatusMsg("Please accept the Privacy & Wellness Consent checkbox first.");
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
      setStatusMsg("Please accept the Privacy & Wellness Consent checkbox before uploading.");
      return;
    }
    setUploading(true);
    setStatusMsg("Uploading & extracting text...");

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

  function removeMember(index: number) {
    if (profile.members.length <= 1) return;
    setProfile({ ...profile, members: profile.members.filter((_, i) => i !== index) });
  }

  return (
    <div className="space-y-8">
      {/* Editorial Page Intro */}
      <section className="flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] uppercase text-[#2F5D46]">
            <span className="w-5 h-px bg-[#2F5D46]" /> A LITTLE CARE, EVERY DAY
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#26231F] leading-tight">
            Your family. <em className="text-[#2F5D46]">Our starting point.</em>
          </h1>
          <p className="text-sm text-[#6E655B]">
            Tell us what makes your family unique, so every meal feels a little more like home.
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-3 text-xs text-[#6E655B]">
          <div className="relative flex items-center justify-center w-12 h-12 rounded-full bg-[#E6EFE7] text-[#2D5A3F]">
            <Leaf className="w-6 h-6" />
            <Heart className="w-3.5 h-3.5 text-[#2D5A3F] bg-[#FAF7F2] rounded-full p-0.5 absolute -top-0.5 -right-0.5" />
          </div>
          <span className="leading-snug">
            Made with care.
            <br />
            Inspired by home.
          </span>
        </div>
      </section>

      {statusMsg && (
        <div className="text-sm bg-[#FFFDF9] border border-[#2F5D46]/30 text-[#26231F] px-4 py-2.5 rounded-xl">
          {statusMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-8 space-y-5">
          {/* Consent Card (Soft Sage Green) */}
          <section className="bg-[#E6EFE7] rounded-2xl border border-[#D4E2D6] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#2D5A3F] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-serif text-base font-semibold text-[#26231F]">
                  A little trust, before we begin
                </h2>
                <p className="text-xs text-[#5C6B5E]">
                  Your health information deserves thoughtful care.
                </p>
              </div>
            </div>
            <label className="flex items-start gap-3 cursor-pointer text-xs sm:text-sm text-[#39453B]">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[#8CA691] text-[#2D5A3F] focus:ring-[#2D5A3F]"
              />
              <span>
                I accept the{" "}
                <span className="underline decoration-[#2D5A3F] font-medium">
                  Privacy &amp; Wellness Consent
                </span>
                . I understand this assistant provides general nutrition guidance, not medical
                advice, and consent to the use of my family profile and approved documents to
                personalise suggestions.
              </span>
            </label>
          </section>

          {/* Family & Preferences Card */}
          <section className="bg-white rounded-2xl border border-[#E8DFD1] p-6 space-y-5">
            <div className="flex items-start gap-3">
              <Users className="w-5 h-5 text-[#2D5A3F] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-serif text-base font-semibold text-[#26231F]">
                  The people around your table
                </h2>
                <p className="text-xs text-[#6E655B]">
                  Add each family member so we can plan with everyone in mind.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {profile.members.map((m, idx) => (
                <div key={idx} className="flex items-end gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-[#E6EFE7] text-[#2D5A3F] flex items-center justify-center shrink-0 mb-0.5">
                    <Users className="w-4 h-4" />
                  </span>
                  <label className="flex-1 block">
                    <span className="block text-xs font-medium text-[#574F47] mb-1">
                      Name / relation
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. Me / Mother"
                      value={m.name}
                      onChange={(e) => updateMember(idx, "name", e.target.value)}
                      className="w-full rounded-xl border border-[#E8E2D6] bg-[#F7F4EE] px-3.5 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2D5A3F]/30"
                    />
                  </label>
                  <label className="w-24 block">
                    <span className="block text-xs font-medium text-[#574F47] mb-1">Age</span>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      placeholder="Years"
                      value={m.age}
                      onChange={(e) => updateMember(idx, "age", e.target.value)}
                      className="w-full rounded-xl border border-[#E8E2D6] bg-[#F7F4EE] px-3 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2D5A3F]/30"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => removeMember(idx)}
                    disabled={profile.members.length <= 1}
                    aria-label={`Remove family member ${idx + 1}`}
                    className="p-2 mb-0.5 rounded-lg text-[#6E655B] hover:bg-[#F3EDE2] disabled:opacity-30"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setProfile({ ...profile, members: [...profile.members, { name: "", age: "" }] })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCD2C3] bg-white hover:bg-[#F7F2E9] text-xs font-medium text-[#26231F]"
              >
                <Plus className="w-3.5 h-3.5" /> Add family member
              </button>
            </div>

            <div className="border-t border-[#EDE5D8] pt-5 space-y-4">
              <div className="flex items-start gap-3">
                <Leaf className="w-5 h-5 text-[#2F5D46] shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-serif text-base font-semibold text-[#26231F]">
                    What feels like home?
                  </h2>
                  <p className="text-xs text-[#6E655B]">
                    Your tastes, traditions, and a little room for something new.
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#574F47] mb-1">Diet type</label>
                  <select
                    value={profile.dietary_preferences.diet_type}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        dietary_preferences: {
                          ...profile.dietary_preferences,
                          diet_type: e.target.value,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-[#DCD2C3] bg-white px-3 py-2 text-sm"
                  >
                    <option>Vegetarian</option>
                    <option>Eggetarian</option>
                    <option>Jain</option>
                    <option>Non-Vegetarian</option>
                    <option>Vegan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#574F47] mb-1">
                    Regional Indian cuisine
                  </label>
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
                    className="w-full rounded-lg border border-[#DCD2C3] bg-white px-3 py-2 text-sm"
                  >
                    <option>Pan-Indian</option>
                    <option>North Indian</option>
                    <option>South Indian</option>
                    <option>West Indian (Gujarati/Maharashtrian)</option>
                    <option>East Indian (Bengali/Odia)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#574F47] mb-1">Allergies</label>
                  <input
                    type="text"
                    placeholder="e.g. peanuts, dairy — separate with commas"
                    value={allergiesText}
                    onChange={(e) => setAllergiesText(e.target.value)}
                    className="w-full rounded-lg border border-[#DCD2C3] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#574F47] mb-1">
                    Dietary restrictions
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Anything we should leave out or keep in mind?"
                    value={profile.restrictions}
                    onChange={(e) => setProfile({ ...profile, restrictions: e.target.value })}
                    className="w-full rounded-lg border border-[#DCD2C3] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#574F47] mb-1">
                    Your wellness goal
                  </label>
                  <input
                    type="text"
                    value={profile.wellness_goal}
                    onChange={(e) => setProfile({ ...profile, wellness_goal: e.target.value })}
                    className="w-full rounded-lg border border-[#DCD2C3] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveProfile}
                disabled={savingProfile}
                className="px-4 py-2 rounded-lg bg-[#26231F] hover:bg-[#3A352F] text-white text-xs font-medium transition disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save family profile"}
              </button>
            </div>
          </section>

          {/* Document Upload Card */}
          <section className="bg-[#FFFDF9] rounded-2xl border border-[#E8DFD1] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <FileText className="w-5 h-5 text-[#2F5D46] shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-serif text-base font-semibold text-[#26231F]">
                    A little more context
                  </h2>
                  <p className="text-xs text-[#6E655B]">
                    Add a grocery list or health report. Review and approve any extracted
                    information.
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-semibold tracking-wider uppercase px-2.5 py-1 rounded-full bg-[#F3EDE2] text-[#6E655B]">
                Optional
              </span>
            </div>

            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocType)}
              className="w-full rounded-lg border border-[#DCD2C3] bg-white px-3 py-2 text-sm"
            >
              <option value="grocery_list">Grocery List</option>
              <option value="medical_report">Medical / Health Report</option>
              <option value="other">Other Health Info</option>
            </select>

            <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#D6CCBC] bg-[#FAF7F2] hover:bg-[#F4EFE6] p-6 text-center cursor-pointer transition">
              <span className="w-10 h-10 rounded-full bg-[#EEF4EE] text-[#2F5D46] flex items-center justify-center">
                {uploading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <CloudUpload className="w-5 h-5" />
                )}
              </span>
              <strong className="text-sm font-medium text-[#26231F]">
                {uploading ? "Extracting details..." : "Choose a document"}
              </strong>
              <p className="text-xs text-[#6E655B]">PDF, JPG, PNG or WebP · Up to 10 MB</p>
              <input
                type="file"
                accept=".pdf,image/*"
                disabled={uploading}
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
                className="hidden"
              />
            </label>

            {docs.length > 0 && (
              <div className="space-y-3 pt-2">
                {docs.map((doc) => (
                  <div
                    key={doc.id}
                    className="border border-[#E8DFD1] bg-white rounded-xl p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-[#2F5D46] shrink-0" />
                        <span className="text-sm font-medium truncate">{doc.file_name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#F3EDE2] text-[#6E655B]">
                          {doc.doc_type.replace("_", " ")}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(doc)}
                        className="text-[#8C8276] hover:text-[#9A3412]"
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
                            d.id === doc.id
                              ? { ...d, extracted_summary: e.target.value, is_approved: false }
                              : d
                          )
                        )
                      }
                      className="w-full rounded-lg border border-[#E8DFD1] p-2.5 text-xs text-[#3F3933]"
                    />

                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs ${
                          doc.is_approved ? "text-[#2F5D46] font-medium" : "text-[#C26D3D]"
                        }`}
                      >
                        {doc.is_approved
                          ? "Approved for AI context"
                          : "Review & approve before use"}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleApproveDoc(doc)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#2F5D46] hover:bg-[#254B38] text-white text-xs font-medium"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {doc.is_approved ? "Update approved" : "Approve"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="inline-flex items-center gap-1.5 text-xs text-[#6E655B]">
              <LockKeyhole className="w-3.5 h-3.5 text-[#2F5D46]" />
              Stored privately in your account.
            </p>
            <button
              type="button"
              onClick={onNextStep}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#2F5D46] hover:bg-[#254B38] text-white font-medium text-sm shadow-sm transition"
            >
              Continue to your menu <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right Editorial Aside (Soft Sage Green, Centered) */}
        <aside className="lg:col-span-4 bg-[#E6EFE7] rounded-2xl border border-[#D4E2D6] p-7 space-y-6">
          <div className="flex justify-center">
            <div className="relative w-28 h-28 rounded-full bg-[#EFF5F0] border border-white/80 flex items-center justify-center text-[#2D5A3F]">
              <Sprout className="w-12 h-12" />
              <Heart className="w-5 h-5 text-[#2D5A3F] bg-[#E6EFE7] rounded-full p-0.5 absolute top-1 right-1" />
            </div>
          </div>

          <div className="space-y-2.5 text-center">
            <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#5C6B5E]">
              IT STARTS WITH YOUR FAMILY
            </div>
            <h2 className="font-serif text-2xl font-medium text-[#26231F] leading-snug">
              No two families
              <br />
              eat quite alike.
            </h2>
            <p className="text-xs sm:text-sm text-[#4F5D51] leading-relaxed">
              From your grandmother&rsquo;s favourite dal to your little one&rsquo;s picky
              preferences — there&rsquo;s room for everyone at this table.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-2.5 text-xs font-medium text-[#26231F]">
              <Leaf className="w-4 h-4 text-[#2D5A3F] shrink-0" />
              <span>Rooted in Indian food traditions</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs font-medium text-[#26231F]">
              <Heart className="w-4 h-4 text-[#2D5A3F] shrink-0" />
              <span>Thoughtfully tailored to your family</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs font-medium text-[#26231F]">
              <ShieldCheck className="w-4 h-4 text-[#2D5A3F] shrink-0" />
              <span>Your information, in your control</span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-[#4F5D51] bg-white/70 border border-[#D4E2D6] rounded-xl p-3.5">
            <LockKeyhole className="w-4 h-4 text-[#2D5A3F] shrink-0 mt-0.5" />
            <p>
              Documents belong in your private storage. Only information you approve informs your
              meal suggestions.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
