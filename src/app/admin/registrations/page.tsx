"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api/api-client";

type Pending = { id: string; tournament: { name: string; slug: string }; ign: string | null; email: string | null; registeredAt: string; paymentStatus: string };
export default function AdminRegistrationsPage() {
  const [items, setItems] = useState<Pending[] | null>(null); const [error, setError] = useState("");
  function load() { api.get<Pending[]>("/admin/registrations").then(setItems).catch((cause) => setError(cause instanceof Error ? cause.message : "Registration queue unavailable.")); }
  useEffect(load, []);
  async function update(id: string, status: "CONFIRMED" | "REJECTED") { await api.post(`/admin/registrations/${id}/payment`, { status }); load(); }
  return <main className="admin-page admin-registration-page"><Link href="/admin">BACK TO ADMIN</Link><h1>PAYMENT<br /><em>QUEUE.</em></h1>{error ? <div className="discover-state">{error}</div> : !items ? <div className="skeleton-card" /> : items.length ? <div className="admin-registration-list">{items.map((item) => <article className="admin-panel" key={item.id}><b>{item.tournament.name}</b><p>{item.ign ?? item.email ?? "PLAYER"} • {new Date(item.registeredAt).toLocaleString("id-ID")}</p><div><button className="button" type="button" onClick={() => update(item.id, "CONFIRMED")}>CONFIRM PAYMENT</button><button type="button" onClick={() => update(item.id, "REJECTED")}>REJECT</button></div></article>)}</div> : <div className="discover-state">NO PENDING PAYMENTS</div>}</main>;
}
