import { useState } from "react";
import {
  Sparkles,
  Stethoscope,
  AlertTriangle,
  Activity,
  ShieldAlert,
  CalendarPlus,
  Loader2,
  Lightbulb,
  Award,
  IndianRupee,
  Plus,
  CheckCircle2,
  LockKeyhole,
  ArrowRight,
} from "lucide-react";
import { api, apiError } from "../api/client";
import type { SymptomResult } from "../api/types";
import { doctorPhotoByName } from "../lib/landingImages";

// Tap to add — patients can stack several symptoms together, grouped by area.
const SYMPTOM_GROUPS: { category: string; items: string[] }[] = [
  { category: "General", items: ["Fever", "Fatigue", "Body ache", "Chills", "Weight loss", "Loss of appetite", "Night sweats"] },
  { category: "Head & Nerves", items: ["Headache", "Dizziness", "Migraine", "Blurred vision", "Memory problems", "Numbness", "Tremors"] },
  { category: "Respiratory", items: ["Cough", "Sore throat", "Breathlessness", "Chest congestion", "Runny nose", "Sneezing", "Wheezing"] },
  { category: "Heart symptoms", items: ["Chest pain", "Palpitations", "Irregular heartbeat", "Swollen ankles"] },
  { category: "Digestive", items: ["Nausea", "Vomiting", "Stomach pain", "Diarrhea", "Constipation", "Acidity", "Bloating"] },
  { category: "Skin & Hair", items: ["Skin rash", "Itching", "Acne", "Hair loss", "Dry skin"] },
  { category: "Bones & Joints", items: ["Joint pain", "Back pain", "Knee pain", "Swelling", "Stiffness"] },
  { category: "ENT", items: ["Ear pain", "Hearing loss", "Nasal block"] },
  { category: "Eye & Teeth", items: ["Eye redness", "Toothache"] },
  { category: "Urinary", items: ["Frequent urination", "Burning urination"] },
  { category: "Mind & Sleep", items: ["Anxiety", "Low mood", "Insomnia", "Stress"] },
];

const URGENCY: Record<string, { cls: string; label: string; icon: typeof Activity }> = {
  low: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", label: "Low urgency", icon: Activity },
  medium: { cls: "bg-amber-50 text-amber-700 ring-amber-200", label: "Medium urgency", icon: AlertTriangle },
  high: { cls: "bg-rose-50 text-rose-700 ring-rose-200", label: "High urgency", icon: ShieldAlert },
};

