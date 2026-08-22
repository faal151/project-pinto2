"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { api } from "../../../../../lib/api/api-client";

type Item = {
  id: string;
  name: string;
  status: string;
  registrations: { count: number };
};

export default function DeleteTournament({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const [item, setItem] = useState<Item | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void params.then(async ({ id }) => {
      try {
        setItem(await api.get<Item>(`/admin/tournaments/${id}`));
      } catch (e) {
        setError(e instanceof Error ? e.message : "LOAD FAILED");
      }
    });
  }, [params]);

  if (!item) {
    return (
      <main className="admin-page at-page">
        <div className="at-shell">
          <div className={`at-state ${error ? "error" : ""}`}>{error || "LOADING"}</div>
        </div>
      </main>
    );
  }

  const canDelete = item.status === "DRAFT" && item.registrations.count === 0;

  async function handleDelete() {
    if (!item) return;
    try {
      setBusy(true);
      await api.post(`/admin/tournaments/${item.id}/delete`, {});
      router.push("/admin/tournaments?deleted=true");
    } catch (e) {
      setError(e instanceof Error ? e.message : "DELETE FAILED");
    } finally {
      setBusy(false);
    }
  }

  if (!canDelete) {
    return (
      <main className="admin-page at-page">
        <div className="at-shell">
          <div className="at-form-head">
            <Link className="at-back" href={`/admin/tournaments/${item.id}`}>
              <ArrowLeft size={14} /> CANCEL
            </Link>
            <p className="at-eyebrow">SUPER ADMIN</p>
            <h1>Delete Tournament</h1>
          </div>
          <div className="at-state">
            <h3>Cannot Delete</h3>
            <p>TOURNAMENT_CANNOT_BE_DELETED</p>
            <p className="at-muted">
              Hard delete is only allowed for drafts with no registrations.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-page at-page">
      <div className="at-shell at-form-shell">
        <div className="at-form-head">
          <Link className="at-back" href={`/admin/tournaments/${item.id}`}>
            <ArrowLeft size={14} /> CANCEL
          </Link>
          <p className="at-eyebrow">SUPER ADMIN</p>
          <h1>Delete Tournament</h1>
        </div>

        <div className="at-confirm-box">
          <h2>DELETE TOURNAMENT?</h2>
          <p className="at-bold">{item.name}</p>
          <p className="at-warning">
            This action permanently removes this draft. All related content will be lost.
          </p>
          <div className="at-confirm-input">
            <input
              type="text"
              placeholder="Type DELETE to confirm"
              className="at-input"
            />
          </div>
          <div className="at-confirm-actions">
            <Link className="at-btn at-btn-ghost" href={`/admin/tournaments/${item.id}`}>
              CANCEL
            </Link>
            <button
              className="at-btn at-btn-danger"
              disabled={busy}
              onClick={handleDelete}
            >
              {busy ? "DELETING…" : "DELETE TOURNAMENT"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}