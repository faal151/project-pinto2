"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Camera, Check, ChevronLeft, LockKeyhole, LoaderCircle, ShieldCheck, Users } from "lucide-react";
import { ChangeEvent, useEffect, useState } from "react";
import { api } from "../../../lib/api/api-client";

type Data = { displayName: string; avatarUrl: string; gameId: string; ign: string; gameUid: string; primaryRole: string; secondaryRole: string; openToTeam: boolean };
type Game = { id: string; name: string; slug: string; supportsRoles: boolean; sortOrder: number };
type Role = { id: string; name: string; slug: string; sortOrder: number };
const initial: Data = { displayName: "", avatarUrl: "", gameId: "", ign: "", gameUid: "", primaryRole: "", secondaryRole: "", openToTeam: true };

export default function PlayerOnboardingPage() {
  const [step, setStep] = useState(1);
  const [data, setData] = useState<Data>(initial);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [games, setGames] = useState<Game[]>([]); const [roles, setRoles] = useState<Role[]>([]); const [catalogError, setCatalogError] = useState(""); const [catalogLoading, setCatalogLoading] = useState(true);
  const game = games.find((item) => item.id === data.gameId);
  const update = <K extends keyof Data>(key: K, value: Data[K]) => setData((current) => ({ ...current, [key]: value }));

  function next() {
    const invalid = step === 1 ? !data.displayName.trim() : step === 2 ? !game : step === 3 ? !data.ign.trim() || !data.gameUid.trim() || Boolean(game?.supportsRoles && !data.primaryRole) : false;
    if (invalid) { setError("Lengkapi field wajib untuk lanjut."); return; }
    setError(""); setStep((current) => Math.min(4, current + 1));
  }
  useEffect(() => { api.get<Game[]>("/games").then(setGames).catch(() => setCatalogError("Game catalog unavailable.")).finally(() => setCatalogLoading(false)); }, []);
  useEffect(() => { if (game?.supportsRoles) api.get<Role[]>(`/games/${game.id}/roles`).then(setRoles).catch(() => setCatalogError("Role catalog unavailable.")); }, [game?.id, game?.supportsRoles]);
  async function submit() { setLoading(true); setError(""); try { await api.post("/player/profile", { displayName: data.displayName, gameId: data.gameId, ign: data.ign, gameUid: data.gameUid || undefined, primaryRoleId: data.primaryRole || undefined, secondaryRoleId: data.secondaryRole || undefined, openToTeam: data.openToTeam }); setDone(true); } catch (cause) { setError(cause instanceof Error ? cause.message : "Profile could not be created."); } finally { setLoading(false); } }
  function avatar(event: ChangeEvent<HTMLInputElement>) { const file = event.target.files?.[0]; if (file) update("avatarUrl", URL.createObjectURL(file)); }

  return <main className="onboard-page"><div className="onboard-aurora red" /><div className="onboard-aurora cyan" />
    <header className="onboard-header"><Link href="/" aria-label="Kembali ke PINTOO"><Image src="/logotype.png" alt="PINTOO" width={148} height={42} priority /></Link><span>PLAYER IDENTITY // {String(step).padStart(2, "0")}/04</span></header>
    <section className="onboard-shell glass-panel"><div className="onboard-progress" aria-label={`Step ${step} dari 4`}><span style={{ width: `${step * 25}%` }} /></div>
      {!done && <><div className="onboard-head"><p className="eyebrow"><span /> PIN TO 0</p><h1>{["Claim your\nidentity.", "Choose your\narena.", "Set your\nloadout.", "Ready to\nenter."][step - 1]}</h1><p>{["Nama yang akan dikenali di seluruh PINTOO.", "Pilih game pertama untuk competitive journey-mu.", "Profile ini jadi rekam kompetitifmu untuk game terpilih.", "Periksa identity kompetitif pertamamu sebelum mulai."][step - 1]}</p></div>
      {step === 1 && <div className="identity-step"><label className="avatar-upload"><input type="file" accept="image/*" onChange={avatar} /><span>{data.avatarUrl ? <Image src={data.avatarUrl} alt="Avatar preview" fill sizes="92px" /> : <Camera size={21} />}</span><b>Avatar optional</b></label><label className="onboard-label">Display Name<input autoFocus value={data.displayName} onChange={(event) => update("displayName", event.target.value)} autoComplete="nickname" placeholder="Nama kamu di PINTOO" maxLength={40} /></label></div>}
      {step === 2 && (catalogLoading ? <div className="empty-card">LOADING GAMES</div> : catalogError ? <div className="onboard-error">{catalogError}</div> : <div className="game-grid">{games.map((item) => <button key={item.id} type="button" onClick={() => { update("gameId", item.id); update("primaryRole", ""); update("secondaryRole", ""); }} className={`game-choice ${data.gameId === item.id ? "selected" : ""}`}><span>{item.slug.toUpperCase()}</span><strong>{item.name}</strong><Check size={16} /></button>)}</div>)}
      {step === 3 && game && <div className="profile-step"><div className="selected-game"><span>{game.slug.slice(0,4).toUpperCase()}</span><strong>{game.name}</strong><button type="button" onClick={() => setStep(2)}>Ganti</button></div><label className="onboard-label">IGN<input autoFocus value={data.ign} onChange={(event) => update("ign", event.target.value)} placeholder="In-game name" maxLength={32} /></label><label className="onboard-label">Game UID <small><LockKeyhole size={11} /> Private</small><input value={data.gameUid} onChange={(event) => update("gameUid", event.target.value)} inputMode="numeric" placeholder="UID game kamu" maxLength={40} /></label>{game.supportsRoles && <><label className="onboard-label">Primary Role<select value={data.primaryRole} onChange={(event) => update("primaryRole", event.target.value)}><option value="">Pilih primary role</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label><label className="onboard-label">Secondary Role <small>Optional</small><select value={data.secondaryRole} onChange={(event) => update("secondaryRole", event.target.value)}><option value="">Tidak ada</option>{roles.filter((role) => role.id !== data.primaryRole).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label></>}<label className="team-toggle"><span><Users size={17} /><b>Open to Team</b><small>Player lain dapat menemukanmu untuk team.</small></span><input type="checkbox" checked={data.openToTeam} onChange={(event) => update("openToTeam", event.target.checked)} /><i /></label></div>}
      {step === 4 && game && <div className="review-card"><div className="review-avatar">{data.avatarUrl ? <Image src={data.avatarUrl} alt="Avatar" fill sizes="72px" /> : data.displayName.slice(0, 1).toUpperCase()}</div><div><span>PLAYER IDENTITY</span><h2>{data.displayName}</h2><p>UNRANKED <i /> 0 CP</p></div><dl><div><dt>Game</dt><dd>{game.name}</dd></div><div><dt>IGN</dt><dd>{data.ign}</dd></div><div><dt>Primary</dt><dd>{data.primaryRole}</dd></div><div><dt>Secondary</dt><dd>{data.secondaryRole || "-"}</dd></div><div><dt>Team status</dt><dd>{data.openToTeam ? "Open to Team" : "Private"}</dd></div></dl><p className="private-note"><LockKeyhole size={13} /> Game UID tetap private. Tidak tampil di profile publik.</p></div>}
      {error && <p className="onboard-error" role="alert">{error}</p>}<div className="onboard-actions"><button type="button" className="onboard-back" onClick={() => step > 1 ? setStep(step - 1) : undefined} disabled={step === 1}><ChevronLeft size={18} /> Back</button>{step < 4 ? <button type="button" className="button" onClick={next}>Next <ArrowRight size={17} /></button> : <button type="button" className="button" onClick={submit} disabled={loading}>{loading ? <><LoaderCircle className="spinner" size={17} /> Creating</> : <>Start my journey <ArrowRight size={17} /></>}</button>}</div></>}
      {done && <div className="onboard-success"><div><Check size={32} /></div><p className="eyebrow"><span /> IDENTITY CREATED</p><h1>Journey<br />started.</h1><p>{data.displayName}, kamu mulai sebagai UNRANKED dengan 0 CP. Legacy dibangun dari match pertama.</p><a className="button" href="#player-home">Continue to Player Home <ArrowRight size={17} /></a><small><ShieldCheck size={13} /> Player Home akan tersedia pada module berikutnya.</small></div>}
    </section>
  </main>;
}