export function SymptomChecker({
  onBook,
  premium = false,
}: {
  onBook: (doctorId: string) => void;
  premium?: boolean;
}) {
  const [symptoms, setSymptoms] = useState("");
  const [result, setResult] = useState<SymptomResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function analyze(e?: React.FormEvent) {
    e?.preventDefault();
    if (symptoms.trim().length < 3) {
      setError("Please describe your symptoms.");
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const res = await api.post<SymptomResult>("/ai/symptom-check", { symptoms });
      setResult(res.data);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  // Add or remove a symptom while keeping the textarea comma-separated.
  function toggleSymptom(symptom: string) {
    setSymptoms((prev) => {
      const parts = prev
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.some((p) => p.toLowerCase() === symptom.toLowerCase())) {
        return parts
          .filter((p) => p.toLowerCase() !== symptom.toLowerCase())
          .join(", ");
      }
      return [...parts, symptom].join(", ");
    });
    setError("");
  }

  const selected = symptoms
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);

  const u = result ? URGENCY[result.urgency] ?? URGENCY.medium : null;

  return (
    <div className={premium ? "w-full lg:contents" : "mx-auto max-w-3xl"}>
      <form
        onSubmit={analyze}
        className={premium ? "rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-[0_24px_80px_-28px_rgba(15,118,110,0.3)] ring-1 ring-brand-100 sm:p-7 lg:col-start-2 lg:p-8" : "card"}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`grid shrink-0 place-items-center bg-brand-600 text-white shadow-lg shadow-brand-500/20 ${premium ? "h-12 w-12 rounded-2xl" : "h-9 w-9 rounded-xl"}`}>
              <Sparkles size={premium ? 22 : 18} />
            </span>
            <div className="min-w-0">
              <h3 className={`${premium ? "text-xl sm:text-2xl" : "text-base"} font-bold tracking-tight text-slate-900`}>
                {premium ? "AI Symptom Assistant" : "AI Symptom Checker"}
              </h3>
              {!premium && <p className="text-xs text-slate-500">Describe how you feel — we’ll suggest the right specialist.</p>}
            </div>
          </div>
          {premium && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-100 sm:text-xs">
              <LockKeyhole size={13} /> Private &amp; secure
            </span>
          )}
        </div>

        {premium && <p className="mt-6 text-base font-semibold text-slate-800 sm:text-lg lg:mt-4">How are you feeling today?</p>}

        <textarea
          className={premium ? "mt-3 min-h-32 w-full resize-y rounded-2xl border border-sky-100 bg-slate-50/80 px-4 py-4 text-sm leading-6 text-slate-800 shadow-inner outline-none transition placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:ring-4 focus:ring-brand-100/60 sm:min-h-36 sm:px-5 sm:text-base lg:h-24 lg:min-h-0 lg:py-3" : "input mt-4"}
          rows={premium ? 4 : 3}
          value={symptoms}
          onChange={(e) => setSymptoms(e.target.value)}
          placeholder={premium ? "Describe your symptoms, when they started, and how severe they feel…" : "e.g. I’ve had a sore throat, mild fever and body ache for 3 days…"}
        />

        <p className={premium ? "mt-5 text-sm font-bold text-slate-800" : "mt-3 text-xs font-medium text-slate-400"}>
          Tap to add symptoms — combine as many as you have:
        </p>
        <div className={`${premium ? "mt-3 max-h-64 lg:h-32 lg:max-h-32" : "mt-2 max-h-56"} space-y-3 overflow-y-auto overscroll-contain pr-1`}>
          {SYMPTOM_GROUPS.map((group) => (
            <div key={group.category}>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                {group.category}
              </p>
              <div className="flex flex-wrap gap-2">
                {group.items.map((sym) => {
                  const added = selected.includes(sym.toLowerCase());
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => toggleSymptom(sym)}
                      aria-pressed={added}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition sm:text-sm lg:min-h-8 lg:px-3 lg:py-1.5 lg:text-xs ${
                        added
                          ? "bg-brand-600 text-white shadow-sm ring-1 ring-brand-500 hover:bg-brand-700"
                          : "bg-slate-50 text-slate-600 ring-1 ring-slate-200 hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-200"
                      }`}
                    >
                      {added ? <CheckCircle2 size={14} /> : <Plus size={14} />}
                      {sym}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
        )}

        <button className={`${premium ? "mt-6 min-h-12 w-full rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-brand-500/20 transition hover:-translate-y-0.5 hover:bg-brand-700 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60 sm:text-base lg:mt-4" : "btn-primary mt-4 w-full sm:w-auto"} inline-flex items-center justify-center gap-2`} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          {busy ? "Analyzing…" : premium ? "Analyse my symptoms" : "Analyze symptoms"}
          {!busy && premium && <ArrowRight size={18} />}
        </button>
      </form>

      {result && u && (
        <div className="mt-5 space-y-4 lg:col-span-2 lg:mt-5 lg:grid lg:grid-cols-3 lg:gap-4 lg:space-y-0" style={{ animation: "var(--animate-slide-up)" }}>
          {/* Specialty + urgency */}
          <div className="card flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <Stethoscope size={24} />
              </span>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">Recommended specialty</p>
                <p className="text-xl font-bold text-slate-800">{result.specialty}</p>
              </div>
            </div>
            <span className={`badge ring-1 ${u.cls}`}>
              <u.icon size={13} /> {u.label}
            </span>
          </div>

          {/* Conditions + advice */}
          <div className="card">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Possible related conditions</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {result.possibleConditions.map((c) => (
                <span key={c} className="badge bg-slate-100 text-slate-700 capitalize">{c}</span>
              ))}
            </div>
          </div>

          {/* Recommended doctors */}
          {result.doctors.length > 0 && (
            <div className="card">
              <p className="mb-3 text-sm font-bold text-slate-700">
                {result.specialty} specialists you can book
              </p>
              <div className="space-y-3">
                {result.doctors.map((d) => (
                  <div key={d._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3">
                    <div className="flex items-center gap-3">
                      <img src={doctorPhotoByName(d.user.name, d._id, d.photo)} alt={d.user.name} className="h-12 w-12 rounded-xl object-cover object-top" />
                      <div>
                        <p className="font-semibold text-slate-800">{d.user.name}</p>
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                          <span className="flex items-center gap-1"><Award size={12} /> {d.experience}+ yrs</span>
                          <span className="flex items-center gap-1"><IndianRupee size={11} /> {d.consultationFee}</span>
                        </p>
                      </div>
                    </div>
                    <button onClick={() => onBook(d._id)} className="btn-primary btn-sm">
                      <CalendarPlus size={14} /> Book
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AI guidance */}
          <div className="card flex gap-3 border-brand-100 bg-brand-50 lg:col-span-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-brand-600 shadow-sm">
              <Lightbulb size={20} />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">AI guidance</p>
              <p className="mt-1 text-sm leading-6 text-slate-700">{result.advice}</p>
            </div>
          </div>

          {/* Disclaimer */}
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-700 lg:col-span-3">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            {result.disclaimer}
          </p>
        </div>
      )}
    </div>
  );
}
