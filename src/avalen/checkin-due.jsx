// "Check-in due": a short sheet when the app opens on a due day, and a card pinned to the
// top of Home until the check-in is sent. "Later" only closes the sheet for this visit;
// the card stays.
import React, { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays } from 'lucide-react';
import { useApp } from './context.js';
import { checkinSchedule } from './checkin-model.js';
import { clientTimezone, zonedDay } from './ecosystem/time.js';
import { Button, Modal } from './ui.jsx';
import { START_CHECKIN } from './checkins.jsx';
import { t } from './i18n.js';

export function checkinDueState(data, client) {
  if (!client) return null;
  const rows = data.checkins.filter((r) => r.clientId === client.id);
  const today = zonedDay(clientTimezone(client));
  if (rows.some((r) => r.date === today)) return null;
  const schedule = checkinSchedule(client, rows, today);
  return schedule.due ? schedule : null;
}

export function openCheckin(navigate) {
  try { sessionStorage.setItem(START_CHECKIN, '1'); } catch {}
  navigate('coach', 'Check-in');
}

const shownKey = (client, due) => `avalen.checkin.prompted.${client.id}.${due.dueDate}`;

export function CheckinDuePrompt({ enabled }) {
  const { data, client, navigate } = useApp();
  const due = checkinDueState(data, client);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!enabled || !due) return;
    let shown = false;
    try { shown = sessionStorage.getItem(shownKey(client, due)) === '1'; } catch {}
    if (shown) return;
    // A moment after the app settles, so it doesn't land on top of the opening animation.
    const timer = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(timer);
  }, [enabled, client?.id, due?.dueDate]);
  if (!open || !due) return null;
  const close = () => { try { sessionStorage.setItem(shownKey(client, due), '1'); } catch {} setOpen(false); };
  return <Modal title={t('Check-in due')} onClose={close} className="checkin-due-sheet">
    <div className="checkin-due-body">
      <span className="checkin-due-icon" aria-hidden="true"><CalendarDays size={26} /></span>
      <p>{due.overdue ? t('Your check-in was due {count} days ago. It takes about a minute: your weight, how the week felt and optional photos.', { count: Math.abs(due.daysUntil) }) : t('Your check-in is due today. It takes about a minute: your weight, how the week felt and optional photos.')}</p>
      <Button onClick={() => { close(); openCheckin(navigate); }}>{t('Start check-in')}<ArrowRight size={16} /></Button>
      <Button secondary onClick={close}>{t('Later')}</Button>
    </div>
  </Modal>;
}

export function CheckinDueCard() {
  const { data, client, navigate } = useApp();
  const due = checkinDueState(data, client);
  if (!due) return null;
  return <section className="checkin-due-card" aria-label={t('Check-in due')}>
    <span className="eyebrow">{due.overdue ? t('CHECK-IN OVERDUE') : t('CHECK-IN DUE')}</span>
    <h2>{due.overdue ? t('{count} days overdue', { count: Math.abs(due.daysUntil) }) : t('Due today')}</h2>
    <p>{t('About a minute: weigh-in, how the week felt, optional photos.')}</p>
    <Button onClick={() => openCheckin(navigate)}>{t('Start check-in')}<ArrowRight size={16} /></Button>
  </section>;
}
