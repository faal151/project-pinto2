"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, mediaUrl } from "../../../../../lib/api/api-client";

type Option = { id: string; name: string };
type TeamEdit = {
  id: string;
  name: string;
  description: string;
  logoUrl: string | null;
  game: { id: string; name: string };
  region: { id: string; name: string };
};

export default function AdminTeamEdit() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;
  const [team, setTeam] = useState<TeamEdit | null>(null);
  const [regions, setRegions] = useState<Option[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [regionId, setRegionId] = useState("");
  const [logoId, setLogoId] = useState<string | null>(null);
  const [logoDirty, setLogoDirty] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<TeamEdit>(`/admin/teams/${id}`).then((data) => {
      setTeam(data);
      setName(data.name);
      setDescription(data.description);
      setRegionId(data.region.id);
    }).catch((cause) => setError(cause instanceof Error ? cause.message : "LOAD FAILED"));
    api.get<Option[]>("/regions").then(setRegions).catch(() => {});
  }, [id]);

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!/image\/(jpeg|png|webp)/.test(file.type)) return setError("ONLY JPG, PNG, OR WEBP IMAGES ARE ALLOWED.");
    if (file.size > 5 * 1024 * 1024) return setError("IMAGE MUST BE 5 MB OR SMALLER.");
    try {
      const form = new FormData();
      form.append("file", file);
      const asset = await api.upload<{ id: string; url: string }>("/media/upload", form);
      setLogoId(asset.id);
      setLogoDirty(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "UPLOAD FAILED");
    }
  }

  async function submit() {
    if (saving) return;
    try {
      setSaving(true); setError("");
      await api.patch(`/admin/teams/${id}`, {
        name,
        description,
        regionId,
        ...(logoDirty ? { logoMediaId: logoId } : {}),
      });
      router.push(`/admin/teams/${id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE FAILED");
      setSaving(false);
    }
  }

  if (!team) return <main className="admin-page au-page"><div className="at-shell"><div className={`at-state ${error ? "error" : ""}`}>{error || "LOADING"}</div></div></main>;

  return (
    <main className="admin-page au-page">
      <div className="at-shell">
        <div className="at-form-nav">
          <Link className="at-back" href={`/admin/teams/${id}`}><ArrowLeft size={14} /> TEAM</Link>
          <p className="at-eyebrow">SUPER ADMIN</p>
        </div>
        <h1 style={{ margin: "0 0 18px", fontSize: "clamp(28px,4vw,44px)", lineHeight: 0.95, letterSpacing: "-.05em", textTransform: "uppercase" }}>Edit Team</h1>

        <section className="au-section au-form">
          <label className="at-field at-wide"><span>TEAM NAME</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </label>
          <div className="at-fields">
            <label className="at-field"><span>GAME</span>
              <input value={team.game.name} disabled />
            </label>
            <label className="at-field"><span>REGION</span>
              <select value={regionId} onChange={(e) => setRegionId(e.target.value)}>
                {regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
              </select>
            </label>
          </div>
          <label className="at-field"><span>DESCRIPTION</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
          </label>
          <div className="at-field"><span>TEAM LOGO</span>
            <div className="au-actions-row">
              {(logoDirty ? logoId : team.logoUrl)
                ? // eslint-disable-next-line @next/next/no-img-element
                  <img className="au-logo" src={(logoDirty && logoId ? mediaUrl(`/media/${logoId}`) : mediaUrl(team.logoUrl)) ?? undefined} alt="Team logo" />
                : <span className="au-logo">LOGO</span>}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void pickLogo(e.target.files?.[0])} aria-label="Select new logo file" />
              {team.logoUrl && !logoDirty && (
                <button type="button" className="at-btn at-btn-danger at-btn-sm"
                  onClick={() => { setLogoId(null); setLogoDirty(true); }}>
                  REMOVE LOGO
                </button>
              )}
              {logoDirty && (
                <button type="button" className="at-btn at-btn-ghost at-btn-sm"
                  onClick={() => { setLogoDirty(false); setLogoId(null); }}>
                  RESET LOGO CHANGE
                </button>
              )}
            </div>
          </div>
          {error && <div className="at-error">{error}</div>}
          <div className="au-actions-row">
            <button className="at-btn" type="button" disabled={saving || !name.trim()} onClick={() => void submit()}>
              {saving ? "Saving…" : "SAVE CHANGES"}
            </button>
            <Link className="at-btn at-btn-ghost" href={`/admin/teams/${id}`}>CANCEL</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
