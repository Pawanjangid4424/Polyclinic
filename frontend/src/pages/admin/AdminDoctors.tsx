/**
 * pages/admin/AdminDoctors.tsx - DOCTOR MANAGEMENT page of the ADMIN console.
 *
 * Doctors cannot register themselves; the admin manages them here:
 * - ADD a doctor: creates a login account (email + password) AND a doctor profile,
 * - VIEW a doctor's full profile including verification details and document,
 * - EDIT any detail (leaving the password empty keeps the current password),
 * - REMOVE a doctor (after confirmation).
 * Every doctor works at their own clinic/hospital: the admin enters its name, address and city
 * and puts a PIN on the map (click the map, drag the pin, search the address, or use the
 * current location). Patients use this pin for "nearby" search, directions and sharing.
 *
 * File uploads (photo and verification document) are converted in the browser to "data URLs"
 * (base64 text) and sent inside the normal JSON request, so the backend stores them in MongoDB
 * without a separate file server. The photo is resized first to keep it small.
 */

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Plus, Stethoscope, Mail, IndianRupee, Trash2, Users, Upload, Eye, Pencil, Award, Phone, Building2, MapPin, Search, LocateFixed, Loader2 } from "lucide-react";
import { api, apiError } from "../../api/client";
import type { Doctor } from "../../api/types";
import { SkeletonCards } from "../../components/ui/Skeleton";
import { EmptyState } from "../../components/ui/EmptyState";
import { Modal } from "../../components/ui/Modal";
import { useConfirm } from "../../components/ui/ConfirmDialog";
import { doctorPhotoByName } from "../../lib/landingImages";
import { useLive } from "../../context/RealtimeContext";
import { ClinicMap } from "../../components/map/ClinicMap";
import { clinicLatLng, getMyLocation } from "../../lib/geo";

/** Empty form values used when adding a new doctor (default fee 500). */
const EMPTY = {
  name: "",
  email: "",
  password: "",
  phone: "",
  specialty: "",
  consultationFee: 500,
  experience: 0,
  qualification: "",
  languages: "",
  bio: "",
  photo: "",
  medicalRegistrationNumber: "",
  medicalCouncil: "",
  registrationYear: "",
  verificationDocument: "",
  verificationDocumentName: "",
  clinicName: "",
  clinicAddress: "",
  city: "",
  // Map pin of the clinic; null until the admin picks a position.
  latitude: null as number | null,
  longitude: null as number | null,
};

/**
 * Looks up an address with OpenStreetMap's free search service (Nominatim) and returns the
 * position of the best match, or null when nothing was found.
 */
