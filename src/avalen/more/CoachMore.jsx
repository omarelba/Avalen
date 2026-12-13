// The coach's More: the same settings a client finds under More.
import React from 'react';
import { Compass, FileText, MessageCircle, Shield } from 'lucide-react';
import { replayWalkthrough } from '../Walkthrough.jsx';
import { AppContext } from '../context.js';
import { connection } from '../ecosystem/connection.js';
import { Avatar, Button, Heading, ListRow } from '../ui.jsx';
import { ProfilePhoto } from '../profile-photo.jsx';
import { t } from '../i18n.js';
import { CoachCodeCard } from '../CoachCode.jsx';
import { Appearance, MotionAndTouch } from '../preferences.jsx';
import { SignOutSection } from '../ecosystem/accounts.jsx';

// The coach's More: the same settings a client finds under More, for the coach.
export function CoachMore({ onAccount }) {
  const { data, navigate } = React.useContext(AppContext);
  return (
    <>
      <Heading title={t('You')} />
      <section className="card you-profile">
        <Avatar name={data.coach.name} photo={data.coach.photo} size="large" />
        <h2>{t(data.coach.name)}</h2>
        <p>{data.coach.brand}</p>
        <Button secondary small onClick={() => navigate("business", "Brand")}>{t('Brand & business')}</Button>
      </section>
      <section className="card"><ProfilePhoto role="coach"/></section>
      <CoachCodeCard />
      <Appearance />
      <div className="card list">
        <MotionAndTouch />
        {connection() ? <ListRow icon={Shield} title={t('Account')} detail={t('Sign in details, privacy and sign out')} onClick={onAccount} />
          : <ListRow icon={Shield} title={t('Account & connection')} detail={t('Connect a private coaching workspace')} href="/?connected=1" />}
        <ListRow icon={FileText} title={t('Privacy policy')} detail={t('Understand how your data is stored')} href="/privacy.html" target="_blank" rel="noreferrer" />
        <ListRow icon={Compass} title={t('Replay walkthrough')} detail={t('A 30-second tour of where everything is')} onClick={replayWalkthrough} />
        <ListRow icon={MessageCircle} title={t('Help & support')} detail={t('Questions, problems and feedback')} href="/support.html" target="_blank" rel="noreferrer" />
      </div>
      <SignOutSection />
    </>
  );
}

