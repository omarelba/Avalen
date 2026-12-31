import {replayWalkthrough} from '../Walkthrough.jsx';
import {Compass} from 'lucide-react';
import { migrateDeviceMedia, collectDeviceMedia } from "./migration.js";
import { Photo } from '../photo.jsx';
import { wearablesEnabled } from '../features.js';
import React, { useEffect, useState } from "react";
import { ArrowLeft, Check, ClipboardPaste, Clock3, Download, Languages, LogOut, UserMinus } from "lucide-react";
import { SampleDemo, demoStatus } from "../SampleDemo.jsx";

import { track } from "../analytics.js";
import { successHaptic } from "../haptics.js";
import { download } from "../store.js";
import { Button, Field, PasswordField, Notice, Modal, SectionHead } from "../ui.jsx";
import { leaveBoot } from "../BrandMark.jsx";
import {
  acceptConnection,
  connection,
  connectedMode,
  hasPendingChanges,
  nativeApp,
  request,
  unsavedAction,
} from "./connection.js";
import { LANGUAGES, language, lines, setLanguage, t } from '../i18n.js';
// The way into a connected workspace: sign in, create a coach account, or join a
// coach with their code. Invitation links and the original owner setup still work.
// Changing language reloads the app; the screen and what was typed (never the
// password) are kept for that one reload.
const DRAFT = "avalen.account.draft";
const readDraft = () => {
  try { const value = JSON.parse(sessionStorage.getItem(DRAFT) || "null"); sessionStorage.removeItem(DRAFT); return value || {}; }
  catch { return {}; }
};
const draft = typeof sessionStorage === "undefined" ? {} : readDraft();
const startMode = () => (new URLSearchParams(location.search).has("invite") ? "join" : draft.mode || "welcome");
// A code from a shared link (…?code=ABC-234) is filled in on the code step.
const linkCode = () => new URLSearchParams(location.search).get("code") || "";
// Sign-up steps, for the step indicator: choose role, your details, the coach code.
const STEPS = { role: 1, coach: 2, client: 2, code: 3 };
const normalize = (value) => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const KEPT = ["name", "email", "phone", "code", "invite"];
function switchLanguage(lang, mode, saved = {}) {
  try {
    const form = document.querySelector(".auth-stage form");
    const typed = form ? Object.fromEntries([...new FormData(form)].filter(([key]) => KEPT.includes(key))) : {};
    const kept = Object.fromEntries(Object.entries(saved).filter(([key]) => KEPT.includes(key)));
    sessionStorage.setItem(DRAFT, JSON.stringify({ mode, fields: { ...kept, ...typed } }));
  } catch {}
  setLanguage(lang);
}
// One button that offers the other language, written in that language.
function LanguageSwitch({ mode, saved }) {
  const [id, l] = Object.entries(LANGUAGES).find(([key]) => key !== language());
  return (
    <button type="button" className="account-language" lang={id} dir={l.dir} aria-label={`${t('Language')}: ${l.name}`} onClick={() => switchLanguage(id, mode, saved)}>
      <Languages size={16} aria-hidden="true" />{l.name}
    </button>
  );
}
// The app opens at the top after signing in, wherever the sign-in screen was scrolled.
function ScrollTop({ children }) {
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, []);
  return children;
}
export function AccountGate({ children }) {
  const [ready, setReady] = useState(!connectedMode()),
    [status, setStatus] = useState(null),
    [mode, setModeState] = useState(startMode),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [resetEmail, setResetEmail] = useState(""),
    [busy, setBusy] = useState(false),
    // What the client typed on the details step, carried to the code step (kept in
    // memory only; the password is never stored).
    [details, setDetails] = useState(() => draft.fields || {}),
    [direction, setDirection] = useState("forward");
  const ORDER = ["welcome", "role", "coach", "client", "code"];
  const setMode = (next) => {
    setDirection(ORDER.indexOf(next) >= 0 && ORDER.indexOf(next) < ORDER.indexOf(mode) ? "back" : "forward");
    setModeState(next); setError(""); setNotice("");
  };
  async function checkConnection() {
    let signedIn = false;
    setBusy(true);
    setError('');
    try {
      const [session, service] = await Promise.all([request("/session"), request("/status")]);
        setStatus(service);
        if (session.user) {
          acceptConnection(session);
          signedIn = true;
          setReady(true);
        } else if (!service.configured && !service.coachSignup) setMode("setup");
    } catch {
      setStatus(null);
      setError(t('The account service is unavailable. Check your connection, then retry.'));
    } finally {
      setBusy(false);
      if (!signedIn) leaveBoot();
    }
  }
  useEffect(() => {
    if (connectedMode()) checkConnection();
  }, []);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const typed = Object.fromEntries(new FormData(e.currentTarget));
      const { confirmPassword, ...fields } = mode === "code" ? { ...details, ...typed } : typed;
      // New passwords are typed twice so a typo can't lock someone out.
      if (mode !== "login" && mode !== "code" && fields.password !== confirmPassword) throw new Error(t("The passwords don’t match. Type the same password in both fields."));
      // A client gives their details first, then the coach code on the next step.
      if (mode === "client") { setDetails({ ...details, ...typed }); setBusy(false); setMode("code"); return; }
      const path = { coach: "/signup/coach", code: "/signup/client" }[mode] || `/${mode}`;
      const result = await request(path, { method: "POST", body: fields });
      track(mode === "login" ? "signin_completed" : "signup_completed", { role: result.user?.role });
      acceptConnection(result);
      try {
        sessionStorage.setItem("avalen.editorial.splash", "seen");
        if (mode === "join" || mode === "code") sessionStorage.setItem("avalen.intake.open", "1");
        sessionStorage.setItem("avalen.role", result.user.role);
      } catch {}
      setReady(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  // Forgot password: an emailed 6-digit code, then a new password. Success is shown only
  // after the server confirms; on failure the typed values stay.
  async function submitReset(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      if (mode === "forgot") {
        const result = await request("/password/forgot", { method: "POST", body: { email: fields.email } });
        setResetEmail(fields.email);
        setModeState("reset");
        setNotice(t(result.message || "If an account exists for that email, we’ve sent a 6-digit code. It works for 15 minutes."));
      } else {
        if (fields.password !== fields.confirmPassword) throw new Error(t("The passwords don’t match. Type the same password in both fields."));
        await request("/password/reset", { method: "POST", body: { email: fields.email, code: String(fields.code || "").trim(), password: fields.password } });
        setResetEmail(fields.email);
        setModeState("login");
        setNotice(t("Password changed. Sign in with your new password."));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (ready) return <ScrollTop>{children}</ScrollTop>;
  const unavailable = !status && error;
  const legal = <small className="muted account-legal">
    <a href="/privacy.html" target="_blank" rel="noreferrer">{t('Privacy policy')}</a> · <a href="/support.html" target="_blank" rel="noreferrer">{t('Help & support')}</a>
  </small>;
  // The first screen: the same welcome as the preview, with a way in for existing accounts.
  if (mode === "welcome") return <AuthWelcome busy={busy} ready={Boolean(status)} error={error} unavailable={unavailable}
    onStart={() => setMode("role")} onCode={() => setMode("client")} onSignIn={() => setMode("login")} onRetry={checkConnection} legal={legal} saved={details}/>;
  const copy = {
    role: [t('How will you use Avalen?'), t('Clients join their coach with a code. Coaches create a workspace for their clients.')],
    login: [t('Welcome back.'), t('Sign in to your coaching workspace.')],
    coach: [t('Coach with Avalen.'), t('Create your coaching workspace. You get a code to share with your clients.')],
    client: [t('Create your account.'), t('You’ll add your coach’s code next.')],
    code: [t('Join your coach.'), t('Enter the code your coach gave you to connect with them.')],
    join: [t('Your next chapter.'), t('Accept your coach’s invitation.')],
    setup: [t('Build your coaching workspace.'), t('Create the owner account using your service setup token.')],
    forgot: [t('Reset your password.'), t('Enter the email you signed up with. We’ll send you a 6-digit code.')],
    reset: [t('Check your email.'), t('Enter the code we sent and choose a new password.')],
  }[mode];
  const resetting = mode === "forgot" || mode === "reset";
  const step = STEPS[mode], total = mode === "coach" ? 2 : 3;
  const back = () => setMode(resetting ? "login" : mode === "code" ? "client" : mode === "coach" || mode === "client" ? "role" : "welcome");
  return (
    <main className={`auth-stage is-${direction}`}>
      <div className="auth-video" aria-hidden="true">
        <div className="auth-video-layer is-active">
          <Photo key={mode === 'role' ? 'rack' : 'iron'} src={mode === 'role' ? '/editorial/rack.webp' : '/editorial/iron.webp'} alt="" eager/>
        </div>
        <div className="auth-video-scrim"/>
      </div>
      <div className="auth-top">
        <div className="account-wordmark">AVALEN</div>
        <LanguageSwitch mode={mode === "code" ? "client" : mode} saved={details} />
      </div>
      <section className="auth-panel" aria-labelledby="auth-title">
        <div className="auth-panel-head">
          {mode !== "setup" && <button type="button" className="text-link account-back" onClick={back}><ArrowLeft size={16}/>{t('Back')}</button>}
          {step && <span className="auth-steps" role="img" aria-label={t('Step {step} of {total}', { step: Math.min(step, total), total })}>{Array.from({ length: total }, (_, i) => <i key={i} className={i < step ? 'is-on' : ''}/>)}</span>}
        </div>
        <div className="auth-step" key={mode}>
          <h1 id="auth-title">{copy[0]}</h1>
          <p className="muted">{copy[1]}</p>
          {mode === "role" ? (
            <div className="account-choices auth-roles">
              <Button secondary disabled={busy || !status} onClick={() => { track("signup_started", { role: "client" }); setMode("client"); }}>{t('I’m a client')}<small>{t('I have a code from my coach')}</small></Button>
              {status?.coachSignup !== false && <Button secondary disabled={busy || !status} onClick={() => { track("signup_started", { role: "coach" }); setMode("coach"); }}>{t('I’m a coach')}<small>{t('Create a coach account')}</small></Button>}
              <button type="button" className="text-link" onClick={() => setMode("login")}>{t('I already have an account')}</button>
            </div>
          ) : resetting ? (
            <form key={mode} onSubmit={submitReset}>
              <fieldset className="save-fields" disabled={busy}>
              {notice && <p role="status" className="account-notice">{notice}</p>}
              <Field label={t('Email')} name="email" type="email" required autoComplete="email" dir="ltr" defaultValue={resetEmail} />
              {mode === "reset" && (
                <>
                  <Field label={t('6-digit code')} name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} dir="ltr" className="coach-code-input" />
                  <PasswordField label={t('New password')} name="password" required strength hint={t('At least 8 characters')} />
                  <PasswordField label={t('Confirm new password')} name="confirmPassword" required newPassword />
                </>
              )}
              {error && <p role="alert" className="error">{error}</p>}
              <Button type="submit" disabled={busy || !status}>
                {busy ? t('Sending…') : mode === "forgot" ? t('Send code') : t('Change password')}
              </Button>
              </fieldset>
              {mode === "reset" && <button type="button" className="text-link" disabled={busy} onClick={() => setMode("forgot")}>{t('Send a new code')}</button>}
            </form>
          ) : mode === "code" ? (
            <CoachCodeStep busy={busy} ready={Boolean(status)} error={error} onSubmit={submit} initial={details.code || linkCode()} onCode={(code) => setDetails((d) => ({ ...d, code }))}/>
          ) : (
            <form key={mode} onSubmit={submit} onFocus={keepInView}>
              <fieldset className="save-fields" disabled={busy}>
              {mode === "setup" && (
                <>
                  <Field label={t('Setup token')} name="setupToken" type="password" required autoComplete="off" />
                  <Field label={t('Coach name')} name="name" required maxLength={100} />
                  <Field label={t('First client name')} name="clientName" required maxLength={100} />
                </>
              )}
              {mode === "join" && (
                <Field label={t('Invitation')} name="invite" required defaultValue={new URLSearchParams(location.search).get("invite") || ""} />
              )}
              {(mode === "coach" || mode === "client") && (
                <Field label={t('Your name')} name="name" required maxLength={100} autoComplete="name" defaultValue={details.name} />
              )}
              {notice && <p role="status" className="account-notice">{notice}</p>}
              <Field label={t('Email')} name="email" type="email" required autoComplete="email" dir="ltr" defaultValue={(mode === "login" && resetEmail) || details.email} />
              {mode !== "login" && <Field label={t('Mobile number')} name="phone" type="tel" required inputMode="tel" autoComplete="tel" dir="ltr" maxLength={24} placeholder="+20 100 123 4567" hint={mode === "coach" || mode === "setup" ? t('Include your country code.') : t('Include your country code. Your coach can see it.')} defaultValue={details.phone} />}
              <PasswordField
                key={mode === "login" ? "current" : "new"}
                label={t('Password')}
                name="password"
                required
                strength={mode !== "login"}
                hint={mode === "login" ? undefined : t('At least 8 characters')}
                defaultValue={mode === "client" ? details.password : undefined}
              />
              {mode !== "login" && <PasswordField label={t('Confirm password')} name="confirmPassword" required newPassword defaultValue={mode === "client" ? details.confirmPassword : undefined} />}
              {error && <p role="alert" className="error">{error}</p>}
              <Button type="submit" disabled={busy || !status}>
                {busy
                  ? t('Opening workspace…')
                  : { setup: t('Create workspace'), join: t('Accept invitation'), coach: t('Create coach account'), client: t('Continue'), login: t('Sign in') }[mode]}
              </Button>
              </fieldset>
              {mode === "login" && status?.passwordReset && <button type="button" className="text-link" onClick={() => setMode("forgot")}>{t('Forgot password?')}</button>}
              {mode === "login" && <button type="button" className="text-link" onClick={() => setMode("role")}>{t('New here? Create an account')}</button>}
              {(mode === "coach" || mode === "client") && <button type="button" className="text-link" onClick={() => setMode("login")}>{t('I already have an account')}</button>}
            </form>
          )}
          {unavailable && <Button secondary disabled={busy} onClick={checkConnection}>{busy ? t('Checking connection…') : t('Retry connection')}</Button>}
        </div>
        {legal}
      </section>
    </main>
  );
}

// Keeps the focused field clear of the keyboard as it opens.
function keepInView(event) {
  const field = event.target;
  if (!(field instanceof HTMLElement) || !field.matches('input, select, textarea')) return;
  setTimeout(() => field.scrollIntoView?.({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }), 320);
}

// The first screen of the connected app: the preview's welcome, unchanged in look and
// words, with "Let's go" leading into sign-up and a direct way to sign in.
function AuthWelcome({ busy, ready, error, unavailable, onStart, onCode, onSignIn, onRetry, legal, saved }) {

  const [demo, setDemo] = useState(false);
  return <main className="editorial-welcome auth-welcome">
    <Photo className="editorial-welcome-photo" src="/editorial/steel.webp" alt="" eager/>
    <div className="editorial-welcome-shade"/>
    <div className="auth-welcome-top"><div className="editorial-welcome-wordmark">AVALEN</div><LanguageSwitch mode="welcome" saved={saved}/></div>
    <div className="editorial-welcome-content motion-stage">
      <p className="welcome-greeting">{t('A little about you. A lot of possibility.')}</p>
      <h1>{lines(t('Realize your\npotential.'))}</h1>
      <p className="welcome-description">{lines(t('Your training. Your goals. Your coach.\nA more personal way to move forward.'))}</p>
      <div className="welcome-time"><Clock3 size={19}/><span>{t('Make it yours in less than 1 minute')}</span></div>
      {error && <p role="alert" className="error">{error}</p>}
      <Button disabled={busy || !ready} onClick={onStart}>{t('Let’s go')}</Button>
      <div className="welcome-paths">
        <Button secondary type="button" onClick={() => setDemo(true)}>{demoStatus() === 'unseen' ? t('Try a workout') : t('Try the sample again')}</Button>
        <button type="button" className="text-link" disabled={busy || !ready} onClick={onCode}>{t('I have a coach code')}</button>
      </div>
      <p className="auth-welcome-signin">{t('Already have an account?')} <button type="button" disabled={busy || !ready} onClick={onSignIn}>{t('Sign in')}</button></p>
      {unavailable && <Button secondary disabled={busy} onClick={onRetry}>{busy ? t('Checking connection…') : t('Retry connection')}</Button>}
      <p className="auth-welcome-links"><a className="text-link muted" href="/?connected=0&preview=welcome">{t('Explore the demo first')}</a></p>
      {legal}
    </div>
    {demo && <SampleDemo onClose={() => setDemo(false)} onConnect={() => { setDemo(false); onCode(); }}/>}
  </main>;
}

// The coach code step: a large field, Paste, and a live check that names the coach.
function CoachCodeStep({ busy, ready, error, onSubmit, initial, onCode }) {
  const [code, setCode] = useState(initial || "");
  const [check, setCheck] = useState({ state: "idle" });
  const canPaste = typeof navigator !== "undefined" && Boolean(navigator.clipboard?.readText);
  useEffect(() => {
    const value = normalize(code);
    onCode(code);
    if (value.length !== 6) { setCheck({ state: "idle" }); return; }
    let live = true;
    setCheck({ state: "checking" });
    const timer = setTimeout(async () => {
      try {
        const result = await request("/coach-code/check", { method: "POST", body: { code: value } });
        if (!live) return;
        if (result.valid) { setCheck({ state: "valid", coachName: result.coachName }); successHaptic(); track("coach_code_valid"); }
        else { setCheck({ state: "invalid" }); track("coach_code_invalid"); }
      } catch {
        // The check is a convenience: if it can't run, joining still checks the code.
        if (live) setCheck({ state: "idle" });
      }
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [code]);
  async function paste() {
    try { const text = await navigator.clipboard.readText(); if (text) setCode(normalize(text).slice(0, 6).replace(/^(.{3})(.+)$/, "$1-$2")); } catch {}
  }
  return <form onSubmit={onSubmit} onFocus={keepInView} className="auth-code-form">
    <fieldset className="save-fields" disabled={busy}>
      <div className="auth-code-row">
        <Field label={t('Coach code')} name="code" required className="coach-code-input" placeholder="ABC-234" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={9} dir="ltr"
          value={code} onChange={(e) => setCode(e.target.value)} aria-invalid={check.state === "invalid" || undefined}/>
        {canPaste && <button type="button" className="auth-paste" onClick={paste}><ClipboardPaste size={17} aria-hidden="true"/>{t('Paste')}</button>}
      </div>
      <p className={`auth-code-status is-${check.state}`} role="status" aria-live="polite">
        {check.state === "checking" ? t('Checking code…')
          : check.state === "valid" ? <><Check size={16} aria-hidden="true"/>{check.coachName ? t('You’re joining {coachName}', { coachName: check.coachName }) : t('Code found')}</>
          : check.state === "invalid" ? t('That code doesn’t match a coach. Check it with your coach and try again.') : ''}
      </p>
      {error && <p role="alert" className="error">{error}</p>}
      <Button type="submit" disabled={busy || !ready || check.state === "invalid"}>{busy ? t('Opening workspace…') : t('Join your coach')}</Button>
    </fieldset>
  </form>;
}

export function AccountSettings({ onClose }) {
  const account = connection();
  const [invite, setInvite] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [migrationProgress, setMigrationProgress] = useState("");
  async function createInvite(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await request("/invitations", {
        method: "POST",
        body: { clientId: new FormData(e.currentTarget).get("clientId") },
      });
      setInvite(
        `${location.origin}/?connected=1&invite=${encodeURIComponent(result.invite)}`,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function transfer() {
    setBusy(true);
    setError("");
    try {
      const raw = localStorage.getItem("avalen.workspace.v1");
      if (!raw) throw new Error(t('No device workspace was found.'));
      const data = JSON.parse(raw);
      const result = await migrateDeviceMedia(data, setMigrationProgress);
      setError(
        result.failed.length
          ? t('Records remain imported. {value}/{total} files transferred. Retry to transfer the remaining files: {value2}', { value: result.total - result.failed.length, total: result.total, value2: result.failed
              .map((x) => `${x.name}: ${x.error}`)
              .slice(0, 3)
              .join("; ") })
          : t('Records and {total} files are now available in your private workspace. Device originals remain untouched.', { total: result.total }),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setMigrationProgress("");
    }
  }
  async function migrate() {
    setBusy(true);
    setError("");
    try {
      const raw = localStorage.getItem("avalen.workspace.v1");
      if (!raw) throw new Error(t('No device workspace was found.'));
      const data = JSON.parse(raw);
      const result = await request("/import", {
        method: "POST",
        body: { data, revision: connection().revision },
      });
      acceptConnection(result);
      await transfer();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t('Your connected workspace')} onClose={onClose} canClose={!busy}>
      <p>
        {account.user.email} · {account.user.role}
      </p>
      {account.user.role === "coach" && (
        <>
          <SectionHead title={t('Invite a client')} />
          <form onSubmit={createInvite}>
            <Field label={t('Client')}>
              <select name="clientId">
                {account.data.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {t(c.name)}
                  </option>
                ))}
              </select>
            </Field>
            <Button disabled={busy} type="submit">
              {t('Create private invitation')}
            </Button>
          </form>
          {invite && (
            <Field label={t('Invitation link · valid for 48 hours')}>
              <textarea
                readOnly
                value={invite}
                onFocus={(e) => e.target.select()}
              />
            </Field>
          )}
          <details>
            <summary>{t('Bring your device workspace')}</summary>
            <p className="muted">
              {t('Available before live activity. Review the device preview first. An archive of this new server workspace is kept, and your browser originals remain untouched.')}
            </p>
            <Button secondary disabled={busy} onClick={migrate}>
              {t('Import device records and files')}
            </Button>
            <Button secondary disabled={busy} onClick={transfer}>
              {t('Retry file transfer')}
            </Button>
            {migrationProgress && (
              <p role="status">{t('Transferring {migrationProgress}', { migrationProgress })}</p>
            )}
          </details>
        </>
      )}
      <p className="account-legal-links"><a href="/privacy.html" target="_blank" rel="noreferrer">{t('Privacy policy')}</a> · <a href="/support.html" target="_blank" rel="noreferrer">{t('Help & support')}</a></p>
      <DeleteAccount role={account.user.role} />
      {error && <Notice>{error}</Notice>}
      <Button
        secondary
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            await request("/logout", { method: "POST" });
            location.reload();
          } catch (cause) {
            setError(t('Sign out was not confirmed. {message}', { message: cause.message }));
          } finally {
            setBusy(false);
          }
        }}
      >
        {t('Sign out')}
      </Button>
    </Modal>
  );
}

// Apple requires that people can delete their account from inside the app.
export function DeleteAccount({ role }) {
  const [open, setOpen] = useState(false),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const coach = role === "coach";
  async function remove(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await request("/account/delete", { method: "POST", body: { password, confirm } });
      location.replace("/");
    } catch (cause) {
      setError(cause.message);
      setBusy(false);
    }
  }
  return (
    <details className="account-delete" open={open || undefined} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t('Delete account')}</summary>
      <p>
        {coach
          ? t('This permanently deletes your coaching workspace: your programs, notes, client payments, messages, documents and your Paymob connection. Clients with their own account keep it, with their workouts, food logs, measurements, check-ins and photos, and can join another coach.')
          : wearablesEnabled()
            ? t('This permanently deletes your account and everything about you: workouts, check-ins, messages, photos, voice notes, measurements and wearable readings. Connected wearables are disconnected. Your coach keeps payment records without your personal details.')
            : t('This permanently deletes your account and everything about you: workouts, check-ins, messages, photos, voice notes and measurements. Your coach keeps payment records without your personal details.')}
      </p>
      <p className="muted">{t('This can’t be undone.')}</p>
      <form onSubmit={remove}>
        <fieldset disabled={busy} className="save-fields">
          <PasswordField label={t('Your password')} name="currentPassword" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <Field label={t('Type DELETE to confirm')} autoComplete="off" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {error && <p className="error" role="alert">{error}</p>}
          <Button type="submit" disabled={confirm !== "DELETE" || !password}>{busy ? t('Deleting…') : coach ? t('Delete workspace and account') : t('Delete my account')}</Button>
        </fieldset>
      </form>
    </details>
  );
}

// The client's full history, across every coach they've had, as one file.
async function downloadHistory() {
  const history = await request("/account/export");
  download(new Blob([JSON.stringify(history, null, 2)], { type: "application/json" }), "avalen-my-history.json");
}

// A client ends coaching. They keep their account and their own records; the coach
// keeps payments, messages and their own notes.
export function LeaveCoachSection() {
  const [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function leave() {
    setBusy(true);
    setError("");
    try {
      acceptConnection(await request("/account/leave-coach", { method: "POST", body: { confirm: true } }));
    } catch (cause) {
      setError(cause.message);
      setBusy(false);
    }
  }
  return (
    <div className="card list">
      <button className="simple-row" onClick={() => setConfirming(true)}>
        <UserMinus size={19} />
        <span><b>{t('End coaching')}</b><small>{t('Keep your account and your history')}</small></span>
      </button>
      {confirming && (
        <Modal title={t('End coaching with your coach?')} onClose={() => setConfirming(false)} canClose={!busy}>
          <p>{t('You keep your account and your own records: workouts, food logs, measurements, check-ins and photos. Your coach keeps your payments, messages and their own notes, and won’t see your activity from now on.')}</p>
          <p className="muted">{t('You can join another coach later with their coach code.')}</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="button-row">
            <Button disabled={busy} onClick={leave}>{busy ? t('Ending coaching…') : t('End coaching')}</Button>
            <Button secondary disabled={busy} onClick={() => setConfirming(false)}>{t('Keep my coach')}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// A client between coaches: their history is kept; they can join a coach with a code,
// download what their account holds, sign out or delete their account.
export function CoachlessHome({ coachless }) {
  const [code, setCode] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [exportError, setExportError] = useState("");
  const kept = coachless.kept || {};
  async function join(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      acceptConnection(await request("/account/join-coach", { method: "POST", body: { code } }));
    } catch (cause) {
      setError(cause.message);
      setBusy(false);
    }
  }
  return (
    <>
      <section className="card coachless">
        <SectionHead title={t('You’re not connected to a coach')} />
        <p>{t('Your account and your history are kept: {workouts} workouts, {foodLogs} food logs, {measurements} measurements, {checkins} check-ins and {photos} photos.', { workouts: kept.workouts ?? 0, foodLogs: kept.foodLogs ?? 0, measurements: kept.measurements ?? 0, checkins: kept.checkins ?? 0, photos: kept.photos ?? 0 })}</p>
        <form onSubmit={join}>
          <fieldset disabled={busy} className="save-fields">
            <Field label={t('Coach code')} autoComplete="off" autoCapitalize="characters" required value={code} onChange={(e) => setCode(e.target.value)} />
            <p className="muted">{t('Your new coach starts fresh. Your earlier history stays in your account and isn’t shared with them.')}</p>
            {error && <p className="error" role="alert">{error}</p>}
            <Button type="submit" disabled={!code.trim()}>{busy ? t('Joining…') : t('Join coach')}</Button>
          </fieldset>
        </form>
      </section>
      <div className="card list">
        <button className="simple-row" onClick={replayWalkthrough}><Compass size={19}/><span><b>{t("Replay walkthrough")}</b></span></button>
        <button className="simple-row" onClick={() => downloadHistory().catch((cause) => setExportError(cause.message))}>
          <Download size={19} />
          <span><b>{t('Download your history')}</b><small>{t('Every workout and record from all your coaches')}</small></span>
        </button>
        {exportError && <p className="error" role="alert">{exportError}</p>}
      </div>
      <SignOutSection />
      <DeleteAccount role="client" />
    </>
  );
}

// Signing out from More, for coaches and clients. Only for a real account; in the
// iPhone app's demo it returns to the sign-in screen instead.
export function SignOutSection() {
  const [confirming, setConfirming] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const signedIn = Boolean(connection()?.user);
  if (!signedIn && !nativeApp()) return null;
  if (!signedIn)
    return (
      <div className="card list sign-out-section">
        <a className="simple-row" href="/?connected=1">
          <LogOut size={19} />
          <span><b>{t('Exit demo')}</b><small>{t('Return to the sign-in screen')}</small></span>
        </a>
      </div>
    );
  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await request("/logout", { method: "POST" });
      try { sessionStorage.removeItem("avalen.role"); } catch {}
      location.replace(nativeApp() ? "/" : "/?connected=1");
    } catch (cause) {
      setError(t('Sign out was not confirmed. {message}', { message: cause.message }));
      setBusy(false);
    }
  }
  return (
    <div className="card list sign-out-section">
      <button type="button" className="simple-row" onClick={() => setConfirming(true)}>
        <LogOut size={19} />
        <span><b>{t('Sign out')}</b><small>{connection().user.email}</small></span>
      </button>
      {confirming && (
        <Modal title={t('Sign out of Avalen?')} onClose={() => setConfirming(false)} canClose={!busy}>
          <p>{t('You can sign in again any time with your email and password.')}</p>
          {(hasPendingChanges() || unsavedAction()) && <Notice>{t('A change is still being saved. Signing out now may lose it.')}</Notice>}
          {error && <p role="alert" className="error">{error}</p>}
          <Button disabled={busy} onClick={signOut}>{busy ? t('Signing out…') : t('Sign out')}</Button>
          <Button secondary disabled={busy} onClick={() => setConfirming(false)}>{t('Stay signed in')}</Button>
        </Modal>
      )}
    </div>
  );
}