async function findAddress(query: string): Promise<{ lat: number; lng: number } | null> {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`
  );
  if (!res.ok) throw new Error("Address search is not available right now.");
  const found = (await res.json()) as { lat: string; lon: string }[];
  return found[0] ? { lat: Number(found[0].lat), lng: Number(found[0].lon) } : null;
}

/**
 * Prepares the uploaded photo:
 * 1. checks that it is an image and smaller than 8 MB,
 * 2. reads it with FileReader and loads it into an Image,
 * 3. draws it on a <canvas> scaled so the longest side is at most 900px (never enlarged),
 * 4. exports it as a JPEG data URL at 82% quality.
 * This shrinks large phone photos so they upload quickly and fit the backend's size limit.
 * It returns a Promise because file reading and image loading are asynchronous.
 */
function prepareDoctorPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("Please select an image file."));
    if (file.size > 8 * 1024 * 1024) return reject(new Error("Photo must be smaller than 8 MB."));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the selected photo."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("The selected photo is not valid."));
      image.onload = () => {
        const scale = Math.min(1, 900 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/** Reads the verification document (PDF or image, max 1 MB) as a data URL without changing it. */
function readVerificationDocument(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) return reject(new Error("Upload a PDF, JPG, PNG or WebP document."));
    if (file.size > 1024 * 1024) return reject(new Error("Verification document must be smaller than 1 MB."));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the verification document."));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

/**
 * Page component.
 * - showForm : whether the add/edit form pop-up is open
 * - editing  : the doctor being edited (null = adding a new doctor)
 * - viewing  : the doctor whose profile pop-up is open
 * - form     : current values of all form fields
 */
export default function AdminDoctors() {
  const confirm = useConfirm();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Doctor | null>(null);
  const [viewing, setViewing] = useState<Doctor | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [busy, setBusy] = useState(false);
  // true while the map pin is being found from the address or the current location.
  const [locating, setLocating] = useState(false);

  /** Opens an empty form for a new doctor. */
  function openAdd() {
    setEditing(null);
    setForm({ ...EMPTY });
    setShowForm(true);
  }

  /**
   * Opens the form filled with the doctor's current data. Languages (an array) are joined into
   * "English, Hindi" text; the password stays empty.
   */
  function openEdit(doctor: Doctor) {
    setEditing(doctor);
    setForm({
      name: doctor.user.name,
      email: doctor.user.email,
      password: "",
      phone: doctor.user.phone ?? "",
      specialty: doctor.specialty,
      consultationFee: doctor.consultationFee,
      experience: doctor.experience,
      qualification: doctor.qualification ?? "",
      languages: doctor.languages?.join(", ") ?? "",
      bio: doctor.bio ?? "",
      photo: doctor.photo ?? "",
      medicalRegistrationNumber: doctor.medicalRegistrationNumber ?? "",
      medicalCouncil: doctor.medicalCouncil ?? "",
      registrationYear: doctor.registrationYear ? String(doctor.registrationYear) : "",
      verificationDocument: doctor.verificationDocument ?? "",
      verificationDocumentName: doctor.verificationDocumentName ?? "",
      clinicName: doctor.clinicName ?? "",
      clinicAddress: doctor.clinicAddress ?? "",
      city: doctor.city ?? "",
      latitude: clinicLatLng(doctor)?.lat ?? null,
      longitude: clinicLatLng(doctor)?.lng ?? null,
    });
    setShowForm(true);
  }

  /** Places the map pin (6 decimal places = about 10 cm accuracy). */
  function setPin(lat: number, lng: number) {
    setForm((current) => ({ ...current, latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) }));
  }

  /** "Find on map": searches the typed address + city and moves the pin there. */
  async function pinFromAddress() {
    const query = [form.clinicAddress, form.city].map((v) => v.trim()).filter(Boolean).join(", ");
    if (!query) {
      toast.error("Type the clinic address and city first.");
      return;
    }
    setLocating(true);
    try {
      const pos = await findAddress(query);
      if (pos) {
        setPin(pos.lat, pos.lng);
        toast.success("Pin placed - drag it or click the map to adjust.");
      } else {
        toast.error("Address not found. Click the clinic's position on the map instead.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Address search failed");
    } finally {
      setLocating(false);
    }
  }

  /** "Use current location": useful when the admin is standing at the clinic. */
  async function pinFromMyLocation() {
    setLocating(true);
    try {
      const pos = await getMyLocation();
      setPin(pos.lat, pos.lng);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not get location");
    } finally {
      setLocating(false);
    }
  }

  /** Called when a photo is chosen; stores the resized photo in the form or shows the error. */
  async function selectPhoto(file?: File) {
    if (!file) return;
    try {
      const photo = await prepareDoctorPhoto(file);
      setForm((current) => ({ ...current, photo }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not process photo");
    }
  }

  /** Called when a document is chosen; stores it and its file name in the form. */
  async function selectVerificationDocument(file?: File) {
    if (!file) return;
    try {
      const verificationDocument = await readVerificationDocument(file);
      setForm((current) => ({
        ...current,
        verificationDocument,
        verificationDocumentName: file.name,
      }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not process document");
    }
  }

  // Reload when doctors change.
  useLive(["doctors"], load);

  /** Fetches all doctors. */
  async function load() {
    try {
      const res = await api.get<Doctor[]>("/doctors");
      setDoctors(res.data);
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  /**
   * Creates or updates a doctor.
   * Building the payload:
   * - languages text "English, Hindi" is split into an array ["English", "Hindi"],
   * - the email is trimmed and lower-cased,
   * - the password is included when ADDING, or when EDITING only if a new one was typed,
   * - optional verification fields are included only if filled - the `...(condition && {...})`
   *   spread adds the fields only when the condition is true.
   * Then PATCH /doctors/:id (edit) or POST /doctors (add).
   */
  async function save(e: React.FormEvent) {
    e.preventDefault();
    // A new doctor needs a map pin, otherwise patients cannot find the clinic nearby.
    if (!editing && (form.latitude === null || form.longitude === null)) {
      toast.error("Please set the clinic location on the map.");
      return;
    }
    setBusy(true);
    try {
      const languages = form.languages
        .split(",")
        .map((l) => l.trim())
        .filter(Boolean);
      const payload = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        ...(!editing || form.password ? { password: form.password } : {}),
        specialty: form.specialty.trim(),
        phone: form.phone.trim(),
        consultationFee: Number(form.consultationFee),
        experience: Number(form.experience),
        qualification: form.qualification.trim(),
        languages,
        bio: form.bio.trim(),
        photo: form.photo,
        ...(form.medicalRegistrationNumber.trim() && { medicalRegistrationNumber: form.medicalRegistrationNumber.trim() }),
        ...(form.medicalCouncil.trim() && { medicalCouncil: form.medicalCouncil.trim() }),
        ...(form.registrationYear && { registrationYear: Number(form.registrationYear) }),
        ...(form.verificationDocument && {
          verificationDocument: form.verificationDocument,
          verificationDocumentName: form.verificationDocumentName,
        }),
        ...(form.clinicName.trim() && { clinicName: form.clinicName.trim() }),
        ...(form.clinicAddress.trim() && { clinicAddress: form.clinicAddress.trim() }),
        ...(form.city.trim() && { city: form.city.trim() }),
        ...(form.latitude !== null && form.longitude !== null && { latitude: form.latitude, longitude: form.longitude }),
      };
      if (editing) await api.patch(`/doctors/${editing._id}`, payload);
      else await api.post("/doctors", payload);
      toast.success(editing ? "Doctor updated" : "Doctor added");
      setForm({ ...EMPTY });
      setShowForm(false);
      setEditing(null);
      load();
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  /** Deletes the doctor's profile and login account after confirmation. */
  async function remove(id: string, name: string) {
    const ok = await confirm({
      title: "Remove doctor?",
      message: `${name}'s account and profile will be deleted.`,
      danger: true,
      confirmText: "Remove",
    });
    if (!ok) return;
    try {
      await api.delete(`/doctors/${id}`);
      toast.success("Doctor removed");
      load();
    } catch (err) {
      toast.error(apiError(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Doctors</h1>
          <p className="text-sm text-slate-500">Manage your clinic's medical staff.</p>
        </div>
        <button className="btn-primary w-full sm:w-auto" onClick={openAdd}>
          <Plus size={16} /> Add doctor
        </button>
      </div>

      {/*
        Loading skeletons -> empty state with an "Add doctor" button -> grid of doctor
        cards.
      */}
      {loading ? (
        <SkeletonCards count={6} />
      ) : doctors.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No doctors yet"
          message="Add your first doctor to start accepting appointments."
          action={
            <button className="btn-primary" onClick={openAdd}>
              <Plus size={16} /> Add doctor
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {doctors.map((d, i) => (
            <div
              key={d._id}
              className="card card-hover"
              style={{ animation: "var(--animate-slide-up)", animationDelay: `${i * 40}ms` }}
            >
              <div className="flex flex-col gap-3 min-[430px]:flex-row min-[430px]:items-start min-[430px]:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <img src={doctorPhotoByName(d.user.name, d._id, d.photo)} alt={d.user.name} className="h-14 w-14 shrink-0 rounded-xl object-cover object-top" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800">{d.user.name}</p>
                    <p className="flex items-center gap-1 text-sm text-brand-600">
                      <Stethoscope size={13} /> {d.specialty}
                    </p>
                  </div>
                </div>
                {/*
                  Action buttons: view profile, edit and remove. aria-label gives screen
                  readers a meaningful name for each icon button.
                */}
                <div className="flex self-end rounded-xl border border-slate-100 bg-slate-50 p-1 min-[430px]:self-start">
                  <button className="rounded-lg p-2 text-slate-400 transition hover:bg-white hover:text-brand-600" onClick={() => setViewing(d)} title="View profile" aria-label={`View ${d.user.name}`}><Eye size={17} /></button>
                  <button className="rounded-lg p-2 text-slate-400 transition hover:bg-white hover:text-blue-600" onClick={() => openEdit(d)} title="Edit doctor" aria-label={`Edit ${d.user.name}`}><Pencil size={17} /></button>
                  <button className="rounded-lg p-2 text-slate-400 transition hover:bg-white hover:text-rose-600" onClick={() => remove(d._id, d.user.name)} title="Remove" aria-label={`Remove ${d.user.name}`}><Trash2 size={17} /></button>
                </div>
              </div>
              {d.qualification && (
                <p className="mt-2 truncate text-xs text-slate-400">{d.qualification}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="badge bg-violet-50 text-violet-700 ring-1 ring-violet-100">
                  {d.experience}+ yrs
                </span>
                <span className="badge bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                  <IndianRupee size={11} /> {d.consultationFee}
                </span>
              </div>
              <p className="mt-3 flex items-center gap-1.5 truncate text-sm text-slate-500">
                <Mail size={13} /> {d.user.email}
              </p>
              {/* Clinic and city; a warning when the doctor has no map pin yet. */}
              {d.clinicName && (
                <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-slate-500">
                  <Building2 size={13} className="shrink-0" /> {d.clinicName}{d.city ? `, ${d.city}` : ""}
                </p>
              )}
              {!d.location && (
                <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-amber-600">
                  <MapPin size={13} /> Clinic location not set
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/*
        Add / edit doctor form. Fields marked * are required (also validated by the
        backend).
      */}
      <Modal
        open={showForm}
        onClose={() => { setShowForm(false); setEditing(null); }}
        title={editing ? "Edit doctor" : "Add a new doctor"}
        subtitle={editing ? "Update account, profile, photo and verification details." : "Creates a login account and doctor profile."}
        size="lg"
      >
        {/* Two-column form from sm: upwards; `sm:col-span-2` makes a field take the full width. */}
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Name <span className="text-rose-500">*</span></label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} maxLength={80} placeholder="Dr. Aakash Sharma" />
          </div>
          <div>
            <label className="label">Specialty <span className="text-rose-500">*</span></label>
            <input className="input" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} required minLength={2} maxLength={80} placeholder="Cardiology" />
          </div>
          <div>
            <label className="label">Email <span className="text-rose-500">*</span></label>
            <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required placeholder="doctor@clinic.com" />
          </div>
          <div>
            <label className="label">Password {!editing && <span className="text-rose-500">*</span>}</label>
            <input className="input" type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!editing} minLength={6} maxLength={100} placeholder={editing ? "Leave blank to keep current password" : "Minimum 6 characters"} />
          </div>
          <div>
            <label className="label">Phone <span className="text-rose-500">*</span></label>
            <input className="input" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required minLength={6} maxLength={20} placeholder="+91 98765 43210" />
          </div>
          <div>
            <label className="label">Consultation fee (₹) <span className="text-rose-500">*</span></label>
            <input className="input" type="number" min={0} max={100000} value={form.consultationFee} onChange={(e) => setForm({ ...form, consultationFee: Number(e.target.value) })} required placeholder="500" />
          </div>
          <div>
            <label className="label">Years of experience <span className="text-rose-500">*</span></label>
            <input className="input" type="number" min={0} max={70} value={form.experience} onChange={(e) => setForm({ ...form, experience: Number(e.target.value) })} required placeholder="10" />
          </div>
          <div>
            <label className="label">Qualification <span className="text-rose-500">*</span></label>
            <input className="input" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} required minLength={2} maxLength={200} placeholder="MBBS, MD (Cardiology)" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Languages <span className="text-slate-400">(comma separated)</span> <span className="text-rose-500">*</span></label>
            <input className="input" value={form.languages} onChange={(e) => setForm({ ...form, languages: e.target.value })} required placeholder="English, Hindi, Punjabi" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Bio <span className="text-rose-500">*</span></label>
            <textarea className="input" rows={2} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} required minLength={10} maxLength={1000} placeholder="Briefly describe the doctor's expertise and patient-care experience." />
          </div>
          {/*
            Clinic section: name, address, city and the map pin (required for new doctors).
          */}
          <div className="sm:col-span-2 border-t border-slate-200 pt-4">
            <p className="font-semibold text-slate-800">Clinic / hospital {!editing && <span className="text-rose-500">*</span>}</p>
            <p className="text-xs text-slate-500">Where this doctor sees patients. Patients see the distance, directions and can share it.</p>
          </div>
          <div>
            <label className="label">Clinic / hospital name {!editing && <span className="text-rose-500">*</span>}</label>
            <input className="input" value={form.clinicName} onChange={(e) => setForm({ ...form, clinicName: e.target.value })} required={!editing} maxLength={120} placeholder="City Heart Clinic" />
          </div>
          <div>
            <label className="label">City {!editing && <span className="text-rose-500">*</span>}</label>
            <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required={!editing} maxLength={80} placeholder="Jaipur" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Address {!editing && <span className="text-rose-500">*</span>}</label>
            <input className="input" value={form.clinicAddress} onChange={(e) => setForm({ ...form, clinicAddress: e.target.value })} required={!editing} maxLength={300} placeholder="B-12, Malviya Nagar" />
          </div>
          <div className="sm:col-span-2 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="label mb-0">Map location {!editing && <span className="text-rose-500">*</span>}</label>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-outline btn-sm" onClick={() => void pinFromAddress()} disabled={locating}>
                  {locating ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Find address on map
                </button>
                <button type="button" className="btn-outline btn-sm" onClick={() => void pinFromMyLocation()} disabled={locating}>
                  <LocateFixed size={14} /> Use current location
                </button>
              </div>
            </div>
            <ClinicMap
              clinic={form.latitude !== null && form.longitude !== null ? { lat: form.latitude, lng: form.longitude } : null}
              onPick={setPin}
              height={260}
            />
            <p className="text-xs text-slate-500">
              {form.latitude !== null && form.longitude !== null
                ? `Pin: ${form.latitude}, ${form.longitude} - drag the pin or click the map to adjust.`
                : "Click on the map where the clinic is, or use the buttons above."}
            </p>
          </div>
          {/*
            Optional verification section: registration number, council, year and a
            document.
          */}
          <div className="sm:col-span-2 border-t border-slate-200 pt-4">
            <p className="font-semibold text-slate-800">Verification details <span className="text-xs font-normal text-slate-400">(optional for now)</span></p>
          </div>
          <div>
            <label className="label">Medical registration number</label>
            <input className="input" value={form.medicalRegistrationNumber} onChange={(e) => setForm({ ...form, medicalRegistrationNumber: e.target.value })} maxLength={80} placeholder="e.g. RMC 123456" />
          </div>
          <div>
            <label className="label">Medical council</label>
            <input className="input" value={form.medicalCouncil} onChange={(e) => setForm({ ...form, medicalCouncil: e.target.value })} maxLength={150} placeholder="e.g. Rajasthan Medical Council" />
          </div>
          <div>
            <label className="label">Registration year</label>
            <input className="input" type="number" min={1900} max={2100} value={form.registrationYear} onChange={(e) => setForm({ ...form, registrationYear: e.target.value })} placeholder="e.g. 2014" />
          </div>
          <div>
            <label className="label">Degree / registration document</label>
            {/*
              Custom upload box: the real <input type="file"> is visually hidden (sr-only)
              but stays accessible; clicking anywhere on the label opens the file picker.
            */}
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-2 transition hover:border-brand-400 hover:bg-brand-50/50">
              <Upload size={18} className="shrink-0 text-brand-600" />
              <span className="min-w-0 text-sm text-slate-600">{form.verificationDocumentName || "Upload PDF or image"}</span>
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => void selectVerificationDocument(event.target.files?.[0])} />
            </label>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Doctor photo <span className="text-rose-500">*</span></label>
            <label className="flex cursor-pointer flex-col items-start gap-3 rounded-xl border border-dashed border-slate-300 p-3 transition hover:border-brand-400 hover:bg-brand-50/50 min-[430px]:flex-row min-[430px]:items-center min-[430px]:gap-4">
              {/* Preview of the selected photo, or an upload icon when there is none yet. */}
              {form.photo ? <img src={form.photo} alt="Doctor preview" className="h-20 w-20 rounded-xl object-cover object-top" /> : <span className="grid h-20 w-20 place-items-center rounded-xl bg-slate-100 text-slate-400"><Upload size={24} /></span>}
              <span><span className="block font-semibold text-slate-700">{form.photo ? "Change photo" : "Upload doctor photo"}</span><span className="text-xs text-slate-500">JPG, PNG or WebP · maximum 8 MB</span></span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" required={!form.photo} onChange={(event) => void selectPhoto(event.target.files?.[0])} />
            </label>
          </div>
          <div className="sm:col-span-2">
            <button className="btn-primary w-full" disabled={busy}>
              {busy ? "Saving…" : editing ? "Save changes" : "Create doctor"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Doctor profile pop-up (read-only), with a button to switch to editing. */}
      <Modal open={!!viewing} onClose={() => setViewing(null)} title="Doctor profile" size="md">
        {viewing && (
          <div className="space-y-5">
            <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
              <img src={doctorPhotoByName(viewing.user.name, viewing._id, viewing.photo)} alt={viewing.user.name} className="h-24 w-24 rounded-2xl object-cover object-top" />
              <div><h3 className="text-xl font-bold text-slate-900">{viewing.user.name}</h3><p className="text-brand-600">{viewing.specialty}</p><p className="text-sm text-slate-500">{viewing.qualification}</p></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <ProfileItem icon={Mail} label="Email" value={viewing.user.email} />
              <ProfileItem icon={Phone} label="Phone" value={viewing.user.phone || "Not added"} />
              <ProfileItem icon={Award} label="Experience" value={`${viewing.experience} years`} />
              <ProfileItem icon={IndianRupee} label="Consultation fee" value={`₹${viewing.consultationFee}`} />
            </div>
            {/* Clinic details and map pin. */}
            <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm">
              <p className="flex items-center gap-1.5 font-semibold text-slate-700"><Building2 size={15} className="text-brand-600" /> {viewing.clinicName || "Clinic not added"}</p>
              {(viewing.clinicAddress || viewing.city) && <p className="text-slate-600">{[viewing.clinicAddress, viewing.city].filter(Boolean).join(", ")}</p>}
              {clinicLatLng(viewing) ? <ClinicMap clinic={clinicLatLng(viewing)} height={180} /> : <p className="text-xs font-semibold text-amber-600">Clinic location not set - edit the doctor to add it.</p>}
            </div>
            {viewing.bio && <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Bio</p><p className="mt-1 text-sm leading-6 text-slate-600">{viewing.bio}</p></div>}
            <div className="rounded-xl bg-slate-50 p-4 text-sm">
              <p className="font-semibold text-slate-700">Verification details</p>
              <p className="mt-2 text-slate-600">Registration: {viewing.medicalRegistrationNumber || "Not added"}</p>
              <p className="text-slate-600">Council: {viewing.medicalCouncil || "Not added"}</p>
              <p className="text-slate-600">Year: {viewing.registrationYear || "Not added"}</p>
              {/*
                The document is a data URL, so a normal link with the `download` attribute
                lets the admin open or save it.
              */}
              {viewing.verificationDocument && <a href={viewing.verificationDocument} download={viewing.verificationDocumentName || "doctor-document"} className="mt-3 inline-flex font-semibold text-brand-600 hover:underline">View/download document</a>}
            </div>
            <button className="btn-primary w-full" onClick={() => { const doctor = viewing; setViewing(null); openEdit(doctor); }}><Pencil size={16} /> Edit doctor</button>
          </div>
        )}
      </Modal>
    </div>
  );
}

/** Small bordered box showing one profile value with an icon and a label. */
function ProfileItem({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return <div className="rounded-xl border border-slate-200 p-3"><Icon size={16} className="text-brand-600" /><p className="mt-2 text-xs text-slate-400">{label}</p><p className="break-words font-semibold text-slate-700">{value}</p></div>;
}
