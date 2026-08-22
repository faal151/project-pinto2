"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Check, LoaderCircle } from "lucide-react";
import { ChangeEvent, useEffect, useState } from "react";
import { api } from "../../../lib/api/api-client";

type OrganizerProfile = { displayName: string; logoUrl: string | null };

export default function OrganizerProfilePage() {
  const [displayName, setDisplayName] = useState("");
  const [logoId, setLogoId] = useState("");
  const [logoPreview, setLogoPreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.get<OrganizerProfile>("/organizer/profile")
      .then((data) => {
        setDisplayName(data.displayName ?? "");
        if (data.logoUrl) setLogoPreview(`${process.env.NEXT_PUBLIC_API_BASE_URL}${data.logoUrl}`);
      })
      .catch((cause: { status?: number }) => { if (cause.status === 403) window.location.href = "/player"; })
      .finally(() => setLoading(false));
  }, []);

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!/image\/(jpeg|png|webp)/.test(file.type)) { setError("ONLY JPG, PNG, OR WEBP IMAGES ARE ALLOWED."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("IMAGE MUST BE 5 MB OR SMALLER."); return; }
    try {
      const form = new FormData();
      form.append("file", file);
      const asset = await api.upload<{ id: string; url: string }>("/media/upload", form);
      setLogoId(asset.id);
      setLogoPreview(`${process.env.NEXT_PUBLIC_API_BASE_URL}${asset.url}`);
      setSaved(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "UPLOAD FAILED");
    }
  }

  async function save() {
    if (saving) return;
    setSaving(true); setError(""); setSaved(false);
    try {
      await api.patch("/organizer/profile", { displayName, logoMediaId: logoId || undefined });
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SAVE FAILED");
    } finally { setSaving(false); }
  }

  return (
    <main className="onboard-page">
      <div className="aurora aurora-red" style={{ left: "-140px", top: "8%", right: "auto" }} />
      <header className="onboard-header">
        <Link className="team-create-back" href="/organizer"><ArrowLeft size={15} /> BACK TO ORGANIZER</Link>
        <span>ORGANIZER PROFILE</span>
      </header>
      <section className="onboard-shell team-create-shell">
        <p className="eyebrow"><span /> PUBLIC IDENTITY</p>
        <h1>Organizer<br />Profile.</h1>
        <p className="team-create-sub">This identity is shown publicly on your tournaments. Your email stays private.</p>

        {loading ? <div className="empty-card">LOADING</div> : <>
          <label className="onboard-label">
            ORGANIZER NAME
            <input value={displayName} onChange={(e) => { setDisplayName(e.target.value); setSaved(false); }} placeholder="e.g. Takengon Esports Community" maxLength={60} />
          </label>

          <label className="onboard-label">
            ORGANIZER LOGO <small>(OPTIONAL)</small>
            <span className="team-logo-row">
              {logoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="team-logo-preview" src={logoPreview} alt="Organizer logo preview" />
              ) : (
                <span className="team-logo-preview team-logo-empty">LOGO</span>
              )}
              <span className="team-logo-meta">
                JPG, PNG, or WEBP — max 5 MB
                <span className="team-logo-actions">
                  Select file
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void pickLogo(e.target.files?.[0])} />
                </span>
              </span>
            </span>
          </label>

          {error && <div className="logout-error">{error}</div>}
          {saved && !error && <div className="auth-notice success" role="status"><Check size={16} /> Profile saved.</div>}

          <button className="button team-create-submit" type="button" disabled={saving || loading} onClick={() => void save()}>
            {saving ? <><LoaderCircle className="spinner" size={16} /> Saving…</> : "SAVE PROFILE"}
          </button>
        </>}
        {!loading && logoPreview && <div className="organizer-profile-current"><Image unoptimized src={logoPreview} alt="Current organizer logo" width={40} height={40} /></div>}
      </section>
    </main>
  );
}
