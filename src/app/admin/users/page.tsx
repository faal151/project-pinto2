"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { api } from "../../../lib/api/api-client";

type AdminUser = {
  id: string;
  email: string;
  status: string;
  createdAt: string;
  displayName: string | null;
  capabilities: string[];
  gameProfiles: { id: string; game: { name: string }; ign: string }[];
  teamMemberships: { teamId: string; teamName: string; role: string }[];
};

const FILTERS: [string, string][] = [
  ["ALL", ""],
  ["PLAYER", "PLAYER"],
  ["ORGANIZER", "ORGANIZER"],
];

export default function AdminUsers() {
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams();
    if (filter) params.set("filter", filter);
    if (query.trim()) params.set("search", query.trim());
    api
      .get<AdminUser[]>(`/admin/users?${params.toString()}`)
      .then((data) => { setItems(data); setError(""); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "LOAD FAILED"));
  }, [filter, query]);

  return (
    <main className="admin-page au-page">
      <div className="at-shell">
        <header className="at-list-head">
          <div className="at-page-head">
            <p className="at-eyebrow">SUPER ADMIN</p>
            <h1>User Management</h1>
            <p className="at-sub">Accounts, capabilities, and player game profiles.</p>
          </div>
          <Link className="at-btn at-create" href="/admin/users/create">
            <Plus size={15} /> Create User
          </Link>
        </header>

        <div className="au-toolbar">
          <div className="at-tabs-scroll" role="tablist" aria-label="Filter users">
            {FILTERS.map(([label, value]) => (
              <button key={value} type="button" role="tab" aria-selected={filter === value}
                className={`at-btn at-btn-sm ${filter === value ? "" : "at-btn-ghost"}`}
                onClick={() => setFilter(value)}>
                {label}
              </button>
            ))}
          </div>
          <form className="au-search" onSubmit={(e) => { e.preventDefault(); setQuery(search); }}>
            <Search size={14} />
            <input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name / email / IGN" aria-label="Search users" />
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
                <tr>
                  <th>DISPLAY NAME</th><th>EMAIL</th><th>CAPABILITIES</th><th>GAME PROFILES</th><th>TEAM</th><th>STATUS</th><th>CREATED</th>
                </tr>
              </thead>
              <tbody>
                {items.map((user) => (
                  <tr key={user.id}>
                    <td><Link className="au-rowlink" href={`/admin/users/${user.id}`}>{user.displayName ?? "—"}</Link></td>
                    <td>{user.email}</td>
                    <td>{user.capabilities.join(", ") || "—"}</td>
                    <td>{user.gameProfiles.map((profile) => `${profile.ign} (${profile.game.name})`).join(", ") || "—"}</td>
                    <td>{user.teamMemberships.map((membership) => membership.teamName).join(", ") || "—"}</td>
                    <td className={`au-dim`}>{user.status}</td>
                    <td className="au-dim">{new Date(user.createdAt).toLocaleDateString("id-ID")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="at-state">NO USERS MATCH</div>
        )}
      </div>
    </main>
  );
}
