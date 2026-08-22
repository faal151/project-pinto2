"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Pencil } from "lucide-react";
import { api, mediaUrl } from "../../../../lib/api/api-client";
import { RegistrationWizard } from "../../_components/registration-wizard";

type TeamDetail = {
  id: string;
  name: string;
  slug: string;
  description: string;
  status: string;
  createdAt: string;
  approvedAt: string | null;
  logoUrl: string | null;
  game: { id: string; name: string };
  region: { name: string };
  leader: { accountId: string; displayName: string | null; email: string };
  memberCount: number;
  members: {
    accountId: string;
    displayName: string;
    role: string;
    joinedAt: string;
    gameProfileId: string | null;
    ign: string | null;
    primaryRole: string | null;
    tier: string | null;
    cp: number;
  }[];
  registrations: {
    id: string;
    status: string;
    paymentStatus: string;
    registeredAt: string;
    tournament: { id: string; slug: string; name: string; startAt: string; status: string; competitionType: string; game: { name: string } };
    roster: { ign: string; role: string | null; type: string }[];
  }[];
  auditHistory: {
    id: string;
    action: string;
    actorDisplayName: string;
    reason: string | null;
    createdAt: string;
  }[];
};

type Candidate = {
  gameProfileId: string;
  accountId: string;
  displayName: string;
  email: string;
  ign: string;
  primaryRole: string | null;
  tier: string | null;
  cp: number;
  currentTeam: string | null;
  eligible: boolean;
  blockReason: string | null;
};

