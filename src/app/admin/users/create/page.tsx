"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "../../../../lib/api/api-client";

export default function AdminCreateUser() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [player, setPlayer] = useState(true);
  const [organizer, setOrganizer] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (saving) return;
    const capabilities = [player && "PLAYER", organizer && "ORGANIZER"].filter(Boolean) as string[];
    try {
      setSaving(true);
      await api.post("/admin/users", { email, password, displayName: displayName.trim() || undefined, capabilities });
      router.push("/admin/users");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "CREATE FAILED");
      setSaving(false);
    }
  }

  return (
    <main className="admin-page au-page">
      <div className="at-shell">
        <div className="at-form-nav">
          <Link className="at-back" href="/admin/users"><ArrowLeft size={14} /> USERS</Link>
          <p className="at-eyebrow">SUPER ADMIN</p>
        </div>
        <h1 style={{ margin: "0 0 18px", fontSize: "clamp(28px,4vw,44px)", lineHeight: 0.95, letterSpacing: "-.05em", textTransform: "uppercase" }}>Create User</h1>

        <section className="au-section au-form">
          <label className="at-field">
            <span>DISPLAY NAME <small>(OPTIONAL)</small></span>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} placeholder="e.g. Rizky Pratama" />
          </label>
          <label className="at-field">
            <span>EMAIL</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="player@mail.com" autoComplete="off" />
          </label>
          <label className="at-field">
            <span>INITIAL PASSWORD</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="min. 8 characters" autoComplete="new-password" />
          </label>
          <div className="at-field">
            <span>CAPABILITY</span>
            <div className="au-checks">
              <label><input type="checkbox" checked={player} onChange={(e) => setPlayer(e.target.checked)} /> PLAYER</label>
              <label><input type="checkbox" checked={organizer} onChange={(e) => setOrganizer(e.target.checked)} /> ORGANIZER</label>
            </div>
            <small className="au-hint">Multiple capabilities allowed.</small>
          </div>
          {error && <div className="at-error">{error}</div>}
          <div className="au-actions-row">
            <button className="at-btn" type="button" disabled={saving || !email.trim() || !password} onClick={() => void submit()}>
              {saving ? "Creating…" : "CREATE USER"}
            </button>
            <Link className="at-btn at-btn-ghost" href="/admin/users">CANCEL</Link>
          </div>
          <small className="au-hint">Password stored as Argon2id hash only — never visible again after creation.</small>
        </section>
      </div>
    </main>
  );
}
