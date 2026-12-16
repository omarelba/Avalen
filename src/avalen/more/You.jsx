// A client's More: their profile, coaching updates, connected devices, privacy,
// data export, settings, and (in the local preview) switching who you're viewing as.
import React, { useState } from 'react';
import { ArrowRight, ChevronRight, Compass, Download, Dumbbell, MessageCircle, Shield } from 'lucide-react';
import { SampleDemo } from '../SampleDemo.jsx';
import { replayWalkthrough } from '../Walkthrough.jsx';
import { AppContext } from '../context.js';
import { useWorkspaceSave } from '../workspace-save.js';
import { connection, request } from '../ecosystem/connection.js';
import { download } from '../store.js';
import { MotionDetails } from '../motion.jsx';
import { Avatar, Button, Field, Heading, ListRow, Modal } from '../ui.jsx';
import { ProfilePhoto } from '../profile-photo.jsx';
import { t } from '../i18n.js';
import { ClientPayments } from '../payments.jsx';
import { CoachingMemory } from '../ecosystem/memory.jsx';
import { AISharingPreference } from '../ecosystem/updates.jsx';
import { Appearance, ConnectedDevices, MotionAndTouch } from '../preferences.jsx';
import { openDevicesOnReturn } from '../wearables.jsx';
import { wearableSync, wearablesEnabled } from '../features.js';
import { LeaveCoachSection, SignOutSection } from '../ecosystem/accounts.jsx';

