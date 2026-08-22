"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { api } from "../../../lib/api/api-client";

type Tournament = {
  id: string;
  name: string;
  status: string;
  source: string;
  entryFee: string;
  prizePool: string;
  startAt: string;
  prizeVerificationStatus: string;
  competitionType: string;
  game: { name: string };
  region: { name: string };
  organizer: { email: string; profile: { displayName: string } | null } | null;
  _count: { registrations: number };
};

const tabs: [string, string][] = [
  ["ALL", ""],
  ["DRAFT", "DRAFT"],
  ["REVIEW", "SUBMITTED"],
  ["REVISION", "REVISION_REQUESTED"],
  ["APPROVED", "APPROVED"],
  ["PUBLISHED", "PUBLISHED"],
  ["COMPLETED", "COMPLETED"],
  ["REJECTED", "REJECTED"],
];

function statusTone(status: string): string {
  if (status === "SUBMITTED" || status === "IN_REVIEW") return "review";
  if (status === "REVISION_REQUESTED") return "revision";
  if (status === "APPROVED") return "approved";
  if (status === "PUBLISHED") return "published";
  if (status === "COMPLETED") return "completed";
  if (status === "REJECTED" || status === "CANCELLED") return "rejected";
  if (status === "IN_PROGRESS" || status === "REGISTRATION_CLOSED") return "live";
  return "draft";
}

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "DRAFT",
  SUBMITTED: "UNDER REVIEW",
  IN_REVIEW: "UNDER REVIEW",
  REVISION_REQUESTED: "REVISION REQUIRED",
  APPROVED: "APPROVED",
  PUBLISHED: "PUBLISHED",
  REGISTRATION_CLOSED: "REGISTRATION CLOSED",
  IN_PROGRESS: "IN PROGRESS",
  COMPLETED: "COMPLETED",
  REJECTED: "REJECTED",
  CANCELLED: "CANCELLED",
  ARCHIVED: "ARCHIVED",
};

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status.replaceAll("_", " ");
}

function shortDate(value: string): string {
  return new Date(value).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function rupiah(value: string): string {
  return `Rp ${Number(value).toLocaleString("id-ID")}`;
}

export default function AdminTournaments() {
  const [status, setStatus] = useState("");
  const [items, setItems] = useState<Tournament[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<Tournament[]>(`/admin/tournaments${status ? `?status=${status}` : ""}`)
      .then(setItems)
      .catch((cause) => setError(cause instanceof Error ? cause.message : "REVIEW QUEUE UNAVAILABLE"));
  }, [status]);

  return (
    <main className="admin-page at-page">
      <div className="at-shell">
        <header className="at-list-head">
          <div className="at-page-head">
            <p className="at-eyebrow">SUPER ADMIN</p>
            <h1>Tournament Management</h1>
            <p className="at-sub">Review, revise, approve, and publish competitions.</p>
          </div>
          <Link className="at-btn at-create" href="/admin/tournaments/create">
            <Plus size={15} /> Create Tournament
          </Link>
        </header>

      <div className="at-filter-tabs" role="tablist" aria-label="Filter tournaments">
        <div className="at-tabs-scroll">
          {tabs.map(([label, value]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={status === value}
              className={status === value ? "at-tab-active" : ""}
              onClick={() => setStatus(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

        {error ? (
          <div className="at-state error">
            <span>{error}</span>
            <button type="button" onClick={() => window.location.reload()}>
              RETRY
            </button>
          </div>
        ) : !items ? (
          <div className="at-skeleton" />
        ) : items.length ? (
          <div className="at-grid">
            {items.map((item) => {
              const creator =
                item.organizer?.profile?.displayName ??
                item.organizer?.email ??
                "SUPER ADMIN";
              return (
                <article className="at-card" key={item.id}>
                  <div className="at-card-top">
                    <span className={`at-badge at-badge-${statusTone(item.status)}`}>
                      {statusLabel(item.status)}
                    </span>
                    <span className={`at-badge at-source-${item.source.toLowerCase()}`}>
                      {item.source}
                    </span>
                  </div>
                  <h2 className="at-card-name">{item.name}</h2>
                  <p className="at-card-meta">
                    {item.game.name} <i /> {item.region.name}
                  </p>
                  <div className="at-card-stats">
                    <div className="at-stat">
                      <small>TYPE</small>
                      <b>{item.competitionType}</b>
                    </div>
                    <div className="at-stat">
                      <small>REGISTRATIONS</small>
                      <b>{item._count.registrations}</b>
                    </div>
                    <div className="at-stat">
                      <small>START</small>
                      <b>{shortDate(item.startAt)}</b>
                    </div>
                    <div className="at-stat">
                      <small>PRIZE</small>
                      <b>{rupiah(item.prizePool)}</b>
                    </div>
                  </div>
                  <div className="at-card-owner">
                    <span>{creator}</span>
                    <div className="at-card-actions">
                      <Link className="at-btn at-btn-sm at-btn-primary" href={`/admin/tournaments/${item.id}`}>
                        VIEW
                      </Link>
                      <Link className="at-btn at-btn-ghost at-btn-sm" href={`/admin/tournaments/${item.id}/edit`}>
                        EDIT
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="at-state">NO TOURNAMENTS</div>
        )}
      </div>
    </main>
  );
}
