import {useEditDraft} from './edit-draft.jsx';
import { Photo } from './photo.jsx';
import {useMotionReduced} from './motion.jsx';
import {connection} from './ecosystem/connection.js';
import {AudioPlayer} from './ecosystem/recording.jsx';
import { Checkins } from "./checkins.jsx";
import { t, locale, formatDate } from './i18n.js';
import { Conversation } from './Chat.jsx';
export { Checkins } from "./checkins.jsx";
import { checkinSchedule } from "./checkin-model.js";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { haptic } from "./haptics.js";
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCheck,
  Heart,
  MessageCircle,
  Paperclip,
  Send,
  Plus,
  X,
  ArrowDown,
  ChevronRight,
} from "lucide-react";
import { useApp } from "./context.js";
import {
  uid,
  dayKey,
  shortDate,
  saveFile,
  decision,
  metrics,
} from "./store.js";
import {
  Avatar,
  Button,
  Empty,
  Field,
  Heading,
  IconButton,
  IMAGES,
  Media,
  Modal,
  Notice,
  SectionHead,
  Stat,
  Tabs,
} from "./ui.jsx";

export function CoachHome() {
  const { data, client, subtab, setSubtab, ask, navigate } = useApp();
  const tab = ["Overview", "Feed", "Messages", "Check-in"].includes(subtab)
    ? subtab
    : "Overview";
  const checkinDue = checkinSchedule(client,data.checkins);
  const latest = data.checkins.filter((c) => c.clientId === client.id).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  return (
    <>
      <Heading title={t('Your coach')} />
      {/* Messages live in the Chat tab; this screen is about the coaching itself. */}
      <Tabs
        items={["Overview", "Check-in", "Feed"]}
        value={tab}
        onChange={setSubtab}
      />
      {tab === "Overview" ? (
        <>
          <section className="card coach-profile">
            <Avatar name={data.coach.name} photo={data.coach.photo} size="large" />
            <div>
              <span className="eyebrow">{t('YOUR COACH')}</span>
              <h2>{t(data.coach.name)}</h2>
              <p>{t('{brand} coaching', { brand: data.coach.brand })}</p>
            </div>
            <Button small secondary onClick={() => navigate("coach", "Messages")}>
              <MessageCircle size={17} />
              {t('Message')}
            </Button>
          </section>
          <section className="card program-title">
            <span className="eyebrow">{t('YOUR MEMBERSHIP')}</span>
            <h2>{client.subscription.plan}</h2>
            <p>
              {t(client.program.name)} · {client.program.phase}
            </p>
            <div className="two-stats">
              <div>
                <strong>
                  {client.subscription.currency}{" "}
                  {client.subscription.amount.toLocaleString()}
                </strong>
                <small>{t('per billing period')}</small>
              </div>
              <div>
                <strong>{shortDate(client.subscription.nextDate)}</strong>
                <small>{t('Next payment · {status}', { status: client.subscription.status })}</small>
              </div>
            </div>
            <p className="fine-print muted">
              {t('Payment details are recorded by your coach. No automatic charge is enabled.')}
            </p>
          </section>
          <section className="card">
            <SectionHead title={t('Your check-in')} />
            <p>
              {latest?.response ||
                t('Take a moment to reflect. Your check-in helps your coach adapt the plan to your life.')}
            </p>
            <Button secondary onClick={() => setSubtab("Check-in")}>
              {latest?.date === dayKey()
                ? t('View today’s check-in')
                : checkinDue.due ? t('Complete your check-in') : t('Next check-in · {shortDate}', { shortDate: shortDate(checkinDue.dueDate) })}
              <ArrowRight size={16} />
            </Button>
          </section>
          <Feed limit={1} />
        </>
      ) : tab === "Feed" ? (
        <Feed />
      ) : tab === "Messages" ? (
        <Messages clientId={client.id} />
      ) : (
        <Checkins clientId={client.id} />
      )}
    </>
  );
}