export function You() {
  const { data, client, update, navigate } = React.useContext(AppContext);
  const {save, saving, error:saveError} = useWorkspaceSave();
  const [sample, setSample] = useState(false);
  const [edit, setEdit] = useState(false),
    [reset, setReset] = useState(false),
    [privacy, setPrivacy] = useState(false),
    [exportError, setExportError] = useState(''),
    [form, setForm] = useState({
      name: client.name,
      email: client.email,
      phone: client.phone || '',
      goal: client.goal,
    });
  return (
    <>
      <Heading title={t('You')} />
      <section className="card you-profile">
        <Avatar name={client.name} photo={client.photo} size="large" />
        <h2>{t(client.name)}</h2>
        <p>{client.goal}</p>
        <Button secondary small onClick={() => setEdit(true)}>
          {t('Edit profile')}
        </Button>
      </section>
      <section className="card"><ProfilePhoto role="client"/></section>
      <ClientPayments />
      <button className="more-coach-shortcut" onClick={() => navigate("coach", "Overview")}><MessageCircle size={20}/><span>{t('Your coach')}<small>{t('Messages, check-ins and membership')}</small></span><ChevronRight size={18}/></button>

      <MotionDetails className="settings-disclosure"><summary>{t('Coaching updates')}<ChevronRight size={18}/></summary><CoachingMemory clientId={client.id} compact/></MotionDetails>
      {connection() && <AISharingPreference/>}
      <Appearance />
      {!connection() && <MotionDetails className="settings-disclosure"><summary>{t('Account & connection')}<ChevronRight size={18}/></summary><a className="simple-row" href="/?connected=1">{t('Connect a private coaching workspace')} <ArrowRight size={18}/></a></MotionDetails>}
      {wearablesEnabled() && <MotionDetails className="settings-disclosure" open={openDevicesOnReturn() || undefined}><summary>{wearableSync() ? t('Connected devices') : t('Sleep & recovery')}<small>{wearableSync() ? t('Sleep, recovery and activity from your wearable') : t('Readings you enter for your coach')}</small><ChevronRight size={18}/></summary><ConnectedDevices /></MotionDetails>}
      <div className="card list">
        <ListRow icon={Compass} title={t('Replay walkthrough')} detail={t('A 30-second tour of where everything is')} onClick={replayWalkthrough} />
        <ListRow icon={Dumbbell} title={t('Try the sample workout')} detail={t('Log a set, add a meal, see recovery. Sample data only.')} onClick={() => setSample(true)} />
        <button className="simple-row" onClick={() => setPrivacy(true)}>
          <Shield size={19} />
          <span>
            <b>{connection()?t('Privacy & your recordings'):t('Privacy & this preview')}</b>
            <small>{t('Understand how your data is stored')}</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <button
          className="simple-row"
          onClick={async () => {
            // With an account, the server holds the full history across every coach.
            if (connection()) {
              try {
                const history = await request("/account/export");
                download(new Blob([JSON.stringify(history, null, 2)], { type: "application/json" }), "avalen-my-history.json");
              } catch (cause) {
                setExportError(cause.message);
              }
              return;
            }
            const mine = {
              profile: client,
              exportedAt: new Date().toISOString(),
            };
            for (const k of [
              "sessions",
              "foodLogs",
              "measurements",
              "habitLogs",
              "checkins",
              "messages",
              "photos",
              "documents",
              "inbodies",
              "timeline",
              "activityLogs",
              "nutritionDays",
              "formSubmissions","scheduleProposals","notifications",
            ])
              mine[k] = (data[k] || []).filter((x) => x.clientId === client.id);
            download(
              new Blob([JSON.stringify(mine, null, 2)], {
                type: "application/json",
              }),
              "avalen-my-data.json",
            );
          }}
        >
          <Download size={19} />
          <span>
            <b>{t('Export my data')}</b>
            <small>{t('JSON records · media files are downloaded separately')}</small>
          </span>
          <ChevronRight size={16} />
        </button>
        {exportError && <p className="error" role="alert">{exportError}</p>}
        <MotionAndTouch />
      </div>
      {!connection() && <section className="card">
        <h3>{t('Explore the demo')}</h3>
        <p className="muted">
          {t('Preview another client, or switch to the coach view with the selector at the top.')}
        </p>
        <Field label={t('Client preview')}>
          <select
            value={client.id}
            onChange={(e) => update((d) => (d.activeClientId = e.target.value))}
          >
            {data.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {t(c.name)}
              </option>
            ))}
          </select>
        </Field>
        <Button secondary onClick={() => setReset(true)}>
          {t('Start a fresh demo profile')}
        </Button>
      </section>}
      {connection() && <LeaveCoachSection />}
      <SignOutSection />
      {edit && (
        <Modal title={t('Your profile')} onClose={() => setEdit(false)} canClose={!saving}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await save((d) =>
                Object.assign(
                  d.clients.find((c) => c.id === client.id),
                  // An empty mobile number leaves the saved one as it is.
                  Object.fromEntries(Object.entries(form).map(([key, value]) => [key, String(value || '').trim()]).filter(([key, value]) => key !== 'phone' || value)),
                ),
              )) setEdit(false);
            }}
          >
            <fieldset className="save-fields" disabled={saving}>
            {[
              ["name", "Full name"],
              ["email", "Email"],
              ["phone", "Mobile number"],
              ["goal", "Your goal"],
            ].map(([k, label]) => (
              <Field
                key={k}
                label={t(label)}
                required={k !== "phone" || Boolean(client.phone)}
                type={k === "email" ? "email" : k === "phone" ? "tel" : "text"}
                inputMode={k === "phone" ? "tel" : undefined}
                autoComplete={k === "phone" ? "tel" : undefined}
                dir={k === "phone" || k === "email" ? "ltr" : undefined}
                placeholder={k === "phone" ? "+20 100 123 4567" : undefined}
                hint={k === "phone" ? t('Include your country code. Your coach can see it.') : undefined}
                value={form[k]}
                maxLength={k === "goal" ? 200 : k === "phone" ? 24 : 80}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              />
            ))}
            {saveError && <p className="error" role="alert">{saveError}</p>}
            <Button type="submit">{saving ? t('Saving profile…') : t('Save profile')}</Button>
            </fieldset>
          </form>
        </Modal>
      )}
      {reset && (
        <Modal title={t('A clean start')} onClose={() => setReset(false)}>
          <p>
            {t('Create a new profile with no workout, food or progress history. Existing profiles and their records will be kept.')}
          </p>
          <Button
            onClick={() => {
              update((d) => (d.onboarded = false));
              setReset(false);
            }}
          >
            {t('Return to Get Started')}
          </Button>
        </Modal>
      )}
      {sample && <SampleDemo connectLabel={t('Back to Home')} onClose={() => setSample(false)} onConnect={() => { setSample(false); navigate('today'); }}/>}
      {privacy && (
        <Modal
          title={connection() ? t('Your private coaching data') : t('Your data in this preview')}
          onClose={() => setPrivacy(false)}
        >
          <p className="account-legal-links"><a href="/privacy.html" target="_blank" rel="noreferrer">{t('Privacy policy')}</a> · <a href="/support.html" target="_blank" rel="noreferrer">{t('Help & support')}</a></p>
          {connection()?<><h3>{t('Your private coaching workspace')}</h3><p>{t('Your records are stored by this Avalen service. Your account and assigned coach can access your coaching records; private coach notes stay with the coach. Recordings are retained until their displayed expiry date and can be deleted from FormLab. Unpublished editor drafts can remain on this device.')}</p><p>{t('AI and transcription receive evidence or recordings only when configured and you explicitly allow the request. In-app reminders are active; external notifications and wearables need configured services.')}</p></>:<><h3>{t('Local, not cloud-connected')}</h3>
          <p>
            {t('Your records are saved in this browser. Uploaded photos, videos and PDFs are stored on this device. Anyone with access to this browser profile can access them.')}
          </p>
          <h3>{t('Demo data only')}</h3>
          <p>
            {t('The coach/client switch and code 00000 are part of the demo, not sign-in. Use your own Avalen account for real coaching records.')}
          </p>
          <h3>{t('What the demo doesn’t include')}</h3>
          <p>
            {t('Secure sign-in and syncing between your phone and laptop need an Avalen account. This demo keeps everything on this device.')}
          </p></>}
        </Modal>
      )}
    </>
  );
}

