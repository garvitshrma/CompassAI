import { useState } from "react";
import { ArrowLeft, ArrowRight, Compass } from "lucide-react";
import { Brand } from "./Brand";
import { request } from "./api";

export default function Account() {
  const signup = new URLSearchParams(location.search).get("mode") === "signup";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const { username, password, confirm } = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setError("");
    try {
      await request("/owner/session");
      await request("/owner/session", signup
        ? { action: "signup", username, password1: password, password2: confirm }
        : { action: "login", username, password });
      location.assign("/dashboard");
    } catch (failure) {
      setError(failure.message);
      setPending(false);
    }
  }

  return <>
    <header className="site-header frame"><Brand /><a className="back-link" href="/"><ArrowLeft size={16} /> Back to home</a></header>
    <main className="auth frame">
      <div className="auth-story"><p className="eyebrow"><Compass size={16} /> COMPASS WORKSPACE</p><h1>Your site.<br /><em>Their guide.</em></h1><p className="lede">Give your visitors a place to ask questions and a clear path to the answer.</p><div className="auth-rings" aria-hidden="true"><Compass size={200} strokeWidth={.5} /></div></div>
      <section className="auth-card"><h2>{signup ? "Create your account" : "Welcome back"}</h2><p className="muted">{signup ? "Set up an assistant for your website." : "Sign in to manage your Compass."}</p>
        <form onSubmit={submit}>
          <label>Username<input name="username" autoComplete="username" maxLength={150} required autoFocus /></label>
          <label>Password<input name="password" autoComplete={signup ? "new-password" : "current-password"} type="password" required /></label>
          {signup && <label>Confirm password<input name="confirm" autoComplete="new-password" type="password" required /></label>}
          {error && <p role="alert" className="feedback error">{error}</p>}
          <button className="button primary" disabled={pending}>{pending ? "Please wait…" : signup ? "Create account" : "Sign in"} <ArrowRight size={17} /></button>
        </form>
        <p className="auth-switch">{signup ? "Already have an account?" : "New to Compass?"} <a href={signup ? "/account" : "/account?mode=signup"}>{signup ? "Sign in" : "Create an account"}</a></p>
      </section>
    </main>
  </>;
}
