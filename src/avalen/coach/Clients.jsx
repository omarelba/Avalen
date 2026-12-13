// The coach's client list: search, filter, add a client, and open one client's
// full record (ClientDetail).
import React, { useState } from 'react';
import { ChevronRight, Plus, Search } from 'lucide-react';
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
    [adding, setAdding] = useState(false);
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
        (filter === "Awaiting plan" && awaitingPlan(c))),
  );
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
          ["Awaiting plan", <React.Fragment key="awaiting">{t('Awaiting plan')}{data.clients.some((c) => awaitingPlan(c)) && <small>{data.clients.filter((c) => awaitingPlan(c)).length}</small>}</React.Fragment>],
          "Needs attention",
          "On track",
          "Check-in due",
          "Ending soon",
          "Paused",
        ]}
        value={filter}
        onChange={setFilter}
      />
      <MotionList className="client-grid">
        {rows.map((c) => {
          const m = metrics(data, c.id),
            flags = clientFlags(c),
            waiting = awaitingPlan(c);
          // A client without a plan can't be on track: say what's missing instead, and show
          // no adherence until there is a plan to measure against.
          const percent = (value) => (waiting || value == null ? "—" : `${value}%`);
          return (
            <button
              className="card client-card"
              key={c.id}
              onClick={() => selectClient(c.id, awaitingPlan(c) ? "Plan" : "Overview")}
            >
              {awaitingPlan(c) && <Badge tone="accent" className={`plan-badge ${awaitingPlan(c).isNew ? 'is-new is-solid' : ''}`}>{t(awaitingPlan(c).label)}</Badge>}
              <div>
                <Avatar name={c.name} />
                <span>
                  <h3>{t(c.name)}</h3>
                  <small>{t(c.program.name)}</small>
                </span>
                <ChevronRight size={18} />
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
              </p>
            </button>
          );
        })}
      </MotionList>
      {!rows.length && (
        <Empty title={t('No clients found')} detail={t('Try another name or filter.')} />
      )}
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

