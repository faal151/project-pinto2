"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Eye, EyeOff, LoaderCircle, ShieldCheck } from "lucide-react";
import { FormEvent, useState } from "react";
import { api } from "../../lib/api/api-client";

type Mode = "login" | "register";
type AccountRole = "PLAYER" | "ORGANIZER";
type FormState = "idle" | "loading" | "error" | "success";

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<AccountRole | null>(null);
  const [state, setState] = useState<FormState>("idle");
  const [message, setMessage] = useState("");
  const [flipping, setFlipping] = useState(false);

  function switchAuth() {
    if (flipping) return;
    setFlipping(true);
    window.setTimeout(() => router.push(mode === "login" ? "/register" : "/login"), 260);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    setMessage("");
    if (!email || !password || (mode === "register" && (!role || password !== confirmPassword))) {
      setState("error");
      setMessage(mode === "register" && !role ? "Pilih jenis account untuk lanjut." : "Periksa email dan password kamu.");
      return;
    }
    setState("loading");
    try {
      if (mode === "register") await api.post("/auth/register", { email, password, capability: role });
      else await api.post("/auth/login", { email, password });
      const viewer = await api.get<{ account: { capabilities: AccountRole[]; adminRoles: { role: string; scopeType: string; scopeId: string | null }[] }; gameProfiles: { id: string }[] }>("/auth/me");
      setState("success");
      const player = viewer.account.capabilities.includes("PLAYER");
      const admin = viewer.account.adminRoles.some((role) => role.scopeType === "GLOBAL");
      const returnTo = new URLSearchParams(window.location.search).get("returnTo");
      const safeReturnTo = returnTo?.startsWith("/") && !returnTo.startsWith("//") ? returnTo : null;
      const next = safeReturnTo && player ? safeReturnTo : admin ? "/admin" : player ? (viewer.gameProfiles.length ? "/player" : "/onboarding/player") : "/organizer";
      setMessage(mode === "login" ? "Login berhasil." : "Account berhasil dibuat.");
      window.setTimeout(() => router.push(next), 600);
    } catch (cause) {
      setState("error");
      setMessage(cause instanceof Error ? cause.message : "Authentication failed.");
    }
  }

  const register = mode === "register";
  return <main className="auth-page"><div className="auth-aurora auth-red" /><div className="auth-aurora auth-violet" />
    <Link className="auth-back" href="/"><ArrowLeft size={16} /> Kembali ke PINTOO</Link>
    <section className={`auth-shell glass-panel auth-flip-enter ${flipping ? "auth-flip-exit" : ""}`}>
      <div className="auth-brand"><Image src="/logotype.png" alt="PINTOO" width={160} height={46} priority /><span>COMPETITIVE ACCESS</span></div>
      <div className="auth-heading"><p className="eyebrow"><span /> {register ? "JOIN THE GRID" : "WELCOME BACK"}</p><h1>{register ? "Build your\nlegacy." : "Enter the\narena."}</h1><p>{register ? "Mulai identity kompetitifmu di PINTOO." : "Masuk untuk lanjut membangun legacy."}</p></div>
      {register && !role ? <RoleSelect onSelect={setRole} /> : <form className="auth-form" onSubmit={submit} noValidate>
        {register && <div className="role-selected"><span>{role === "PLAYER" ? "PLAYER ACCOUNT" : "ORGANIZER ACCOUNT"}</span><button type="button" onClick={() => setRole(null)}>Ubah</button></div>}
        {state === "error" && <div className="auth-notice error" role="alert"><AlertCircle size={16} /> {message}</div>}
        {state === "success" && <div className="auth-notice success" role="status"><Check size={16} /> {message}</div>}
        <label>Email<input name="email" type="email" autoComplete="email" inputMode="email" placeholder="name@email.com" required disabled={state === "loading"} /></label>
        <label>Password<div className="password-field"><input name="password" type={showPassword ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} placeholder="Minimal 8 karakter" minLength={8} required disabled={state === "loading"} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
        {register && <label>Konfirmasi password<input name="confirmPassword" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Ulangi password" minLength={8} required disabled={state === "loading"} /></label>}
        {!register && <div className="auth-options"><label className="check-label"><input type="checkbox" name="remember" /> <span>Ingat session ini</span></label><a href="#forgot-password">Lupa password?</a></div>}
        {register && <label className="check-label terms"><input type="checkbox" name="terms" required /> <span>Saya setuju dengan <a href="#terms">Syarat</a> dan <a href="#privacy">Kebijakan Privasi</a> PINTOO.</span></label>}
        <button className="button auth-submit" disabled={state === "loading"} type="submit">{state === "loading" ? <><LoaderCircle className="spinner" size={17} /> Memproses</> : <>{register ? "Create account" : "Login to PINTOO"} <ArrowRight size={17} /></>}</button>
      </form>}
      <p className="auth-switch">{register ? "Sudah punya account?" : "Belum punya competitive identity?"} <button type="button" onClick={switchAuth} disabled={flipping}>{register ? "Login" : "Daftar sekarang"}</button></p>
      <p className="auth-security"><ShieldCheck size={14} /> Password diamankan server-side. Email verification belum wajib.</p>
    </section>
  </main>;
}

function RoleSelect({ onSelect }: { onSelect: (role: AccountRole) => void }) {
  return <div className="role-select"><p className="role-question">Pilih jalur pertama kamu.</p><button type="button" className="role-card" onClick={() => onSelect("PLAYER")}><span className="role-index">01</span><strong>PLAYER</strong><p>Bangun profile, ikuti tournament, kumpulkan CP, dan tinggalkan legacy.</p><ArrowRight size={18} /></button><button type="button" className="role-card organizer" onClick={() => onSelect("ORGANIZER")}><span className="role-index">02</span><strong>ORGANIZER</strong><p>Ajukan dan kelola tournament kompetitif untuk komunitasmu.</p><ArrowRight size={18} /></button></div>;
}
