import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Header from "../components/Header";
import { AuthRequiredError, logout } from "../api";
import {
  changePassword,
  createDemo,
  createUser,
  deleteUser,
  giveFullAccess,
  getMe,
  listAudit,
  listEnquiries,
  listUsers,
  resetPassword,
  setEnquiryHandled,
  updateUser,
  type EnquiryRow,
  type ManagedUser,
  type Me,
  type Paged,
} from "../portalApi";
import "../portal.css";

const TABS = [
  ["users", "Users"],
  ["enquiries", "Enquiries"],
  ["demos", "Demo accounts"],
  ["audit", "Audit log"],
  ["profile", "My profile"],
] as const;

const ACTIONS: Record<string, string> = {
  login: "Signed in",
  "login.failed": "Failed sign-in",
  logout: "Signed out",
  "user.created": "User created",
  "user.updated": "User updated",
  "user.enabled": "User enabled",
  "user.disabled": "User disabled",
  "user.deleted": "User deleted",
  "password.reset": "Password reset",
  "password.changed": "Password changed",
  "enquiry.handled": "Enquiry handled",
  "enquiry.reopened": "Enquiry reopened",
  "demo.created": "Demo login created",
  "demo.upgraded": "Demo made full account",
};

const DEMO_DAYS = [1, 3, 7, 14, 30];

// The last page seen of each list, shown at once while a fresh copy loads. Cleared when the account changes.
const seen = new Map<string, Paged<unknown>>();
let seenBy = "";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Never";

const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");

/** Loads one page of a list, and sends the person to sign in if the session has ended. */
function usePaged<T>(name: string, load: (page: number) => Promise<Paged<T>>) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<T> | null>(() => (seen.get(name) as Paged<T>) ?? null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let stale = false;
    load(page).then(
      (result) => {
        if (stale) return;
        if (result.page === 1) seen.set(name, result);
        setData(result);
        setError("");
      },
      (e) => {
        if (stale) return;
        if (e instanceof AuthRequiredError) navigate("/login", { replace: true });
        else setError(messageOf(e));
      }
    );
    return () => {
      stale = true;
    };
  }, [name, load, page, version, navigate]);

  return { data, error, setError, setPage, reload: useCallback(() => setVersion((v) => v + 1), []) };
}

function Status({ error, loading, empty }: { error: string; loading: boolean; empty?: string }) {
  if (error) return <div className="notice notice-error" role="alert">{error}</div>;
  if (loading) return <p className="muted" role="status">Loading…</p>;
  if (empty) return <p className="muted">{empty}</p>;
  return null;
}

function Pager({ data, go }: { data: Paged<unknown> | null; go: (page: number) => void }) {
  if (!data || data.pages < 2) return null;
  return (
    <div className="pager">
      <button className="btn btn-ghost btn-small" disabled={data.page <= 1} onClick={() => go(data.page - 1)}>Previous</button>
      <span className="muted small">Page {data.page} of {data.pages}</span>
      <button className="btn btn-ghost btn-small" disabled={data.page >= data.pages} onClick={() => go(data.page + 1)}>Next</button>
    </div>
  );
}

function Field(props: { label: string; name: string; type?: string; defaultValue?: string | number; autoComplete?: string; hint?: string; min?: number; max?: number; required?: boolean }) {
  const { label, hint, ...input } = props;
  return (
    <div className="field">
      <label htmlFor={`p-${props.name}`}>{label}</label>
      <input id={`p-${props.name}`} required autoComplete="off" {...input} />
      {hint && <span className="muted hint">{hint}</span>}
    </div>
  );
}

