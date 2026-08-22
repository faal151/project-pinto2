"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Pencil } from "lucide-react";
import { api, mediaUrl } from "../../../../lib/api/api-client";

type Audit = {
  id: string;
  action: string;
  actorDisplayName: string;
  createdAt: string;
  reason: string | null;
  changedFields: string[];
};

type Item = {
  id: string;
  name: string;
  description: string;
  status: string;
  source: string;
  prizeVerificationStatus: string;
  prizePool: string;
  entryFee: string;
  competitionType: string;
  game: { id: string; name: string };
  region: { name: string };
  organizer: { email: string | null; displayName: string | null };
  registrationOpenAt: string;
  registrationCloseAt: string;
  startAt: string;
  maxParticipants: number;
  tierMode: string;
  minTier: string | null;
  maxTier: string | null;
  minimumCp: number | null;
  maximumCp: number | null;
  minRoster: number | null;
  maxRoster: number | null;
  mainPlayerCount: number | null;
  substituteCount: number | null;
  platformFeeAmount: string | null;
  bannerUrl: string | null;
  posterUrl: string | null;
  organizerFeedback: string | null;
  internalAdminNote: string | null;
  auditHistory: Audit[];
};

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

const PRIZE_LABELS: Record<string, string> = {
  NOT_REQUIRED: "NOT REQUIRED",
  PENDING: "PENDING VERIFICATION",
  VERIFIED: "VERIFIED",
  REVISION_REQUESTED: "REVISION REQUIRED",
  REJECTED: "REJECTED",
};

const AUDIT_LABELS: Record<string, string> = {
  TOURNAMENT_ADMIN_CREATED: "Tournament created by admin",
  TOURNAMENT_PUBLISHED_REVISION: "Published tournament revised",
  TOURNAMENT_ADMIN_UPDATED: "Tournament updated",
  TOURNAMENT_MEDIA_UPDATED: "Tournament media updated",
  TOURNAMENT_REVISION_REQUESTED: "Revision requested",
  TOURNAMENT_REJECTED: "Tournament rejected",
  TOURNAMENT_RETURNED_TO_DRAFT: "Tournament returned to Draft",
  PRIZE_VERIFIED: "Prize verified",
  TOURNAMENT_APPROVED: "Tournament approved",
  TOURNAMENT_PUBLISHED: "Tournament published",
};

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  description: "Description",
  prizePool: "Prize Pool",
  entryFee: "Entry Fee",
  registrationOpenAt: "Registration Opens",
  registrationCloseAt: "Registration Closes",
  startAt: "Start Date",
  maxParticipants: "Capacity",
  competitionType: "Competition Type",
  gameId: "Game",
  regionId: "Region",
  tierMode: "Tier Mode",
  minTierId: "Min Tier",
  maxTierId: "Max Tier",
  minimumCp: "Min CP",
  maximumCp: "Max CP",
  minRoster: "Min Roster",
  maxRoster: "Max Roster",
  mainPlayerCount: "Main Players",
  substituteCount: "Substitutes",
  bannerMediaId: "Banner",
  posterMediaId: "Poster",
};

function rupiah(value: string): string {
  return `Rp ${Number(value).toLocaleString("id-ID")}`;
}

