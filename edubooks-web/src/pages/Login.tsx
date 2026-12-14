import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import Header from "../components/Header";
import Logo from "../components/Logo";
import { login } from "../api";
import { gsap } from "gsap";
import { useTilt } from "../motion";

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!busy) return setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(timer);
  }, [busy]);

  useTilt(".login-card", 6);

  useEffect(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from(".login-card", { rotationY: -55, x: 80, opacity: 0, transformPerspective: 1000, duration: 1, ease: "power3.out", clearProps: "transform,opacity" });
      gsap.from(".login-quote, .login-aside li", { x: -40, opacity: 0, duration: 0.7, stagger: 0.1, clearProps: "transform,opacity" });
    });
    return () => media.revert();
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }
    setBusy(true);
    try {
      await login(username.trim(), password);
      navigate("/builder", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header right={<Link to="/" className="btn btn-ghost btn-small">Back to home</Link>} />
      <main className="login-wrap container">
        <aside className="login-aside">
          <p className="login-quote">
            Your institution.
            <br />
            Your selection.
            <br />
            <span className="gold-text">Your own question bank.</span>
          </p>
          <ul>
            <li>Filter by chapter, concept, exam and difficulty</li>
            <li>Preview the book with your institution’s name</li>
            <li>Print or save as PDF</li>
          </ul>
        </aside>
        <form className="panel login-card" onSubmit={handleSubmit} noValidate autoComplete="off" data-lpignore="true" data-1p-ignore data-form-type="other">
          <div className="login-logo">
            <Logo size={72} />
          </div>
          <h2 className="gold-text">Sign in</h2>
          <p className="muted small">Use the account your institution was given.</p>

          {error && (
            <div className="notice notice-error" role="alert">
              {error}
            </div>
          )}

          <div className="field">
            <label htmlFor="l-user">Username</label>
            <input
              id="l-user"
              name="username"
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="field">
            <label htmlFor="l-pass">Password</label>
            <div className="input-affix">
              <input
                id="l-pass"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
              <button type="button" aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <button className="btn btn-gold wide" type="submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
          {slow && (
            <p className="muted small" role="status">
              The server is waking up. The first sign-in after a quiet spell can take about a minute.
            </p>
          )}
        </form>
      </main>
    </>
  );
}