/** A form that shows the server's message and blocks double submits. */
function ActionForm({ title, submit, run, cancel, children }: {
  title: string;
  submit: string;
  run: (data: FormData) => Promise<string | void>;
  cancel?: () => void;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setResult(null);
    try {
      const text = await run(new FormData(form));
      form.reset();
      if (text) setResult({ ok: true, text });
    } catch (err) {
      setResult({ ok: false, text: messageOf(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel portal-form" onSubmit={handle}>
      <h3>{title}</h3>
      <div className="form-grid">{children}</div>
      {result && <div className={`notice ${result.ok ? "" : "notice-error"}`} role="status">{result.text}</div>}
      <div className="form-actions">
        <button className="btn btn-gold btn-small" type="submit" disabled={busy}>{busy ? "Saving…" : submit}</button>
        {cancel && <button className="btn btn-ghost btn-small" type="button" onClick={cancel}>Cancel</button>}
      </div>
    </form>
  );
}

type Editing = { kind: "new" } | { kind: "edit" | "password"; user: ManagedUser } | null;

function Users({ me, demoOnly = false }: { me: Me; demoOnly?: boolean }) {
  const [term, setTerm] = useState("");
  const load = useCallback((page: number) => listUsers(page, term, demoOnly), [term, demoOnly]);
  const { data, error, setError, setPage, reload } = usePaged(demoOnly ? "demos" : "users", load);
  const [editing, setEditing] = useState<Editing>(null);
  const [saved, setSaved] = useState("");
  const [asDemo, setAsDemo] = useState(demoOnly);

  function done(text: string) {
    setEditing(null);
    setSaved(text);
    reload();
  }

  function open(next: Editing) {
    setSaved("");
    setAsDemo(demoOnly);
    setEditing(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function toggle(user: ManagedUser) {
    if (user.active && !window.confirm(`Disable ${user.username}? They will be signed out straight away.`)) return;
    try {
      await updateUser(user.id, { active: !user.active });
      done(`${user.username} is now ${user.active ? "disabled" : "enabled"}.`);
    } catch (e) {
      setError(messageOf(e));
    }
  }

  async function remove(user: ManagedUser) {
    if (!window.confirm(`Delete ${user.username} permanently? This can't be undone.`)) return;
    try {
      await deleteUser(user.id);
      done(`Deleted ${user.username}.`);
    } catch (e) {
      setError(messageOf(e));
    }
  }

  async function upgrade(user: ManagedUser) {
    if (!window.confirm(`Give ${user.username} full access? The demo limits are removed.`)) return;
    try {
      await giveFullAccess(user.id);
      done(`${user.username} now has full access.`);
    } catch (e) {
      setError(messageOf(e));
    }
  }

  return (
    <>
      <div className="portal-bar">
        <input
          type="search"
          aria-label="Search users"
          placeholder="Search name, email or username"
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setPage(1);
          }}
        />
        <button className="btn btn-gold btn-small" onClick={() => open({ kind: "new" })}>+ New user</button>
      </div>

      {editing?.kind === "new" && (
        <ActionForm
          title="Create user"
          submit="Create user"
          cancel={() => setEditing(null)}
          run={async (f) => {
            const user = await createUser({
              name: String(f.get("name")),
              email: String(f.get("email")),
              username: String(f.get("username")),
              password: String(f.get("password")),
              loginLimit: Number(f.get("loginLimit")),
              isAdmin: f.get("isAdmin") === "on",
              isDemo: f.get("isDemo") === "on",
              demoDays: Number(f.get("demoDays") ?? 7),
            });
            done(`Created ${user.username}.`);
          }}
        >
          <Field label="Name" name="name" />
          <Field label="Email" name="email" type="email" />
          <Field label="Username (login)" name="username" />
          <Field label="Password" name="password" type="password" autoComplete="new-password" hint="At least 6 characters, not a common password." />
          <Field label="Login limit" name="loginLimit" type="number" min={0} max={100} defaultValue={1} hint="Devices signed in at once. 0 = no limit." />
          <label className="check">
            <input type="checkbox" name="isDemo" checked={asDemo} onChange={(e) => setAsDemo(e.target.checked)} /> Demo account (limited access)
          </label>
          {asDemo && (
            <div className="field">
              <label htmlFor="p-demoDays">Demo length</label>
              <select id="p-demoDays" name="demoDays" defaultValue={7}>
                {DEMO_DAYS.map((d) => (
                  <option key={d} value={d}>{d} day{d === 1 ? "" : "s"}</option>
                ))}
              </select>
            </div>
          )}
          <label className="check"><input type="checkbox" name="isAdmin" /> Administrator</label>
        </ActionForm>
      )}

      {editing?.kind === "edit" && (
        <ActionForm
          key={`edit-${editing.user.id}`}
          title={`Edit ${editing.user.username}`}
          submit="Save changes"
          cancel={() => setEditing(null)}
          run={async (f) => {
            await updateUser(editing.user.id, {
              name: String(f.get("name")),
              email: String(f.get("email")),
              loginLimit: Number(f.get("loginLimit")),
            });
            done(`Saved ${editing.user.username}.`);
          }}
        >
          <Field label="Name" name="name" defaultValue={editing.user.name} />
          <Field label="Email" name="email" type="email" defaultValue={editing.user.email} required={!editing.user.demoExpires} />
          <Field label="Login limit" name="loginLimit" type="number" min={0} max={100} defaultValue={editing.user.loginLimit} hint="Devices signed in at once. 0 = no limit." />
        </ActionForm>
      )}

      {editing?.kind === "password" && (
        <ActionForm
          key={`password-${editing.user.id}`}
          title={`Reset password for ${editing.user.username}`}
          submit="Reset password"
          cancel={() => setEditing(null)}
          run={async (f) => {
            await resetPassword(editing.user.id, String(f.get("password")));
            done(`Password reset for ${editing.user.username}. Give them the new password.`);
          }}
        >
          <Field label="New password" name="password" type="password" autoComplete="new-password" hint="They are signed out on every device." />
        </ActionForm>
      )}

      {saved && <div className="notice" role="status">{saved}</div>}
      <Status error={error} loading={!data} empty={data?.count === 0 ? "No users match." : undefined} />

      {data && data.count > 0 && (
        <table className="portal-table">
          <thead>
            <tr><th>Name</th><th>Email</th><th>Login</th><th>Limit</th><th>Last login</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {data.results.map((u) => (
              <tr key={u.id} className={u.active ? "" : "off"}>
                <td data-label="Name">{u.name || "—"}</td>
                <td data-label="Email">{u.email || "—"}</td>
                <td data-label="Login"><span>{u.username}{u.isAdmin && <span className="tag">Admin</span>}{u.demoExpires && <span className="tag">Demo</span>}</span></td>
                <td data-label="Limit">{u.loginLimit || "None"}</td>
                <td data-label="Last login">{when(u.lastLogin)}</td>
                <td data-label="Status">
                  <span className={`tag ${u.active ? "ok" : "bad"}`}>{u.active ? "Active" : "Disabled"}</span>
                  {u.demoExpires && <span className="muted hint">{new Date(u.demoExpires) > new Date() ? "Ends" : "Ended"} {when(u.demoExpires)}</span>}
                </td>
                <td data-label="Actions">
                  <div className="row-actions">
                    <button onClick={() => open({ kind: "edit", user: u })}>Edit</button>
                    {u.demoExpires && <button onClick={() => upgrade(u)}>Give full access</button>}
                    {u.username !== me.username && (
                      <>
                        <button onClick={() => open({ kind: "password", user: u })}>Reset password</button>
                        <button onClick={() => toggle(u)}>{u.active ? "Disable" : "Enable"}</button>
                        <button className="danger" onClick={() => remove(u)}>Delete</button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager data={data} go={setPage} />
    </>
  );
}

/** Creates or renews the demo login for one enquiry and shows the password once. */
function DemoAccess({ enquiry, done }: { enquiry: EnquiryRow; done: () => void }) {
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [login, setLogin] = useState<{ username: string; password: string; expires: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function create() {
    setBusy(true);
    setError("");
    try {
      setLogin(await createDemo(enquiry.id, days));
      setCopied(false);
      done();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const message = login
    ? `Your Manchester EduBooks demo\nSign in: ${window.location.origin}/login\nUsername: ${login.username}\nPassword: ${login.password}\nValid until ${when(login.expires)}`
    : "";

  return (
    <div className="demo-access">
      {enquiry.demo && !login && (
        <p className="muted small">
          Demo login <b>{enquiry.demo.username}</b> {enquiry.demo.ended ? "ended" : "ends"} {when(enquiry.demo.expires)}
        </p>
      )}
      <div className="row-actions">
        <select aria-label="Demo length" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {DEMO_DAYS.map((d) => (
            <option key={d} value={d}>{d} day{d === 1 ? "" : "s"}</option>
          ))}
        </select>
        <button onClick={create} disabled={busy}>
          {busy ? "Working…" : enquiry.demo || login ? "Renew with new password" : "Create demo login"}
        </button>
      </div>
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      {login && (
        <div className="notice" role="status">
          <pre>{message}</pre>
          <p className="small muted">Send this to {enquiry.name}. The password is not shown again.</p>
          <div className="row-actions">
            <button onClick={() => navigator.clipboard.writeText(message).then(() => setCopied(true))}>
              {copied ? "Copied" : "Copy details"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Enquiries() {
  const { data, error, setError, setPage, reload } = usePaged("enquiries", listEnquiries);

  return (
    <>
      <div className="portal-bar">
        <span className="muted">{data ? `${data.count} sent from the website` : ""}</span>
        <button className="btn btn-ghost btn-small" onClick={reload}>Refresh</button>
      </div>
      <Status error={error} loading={!data} empty={data?.count === 0 ? "No enquiries yet." : undefined} />
      <div className="enquiry-list">
        {data?.results.map((q) => (
          <article key={q.id} className={`panel ${q.handled ? "off" : ""}`}>
            <header>
              <div>
                <b>{q.institution}</b>
                <span className="muted small">{q.name} · <a href={`tel:${q.phone}`}>{q.phone}</a> · {when(q.createdAt)}</span>
              </div>
              <span className={`tag ${q.handled ? "ok" : ""}`}>{q.handled ? "Handled" : "New"}</span>
            </header>
            {q.message && <p>{q.message}</p>}
            <DemoAccess enquiry={q} done={reload} />
            <button
              className="btn btn-ghost btn-small"
              onClick={() => setEnquiryHandled(q.id, !q.handled).then(reload, (e) => setError(messageOf(e)))}
            >
              {q.handled ? "Reopen" : "Mark as handled"}
            </button>
          </article>
        ))}
      </div>
      <Pager data={data} go={setPage} />
    </>
  );
}

function Audit() {
  const { data, error, setPage, reload } = usePaged("audit", listAudit);

  return (
    <>
      <div className="portal-bar">
        <span className="muted">{data ? `Latest ${data.count} entries, newest first` : ""}</span>
        <button className="btn btn-ghost btn-small" onClick={reload}>Refresh</button>
      </div>
      <Status error={error} loading={!data} empty={data?.count === 0 ? "Nothing recorded yet." : undefined} />
      {data && data.count > 0 && (
        <table className="portal-table">
          <thead>
            <tr><th>When</th><th>Who</th><th>Action</th><th>On</th><th>Detail</th><th>IP</th></tr>
          </thead>
          <tbody>
            {data.results.map((r) => (
              <tr key={r.id}>
                <td data-label="When">{when(r.at)}</td>
                <td data-label="Who">{r.actor || "—"}</td>
                <td data-label="Action">{ACTIONS[r.action] ?? r.action}</td>
                <td data-label="On">{r.target || "—"}</td>
                <td data-label="Detail">{r.detail || "—"}</td>
                <td data-label="IP">{r.ip ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager data={data} go={setPage} />
    </>
  );
}

function Profile({ me }: { me: Me }) {
  return (
    <div className="profile-grid">
      <section className="panel">
        <h3>My profile</h3>
        <dl>
          <dt>Name</dt><dd>{me.name || "—"}</dd>
          <dt>Email</dt><dd>{me.email || "—"}</dd>
          <dt>Username</dt><dd>{me.username}</dd>
          <dt>Role</dt><dd>{me.isAdmin ? "Administrator" : me.demo ? "Demo" : "User"}</dd>
        </dl>
      </section>
      {me.demo ? (
        <p className="muted">Demo access ends {when(me.demo.expires)}.</p>
      ) : (
      <ActionForm
        title="Change password"
        submit="Change password"
        run={async (f) => {
          if (f.get("new") !== f.get("confirm")) throw new Error("The two new passwords don't match.");
          await changePassword(String(f.get("current")), String(f.get("new")));
          return "Password changed. Your other devices have been signed out.";
        }}
      >
        <Field label="Current password" name="current" type="password" autoComplete="current-password" />
        <Field label="New password" name="new" type="password" autoComplete="new-password" />
        <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" />
      </ActionForm>
      )}
    </div>
  );
}

export default function Portal() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getMe().then((user) => {
      if (user.username !== seenBy) seen.clear();
      seenBy = user.username;
      setMe(user);
    }, (e) => {
      if (e instanceof AuthRequiredError) navigate("/login", { replace: true });
      else setError(messageOf(e));
    });
  }, [navigate]);

  const tabs = TABS.filter(([id]) => me?.isAdmin || id === "profile");
  const tab = tabs.find(([id]) => id === params.get("tab"))?.[0] ?? tabs[0][0];

  async function signOut() {
    await logout().catch(() => undefined);
    navigate("/login", { replace: true });
  }

  return (
    <>
      <Header
        right={
          <>
            <Link to="/builder" className="btn btn-ghost btn-small">Question builder</Link>
            <button className="btn btn-ghost btn-small" onClick={signOut}>Sign out</button>
          </>
        }
      />
      <main className="portal container">
        <h1 className="gold-text">{me?.isAdmin ? "Admin portal" : "My account"}</h1>
        {!me ? (
          <Status error={error} loading />
        ) : (
          <>
            <nav className="tabs" aria-label="Portal sections">
              {tabs.map(([id, label]) => (
                <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => setParams({ tab: id })}>
                  {label}
                </button>
              ))}
            </nav>
            {tab === "users" && <Users me={me} />}
            {tab === "enquiries" && <Enquiries />}
            {tab === "demos" && <Users key="demos" me={me} demoOnly />}
            {tab === "audit" && <Audit />}
            {tab === "profile" && <Profile me={me} />}
          </>
        )}
      </main>
    </>
  );
}
