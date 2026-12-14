// The coach's client list: search, filter, add a client, and open one client's
// full record (ClientDetail).
import React, { useState } from 'react';
import { Check, ChevronRight, Plus, Search } from 'lucide-react';
import { MotionList } from '../motion.jsx';
import { reviewQueue } from '../coach-review.js';
import { useApp } from '../context.js';
import { useWorkspaceSave } from '../workspace-save.js';
import { connection } from '../ecosystem/connection.js';
import { attentionFor, dayKey, decision, metrics, offsetDay } from '../store.js';
import { checkinPlanFor } from '../checkin-model.js';
import { newClient } from '../seed.js';
import { applyProgramTemplate, awaitingPlan, blankPlan, nutritionFromTemplate } from '../plan-week.js';
import { useWearableSummary, WearableLine } from '../wearables.jsx';
import { Avatar, Badge, Button, Empty, Field, Heading, IconButton, Modal, Notice, Tabs } from '../ui.jsx';
import { t } from '../i18n.js';
import { ClientDetail } from './ClientDetail.jsx';
import { newMembers } from '../coach-today.js';
import { successHaptic } from '../haptics.js';
import { uid } from '../id.js';

// When a client last did anything: a workout, a food log, a check-in or a message.
function lastActive(data, id) {
  const dates = [
    ...data.sessions.filter((r) => r.clientId === id).map((r) => r.date),
    ...(data.foodLogs || []).filter((r) => r.clientId === id).map((r) => r.date),
    ...data.checkins.filter((r) => r.clientId === id).map((r) => r.date),
    ...data.messages.filter((r) => r.clientId === id && r.from === 'client').map((r) => String(r.at).slice(0, 10)),
  ].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && d <= dayKey());
  return dates.sort().at(-1) || null;
}
function activeLabel(date) {
  const days = Math.max(0, Math.round((Date.parse(`${dayKey()}T12:00:00`) - Date.parse(`${date}T12:00:00`)) / 86400000));
  return days === 0 ? t('Active today') : days === 1 ? t('Active yesterday') : t('Active {count} days ago', { count: days });
}
function sortClients(rows, sort, data, flagsFor) {
  const list = [...rows];
  if (sort === 'added') return list;
  if (sort === 'name') return list.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'active') return list.sort((a, b) => (lastActive(data, b.id) || '').localeCompare(lastActive(data, a.id) || ''));
  if (sort === 'joined') return list.sort((a, b) => (b.created || '').localeCompare(a.created || ''));
  if (sort === 'adherence') return list.sort((a, b) => (metrics(data, a.id).training ?? 101) - (metrics(data, b.id).training ?? 101));
  // Needs me first: new members, then flagged clients (most flags first), then the rest.
  const fresh = new Set(newMembers(data).map((m) => m.client.id));
  return list.sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)) || flagsFor(b).length - flagsFor(a).length);
}

// The same message to several clients, delivered as separate private chats.
function BulkMessage({ clients, onClose }) {
  const { notify } = useApp();
  const { save, saving, error } = useWorkspaceSave();
  const [text, setText] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (!text.trim() || saving) return;
    const at = new Date().toISOString();
    if (await save((d) => { for (const c of clients) d.messages.push({ id: uid(), clientId: c.id, from: 'coach', text: text.trim(), context: '', at, read: false }); })) {
      successHaptic(); notify(t('Sent to {count} clients as separate chats', { count: clients.length })); onClose(true);
    }
  }
  return <Modal title={t('Message {count} clients', { count: clients.length })} onClose={() => onClose(false)} canClose={!saving}>
    <form onSubmit={submit} className="welcome-sheet">
      <p className="muted">{t('Each client gets it in their own private chat with you.')} {clients.map((c) => c.name.split(' ')[0]).join(', ')}</p>
      <label className="field"><span>{t('Message')}</span><textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} autoFocus/></label>
      {error && <p className="error" role="alert">{error}</p>}
      <Button type="submit" disabled={saving || !text.trim()}>{saving ? t('Sending…') : t('Send to {count}', { count: clients.length })}</Button>
    </form>
  </Modal>;
}

// One training template for several clients: each gets their own copy, starting today.
function BulkTemplate({ clients, onClose }) {
  const { data, notify } = useApp();
  const { save, saving, error } = useWorkspaceSave();
  const [id, setId] = useState(data.templates[0]?.id || '');
  const template = data.templates.find((x) => x.id === id);
  async function submit(event) {
    event.preventDefault();
    if (!template || saving) return;
    if (await save((d) => { for (const c of clients) { applyProgramTemplate(d, c.id, template, dayKey()); decision(d, c.id, "Program assigned", template.name); } })) {
      successHaptic(); notify(t('{name} assigned to {count} clients', { name: template.name, count: clients.length })); onClose(true);
    }
  }
  return <Modal title={t('Assign a template')} onClose={() => onClose(false)} canClose={!saving}>
    <form onSubmit={submit}>
      <Field label={t('Training program')}><select value={id} onChange={(e) => setId(e.target.value)}>{data.templates.map((p) => <option key={p.id} value={p.id}>{t(p.name)}</option>)}</select></Field>
      <p className="muted">{t('This replaces the current program for {names}, starting today. Completed workouts are kept.', { names: clients.map((c) => c.name.split(' ')[0]).join(', ') })}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <Button type="submit" disabled={saving || !template}>{saving ? t('Assigning program…') : t('Assign to {count}', { count: clients.length })}</Button>
    </form>
  </Modal>;
}

