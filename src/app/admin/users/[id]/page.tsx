"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "../../../../lib/api/api-client";

type Game = { id: string; name: string; supportsRoles: boolean };
type RoleOption = { id: string; name: string };
type AdminUserDetail = {
  id: string;
  email: string;
  status: string;
  createdAt: string;
  displayName: string | null;
  capabilities: string[];
  gameProfiles: {
    id: string;
    game: { id: string; name: string };
    ign: string;
    cp: number;
    tier: string | null;
    primaryRole: string | null;
    secondaryRole: string | null;
  }[];
  teamMemberships: { teamId: string; teamName: string; role: string }[];
  registrations: {
    id: string;
    tournament: { id: string; name: string; competitionType: string; startAt: string };
    ign: string | null;
    team: string | null;
    status: string;
    paymentStatus: string;
    registeredAt: string;
  }[];
};

export default function AdminUserDetail() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [editName, setEditName] = useState("");
  const [editPlayer, setEditPlayer] = useState(false);
  const [editOrganizer, setEditOrganizer] = useState(false);
  const [editStatus, setEditStatus] = useState("ACTIVE");
  const [profileGame, setProfileGame] = useState("");
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [ign, setIgn] = useState("");
  const [primaryRole, setPrimaryRole] = useState("");
  const [secondaryRole, setSecondaryRole] = useState("");

  async function refresh() {
    const data = await api.get<AdminUserDetail>(`/admin/users/${id}`);
    setUser(data);
    setEditName(data.displayName ?? "");
    setEditPlayer(data.capabilities.includes("PLAYER"));
    setEditOrganizer(data.capabilities.includes("ORGANIZER"));
    setEditStatus(data.status);
    setError("");
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await api.get<AdminUserDetail>(`/admin/users/${id}`);
        if (cancelled) return;
        setUser(data);
        setEditName(data.displayName ?? "");
        setEditPlayer(data.capabilities.includes("PLAYER"));
        setEditOrganizer(data.capabilities.includes("ORGANIZER"));
        setEditStatus(data.status);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "LOAD FAILED");
      }
    })();
    void api.get<Game[]>("/games").then((data) => { if (!cancelled) setGames(data); }).catch(() => {});
    return () => { cancelled = true; };
  }, [id]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const game = games.find((item) => item.id === profileGame);
      if (!profileGame || !game?.supportsRoles) { if (!cancelled) setRoles([]); return; }
      try {
        const data = await api.get<RoleOption[]>(`/games/${profileGame}/roles`);
        if (!cancelled) setRoles(data);
      } catch { if (!cancelled) setRoles([]); }
    })();
    return () => { cancelled = true; };
  }, [profileGame, games]);

  async function saveUser() {
    if (busy) return;
    try {
      setBusy(true);
      await api.patch(`/admin/users/${id}`, {
        displayName: editName,
        status: editStatus,
        capabilities: [editPlayer && "PLAYER", editOrganizer && "ORGANIZER"].filter(Boolean),
      });
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE FAILED");
    } finally { setBusy(false); }
  }

  async function addProfile() {
    if (busy || !profileGame || !ign.trim()) return;
    try {
      setBusy(true);
      await api.post(`/admin/users/${id}/game-profiles`, {
        gameId: profileGame,
        ign: ign.trim(),
        primaryRoleId: primaryRole || null,
        secondaryRoleId: secondaryRole || null,
      });
      setProfileGame(""); setIgn(""); setPrimaryRole(""); setSecondaryRole("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ADD PROFILE FAILED");
    } finally { setBusy(false); }
  }

  const selectedGame = games.find((item) => item.id === profileGame);
  if (!user) return <main className="admin-page au-page"><div className="at-shell"><div className={`at-state ${error ? "error" : ""}`}>{error || "LOADING"}</div></div></main>;

  return (
    <main className="admin-page au-page">
      <div className="at-shell">
        <div className="at-form-nav">
          <Link className="at-back" href="/admin/users"><ArrowLeft size={14} /> USERS</Link>
          <p className="at-eyebrow">SUPER ADMIN</p>
        </div>

        <section className="au-hero">
          <div className="au-hero-main">
            <p className="au-dim" style={{ margin: 0, fontSize: 11 }}>{user.email}</p>
            <h1>{user.displayName ?? user.email}</h1>
            <div className="au-hero-facts">
              <span>STATUS <b>{user.status}</b></span>
              <span>CAPABILITIES <b>{user.capabilities.join(", ")}</b></span>
              <span>CREATED <b>{new Date(user.createdAt).toLocaleDateString("id-ID")}</b></span>
            </div>
          </div>
        </section>

        {error && <div className="at-error" style={{ marginBottom: 14 }}>{error}</div>}

        <section className="au-section">
          <h2>EDIT USER</h2>
          <div className="au-form">
            <label className="at-field"><span>DISPLAY NAME</span>
              <input value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={60} />
            </label>
            <div className="at-field"><span>CAPABILITIES</span>
              <div className="au-checks">
                <label><input type="checkbox" checked={editPlayer} onChange={(e) => setEditPlayer(e.target.checked)} /> PLAYER</label>
                <label><input type="checkbox" checked={editOrganizer} onChange={(e) => setEditOrganizer(e.target.checked)} /> ORGANIZER</label>
              </div>
            </div>
            <label className="at-field"><span>ACCOUNT STATUS</span>
              <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                <option value="ACTIVE">ACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="DISABLED">DISABLED</option>
              </select>
            </label>
            <div className="au-actions-row">
              <button className="at-btn" type="button" disabled={busy} onClick={() => void saveUser()}>SAVE CHANGES</button>
            </div>
          </div>
        </section>

        <section className="au-section">
          <h2>GAME PROFILES <small>TIER DEFAULTS TO UNRANKED · CP 0</small></h2>
          {user.gameProfiles.length ? (
            <div className="au-table-wrap">
              <table className="au-table">
                <thead><tr><th>GAME</th><th>IGN</th><th>MAIN ROLE</th><th>SECONDARY ROLE</th><th>TIER</th><th>CP</th></tr></thead>
                <tbody>
                  {user.gameProfiles.map((profile) => (
                    <tr key={profile.id}>
                      <td>{profile.game.name}</td>
                      <td>{profile.ign}</td>
                      <td>{profile.primaryRole ?? "—"}</td>
                      <td>{profile.secondaryRole ?? "—"}</td>
                      <td className="au-dim">{profile.tier ?? "UNRANKED"}</td>
                      <td className="au-dim">{profile.cp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="au-hint">NO GAME PROFILES YET</p>
          )}
          <form className="au-form" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); void addProfile(); }}>
            <div className="at-field"><span>ADD GAME PROFILE</span></div>
            <div className="at-fields">
              <label className="at-field"><span>GAME</span>
                <select value={profileGame} onChange={(e) => { setProfileGame(e.target.value); setPrimaryRole(""); setSecondaryRole(""); }}>
                  <option value="">Select game</option>
                  {games.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
                </select>
              </label>
              <label className="at-field"><span>IGN</span>
                <input value={ign} onChange={(e) => setIgn(e.target.value)} placeholder="In-game name" />
              </label>
              {selectedGame?.supportsRoles && (
                <>
                  <label className="at-field"><span>MAIN ROLE</span>
                    <select value={primaryRole} onChange={(e) => setPrimaryRole(e.target.value)}>
                      <option value="">Select role</option>
                      {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                    </select>
                  </label>
                  <label className="at-field"><span>SECONDARY ROLE</span>
                    <select value={secondaryRole} onChange={(e) => setSecondaryRole(e.target.value)}>
                      <option value="">Select role</option>
                      {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                    </select>
                  </label>
                </>
              )}
            </div>
            <div className="au-actions-row">
              <button className="at-btn at-btn-sm" type="submit" disabled={busy || !profileGame || !ign.trim()}>ADD PROFILE</button>
            </div>
          </form>
        </section>

        <section className="au-section">
          <h2>TEAM MEMBERSHIP</h2>
          {user.teamMemberships.length ? (
            <div className="au-table-wrap">
              <table className="au-table">
                <thead><tr><th>TEAM</th><th>ROLE</th><th></th></tr></thead>
                <tbody>
                  {user.teamMemberships.map((membership) => (
                    <tr key={membership.teamId}>
                      <td>{membership.teamName}</td>
                      <td>{membership.role}</td>
                      <td><Link className="at-btn at-btn-ghost at-btn-sm" href={`/admin/teams/${membership.teamId}`}>VIEW TEAM</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="au-hint">NOT IN ANY TEAM</p>}
        </section>

        <section className="au-section">
          <h2>TOURNAMENT REGISTRATIONS</h2>
          {user.registrations.length ? (
            <div className="au-table-wrap">
              <table className="au-table">
                <thead><tr><th>TOURNAMENT</th><th>PARTICIPANT</th><th>STATUS</th><th>PAYMENT</th><th>REGISTERED</th></tr></thead>
                <tbody>
                  {user.registrations.map((registration) => (
                    <tr key={registration.id}>
                      <td>{registration.tournament.name}</td>
                      <td>{registration.team ?? registration.ign ?? "—"}</td>
                      <td>{registration.status.replaceAll("_", " ")}</td>
                      <td className="au-dim">{registration.paymentStatus.replaceAll("_", " ")}</td>
                      <td className="au-dim">{new Date(registration.registeredAt).toLocaleDateString("id-ID")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="au-hint">NO REGISTRATIONS</p>}
        </section>
      </div>
    </main>
  );
}
