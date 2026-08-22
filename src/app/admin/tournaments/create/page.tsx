"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { api } from "../../../../lib/api/api-client";

type Option = { id: string; name: string };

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

export default function AdminCreateTournament() {
  const router = useRouter();
  const [games, setGames] = useState<Option[]>([]);
  const [regions, setRegions] = useState<Option[]>([]);
  const [data, setData] = useState<Record<string, string>>({
    name: "",
    gameId: "",
    regionId: "",
    competitionType: "SOLO",
    description: "",
    registrationOpenAt: "",
    registrationCloseAt: "",
    startAt: "",
    maxParticipants: "16",
    prizePool: "0",
    entryFee: "0",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<Option[]>("/games").then(setGames);
    api.get<Option[]>("/regions").then(setRegions);
  }, []);

  const set = (key: string, value: string) =>
    setData((current) => ({ ...current, [key]: value }));

  async function save() {
    try {
      setSaving(true);
      const item = await api.post<{ id: string }>("/admin/tournaments", {
        ...data,
        maxParticipants: Number(data.maxParticipants),
        prizePool: Number(data.prizePool),
        entryFee: Number(data.entryFee),
        registrationOpenAt: new Date(data.registrationOpenAt).toISOString(),
        registrationCloseAt: new Date(data.registrationCloseAt).toISOString(),
        startAt: new Date(data.startAt).toISOString(),
      });
      router.push(`/admin/tournaments/${item.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "NETWORK ERROR");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="admin-page at-page">
      <div className="at-shell at-form-shell">
        <div className="at-form-head">
          <div className="at-form-nav">
            <Link className="at-back" href="/admin/tournaments">
              <ArrowLeft size={14} /> TOURNAMENTS
            </Link>
            <p className="at-eyebrow">SUPER ADMIN</p>
          </div>
          <h1>Create Tournament</h1>
          <p className="at-sub">
            Admin-created tournament. Source remains ADMIN and starts as a draft.
          </p>
        </div>

        <div className="at-form-sections">
          <section className="at-form-section">
            <h2>Basic Info</h2>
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
            <h2>Schedule</h2>
            <div className="at-group">
              <span className="at-group-label">Registration Window</span>
              <div className="at-fields">
                <Field label="Opens">
                  <input
                    type="datetime-local"
                    value={data.registrationOpenAt}
                    onChange={(e) => set("registrationOpenAt", e.target.value)}
                  />
                </Field>
                <Field label="Closes">
                  <input
                    type="datetime-local"
                    value={data.registrationCloseAt}
                    onChange={(e) => set("registrationCloseAt", e.target.value)}
                  />
                </Field>
              </div>
            </div>
            <div className="at-fields">
              <Field label="Tournament Start" wide>
                <input
                  type="datetime-local"
                  value={data.startAt}
                  onChange={(e) => set("startAt", e.target.value)}
                />
              </Field>
            </div>
          </section>

          <section className="at-form-section">
            <h2>Participation</h2>
            <div className="at-fields">
              <Field label="Game">
                <select
                  value={data.gameId}
                  onChange={(e) => set("gameId", e.target.value)}
                >
                  <option value="">Select game</option>
                  {games.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Region">
                <select
                  value={data.regionId}
                  onChange={(e) => set("regionId", e.target.value)}
                >
                  <option value="">Select region</option>
                  {regions.map((region) => (
                    <option key={region.id} value={region.id}>
                      {region.name}
                    </option>
                  ))}
                </select>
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
              <Field label="Capacity">
                <input
                  type="number"
                  value={data.maxParticipants}
                  onChange={(e) => set("maxParticipants", e.target.value)}
                />
              </Field>
            </div>
          </section>

          <section className="at-form-section">
            <h2>Finance</h2>
            <div className="at-fields">
              <Field label="Prize Pool (Rp)">
                <input
                  type="number"
                  value={data.prizePool}
                  onChange={(e) => set("prizePool", e.target.value)}
                />
              </Field>
              <Field label="Entry Fee (Rp)">
                <input
                  type="number"
                  value={data.entryFee}
                  onChange={(e) => set("entryFee", e.target.value)}
                />
              </Field>
            </div>
          </section>

          {error && <div className="at-error">{error}</div>}
        </div>

        <footer className="at-form-footer">
          <Link className="at-btn at-btn-ghost" href="/admin/tournaments">
            Cancel
          </Link>
          <button
            className="at-btn"
            type="button"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? "Creating…" : "Create Tournament"}
          </button>
        </footer>
      </div>
    </main>
  );
}