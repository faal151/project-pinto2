"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { api } from "../../../../../lib/api/api-client";

type Option = { id: string; name: string };

type Item = {
  id: string;
  name: string;
  description: string;
  status: string;
  source: string;
  competitionType: string;
  game: { id: string };
  region: { id: string };
  registrationOpenAt: string;
  registrationCloseAt: string;
  startAt: string;
  maxParticipants: number;
  prizePool: string;
  entryFee: string;
  bannerMediaId: string | null;
  posterMediaId: string | null;
};

function Field({
  label,
  wide,
  children,
}: {
  label: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className={`at-field ${wide ? "at-wide" : ""}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export default function EditAdminTournament({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const [item, setItem] = useState<Item | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [games, setGames] = useState<Option[]>([]);
  const [regions, setRegions] = useState<Option[]>([]);

  useEffect(() => {
    void params.then(async ({ id }) => {
      try {
        setItem(await api.get<Item>(`/admin/tournaments/${id}`));
      } catch (e) {
        setError(e instanceof Error ? e.message : "LOAD FAILED");
      }
    });
    api.get<Option[]>("/games").then(setGames).catch(() => {});
    api.get<Option[]>("/regions").then(setRegions).catch(() => {});
  }, [params]);

  if (item === null) {
    return (
      <main className="admin-page at-page">
        <div className="at-shell">
          <div className={`at-state ${error ? "error" : ""}`}>{error || "LOADING"}</div>
        </div>
      </main>
    );
  }

  const data: Item = item;
  const set = (key: keyof Item, value: string) =>
    setItem((current) => (current ? { ...current, [key]: value } : current));
  const setSelect = (key: "game" | "region", id: string) =>
    setItem((current) => (current ? { ...current, [key]: { id } } : current));

  async function save() {
    try {
      setSaving(true);
      await api.patch(`/admin/tournaments/${data.id}`, {
        name: data.name,
        description: data.description,
        gameId: data.game.id,
        regionId: data.region.id,
        competitionType: data.competitionType,
        registrationOpenAt: new Date(data.registrationOpenAt).toISOString(),
        registrationCloseAt: new Date(data.registrationCloseAt).toISOString(),
        startAt: new Date(data.startAt).toISOString(),
        maxParticipants: Number(data.maxParticipants),
        prizePool: Number(data.prizePool),
        entryFee: Number(data.entryFee),
        reason,
      });
      router.push(`/admin/tournaments/${data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "UPDATE FAILED");
    } finally {
      setSaving(false);
    }
  }

  const published = data.status === "PUBLISHED";

  return (
    <main className="admin-page at-page">
      <div className="at-shell at-form-shell">
        <div className="at-form-head">
          <div className="at-form-nav">
            <Link className="at-back" href={`/admin/tournaments/${data.id}`}>
              <ArrowLeft size={14} /> TOURNAMENTS
            </Link>
            <p className="at-eyebrow">SUPER ADMIN</p>
          </div>
          <h1>Edit Tournament</h1>
          <p className="at-sub">
            Update tournament details. Changes are recorded in the audit history.
          </p>
        </div>

        {published && (
          <div className="at-warn">
            <b>PUBLIC TOURNAMENT</b>
            <p>
              Sensitive changes require a revision reason and will be recorded in audit
              history.
            </p>
          </div>
        )}

        <div className="at-form-sections">
          <section className="at-form-section">
            <h2>BASIC INFO</h2>
            <div className="at-fields">
              <Field label="Name" wide>
                <input value={data.name} onChange={(e) => set("name", e.target.value)} />
              </Field>
              <Field label="Description" wide>
                <textarea
                  value={data.description}
                  onChange={(e) => set("description", e.target.value)}
                />
              </Field>
            </div>
          </section>

          <section className="at-form-section">
            <h2>SCHEDULE</h2>
            <div className="at-group">
              <span className="at-group-label">Registration Window</span>
              <div className="at-fields">
                <Field label="Opens">
                  <input
                    type="datetime-local"
                    value={data.registrationOpenAt.slice(0, 16)}
                    onChange={(e) => set("registrationOpenAt", e.target.value)}
                  />
                </Field>
                <Field label="Closes">
                  <input
                    type="datetime-local"
                    value={data.registrationCloseAt.slice(0, 16)}
                    onChange={(e) => set("registrationCloseAt", e.target.value)}
                  />
                </Field>
              </div>
            </div>
            <div className="at-fields">
              <Field label="Tournament Start" wide>
                <input
                  type="datetime-local"
                  value={data.startAt.slice(0, 16)}
                  onChange={(e) => set("startAt", e.target.value)}
                />
              </Field>
            </div>
          </section>

          <section className="at-form-section">
            <h2>PARTICIPATION</h2>
            <div className="at-fields">
              <Field label="Capacity">
                <input
                  type="number"
                  value={String(data.maxParticipants)}
                  onChange={(e) => set("maxParticipants", e.target.value)}
                />
              </Field>
              <Field label="Competition Type">
                <select
                  value={data.competitionType}
                  onChange={(e) => set("competitionType", e.target.value)}
                >
                  {["SOLO", "DUO", "SQUAD", "TEAM"].map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </Field>
              <Field label="Game">
                <select value={data.game.id} onChange={(e) => setSelect("game", e.target.value)}>
                  {games.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Region">
                <select
                  value={data.region.id}
                  onChange={(e) => setSelect("region", e.target.value)}
                >
                  {regions.map((region) => (
                    <option key={region.id} value={region.id}>
                      {region.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </section>

          <section className="at-form-section">
            <h2>FINANCE</h2>
            <div className="at-fields">
              <Field label="Prize Pool (Rp)">
                <input
                  type="number"
                  value={String(data.prizePool)}
                  onChange={(e) => set("prizePool", e.target.value)}
                />
              </Field>
              <Field label="Entry Fee (Rp)">
                <input
                  type="number"
                  value={String(data.entryFee)}
                  onChange={(e) => set("entryFee", e.target.value)}
                />
              </Field>
            </div>
          </section>

          {published && (
            <section className="at-form-section">
              <h2>PUBLISHED REVISION</h2>
              <p>
                Provide the reason for this revision. It is required and will be recorded
                in the audit history.
              </p>
              <Field label="Revision Reason" wide>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Required for published tournament revision…"
                />
              </Field>
            </section>
          )}

          {error && <div className="at-error">{error}</div>}
        </div>

        <footer className="at-form-footer">
          <Link className="at-btn at-btn-ghost" href={`/admin/tournaments/${data.id}`}>
            Cancel
          </Link>
          <button
            className="at-btn"
            type="button"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </footer>
      </div>
    </main>
  );
}
