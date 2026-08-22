"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "../../lib/api/api-client";

type Option = { id: string; name: string };

export function TeamCreateForm() {
  const router = useRouter();
  const [games, setGames] = useState<Option[]>([]);
  const [regions, setRegions] = useState<Option[]>([]);
  const [name, setName] = useState("");
  const [gameId, setGameId] = useState("");
  const [regionId, setRegionId] = useState("");
  const [logoId, setLogoId] = useState("");
  const [logoPreview, setLogoPreview] = useState("");
  const [logoName, setLogoName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<Option[]>("/games").then(setGames).catch(() => {});
    api.get<Option[]>("/regions").then(setRegions).catch(() => {});
    api
      .get<{ gameProfiles: Option[] }>("/player/team")
      .then((data) => setGames(data.gameProfiles))
      .catch(() => {});
  }, []);

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!/image\/(jpeg|png|webp)/.test(file.type)) {
      setError("ONLY JPG, PNG, OR WEBP IMAGES ARE ALLOWED.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("IMAGE MUST BE 5 MB OR SMALLER.");
      return;
    }
    try {
      const form = new FormData();
      form.append("file", file);
      const asset = await api.upload<{ id: string; url: string }>("/media/upload", form);
      setLogoId(asset.id);
      setLogoPreview(`${process.env.NEXT_PUBLIC_API_BASE_URL}${asset.url}`);
      setLogoName(file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "UPLOAD FAILED");
    }
  }

  async function submit() {
    if (saving) return;
    try {
      setSaving(true);
      await api.post("/player/teams", { name, gameId, regionId, logoMediaId: logoId || null });
      router.push("/team");
    } catch (e) {
      setError(e instanceof Error ? e.message : "NETWORK ERROR");
      setSaving(false);
    }
  }

  return (
    <main className="onboard-page">
      <div className="aurora aurora-red" style={{ left: "-140px", top: "8%", right: "auto" }} />
      <header className="onboard-header">
        <Link className="team-create-back" href="/team">
          <ArrowLeft size={15} /> BACK TO TEAM
        </Link>
        <span>CREATE TEAM</span>
      </header>
      <section className="onboard-shell team-create-shell">
        <p className="eyebrow"><span /> BUILD YOUR SQUAD</p>
        <h1>Create<br />Team.</h1>
        <p className="team-create-sub">
          Teams need Admin approval before they can enter official tournaments.
        </p>

        <label className="onboard-label">
          TEAM NAME
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Neon Vanguard"
            maxLength={60}
          />
        </label>

        <label className="onboard-label">
          GAME
          <select value={gameId} onChange={(e) => setGameId(e.target.value)}>
            <option value="">Select game</option>
            {games.map((game) => (
              <option key={game.id} value={game.id}>
                {game.name}
              </option>
            ))}
          </select>
          <small>Only games with your active profile are listed.</small>
        </label>

        <label className="onboard-label">
          REGION
          <select value={regionId} onChange={(e) => setRegionId(e.target.value)}>
            <option value="">Select region</option>
            {regions.map((region) => (
              <option key={region.id} value={region.id}>
                {region.name}
              </option>
            ))}
          </select>
        </label>

        <label className="onboard-label">
          TEAM LOGO <small>(OPTIONAL)</small>
          <span className="team-logo-row">
            {logoPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="team-logo-preview" src={logoPreview} alt="Team logo preview" />
            ) : (
              <span className="team-logo-preview team-logo-empty">LOGO</span>
            )}
            <span className="team-logo-meta">
              {logoName || "JPG, PNG, or WEBP — max 5 MB"}
              <span className="team-logo-actions">
                Select file
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void pickLogo(e.target.files?.[0])} />
                {logoId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setLogoId("");
                      setLogoPreview("");
                      setLogoName("");
                    }}
                  >
                    Remove
                  </button>
                )}
              </span>
            </span>
          </span>
        </label>

        {error && <div className="logout-error">{error}</div>}

        <button
          className="button team-create-submit"
          type="button"
          disabled={saving || !name.trim() || !gameId || !regionId}
          onClick={() => void submit()}
        >
          {saving ? "Creating…" : "CREATE TEAM"}
        </button>
        <small className="team-create-note">You will be the LEADER of this team.</small>
      </section>
    </main>
  );
}
