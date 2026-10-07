/**
 * pages/Notices.tsx - NOTICES & ANNOUNCEMENTS page (shared by patients and doctors).
 *
 * Shows the notices posted by the admin, newest first. The list updates live when the admin
 * posts or deletes a notice (useLive).
 */

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Megaphone } from "lucide-react";
import { api, apiError } from "../api/client";
import type { Announcement } from "../api/types";
import { SkeletonList } from "../components/ui/Skeleton";
import { EmptyState } from "../components/ui/EmptyState";
import { formatDateTime } from "../lib/format";
import { useLive } from "../context/RealtimeContext";

/** Page component. `loading` shows skeleton placeholders until the first response arrives. */
export default function Notices() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  /**
   * Fetches all notices. Returns the Promise so it can also be used by useLive for automatic
   * refreshes. Errors are shown as a red toast.
   */
  function load() {
    return api
      .get<Announcement[]>("/announcements")
      .then((res) => setItems(res.data))
      .catch((err) => toast.error(apiError(err)))
      .finally(() => setLoading(false));
  }

  // Load once when the page opens (empty dependency array).
  useEffect(() => {
    load();
  }, []);
  // Reload automatically when the server reports a notice change.
  useLive(["announcements"], load);

  if (loading) return <SkeletonList rows={3} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Notices &amp; Announcements</h1>
        <p className="text-sm text-slate-500">Latest updates from the clinic.</p>
      </div>

      {/* Empty message when there are no notices, otherwise the list. */}
      {items.length === 0 ? (
        <EmptyState icon={Megaphone} title="No announcements" message="Check back later for clinic updates." />
      ) : (
        <div className="space-y-3">
          {items.map((a, i) => (
            <div
              key={a._id}
              className="card card-hover"
              // Staggered entrance: each card starts its slide-up animation 40 ms after the
              // previous one.
              style={{ animation: "var(--animate-slide-up)", animationDelay: `${i * 40}ms` }}
            >
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <Megaphone size={18} />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-800">{a.title}</h3>
                    <span className="text-xs text-slate-400">{formatDateTime(a.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{a.message}</p>
                  <p className="mt-2 text-xs text-slate-400">Posted by {a.postedBy?.name ?? "Admin"}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