export function Clients() {
  const {save, saving, error:saveError} = useWorkspaceSave();
  const {
    data,
    update,
    selectedClientId,
    selectClient,
    clientTab,
    setClientTab,
  } = useApp();
  const wearables = useWearableSummary();
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All"),
    [adding, setAdding] = useState(false),
    [sort, setSort] = useState("added"),
    [selecting, setSelecting] = useState(false),
    [picked, setPicked] = useState(() => new Set()),
    [bulk, setBulk] = useState(null);
  const selected = data.clients.find((c) => c.id === selectedClientId);
  if (selected)
    return (
      <ClientDetail
        key={selected.id}
        client={selected}
        tab={clientTab}
        setTab={setClientTab}
      />
    );
  const queue = reviewQueue(data, wearables);
  const clientFlags = client => queue.find(row => row.client.id === client.id)?.flags || [];
  const fresh = new Set(newMembers(data).map((m) => m.client.id));
  const unreadFor = (id) => data.messages.filter((m) => m.clientId === id && m.from === 'client' && !m.read).length;
  const rows = data.clients.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) &&
      (filter === "All" ||
        (filter === "Needs attention" && clientFlags(c).length) ||
        (filter === "Paused" && c.paused) ||
        (filter === "On track" && !c.paused && !awaitingPlan(c) && !clientFlags(c).length) ||
        (filter === "Check-in due" &&
          attentionFor(data, c).some((f) => f.key === "checkin")) ||
        (filter === "Ending soon" && c.programEnd <= offsetDay(7)) ||
        (filter === "New" && fresh.has(c.id))),
  );
  const sorted = sortClients(rows, sort, data, clientFlags);
  const chosen = sorted.filter((c) => picked.has(c.id));
  const toggle = (id) => setPicked((set) => { const next = new Set(set); next.has(id) ? next.delete(id) : next.add(id); return next; });
  return (
    <>
      <Heading
        title={t('Clients')}
        action={
          <IconButton label={t('Add client')} onClick={() => setAdding(true)}>
            <Plus size={20} />
          </IconButton>
        }
      />
      <label className="search">
        <Search size={17} />
        <input
          aria-label={t('Search clients')}
          placeholder={t('Find a client…')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <Tabs
        items={[
          "All",
          ["New", <React.Fragment key="new">{t('New')}{fresh.size > 0 && <small>{fresh.size}</small>}</React.Fragment>],
          "Needs attention",
          "On track",
          "Check-in due",
          "Ending soon",
          "Paused",
        ]}
        value={filter}
        onChange={setFilter}
      />
      <div className="client-list-tools">
        <label className="client-sort"><span>{t('Sort')}</span><select aria-label={t('Sort clients')} value={sort} onChange={(e) => setSort(e.target.value)}>
          {[['added', 'Date added'], ['attention', 'Needs me first'], ['name', 'Name'], ['active', 'Last active'], ['joined', 'Newest first'], ['adherence', 'Lowest adherence']].map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
        </select></label>
        <button type="button" className="text-link" aria-pressed={selecting} onClick={() => { setSelecting(!selecting); setPicked(new Set()); }}>{selecting ? t('Cancel') : t('Select')}</button>
      </div>
      <MotionList className="client-grid">
        {sorted.map((c) => {
          const m = metrics(data, c.id),
            flags = clientFlags(c),
            waiting = awaitingPlan(c),
            unread = unreadFor(c.id),
            active = lastActive(data, c.id);
          // A client without a plan can't be on track: say what's missing instead, and show
          // no adherence until there is a plan to measure against.
          const percent = (value) => (waiting || value == null ? "—" : `${value}%`);
          return (
            <button
              className={`card client-card ${selecting && picked.has(c.id) ? 'is-picked' : ''}`}
              key={c.id}
              aria-pressed={selecting ? picked.has(c.id) : undefined}
              onClick={() => selecting ? toggle(c.id) : selectClient(c.id, awaitingPlan(c) ? "Plan" : "Overview")}
            >
              {awaitingPlan(c) && <Badge tone="accent" className={`plan-badge ${awaitingPlan(c).isNew ? 'is-new is-solid' : ''}`}>{t(awaitingPlan(c).label)}</Badge>}
              <div>
                <Avatar name={c.name} photo={c.photo} />
                <span>
                  <h3>{t(c.name)}</h3>
                  <small>{c.program?.name ? t(c.program.name) : t('No program yet')}</small>
                </span>
                {selecting ? <span className={`client-pick ${picked.has(c.id) ? 'is-on' : ''}`} aria-hidden="true">{picked.has(c.id) && <Check size={15}/>}</span>
                  : <>{unread > 0 && <i className="client-unread" aria-label={t('{unread} unread messages', { unread })}>{unread}</i>}<ChevronRight size={18} /></>}
              </div>
              <div className="client-mini">
                <span>
                  <b>{waiting?.training ? "—" : percent(m.training)}</b>{t('Training')}
                </span>
                <span>
                  <b>{waiting?.nutrition ? "—" : percent(m.nutrition)}</b>{t('Nutrition')}
                </span>
                <span>
                  <b>{m.lastWeight ?? "—"}</b>{t('Weight · kg')}
                </span>
              </div>
              <WearableLine entry={wearables[c.id]} />
              <p
                className={
                  c.paused ? "muted" : waiting ? "amber" : flags.length ? flags[0].tone : "green"
                }
              >
                {c.paused ? t('Coaching paused') : waiting ? t(waiting.missing) : flags[0]?.title || t('On track')}
                <small className="client-last-active">{active ? activeLabel(active) : t('No activity yet')}</small>
              </p>
            </button>
          );
        })}
      </MotionList>
      {!rows.length && (
        <Empty art="no-clients-found" title={t('No clients found')} detail={t('Try another name or filter.')} />
      )}
      {selecting && chosen.length > 0 && <div className="bulk-bar" role="toolbar" aria-label={t('Selected clients')}>
        <b>{chosen.length === 1 ? t('1 selected') : t('{count} selected', { count: chosen.length })}</b>
        <Button small secondary onClick={() => setBulk('message')}>{t('Message')}</Button>
        {data.templates?.length > 0 && <Button small onClick={() => setBulk('template')}>{t('Assign template')}</Button>}
      </div>}
      {bulk === 'message' && <BulkMessage clients={chosen} onClose={(sent) => { setBulk(null); if (sent) { setSelecting(false); setPicked(new Set()); } }}/>}
      {bulk === 'template' && <BulkTemplate clients={chosen} onClose={(done) => { setBulk(null); if (done) { setSelecting(false); setPicked(new Set()); } }}/>}
      {adding && (
        <Modal title={t('Add a client')} onClose={() => setAdding(false)} canClose={!saving}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget),
                c = blankPlan(newClient(fields.get("name"), fields.get("email")), dayKey());
              c.created = dayKey();
              // Check-ins from the first day: the chosen cadence, and optionally one due today.
              const interval = Number(fields.get("checkinCadence")) || 7;
              c.checkinPlan = { ...checkinPlanFor(c), intervalDays: interval, scheduleMode: "rolling", startDate: offsetDay(interval, dayKey()), ...(fields.get("checkinNow") ? { requestedOn: dayKey() } : {}) };
              const trainingId = fields.get("trainingTemplate"), nutritionId = fields.get("nutritionTemplate");
              if (!await save((d) => {
                d.clients.push(c);
                // Optional templates chosen while adding the client: their own copies, starting today (DR-07).
                const training = (d.templates || []).find((x) => x.id === trainingId);
                if (training) { applyProgramTemplate(d, c.id, training, dayKey()); decision(d, c.id, "Program assigned", training.name); }
                const nutrition = (d.nutritionTemplates || []).find((x) => x.id === nutritionId);
                if (nutrition) { d.clients.find((x) => x.id === c.id).nutrition = nutritionFromTemplate(nutrition); decision(d, c.id, "Nutrition adjusted", t('Weekly nutrition plan set from the template “{name}”.', { name: nutrition.name })); }
              })) return;
              setAdding(false);
              selectClient(c.id, "Plan");
            }}
          >
            <fieldset className="save-fields" disabled={saving}>
            <Field label={t('Full name')} name="name" required maxLength={80} />
            <Field label={t('Email')} name="email" type="email" required />
            {data.templates?.length > 0 && <Field label={t('Training program')}><select name="trainingTemplate" defaultValue=""><option value="">{t('Start empty')}</option>{data.templates.map((p) => <option key={p.id} value={p.id}>{t(p.name)} · {t('{weeks} weeks', { weeks: p.weeks })}</option>)}</select></Field>}
            {data.nutritionTemplates?.length > 0 && <Field label={t('Nutrition plan')}><select name="nutritionTemplate" defaultValue=""><option value="">{t('Start empty')}</option>{data.nutritionTemplates.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select></Field>}
            <Notice>
              {connection() ? t('This creates a client in your private workspace. Then use Account → Invite a client to create their sign-in invitation.') : t('This creates a client in this device’s workspace. Connect a private workspace to invite clients securely.')}
            </Notice>
            <Field label={t('Check-ins')}><select name="checkinCadence" defaultValue="7"><option value="7">{t('Weekly')}</option><option value="14">{t('Every 2 weeks')}</option><option value="30">{t('Monthly')}</option></select></Field>
            <label className="checkin-request-now"><input type="checkbox" name="checkinNow"/><span><b>{t('Ask for the first check-in today')}</b><small>{t('You can change the schedule and questions later in Check-in settings.')}</small></span></label>
            {saveError && <p className="error" role="alert">{saveError}</p>}
            <Button type="submit">{saving ? t('Creating client…') : t('Create client')}</Button>
            </fieldset>
          </form>
        </Modal>
      )}
    </>
  );
}