function shortDate(value: string): string {
  return new Date(value).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function dateTime(value: string): string {
  return new Date(value).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Fact({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="at-fact">
      <small>{label}</small>
      <b>{value}</b>
    </div>
  );
}

export default function AdminTournamentDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [item, setItem] = useState<Item | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [busy, setBusy] = useState(false);

  // Media management state
  const [mediaBusy, setMediaBusy] = useState<"banner" | "poster" | "">("");
  const [mediaReason, setMediaReason] = useState("");

  useEffect(() => {
    void params.then(async ({ id }) => {
      try {
        setItem(await api.get<Item>(`/admin/tournaments/${id}`));
      } catch (e) {
        setError(e instanceof Error ? e.message : "LOAD FAILED");
      }
    });
  }, [params]);

  async function action(path: string, needsReason = false) {
    if (!item || busy) return;
    if (needsReason && !reason.trim()) {
      setError("FEEDBACK IS REQUIRED");
      return;
    }
    try {
      setBusy(true);
      await api.post(`/admin/tournaments/${item.id}/${path}`, {
        reason,
        internalAdminNote: note,
      });
      setItem(await api.get<Item>(`/admin/tournaments/${item.id}`));
      setReason("");
      setNote("");
      setError("");
      if (path === "return-to-draft") setFlash("TOURNAMENT RETURNED TO DRAFT");
    } catch (e) {
      setError(e instanceof Error ? e.message : "ACTION FAILED");
    } finally {
      setBusy(false);
    }
  }

  async function updateMedia(
    kind: "banner" | "poster",
    value: string | null,
  ) {
    if (!item || mediaBusy) return;
    const published = item.status === "PUBLISHED";
    if (published && !mediaReason.trim()) {
      setError("REVISION REASON IS REQUIRED FOR PUBLISHED MEDIA UPDATE");
      return;
    }
    try {
      setMediaBusy(kind);
      setError("");
      await api.patch(`/admin/tournaments/${item.id}`, {
        [kind === "banner" ? "bannerMediaId" : "posterMediaId"]: value,
        ...(published ? { reason: mediaReason.trim() } : {}),
      });
      setItem(await api.get<Item>(`/admin/tournaments/${item.id}`));
      setMediaReason("");
      setFlash("TOURNAMENT MEDIA UPDATED");
    } catch (e) {
      setError(e instanceof Error ? e.message : "MEDIA UPDATE FAILED");
    } finally {
      setMediaBusy("");
    }
  }

  async function changeMediaImage(kind: "banner" | "poster", file?: File) {
    if (!file || !item || mediaBusy) return;
    setError("");
    if (!/image\/(jpeg|png|webp)/.test(file.type)) {
      setError("ONLY JPG, PNG, OR WEBP IMAGES ARE ALLOWED.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("IMAGE MUST BE 5 MB OR SMALLER.");
      return;
    }
    try {
      const form = new FormData();
      form.append("file", file);
      const asset = await api.upload<{ id: string }>("/media/upload", form);
      await updateMedia(kind, asset.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "UPLOAD FAILED");
    }
  }

  if (!item) {
    return (
      <main className="admin-page at-page">
        <div className="at-shell">
          <div className={`at-state ${error ? "error" : ""}`}>{error || "LOADING"}</div>
        </div>
      </main>
    );
  }

   const reviewable = item.status === "SUBMITTED" || item.status === "IN_REVIEW";
   const canApprove = reviewable;
   const canPublish = item.status === "APPROVED";
   const canVerifyPrize = item.prizeVerificationStatus === "PENDING";
   const canFeedback = reviewable;
   const canReturnToDraft = item.status === "PUBLISHED";
   const hasActions = canApprove || canPublish || canVerifyPrize || canFeedback || canReturnToDraft;
  const sourceLabel =
    item.source === "ADMIN"
      ? "ADMIN CREATED"
      : "ORGANIZER SUBMISSION";
  const creator = item.organizer.displayName ?? item.organizer.email ?? "SUPER ADMIN";
  const tierRange =
    item.tierMode === "OPEN"
      ? "OPEN"
      : [item.minTier ?? "OPEN", item.maxTier ?? "OPEN"].filter(Boolean).join(" – ");
  const cpRange =
    item.minimumCp != null || item.maximumCp != null
      ? `${item.minimumCp ?? "0"} – ${item.maximumCp ?? "∞"}`
      : "ANY";

  return (
    <main className="admin-page at-page">
      <div className="at-shell">
        <header className="at-detail-head">
          <div className="at-detail-nav">
            <Link className="at-back" href="/admin/tournaments">
              <ArrowLeft size={14} /> TOURNAMENTS
            </Link>
            <p className="at-eyebrow">SUPER ADMIN</p>
          </div>
          <div className="at-detail-title">
            <div className="at-badge-row">
              <span className={`at-badge at-badge-${statusTone(item.status)}`}>
                {statusLabel(item.status)}
              </span>
              <span className={`at-badge at-source-${item.source.toLowerCase()}`}>
                {item.source}
              </span>
            </div>
            <h1>{item.name}</h1>
            <p className="at-sub">
              {item.game.name} <span className="at-muted">•</span> {item.region.name}
            </p>
          </div>
          <div className="at-detail-tools">
            <Link className="at-btn at-btn-ghost" href={`/admin/tournaments/${item.id}/edit`}>
              <Pencil size={14} /> Edit
            </Link>
            {item.competitionType !== "SOLO" && item.competitionType !== "DUO" && (
              <Link className="at-btn at-btn-primary" href={`/admin/teams?status=APPROVED&game=${item.game.id}&registerTo=${item.id}`}>
                Register Team
              </Link>
            )}
          </div>
        </header>

        {flash && (
          <div className="at-success" role="status">
            <CheckCircle2 size={14} /> {flash}
            <button type="button" aria-label="Dismiss" onClick={() => setFlash("")}>×</button>
          </div>
        )}
        {error && item && (
          <div className="at-error" role="alert">{error}</div>
        )}

        <section className="at-hero">
          <div className="at-hero-identity">
            <p className="at-eyebrow">
              {item.competitionType} <span className="at-muted">•</span> {item.game.name}
            </p>
            <h2>{item.name}</h2>
            <p>{item.region.name}</p>
          </div>
          <div className="at-hero-stat">
            <small>START</small>
            <b>{shortDate(item.startAt)}</b>
          </div>
          <div className="at-hero-stat">
            <small>CAPACITY</small>
            <b>{item.maxParticipants}</b>
          </div>
          <div className="at-hero-stat">
            <small>PRIZE</small>
            <b>{rupiah(item.prizePool)}</b>
          </div>
        </section>

        <div className="at-detail-grid">
          <div className="at-main-col">
            <section className="at-panel">
              <h2>Schedule</h2>
              <div className="at-facts">
                <Fact label="Registration Opens" value={dateTime(item.registrationOpenAt)} />
                <Fact label="Registration Closes" value={dateTime(item.registrationCloseAt)} />
                <Fact label="Tournament Start" value={dateTime(item.startAt)} />
              </div>
            </section>

            <section className="at-panel">
              <h2>Participation &amp; Eligibility</h2>
              {item.description && <p className="at-desc">{item.description}</p>}
              <div className="at-facts">
                <Fact label="Competition Type" value={item.competitionType} />
                <Fact label="Game" value={item.game.name} />
                <Fact label="Region" value={item.region.name} />
                <Fact label="Capacity" value={item.maxParticipants} />
                <Fact label="Tier Mode" value={item.tierMode} />
                <Fact label="Tier Range" value={tierRange} />
                <Fact label="CP Range" value={cpRange} />
              </div>
            </section>

            {item.competitionType !== "SOLO" && (
              <section className="at-panel">
                <h2>Roster Config</h2>
                <div className="at-facts">
                  <Fact label="Main Players" value={item.mainPlayerCount ?? "—"} />
                  <Fact label="Substitutes" value={item.substituteCount ?? "—"} />
                  <Fact label="Roster Min" value={item.minRoster ?? "—"} />
                  <Fact label="Roster Max" value={item.maxRoster ?? "—"} />
                </div>
              </section>
            )}

            <section className="at-panel">
              <h2>Finance</h2>
              <div className="at-facts">
                <Fact label="Prize Pool" value={rupiah(item.prizePool)} />
                <Fact label="Entry Fee" value={rupiah(item.entryFee)} />
                <Fact
                  label="Platform Fee"
                  value={item.platformFeeAmount == null ? "PENDING" : rupiah(item.platformFeeAmount)}
                />
                <Fact
                  label="Prize Status"
                  value={PRIZE_LABELS[item.prizeVerificationStatus] ?? item.prizeVerificationStatus}
                />
              </div>
            </section>

            <section className="at-panel">
              <h2>TOURNAMENT MEDIA</h2>
              {item.status === "PUBLISHED" && (
                <p className="at-actions-hint" style={{ textAlign: "left", marginBottom: 10 }}>
                  This tournament is published — media changes go live immediately and require a revision reason.
                </p>
              )}
              {item.status === "PUBLISHED" && (
                <label className="at-field" style={{ marginBottom: 12 }}>
                  <span>Revision Reason <span className="at-note">REQUIRED WHILE PUBLISHED</span></span>
                  <textarea
                    value={mediaReason}
                    onChange={(e) => setMediaReason(e.target.value)}
                    placeholder="e.g. Updated official poster / sponsor artwork correction"
                  />
                </label>
              )}
              <div className="at-media">
                <div className="at-media-item">
                  <small>BANNER <span style={{ color: "#6f6b73" }}>16:9 LANDSCAPE</span></small>
                  {mediaUrl(item.bannerUrl) ? (
                    <div className="at-media-frame">
                      <img src={mediaUrl(item.bannerUrl)!} alt="Banner preview" />
                    </div>
                  ) : (
                    <div className="at-media-frame">
                      <span className="at-media-empty">NO BANNER — FALLBACK IN USE</span>
                    </div>
                  )}
                  <div className="at-media-preview-actions">
                    <label className="at-btn at-btn-ghost at-btn-sm" style={{ cursor: "pointer" }}>
                      {mediaBusy === "banner" ? "UPLOADING…" : "CHANGE BANNER"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        style={{ display: "none" }}
                        disabled={!!mediaBusy}
                        onChange={(e) => {
                          void changeMediaImage("banner", e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {item.bannerUrl && (
                      <button
                        className="at-btn at-btn-danger at-btn-sm"
                        type="button"
                        disabled={!!mediaBusy || busy}
                        onClick={() => void updateMedia("banner", null)}
                      >
                        REMOVE BANNER
                      </button>
                    )}
                  </div>
                </div>
                <div className="at-media-item">
                  <small>POSTER <span style={{ color: "#6f6b73" }}>4:5 PORTRAIT</span></small>
                  {mediaUrl(item.posterUrl) ? (
                    <div className="at-media-frame poster">
                      <img src={mediaUrl(item.posterUrl)!} alt="Poster preview" />
                    </div>
                  ) : (
                    <div className="at-media-frame poster">
                      <span className="at-media-empty">NO POSTER — FALLBACK IN USE</span>
                    </div>
                  )}
                  <div className="at-media-preview-actions">
                    <label className="at-btn at-btn-ghost at-btn-sm" style={{ cursor: "pointer" }}>
                      {mediaBusy === "poster" ? "UPLOADING…" : "CHANGE POSTER"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        style={{ display: "none" }}
                        disabled={!!mediaBusy}
                        onChange={(e) => {
                          void changeMediaImage("poster", e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {item.posterUrl && (
                      <button
                        className="at-btn at-btn-danger at-btn-sm"
                        type="button"
                        disabled={!!mediaBusy || busy}
                        onClick={() => void updateMedia("poster", null)}
                      >
                        REMOVE POSTER
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>

          <aside className="at-side-col">
            <section className="at-panel">
              <h2>Source / Creator</h2>
              <div className="at-facts">
                <Fact label="Source" value={sourceLabel} />
                <Fact label="Creator" value={creator} />
                {item.organizer.email && (
                  <Fact label="Organizer Email" value={item.organizer.email} />
                )}
              </div>
            </section>

            <section className="at-panel">
              <h2>Tournament Actions</h2>
<div className="at-workflow-actions">
          <div className="at-actions-grid">
            <Link className="at-btn at-btn-ghost" href={`/admin/tournaments/${item.id}/edit`}>
              <Pencil size={14} /> EDIT TOURNAMENT
            </Link>
            {canVerifyPrize && (
              <button
                className="at-btn at-btn-ghost"
                type="button"
                disabled={busy}
                onClick={() => void action("verify-prize")}
              >
                VERIFY PRIZE
              </button>
            )}
            {canFeedback && (
              <button
                className="at-btn at-btn-amber"
                type="button"
                disabled={busy}
                onClick={() => void action("request-revision", true)}
              >
                REQUEST REVISION
              </button>
            )}
            {canApprove && (
              <button
                className="at-btn at-btn-primary"
                type="button"
                disabled={busy}
                onClick={() => void action("approve")}
              >
                APPROVE
              </button>
            )}
            {canPublish && (
              <button
                className="at-btn at-btn-ghost"
                type="button"
                disabled={busy}
                onClick={() => void action("publish")}
              >
                PUBLISH</button>
             )}
        {canReturnToDraft && (
                <button
                  className="at-btn at-btn-warning"
                  type="button"
                  disabled={busy}
                  onClick={() => void action("return-to-draft")}
                >
                  {busy ? "RETURNING…" : "RETURN TO DRAFT"}
                </button>
              )}
             {canFeedback && (
               <button
                 className="at-btn at-btn-danger"
                 type="button"
                 disabled={busy}
                 onClick={() => void action("reject", true)}
               >
                 REJECT</button>
             )}
             {!hasActions && (
               <p className="at-actions-hint">
                 No actions available for this status
               </p>
             )}
          </div>
        </div>
            </section>

            <section className="at-panel">
              <h2>REVIEW FEEDBACK</h2>
              {item.organizerFeedback && (
                <div className="at-quote-large">
                  <b>Organizer Feedback</b>
                  {item.organizerFeedback}
                </div>
              )}
              {item.internalAdminNote && (
                <div className="at-quote-large">
                  <b>Internal Admin Note <span className="at-note">ADMIN ONLY</span></b>
                  {item.internalAdminNote}
                </div>
              )}
              {canFeedback && (
                <>
                  <label className="at-field">
                    <span>Feedback / Revision Reason</span>
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Required for revision or rejection…"
                    />
                  </label>
                  <label className="at-field">
                    <span>Internal Admin Note <span className="at-note">ADMIN ONLY</span></span>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Visible to admins only…"
                    />
                  </label>
                  <div className="at-panel-actions">
                    <button
                      className="at-btn at-btn-amber"
                      type="button"
                      disabled={busy}
                      onClick={() => void action("request-revision", true)}
                    >
                      REQUEST REVISION
                    </button>
                    <button
                      className="at-btn at-btn-danger"
                      type="button"
                      disabled={busy}
                      onClick={() => void action("reject", true)}
                    >
                      Reject
                    </button>
                  </div>
                </>
              )}
              {!item.organizerFeedback && !item.internalAdminNote && !canFeedback && (
                <p className="at-timeline-empty">NO FEEDBACK ON FILE</p>
              )}
            </section>

            <section className="at-panel">
              <h2>Audit History</h2>
              {item.auditHistory.length ? (
                <div className="at-timeline">
                  {item.auditHistory.map((audit) => (
                    <div className="at-timeline-item" key={audit.id}>
                      <span className="at-timeline-dot" />
                      <div className="at-timeline-body">
                        <b>{AUDIT_LABELS[audit.action] ?? audit.action.replaceAll("_", " ")}</b>
                        <div className="at-timeline-meta">
                          <span>{audit.actorDisplayName}</span>
                          <span>•</span>
                          <time>{dateTime(audit.createdAt)}</time>
                        </div>
                        {(audit.reason || audit.changedFields.length > 0) && (
                          <div className="at-timeline-detail">
                            {audit.changedFields.length > 0 && (
                              <>
                                <span>CHANGED</span>
                                {audit.changedFields.map((field) => (
                                  <div className="at-tl-row" key={field}>
                                    <span>{FIELD_LABELS[field] ?? field}</span>
                                    <b>MODIFIED</b>
                                  </div>
                                ))}
                              </>
                            )}
                            {audit.reason && (
                              <>
                                <span>REASON</span>
                                <div className="at-tl-reason">{audit.reason}</div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="at-timeline-empty">NO AUDIT HISTORY</p>
              )}
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
