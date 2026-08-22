"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, mediaUrl } from "../../../../lib/api/api-client";

type Option = { id: string; name: string };
type CandidateUser = {
  id: string;
  email: string;
  displayName: string | null;
  gameProfiles: { id: string; ign: string; primaryRole: string | null }[];
};

export default function AdminCreateTeam() {
  const router = useRouter();
  const [games, setGames] = useState<Option[]>([]);
  const [regions, setRegions] = useState<Option[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [gameId, setGameId] = useState("");
  const [regionId, setRegionId] = useState("");
  const [leaderAccountId, setLeaderAccountId] = useState("");
  const [leaderSearch, setLeaderSearch] = useState("");
  const [candidates, setCandidates] = useState<CandidateUser[]>([]);
  const [logoId, setLogoId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<Option[]>("/games").then(setGames).catch(() => {});
    api.get<Option[]>("/regions").then(setRegions).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!gameId) { if (!cancelled) setCandidates([]); return; }
      const params = new URLSearchParams({ filter: "PLAYER", gameId });
      if (leaderSearch.trim()) params.set("search", leaderSearch.trim());
      try {
        const users = await api.get<CandidateUser[]>(`/admin/users?${params.toString()}`);
        if (!cancelled) setCandidates(users.filter((user) => user.gameProfiles.length));
      } catch {
        if (!cancelled) setCandidates([]);
      }
    })();
    return () => { cancelled = true; };
  }, [gameId, leaderSearch]);

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!/image\/(jpeg|png|webp)/.test(file.type)) return setError("ONLY JPG, PNG, OR WEBP IMAGES ARE ALLOWED.");
    if (file.size > 5 * 1024 * 1024) return setError("IMAGE MUST BE 5 MB OR SMALLER.");
    try {
      const form = new FormData();
      form.append("file", file);
      const asset = await api.upload<{ id: string; url: string }>("/media/upload", form);
      setLogoId(asset.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "UPLOAD FAILED");
    }
  }

  async function submit() {
    if (saving) return;
    try {
      setSaving(true);
      const team = await api.post<{ id: string }>("/admin/teams", {
        name, gameId, regionId, leaderAccountId,
        description: description.trim() || undefined,
        logoMediaId: logoId || null,
      });
      router.push(`/admin/teams/${team.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "CREATE FAILED");
      setSaving(false);
    }
  }

  return (
    <main className="admin-page au-page">
      <div className="at-shell">
        <div className="at-form-nav">
          <Link className="at-back" href="/admin/teams"><ArrowLeft size={14} /> TEAMS</Link>
          <p className="at-eyebrow">SUPER ADMIN</p>
        </div>
        <h1 style={{ margin: "0 0 18px", fontSize: "clamp(28px,4vw,44px)", lineHeight: 0.95, letterSpacing: "-.05em", textTransform: "uppercase" }}>Create Team</h1>
        <small className="au-hint">Admin-created teams are APPROVED immediately and audited as TEAM_ADMIN_CREATED.</small>

        <section className="au-section au-form">
          <div className="at-fields">
            <label className="at-field at-wide"><span>TEAM NAME</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Neon Vanguard" />
            </label>
          </div>
          <div className="at-fields">
            <label className="at-field"><span>GAME</span>
              <select value={gameId} onChange={(e) => { setGameId(e.target.value); setLeaderAccountId(""); }}>
                <option value="">Select game</option>
                {games.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
              </select>
            </label>
            <label className="at-field"><span>REGION</span>
              <select value={regionId} onChange={(e) => setRegionId(e.target.value)}>
                <option value="">Select region</option>
                {regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
              </select>
            </label>
          </div>
          <label className="at-field"><span>DESCRIPTION</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
          </label>
          <div className="at-field"><span>TEAM LOGO <small>(OPTIONAL — JPG / PNG / WEBP, MAX 5 MB)</small></span>
            <div className="au-actions-row">
              {logoId
                ? // eslint-disable-next-line @next/next/no-img-element
                  <img className="au-logo" src={mediaUrl(`/media/${logoId}`) ?? undefined} alt="Team logo preview" />
                : <span className="au-logo">LOGO</span>}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void pickLogo(e.target.files?.[0])} aria-label="Select logo file" />
              {logoId && <button type="button" className="at-btn at-btn-ghost at-btn-sm" onClick={() => setLogoId("")}>REMOVE LOGO</button>}
            </div>
          </div>
        </section>

        <section className="au-section au-form">
          <div className="at-field"><span>LEADER <small>(PLAYERS WITH A MATCHING GAME PROFILE ONLY)</small></span></div>
          <input value={leaderSearch} onChange={(e) => setLeaderSearch(e.target.value)} disabled={!gameId}
            placeholder={gameId ? "Search name / email / IGN" : "Pick a game first"} aria-label="Search leader" style={{ width: "100%", minHeight: 44, border: "1px solid rgba(255,255,255,.14)", background: "rgba(0,0,0,.24)", padding: "0 12px", color: "#fff", font: "inherit", fontSize: 13 }} />
          <div className="au-eligible-list">
            {candidates.slice(0, 8).map((candidate) => {
              const profile = candidate.gameProfiles[0];
              if (!profile) return null;
              return (
                <button key={candidate.id} type="button"
                  className="au-eligible-item"
                  style={{ cursor: "pointer", textAlign: "left", borderColor: leaderAccountId === candidate.id ? "var(--cyan)" : undefined }}
                  onClick={() => setLeaderAccountId(candidate.id)}>
                  <span className="au-grow">
                    <b>{candidate.displayName ?? candidate.email}</b>
                    <span className="au-dim"> · IGN {profile.ign}{profile.primaryRole ? ` · ${profile.primaryRole}` : ""}</span>
                  </span>
                  {leaderAccountId === candidate.id && <span className="au-role-chip leader">SELECTED LEADER</span>}
                </button>
              );
            })}
            {gameId && !candidates.length && <p className="au-hint">NO PLAYERS WITH AN ACTIVE GAME PROFILE FOR THIS GAME</p>}
          </div>
        </section>

        {error && <div className="at-error">{error}</div>}
        <div className="au-actions-row">
          <button className="at-btn" type="button" disabled={saving || !name.trim() || !gameId || !regionId || !leaderAccountId} onClick={() => void submit()}>
            {saving ? "Creating…" : "CREATE TEAM"}
          </button>
          <Link className="at-btn at-btn-ghost" href="/admin/teams">CANCEL</Link>
        </div>
      </div>
    </main>
  );
}
