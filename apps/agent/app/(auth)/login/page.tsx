"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit() {
    setError("");
    const endpoint = mode === "login" ? "/api/auth/sign-in/email" : "/api/auth/sign-up/email";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, name }),
    });
    if (!res.ok) {
      setError("Authentication failed.");
      return;
    }
    router.push("/chat");
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md items-center px-4">
      <div className="panel w-full p-6">
        <p className="text-xs uppercase tracking-[0.2em] text-accent/70">Boop Agent</p>
        <h1 className="mt-1 text-2xl font-semibold">{mode === "login" ? "Welcome back" : "Create account"}</h1>
        <p className="mt-1 text-sm text-ink/70">Simple, private web access to your personal agent.</p>
        <div className="mt-4 space-y-2">
          {mode === "signup" ? (
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="h-11 w-full rounded-xl border border-[#d5cbbb] bg-white px-3 text-sm" />
          ) : null}
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="h-11 w-full rounded-xl border border-[#d5cbbb] bg-white px-3 text-sm" />
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="h-11 w-full rounded-xl border border-[#d5cbbb] bg-white px-3 text-sm" />
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <button onClick={() => void submit()} className="h-11 w-full rounded-xl bg-accent text-sm font-medium text-white">{mode === "login" ? "Sign in" : "Create account"}</button>
        </div>
        <button className="mt-3 text-sm text-accent" onClick={() => setMode(mode === "login" ? "signup" : "login")}>{mode === "login" ? "Need an account? Sign up" : "Already have an account? Sign in"}</button>
      </div>
    </div>
  );
}