export function Feed({ coach = false, limit }) {
  const { data, client, update } = useApp();
  const [compose, setCompose] = useState(false),
    [form, setForm] = useState({ title: "", text: "", image: 0 }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false), [publishing, setPublishing] = useState(false);
  const [popped, setPopped] = useState(null), pending = useRef(new Set());
  const uploadLock = useRef(false);
  const actorId = coach ? `coach:${data.coach.id || "workspace"}` : client.id;
  const posts = limit ? data.posts.slice(0, limit) : data.posts;
  // Like or save. The heart pops and the phone taps once the change is saved; a repeat
  // tap while it's saving is ignored.
  async function toggle(id, key) {
    const mark = `${id}:${key}`;
    if (pending.current.has(mark)) return;
    const adding = !data.posts.find((p) => p.id === id)?.[key].includes(actorId);
    pending.current.add(mark);
    try {
      const result = await update((d) => {
        const post = d.posts.find((p) => p.id === id);
        post[key] = post[key].includes(actorId)
          ? post[key].filter((x) => x !== actorId)
          : [...post[key], actorId];
      });
      if (result?.error || !adding) return;
      haptic(key === "likes" ? "like" : "select");
      if (key === "likes") { setPopped(id); setTimeout(() => setPopped((v) => (v === id ? null : v)), 650); }
    } finally {
      pending.current.delete(mark);
    }
  }
  return (
    <>
      <SectionHead
        title={coach ? t('Member feed') : t('From your coach')}
        action={
          coach ? (
            <button className="text-link" onClick={() => setCompose(true)}>
              <Plus size={16} />
              {t('New post')}
            </button>
          ) : (
            <span className="pill">{t('Members only')}</span>
          )
        }
      />
      {posts.map((p) => (
        <article className="card feed-post" key={p.id}>
          <div className="feed-author">
            <Avatar name={data.coach.name} photo={data.coach.photo} />
            <span>
              <b>{t(data.coach.name)}</b>
              <small>
                {new Date(p.at).toLocaleDateString(locale(), {
                  month: "short",
                  day: "numeric",
                })}{" "}
                {t('· Members only')}
              </small>
            </span>
          </div>
          <div className="feed-image">
            {p.file ? (
              <Media fileId={p.file.id} type={p.file.type} alt={p.title} />
            ) : (
              <Photo src={IMAGES[p.image]} alt={t('Training environment')} />
            )}
          </div>
          <h2>{t(p.title)}</h2>
          <p className="preserve-lines">{p.text}</p>
          <div className="feed-actions">
            <button
              aria-label={t('Like post')}
              aria-pressed={p.likes.includes(actorId)}
              className={popped === p.id ? "is-popped" : undefined}
              onClick={() => toggle(p.id, "likes")}
            >
              <Heart
                size={18}
                fill={p.likes.includes(actorId) ? "currentColor" : "none"}
              />
              {p.likes.length}
            </button>
            <button
              aria-label={t('Save post')}
              aria-pressed={p.saved.includes(actorId)}
              onClick={() => toggle(p.id, "saved")}
            >
              <Bookmark
                size={18}
                fill={p.saved.includes(actorId) ? "currentColor" : "none"}
              />
              {p.saved.includes(actorId) ? t('Saved') : t('Save')}
            </button>
          </div>
        </article>
      ))}
      {!posts.length && (
        <Empty
          title={t('A little inspiration, soon')}
          detail={t('Your coach’s member posts will appear here.')}
        />
      )}
      {compose && (
        <Modal
          title={t('Share with your members')}
          canClose={!busy && !publishing}
          onClose={() => { if (!uploadLock.current) setCompose(false); }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (uploadLock.current) return;
              if (!form.title.trim() || !form.text.trim()) {
                setError(t('Add a title and a message before publishing.'));
                return;
              }
              uploadLock.current = true; setPublishing(true); setError('');
              const result = await update((d) =>
                d.posts.unshift({
                  ...form,
                  title: form.title.trim(),
                  text: form.text.trim(),
                  id: uid(),
                  at: new Date().toISOString(),
                  likes: [],
                  saved: [],
                }),
              );
              uploadLock.current = false; setPublishing(false);
              if (result?.error) {setError(result.error); return;}
              setCompose(false);
              setError("");
              setForm({ title: "", text: "", image: 0 });
            }}
          >
            <Field
              label={t('Title')}
              required
              maxLength={100}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <Field label={t('Post')}>
              <textarea
                required
                maxLength={4000}
                value={form.text}
                onChange={(e) => setForm({ ...form, text: e.target.value })}
              />
            </Field>
            <Field label={t('Cover')}>
              <select
                disabled={busy}
                value={form.image}
                onChange={(e) =>
                  setForm({
                    ...form,
                    image: Number(e.target.value),
                    file: null,
                  })
                }
              >
                {[
                  "Strength",
                  "Dumbbells",
                  "Track",
                  "Recovery",
                  "Night gym",
                ].map((n, i) => (
                  <option value={i} key={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            <label className="upload-zone">
              {t('Upload a photo or video')}
              <input
                type="file"
                disabled={busy}
                accept="image/*,video/*"
                onChange={async (e) => {
                  const input = e.currentTarget;
                  const selected = input.files?.[0];
                  if (!selected || uploadLock.current) return;
                  uploadLock.current = true;
                  setBusy(true);
                  setError("");
                    try {
                      const file = await saveFile(selected, {scope:'workspace',
                        types: ["image/", "video/"],
                        maxMB: 30,
                      });
                      setForm((current) => ({ ...current, file }));
                    } catch (e) {
                      setError(e.message);
                    } finally {
                      uploadLock.current = false;
                      setBusy(false);
                      input.value = "";
                    }
                }}
              />
            </label>
            {form.file && <p>{t(form.file.name)}</p>}
            {busy && <p role="status">{t('Saving attachment…')}</p>}
            {error && <p className="error" role="alert">{error}</p>}
            <Button type="submit" disabled={busy || publishing}>
              {publishing ? t('Publishing…') : busy ? t('Saving attachment…') : t('Publish to members')} <Send size={16} />
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}

// The conversation lives in Chat.jsx (bubbles, replies, reactions, voice notes).
export function Messages({ clientId, coach = false }) {
  return <Conversation clientId={clientId} coach={coach} />;
}
