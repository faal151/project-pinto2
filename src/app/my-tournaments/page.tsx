"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api/api-client";

type Registration = {
  id: string;
  tournament: { slug: string; name: string; game: string; startAt: string };
  ign: string | null;
  team: { name: string } | null;
  roster: { ign: string; type: string }[] | [];
  status: string;
  paymentStatus: string;
  registeredAt: string;
};

export default function MyTournamentsPage() {
  const [items, setItems] = useState<Registration[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api
      .get<Registration[]>("/player/registrations")
      .then((data) => {
        setItems(data);
        setError("");
      })
      .catch((cause) => {
        setItems([]);
        setError(cause instanceof Error ? cause.message : "REGISTRATIONS UNAVAILABLE");
      });
  }, []);

  useEffect(() => {
    load();
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  return (
    <main className="my-tournaments-page">
      <p className="eyebrow"><span /> PLAYER RECORD</p>
      <h1>MY<br /><em>TOURNAMENTS.</em></h1>
      {error && items?.length === 0 && (
        <div className="discover-state">
          {error}
          <button type="button" onClick={load}>RETRY</button>
        </div>
      )}
      {!items ? (
        <div className="skeleton-card" />
      ) : items.length ? (
        <div className="my-registration-list">
          {items.map((item) => {
            const squad = Boolean(item.team);
            const main = item.roster.filter((m) => m.type === "MAIN").length;
            const subs = item.roster.filter((m) => m.type === "SUBSTITUTE").length;
            return (
              <article className="my-registration glass-panel" key={item.id}>
                <span>{item.tournament.game} • {squad ? "SQUAD" : "SOLO"}</span>
                <h2>{item.tournament.name}</h2>
                {squad ? (
                  <>
                    <p>TEAM • {item.team!.name}</p>
                    <p>ROSTER • {main} MAIN{subs ? ` • ${subs} SUBSTITUTE${subs > 1 ? "S" : ""}` : ""}</p>
                  </>
                ) : (
                  <p>{item.ign ?? "PLAYER"} • {new Date(item.tournament.startAt).toLocaleDateString("id-ID")}</p>
                )}
                <b>{item.status.replaceAll("_", " ")}</b>
                <small>{item.paymentStatus.replaceAll("_", " ")}</small>
                <Link href={`/tournaments/${item.tournament.slug}`}>VIEW TOURNAMENT</Link>
              </article>
            );
          })}
        </div>
      ) : !error ? (
        <div className="discover-state">NO TOURNAMENT REGISTRATIONS YET<Link href="/tournaments">EXPLORE TOURNAMENTS</Link></div>
      ) : null}
    </main>
  );
}
