"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../../lib/api/api-client";

type Registration = { id: string; tournament: { slug: string; name: string; game: string; startAt: string }; ign: string | null; status: string; paymentStatus: string };
export default function MyTournamentsPage() {
  const [items, setItems] = useState<Registration[] | null>(null);
  useEffect(() => { api.get<Registration[]>("/player/registrations").then(setItems).catch(() => setItems([])); }, []);
  return <main className="my-tournaments-page"><p className="eyebrow"><span /> PLAYER RECORD</p><h1>MY<br /><em>TOURNAMENTS.</em></h1>{!items ? <div className="skeleton-card" /> : items.length ? <div className="my-registration-list">{items.map((item) => <article className="my-registration glass-panel" key={item.id}><span>{item.tournament.game}</span><h2>{item.tournament.name}</h2><p>{item.ign ?? "PLAYER"} • {new Date(item.tournament.startAt).toLocaleDateString("id-ID")}</p><b>{item.status.replaceAll("_", " ")}</b><small>{item.paymentStatus.replaceAll("_", " ")}</small><Link href={`/tournaments/${item.tournament.slug}`}>VIEW TOURNAMENT</Link></article>)}</div> : <div className="discover-state">NO TOURNAMENT REGISTRATIONS YET<Link href="/tournaments">EXPLORE TOURNAMENTS</Link></div>}</main>;
}
