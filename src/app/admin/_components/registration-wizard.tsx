"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../../lib/api/api-client";

type EligibleTournament = {
  id: string;
  name: string;
  game: string;
  competitionType: string;
  entryFee: string;
  registeredCount: number;
  maxParticipants: number;
  remainingSlots: number;
  registrationCloseAt: string;
  startAt: string;
};

type RosterMember = {
  gameProfileId: string;
  displayName: string;
  ign: string;
  primaryRole: string | null;
  tier: string | null;
  cp: number;
  eligible: boolean;
  ineligibleReason: string | null;
};

type Eligibility = {
  team: { id: string; name: string; game: string; status: string };
  tournament: {
    id: string;
    name: string;
    game: string;
    competitionType: string;
    tierMode: string;
    minTier: string | null;
    maxTier: string | null;
    minimumCp: number | null;
    maximumCp: number | null;
    entryFee: string;
    paid: boolean;
    registeredCount: number;
    maxParticipants: number;
    remainingSlots: number;
  };
  rosterConfig: {
    minRoster: number | null;
    maxRoster: number | null;
    mainPlayerCount: number | null;
    substituteCount: number | null;
  };
  members: RosterMember[];
  eligible: boolean;
  reasons: string[];
};

const rupiah = (value: string) => `Rp ${Number(value).toLocaleString("id-ID")}`;