export default function AdminTeamDetail() {
  const params = useParams<{ id: string }>();
  const teamId = params.id;
  const [team, setTeam] = useState<TeamDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);

  // Add player
  const [addOpen, setAddOpen] = useState(false);
  const [candidateSearch, setCandidateSearch] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);

  // Leadership transfer
  const [transferTarget, setTransferTarget] = useState("");
  const [transferReason, setTransferReason] = useState("");
  const [transferOpen, setTransferOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setTeam(await api.get<TeamDetail>(`/admin/teams/${teamId}`));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "LOAD FAILED");
    }
  }, [teamId]);
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      if (new URLSearchParams(window.location.search).get("register")) setWizardOpen(true);
      void load();
    });
    return () => { cancelled = true; };
  }, [load]);

  useEffect(() => {
    if (!addOpen) return;
    const timer = setTimeout(() => {
      api
        .get<Candidate[]>(`/admin/teams/${teamId}/candidate-members${candidateSearch.trim() ? `?search=${encodeURIComponent(candidateSearch.trim())}` : ""}`)
        .then(setCandidates)
        .catch(() => setCandidates([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [addOpen, candidateSearch, teamId]);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    try {
      setBusy(true); setError("");
      await action();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ACTION FAILED");
    } finally { setBusy(false); }
  }

  async function approve(action: "approve" | "reject", reason?: string) {
    await api.post(`/admin/teams/${teamId}/${action}`, reason !== undefined ? { reason } : {});
  }

  if (!team) return <main className="admin-page au-page"><div className="at-shell"><div className={`at-state ${error ? "error" : ""}`}>{error || "LOADING"}</div></div></main>;

  return (
    <main className="admin-page au-page">
      <div className="at-shell">
        <div className="at-form-nav">
          <Link className="at-back" href="/admin/teams"><ArrowLeft size={14} /> TEAMS</Link>
          <p className="at-eyebrow">SUPER ADMIN</p>
        </div>

        <section className="au-hero">
          {team.logoUrl
            ? // eslint-disable-next-line @next/next/no-img-element
              <img className="au-logo" src={mediaUrl(team.logoUrl) ?? undefined} alt={`${team.name} logo`} />
            : <span className="au-logo">LOGO</span>}
          <div className="au-hero-main">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span className={`at-badge ${team.status === "APPROVED" ? "at-badge-approved" : team.status === "PENDING" ? "at-badge-review" : "at-badge-rejected"}`}>{team.status}</span>
            </div>
            <h1>{team.name}</h1>
            <div className="au-hero-facts">
              <span>GAME <b>{team.game.name}</b></span>
              <span>REGION <b>{team.region.name}</b></span>
              <span>LEADER <b>{team.leader.displayName ?? team.leader.email}</b></span>
              <span>MEMBERS <b>{team.memberCount}</b></span>
            </div>
          </div>
          <div className="au-hero-actions">
            <Link className="at-btn at-btn-ghost" href={`/admin/teams/${team.id}/edit`}><Pencil size={14} /> EDIT TEAM</Link>
            {team.status === "PENDING" && (
              <>
                <button className="at-btn" type="button" disabled={busy} onClick={() => void run(() => approve("approve"))}>APPROVE</button>
                <button className="at-btn at-btn-danger" type="button" disabled={busy}
                  onClick={() => { const reason = window.prompt("Rejection reason (required):"); if (reason?.trim()) void run(() => approve("reject", reason)); }}>
                  REJECT
                </button>
              </>
            )}
            <button className="at-btn at-btn-primary" type="button" disabled={busy || team.status !== "APPROVED"} onClick={() => setWizardOpen(true)}>
              REGISTER TO TOURNAMENT
            </button>
          </div>
        </section>

        {error && <div className="at-error" style={{ marginBottom: 12 }}>{error}</div>}
        {team.description && <p className="au-dim" style={{ margin: "0 0 16px", fontSize: 12 }}>{team.description}</p>}

        {wizardOpen && (
          <RegistrationWizard
            teamId={team.id}
            onClose={async () => { setWizardOpen(false); await load(); }}
          />
        )}

        <section className="au-section">
          <h2>ROSTER <small>{team.memberCount} ACTIVE</small></h2>
          {team.members.map((member) => (
            <div className="au-member" key={member.accountId}>
              <div className="au-member-main">
                <b>{member.displayName}{member.ign ? ` · ${member.ign}` : ""}</b>
                <span>{[member.primaryRole, member.tier, `CP ${member.cp}`, new Date(member.joinedAt).toLocaleDateString("id-ID")].filter(Boolean).join(" · ")}</span>
              </div>
              <span className={`au-role-chip${member.role === "LEADER" ? " leader" : ""}`}>{member.role}</span>
              {member.role === "MEMBER" && (
                <button className="at-btn at-btn-danger at-btn-sm" type="button" disabled={busy}
                  onClick={() => void run(() => api.post(`/admin/teams/${teamId}/members/${member.accountId}/remove`, {}))}>
                  REMOVE
                </button>
              )}
            </div>
          ))}

          {!addOpen ? (
            <div className="au-actions-row" style={{ marginTop: 12 }}>
              <button className="at-btn at-btn-sm" type="button" onClick={() => { setAddOpen(true); setCandidates([]); }}>ADD PLAYER</button>
              <button className="at-btn at-btn-ghost at-btn-sm" type="button" onClick={() => { setTransferOpen(!transferOpen); setTransferTarget(""); }}>TRANSFER LEADERSHIP</button>
            </div>
          ) : (
            <form className="au-form" style={{ marginTop: 16 }} onSubmit={(e) => e.preventDefault()}>
              <div className="at-field"><span>ADD PLAYER <small>(SEARCH BY NAME / IGN / EMAIL)</small></span></div>
              <input value={candidateSearch} onChange={(e) => setCandidateSearch(e.target.value)} placeholder="Search players…" aria-label="Search players"
                style={{ width: "100%", minHeight: 44, border: "1px solid rgba(255,255,255,.14)", background: "rgba(0,0,0,.24)", padding: "0 12px", color: "#fff", font: "inherit", fontSize: 13 }} />
              <div className="au-eligible-list">
                {candidates.map((candidate) => (
                  <div key={candidate.gameProfileId} className="au-roster-pick">
                    <div className="au-roster-pick-main">
                      <b>{candidate.displayName} · IGN {candidate.ign}</b>
                      <span>{[candidate.primaryRole ?? "NO ROLE", candidate.tier ?? "UNRANKED", candidate.currentTeam ? `CURRENT TEAM: ${candidate.currentTeam}` : "NO ACTIVE TEAM"].join(" · ")}</span>
                    </div>
                    {candidate.eligible ? (
                      <button className="at-btn at-btn-sm" type="button" disabled={busy}
                        onClick={() => void run(async () => { await api.post(`/admin/teams/${teamId}/members`, { gameProfileId: candidate.gameProfileId }); setAddOpen(false); })}>
                        ADD
                      </button>
                    ) : (
                      <span className="au-reason" style={{ maxWidth: 280 }}>{candidate.blockReason}</span>
                    )}
                  </div>
                ))}
                {addOpen && !candidates.length && <p className="au-hint">NO PLAYERS FOUND FOR THIS GAME</p>}
              </div>
              <button className="at-btn at-btn-ghost at-btn-sm" type="button" onClick={() => setAddOpen(false)}>CLOSE</button>
            </form>
          )}

          {transferOpen && (
            <form className="au-form" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); }}>
              <div className="at-field"><span>TRANSFER LEADERSHIP</span></div>
              <div className="at-fields">
                <label className="at-field"><span>NEW LEADER (ACTIVE MEMBER)</span>
                  <select value={transferTarget} onChange={(e) => setTransferTarget(e.target.value)}>
                    <option value="">Select member</option>
                    {team.members.filter((member) => member.role === "MEMBER").map((member) => (
                      <option key={member.accountId} value={member.accountId}>{member.displayName}{member.ign ? ` · ${member.ign}` : ""}</option>
                    ))}
                  </select>
                </label>
                <label className="at-field"><span>REASON (REQUIRED)</span>
                  <input value={transferReason} onChange={(e) => setTransferReason(e.target.value)} placeholder="Why is leadership moving?" />
                </label>
              </div>
              <div className="au-actions-row">
                <button className="at-btn at-btn-sm" type="button" disabled={busy || !transferTarget || !transferReason.trim()}
                  onClick={() => void run(async () => {
                    await api.post(`/admin/teams/${teamId}/transfer-leadership`, { newLeaderAccountId: transferTarget, reason: transferReason });
                    setTransferOpen(false); setTransferReason("");
                  })}>
                  CONFIRM TRANSFER
                </button>
                <button className="at-btn at-btn-ghost at-btn-sm" type="button" onClick={() => setTransferOpen(false)}>CANCEL</button>
              </div>
            </form>
          )}
        </section>

        <section className="au-section">
          <h2>TOURNAMENT REGISTRATIONS</h2>
          {team.registrations.length ? (
            <div className="au-table-wrap">
              <table className="au-table">
                <thead><tr><th>TOURNAMENT</th><th>STATUS</th><th>ROSTER</th><th>PAYMENT</th><th>START DATE</th><th></th></tr></thead>
                <tbody>
                  {team.registrations.map((registration) => (
                    <tr key={registration.id}>
                      <td><Link className="au-rowlink" href={`/tournaments/${registration.tournament.slug}`}>{registration.tournament.name}</Link></td>
                      <td>{registration.status.replaceAll("_", " ")}</td>
                      <td className="au-dim">{registration.roster.map((entry) => entry.ign).join(", ") || `${registration.roster.length} PLAYERS`}</td>
                      <td>{registration.paymentStatus.replaceAll("_", " ")}</td>
                      <td className="au-dim">{new Date(registration.tournament.startAt).toLocaleDateString("id-ID")}</td>
                      <td><Link className="at-btn at-btn-ghost at-btn-sm" href={`/admin/registrations?search=${encodeURIComponent(registration.tournament.name)}`}>VIEW REGISTRATION</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="au-hint">NOT REGISTERED TO ANY TOURNAMENT</p>}
        </section>

        <section className="au-section">
          <h2>TEAM INFO</h2>
          <div className="au-facts">
            <div className="au-fact"><small>SLUG</small><b>{team.slug}</b></div>
            <div className="au-fact"><small>CREATED</small><b>{new Date(team.createdAt).toLocaleDateString("id-ID")}</b></div>
            <div className="au-fact"><small>APPROVED AT</small><b>{team.approvedAt ? new Date(team.approvedAt).toLocaleDateString("id-ID") : "—"}</b></div>
            <div className="au-fact"><small>GAME ID</small><b style={{ fontSize: 10 }}>{team.game.id.slice(0, 8)}…</b></div>
          </div>
        </section>

        <section className="au-section">
          <h2>AUDIT HISTORY</h2>
          {team.auditHistory.length ? team.auditHistory.map((audit) => (
            <div className="au-member" key={audit.id}>
              <div className="au-member-main">
                <b>{audit.action.replaceAll("_", " ")}</b>
                <span>{audit.actorDisplayName}{audit.reason ? ` · ${audit.reason}` : ""}</span>
              </div>
              <time className="au-dim" style={{ fontSize: 10 }}>{new Date(audit.createdAt).toLocaleString("id-ID")}</time>
            </div>
          )) : <p className="au-hint">NO AUDIT ENTRIES</p>}
        </section>
      </div>
    </main>
  );
}
