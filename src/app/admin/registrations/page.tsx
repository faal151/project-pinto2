"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "../../../lib/api/api-client";

type Registration = {
  id: string;
  tournament: { id: string; name: string; competitionType: string; startAt: string };
  participantType: "TEAM" | "PLAYER";
  participantName: string;
  game: string | null;
  ign: string | null;
  status: string;
  paymentStatus: string;
  registeredAt: string;
};

const FILTERS: [string, string][] = [
  ["ALL", ""],
  ["CONFIRMED", "CONFIRMED"],
  ["PENDING PAYMENT", "PENDING_PAYMENT"],
  ["CANCELLED", "CANCELLED"],
  ["REJECTED", "REJECTED"],
];

export default function AdminRegistrationsPage() {
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Registration[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  function load() {
    const params = new URLSearchParams();
    if (filter) params.set("filter", filter);
    if (query.trim()) params.set("search", query.trim());
    api
      .get<Registration[]>(`/admin/registrations?${params.toString()}`)
      .then((data) => { setItems(data); setError(""); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "LOAD FAILED"));
  }
  useEffect(load, [filter, query]);

  async function updatePayment(id: string, status: "CONFIRMED" | "REJECTED") {
    if (busy) return;
    try {
      setBusy(id);
      await api.post(`/admin/registrations/${id}/payment`, { status });
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "PAYMENT UPDATE FAILED");
    } finally { setBusy(""); }
  }

  return (
    <main className="admin-page au-page">
      <div className="at-shell">
        <header className="at-list-head">
          <div className="at-page-head">
            <p className="at-eyebrow">SUPER ADMIN</p>
            <h1>Registrations</h1>
            <p className="at-sub">Tournament entries, payment states, and participant rosters.</p>
          </div>
        </header>

        <div className="au-toolbar">
          <div className="at-tabs-scroll" role="tablist" aria-label="Filter registrations">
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
              placeholder="Search tournament / team / player" aria-label="Search registrations" />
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
                <tr><th>TOURNAMENT</th><th>PARTICIPANT</th><th>TYPE</th><th>GAME</th><th>STATUS</th><th>PAYMENT</th><th>REGISTERED</th><th></th></tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.tournament.name}</td>
                    <td>{item.participantName}{item.ign && item.participantType === "PLAYER" ? ` · ${item.ign}` : ""}</td>
                    <td>{item.participantType}</td>
                    <td>{item.game ?? "—"}</td>
                    <td>{item.status.replaceAll("_", " ")}</td>
                    <td>{item.paymentStatus.replaceAll("_", " ")}</td>
                    <td className="au-dim">{new Date(item.registeredAt).toLocaleDateString("id-ID")}</td>
                    <td>
                      {item.status === "PENDING_PAYMENT" && (
                        <>
                          <button className="at-btn at-btn-sm" type="button" disabled={busy === item.id} onClick={() => void updatePayment(item.id, "CONFIRMED")}>CONFIRM PAYMENT</button>
                          {" "}
                          <button className="at-btn at-btn-danger at-btn-sm" type="button" disabled={busy === item.id} onClick={() => void updatePayment(item.id, "REJECTED")}>REJECT</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="at-state">NO REGISTRATIONS MATCH</div>
        )}
      </div>
    </main>
  );
}