export function RegistrationWizard({ teamId, onClose }: { teamId: string; onClose: () => void }) {
  const [step, setStep] = useState(1);
  const [tournaments, setTournaments] = useState<EligibleTournament[]>([]);
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [main, setMain] = useState<string[]>([]);
  const [subs, setSubs] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ status: string; paymentStatus: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<EligibleTournament[]>(`/admin/teams/${teamId}/eligible-tournaments`).then(setTournaments).catch((cause) => setError(cause instanceof Error ? cause.message : "LOAD FAILED"));
  }, [teamId]);

  const checkEligibility = useCallback(async (tournamentId: string) => {
    try {
      setError("");
      setBusy(true);
      const data = await api.get<Eligibility>(`/admin/teams/${teamId}/team-eligibility?tournamentId=${tournamentId}`);
      setEligibility(data);
      setStep(2);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ELIGIBILITY CHECK FAILED");
    } finally { setBusy(false); }
  }, [teamId]);

  function toggle(list: "main" | "subs", gameProfileId: string) {
    if (list === "main") {
      setSubs((current) => current.filter((id) => id !== gameProfileId));
      setMain((current) => current.includes(gameProfileId) ? current.filter((id) => id !== gameProfileId) : [...current, gameProfileId]);
    } else {
      setMain((current) => current.filter((id) => id !== gameProfileId));
      setSubs((current) => current.includes(gameProfileId) ? current.filter((id) => id !== gameProfileId) : [...current, gameProfileId]);
    }
  }

  async function register() {
    if (!eligibility || busy) return;
    try {
      setBusy(true); setError("");
      const created = await api.post<{ id: string; status: string; paymentStatus: string }>(`/admin/tournaments/${eligibility.tournament.id}/register-team`, {
        teamId,
        mainGameProfileIds: main,
        substituteGameProfileIds: subs,
      });
      setResult({ status: created.status, paymentStatus: created.paymentStatus });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "REGISTRATION FAILED");
    } finally { setBusy(false); }
  }

  const config = eligibility?.rosterConfig;
  const rosterFull =
    Boolean(config) &&
    main.length === (config?.mainPlayerCount ?? main.length) &&
    subs.length <= (config?.substituteCount ?? 0) &&
    main.length + subs.length >= (config?.minRoster ?? 0);

  return (
    <section className="au-section">
      <h2>REGISTER TO TOURNAMENT <button type="button" className="at-btn at-btn-ghost at-btn-sm" onClick={() => void onClose()}>CLOSE</button></h2>

      <div className="au-wizard-steps">
        {["SELECT TOURNAMENT", "CHECK ELIGIBILITY", "SELECT ROSTER", "REVIEW & REGISTER"].map((label, index) => (
          <span key={label} className={`au-wizard-step${step === index + 1 ? " current" : step > index + 1 ? " done" : ""}`}>
            {index + 1}. {label}
          </span>
        ))}
      </div>

      {error && <div className="at-error" style={{ marginBottom: 12 }}>{error}</div>}
      {result ? (
        <>
          <div className="au-ok-banner">
            REGISTRATION CREATED — STATUS {result.status.replaceAll("_", " ")} · PAYMENT {result.paymentStatus.replaceAll("_", " ")}
            {result.paymentStatus === "PENDING" && " · PAYMENT CONFIRMATION REMAINS A SEPARATE ADMIN ACTION"}
          </div>
          <div className="au-actions-row" style={{ marginTop: 12 }}>
            <Link className="at-btn at-btn-sm" href="/admin/registrations">VIEW REGISTRATIONS</Link>
            <button className="at-btn at-btn-ghost at-btn-sm" type="button" onClick={() => void onClose()}>DONE</button>
          </div>
        </>
      ) : step === 1 ? (
        <div className="au-eligible-list">
          {tournaments.map((tournament) => (
            <button key={tournament.id} type="button" className="au-eligible-item" style={{ cursor: "pointer", textAlign: "left" }}
              disabled={busy} onClick={() => void checkEligibility(tournament.id)}>
              <span className="au-grow">
                <b>{tournament.name}</b>
                <span className="au-dim"> · {tournament.game} · {tournament.competitionType}</span>
                <span className="au-dim"> · SLOTS {tournament.registeredCount}/{tournament.maxParticipants} · CLOSES {new Date(tournament.registrationCloseAt).toLocaleDateString("id-ID")}</span>
              </span>
              <b>{Number(tournament.entryFee) ? rupiah(tournament.entryFee) : "FREE"}</b>
            </button>
          ))}
          {!tournaments.length && !error && <p className="au-hint">NO ELIGIBLE TOURNAMENTS — REGISTRATION WINDOW CLOSED, WRONG GAME, SOLO EVENTS, OR ALREADY REGISTERED</p>}
        </div>
      ) : step === 2 && eligibility ? (
        <>
          <div className="au-facts">
            <div className="au-fact"><small>TEAM</small><b>{eligibility.team.name}</b></div>
            <div className="au-fact"><small>GAME</small><b>{eligibility.tournament.game}</b></div>
            <div className="au-fact"><small>TYPE</small><b>{eligibility.tournament.competitionType}</b></div>
            <div className="au-fact"><small>TIER</small><b>{eligibility.tournament.tierMode === "OPEN" ? "OPEN" : `${eligibility.tournament.minTier ?? "?"} – ${eligibility.tournament.maxTier ?? "?"}`}</b></div>
            <div className="au-fact"><small>CP</small><b>{eligibility.tournament.minimumCp ?? 0} – {eligibility.tournament.maximumCp ?? "∞"}</b></div>
            <div className="au-fact"><small>CAPACITY</small><b>{eligibility.tournament.registeredCount}/{eligibility.tournament.maxParticipants}</b></div>
            <div className="au-fact"><small>ENTRY FEE</small><b>{Number(eligibility.tournament.entryFee) ? rupiah(eligibility.tournament.entryFee) : "FREE"}</b></div>
          </div>
          {eligibility.eligible ? (
            <div className="au-ok-banner" style={{ marginTop: 12 }}>TEAM IS ELIGIBLE. CONTINUE TO ROSTER SELECTION.</div>
          ) : (
            <div className="au-reasons" style={{ marginTop: 12 }}>
              {eligibility.reasons.map((reason) => <div key={reason} className="au-reason">{reason}</div>)}
            </div>
          )}
          <div className="au-actions-row" style={{ marginTop: 12 }}>
            {eligibility.eligible && <button className="at-btn at-btn-sm" type="button" onClick={() => setStep(3)}>CONTINUE</button>}
            <button className="at-btn at-btn-ghost at-btn-sm" type="button" onClick={() => setStep(1)}>BACK</button>
          </div>
        </>
      ) : step === 3 && eligibility ? (
        <>
          <p className="au-hint">
            MAIN PLAYERS REQUIRED: {config?.mainPlayerCount ?? "—"} · SUBSTITUTES ALLOWED: {config?.substituteCount ?? 0} · ROSTER SIZE {config?.minRoster ?? 1}–{config?.maxRoster ?? "—"}
          </p>
          {eligibility.members.map((member) => {
            const isMain = main.includes(member.gameProfileId);
            const isSub = subs.includes(member.gameProfileId);
            return (
              <div key={member.gameProfileId} className={`au-roster-pick${member.eligible ? "" : " ineligible"}`}>
                <div className="au-roster-pick-main">
                  <b>{member.ign}</b>
                  <span>{[member.displayName, member.primaryRole ?? "NO ROLE", member.tier ?? "UNRANKED", `CP ${member.cp}`, member.eligible ? null : member.ineligibleReason].filter(Boolean).join(" · ")}</span>
                </div>
                {member.eligible && (
                  <div className="au-pick-btns">
                    <button type="button" className={`au-pick-btn main${isMain ? " selected" : ""}`} onClick={() => toggle("main", member.gameProfileId)}>MAIN</button>
                    {(config?.substituteCount ?? 0) > 0 && (
                      <button type="button" className={`au-pick-btn sub${isSub ? " selected" : ""}`} onClick={() => toggle("subs", member.gameProfileId)}>SUBSTITUTE</button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          <p className="au-counter">SELECTED {main.length + subs.length} · MAIN {main.length} · SUB {subs.length}</p>
          <div className="au-actions-row">
            <button className="at-btn at-btn-sm" type="button"
              disabled={!rosterFull}
              onClick={() => setStep(4)}>
              CONTINUE
            </button>
            <button className="at-btn at-btn-ghost at-btn-sm" type="button" onClick={() => setStep(2)}>BACK</button>
          </div>
        </>
      ) : step === 4 && eligibility ? (
        <>
          <div className="au-facts">
            <div className="au-fact"><small>TOURNAMENT</small><b>{eligibility.tournament.name}</b></div>
            <div className="au-fact"><small>TEAM</small><b>{eligibility.team.name}</b></div>
            <div className="au-fact"><small>MAIN PLAYERS</small><b>{main.length}</b></div>
            <div className="au-fact"><small>SUBSTITUTES</small><b>{subs.length}</b></div>
            <div className="au-fact"><small>ENTRY FEE</small><b>{Number(eligibility.tournament.entryFee) ? rupiah(eligibility.tournament.entryFee) : "FREE"}</b></div>
            <div className="au-fact"><small>AFTER REGISTER</small><b>{eligibility.tournament.paid ? "PENDING PAYMENT" : "CONFIRMED"}</b></div>
          </div>
          <p className="au-hint" style={{ marginTop: 10 }}>
            Paid tournaments stay PENDING_PAYMENT until an admin confirms payment separately.
          </p>
          <div className="au-actions-row" style={{ marginTop: 8 }}>
            <button className="at-btn" type="button" disabled={busy} onClick={() => void register()}>
              {busy ? "Registering…" : "CONFIRM REGISTRATION"}
            </button>
            <button className="at-btn at-btn-ghost" type="button" onClick={() => setStep(3)}>BACK</button>
          </div>
        </>
      ) : null}
    </section>
  );
}
