"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Plus, Search } from "lucide-react";
import { api, mediaUrl } from "../../../lib/api/api-client";

type AdminTeam = {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  logoMediaId?: string | null;
  game: { id: string; name: string };
  region: { name: string };
  leader: { displayName: string | null; email: string };
  memberCount: number;
};

const FILTERS: [string, string][] = [
  ["ALL", ""],
  ["PENDING", "PENDING"],
  ["APPROVED", "APPROVED"],
  ["REJECTED", "REJECTED"],
];

export default function AdminTeams() {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<AdminTeam[] | null>(null);
  const [error, setError] = useState("");
  // Entry point from tournament detail: REGISTER TEAM preselects candidates.
  const [registerTo, setRegisterTo] = useState<string | null>(null);
  const [registerGame, setRegisterGame] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      const params = new URLSearchParams(window.location.search);
      setRegisterTo(params.get("registerTo"));
      setRegisterGame(params.get("game"));
      const statusParam = params.get("status");
      if (statusParam) setStatus(statusParam);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (query.trim()) params.set("search", query.trim());
    api
      .get<AdminTeam[]>(`/admin/teams?${params.toString()}`)
      .then((data) => { setItems(data); setError(""); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "LOAD FAILED"));
  }, [status, query]);

  return (
    <main className="admin-page au-page">
      <div className="at-shell">
        <header className="at-list-head">
          <div className="at-page-head">
            {registerTo && (
              <Link className="at-back" href={`/admin/tournaments/${registerTo}`}>
                <ArrowLeft size={14} /> TOURNAMENT
              </Link>
            )}
            <p className="at-eyebrow">SUPER ADMIN</p>
            <h1>Team Management</h1>
            <p className="at-sub">
              {registerTo
                ? "Pick an approved team to register into the selected tournament."
                : "Rosters, approval state, and leadership."}
            </p>
          </div>
          <Link className="at-btn at-create" href="/admin/teams/create">
            <Plus size={15} /> Create Team
          </Link>
        </header>

        <div className="au-toolbar">
          <div className="at-tabs-scroll" role="tablist" aria-label="Filter teams">
            {FILTERS.map(([label, value]) => (
              <button key={value} type="button" role="tab" aria-selected={status === value}
                className={`at-btn at-btn-sm ${status === value ? "" : "at-btn-ghost"}`}
                onClick={() => setStatus(value)}>
                {label}
              </button>
            ))}
          </div>
          <form className="au-search" onSubmit={(e) => { e.preventDefault(); setQuery(search); }}>
            <Search size={14} />
            <input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team / leader" aria-label="Search teams" />
            <button className="at-btn at-btn-sm at-btn-primary" type="submit">SEARCH</button>
          </form>
        </div>

        {error ? (
          <div className="at-state error">{error}</div>
        ) : !items ? (
          <div className="at-skeleton" />
        ) : items.length ? (
          <div className="au-table-wrap">
            <table className="au-table">
              <thead>
                <tr><th>LOGO</th><th>TEAM NAME</th><th>GAME</th><th>REGION</th><th>STATUS</th><th>LEADER</th><th>MEMBERS</th><th>CREATED</th><th></th></tr>
              </thead>
              <tbody>
                {items.map((team) => {
                  const matchesGame = !registerGame || team.game.id === registerGame;
                  return (
                    <tr key={team.id}>
                      <td>
                        {team.logoMediaId
                          ? // eslint-disable-next-line @next/next/no-img-element
                            <img src={mediaUrl(`/media/${team.logoMediaId}`) ?? undefined} alt="" width={28} height={28} style={{ objectFit: "cover", border: "1px solid var(--line)" }} />
                          : <span className="au-dim">—</span>}
                      </td>
                      <td><Link className="au-rowlink" href={`/admin/teams/${team.id}${registerTo ? `?register=${registerTo}` : ""}`}>{team.name}</Link></td>
                      <td>{team.game.name}</td>
                      <td>{team.region.name}</td>
                      <td>{team.status}</td>
                      <td>{team.leader.displayName ?? team.leader.email}</td>
                      <td>{team.memberCount}</td>
                      <td className="au-dim">{new Date(team.createdAt).toLocaleDateString("id-ID")}</td>
                      <td>
                        {registerTo && team.status === "APPROVED" && matchesGame && (
                          <Link className="at-btn at-btn-primary at-btn-sm" href={`/admin/teams/${team.id}?register=${registerTo}`}>REGISTER TEAM</Link>
                        )}
                        {registerTo && !matchesGame && <span className="au-dim">GAME MISMATCH</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="at-state">NO TEAMS MATCH</div>
        )}
      </div>
    </main>
  );
}
