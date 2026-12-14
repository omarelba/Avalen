// The coach's chats: client conversations (full screen on a phone, two panes on a larger
// screen), pending check-ins and the activity feed.
const PHONE = '(max-width: 760px)';
function usePhone() {
  const [phone, setPhone] = useState(() => typeof matchMedia === 'function' && matchMedia(PHONE).matches);
  useEffect(() => {
    const query = matchMedia(PHONE), change = () => setPhone(query.matches);
    query.addEventListener?.('change', change);
    return () => query.removeEventListener?.('change', change);
  }, []);
  return phone;
}
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChatScreen, excerpt } from '../Chat.jsx';
import { Archive, BellOff, MoreHorizontal, Pin } from 'lucide-react';
import { useWorkspaceSave } from '../workspace-save.js';
import { Modal } from '../ui.jsx';
import { lightHaptic } from '../haptics.js';
import { MotionList } from '../motion.jsx';
import { CheckinQueue } from '../checkins.jsx';
import { useApp } from '../context.js';
import { dayKey, shortDate } from '../store.js';
import { Avatar, Heading, Tabs } from '../ui.jsx';
import { Feed, Messages } from '../communication.jsx';
import { locale, t } from '../i18n.js';

// Today's messages show the time; older ones the date.
const when = (at) => dayKey(new Date(at)) === dayKey() ? new Date(at).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' }) : shortDate(at.slice(0, 10));

export function Inbox() {
  const { data, update, subtab, setSubtab, messageContext, setMessageContext, selectClient } = useApp();
  const phone = usePhone();
  const tab = ["Messages", "Check-ins", "Feed"].includes(subtab)
    ? subtab
    : "Messages";
  const client =
    data.clients.find((c) => c.id === messageContext?.clientId) || data.clients.find((c) => c.id === data.activeClientId) || data.clients[0];
  // Phones show one pane at a time; arriving with a client in mind opens their thread.
  // Selection stays in messageContext: changing activeClientId remounts the whole page.
  const [threadOpen, setThreadOpen] = useState(Boolean(messageContext?.clientId));
  useEffect(() => { if (messageContext?.clientId) setThreadOpen(true); }, [messageContext?.clientId]);
  // Opening a thread marks it read, so a hidden one on a phone must stay unmounted.
  const showThread = !phone;
  const closeThread = () => { setMessageContext(null); setThreadOpen(false); };
  const prefs = data.coach.chatPrefs || {};
  const pinned = new Set(prefs.pinned || []), muted = new Set(prefs.muted || []), archived = new Set(prefs.archived || []);
  const [showArchived, setShowArchived] = useState(false), [options, setOptions] = useState(null);
  const threads = data.clients.map(c => {
    const rows = data.messages.filter(m => m.clientId === c.id).sort((a, b) => a.at.localeCompare(b.at));
    return {
      c,
      last: rows.at(-1),
      unread: rows.filter(m => m.from === 'client' && !m.read).length,
      pending: data.checkins.filter(r => r.clientId === c.id && !r.reviewed).length,
    };
  }).sort((a, b) => Number(pinned.has(b.c.id)) - Number(pinned.has(a.c.id)) || b.unread - a.unread || (b.last?.at || '').localeCompare(a.last?.at || ''));
  const visible = threads.filter((row) => showArchived ? archived.has(row.c.id) : !archived.has(row.c.id));
  const archivedCount = threads.filter((row) => archived.has(row.c.id)).length;
  return (
    <>
      <Heading title={t('Chats')} />
      <Tabs
        items={["Messages", "Check-ins", "Feed"]}
        value={tab}
        onChange={setSubtab}
      />
      {tab==='Check-ins' && <CheckinQueue/>}
      {tab === 'Messages' && <div className={`inbox-workspace ${threadOpen && !phone ? 'is-thread' : 'is-list'}`}><div className="inbox-list-column">{showArchived && <button type="button" className="text-link inbox-archive-back" onClick={() => setShowArchived(false)}>{t('Back to chats')}</button>}<MotionList className="inbox-client-list" aria-label={showArchived ? t('Archived conversations') : t('Client conversations')}>{visible.map(({c, last, unread, pending}) => <div key={c.id} className={`inbox-row ${muted.has(c.id) ? 'is-muted' : ''}`} onContextMenu={(e) => { e.preventDefault(); setOptions(c); }}><button aria-label={t('Open conversation with {name}', { name: c.name })} aria-current={c.id === client.id ? 'true' : undefined} onClick={() => { setMessageContext({title:'', text:'', clientId:c.id}); setThreadOpen(true); }}><Avatar name={c.name} photo={c.photo}/><span><b>{t(c.name)}{pinned.has(c.id) && <Pin size={12} className="inbox-pin" aria-label={t('Pinned')}/>}{muted.has(c.id) && <BellOff size={12} className="inbox-pin" aria-label={t('Muted')}/>}</b><small>{last ? <>{last.from === 'coach' ? t('You: ') : ''}{excerpt(last) || t('Sent a file')}</> : t('No messages yet')}</small></span><span className="inbox-thread-meta">{last && <time dateTime={last.at}>{when(last.at)}</time>}{unread > 0 ? <em aria-label={t('{unread} unread', { unread })}>{unread}</em> : pending > 0 ? <small>{t('Check-in')}</small> : null}</span></button><button type="button" className="inbox-row-more" aria-label={t('Options for {name}', { name: c.name })} onClick={() => setOptions(c)}><MoreHorizontal size={18}/></button></div>)}</MotionList>{!visible.length && <p className="muted inbox-empty">{showArchived ? t('No archived chats.') : t('No chats here yet.')}</p>}{!showArchived && archivedCount > 0 && <button type="button" className="inbox-archived-link" onClick={() => setShowArchived(true)}><Archive size={17}/>{t('Archived')} <small>{archivedCount}</small></button>}</div>{showThread && <div className="inbox-thread"><Messages key={client.id} clientId={client.id} coach/></div>}</div>}
      {tab === 'Messages' && phone && threadOpen && createPortal(<ChatScreen key={client.id} clientId={client.id} coach onBack={closeThread} onProfile={(section) => { closeThread(); selectClient(client.id, section); }}/>, document.querySelector('.app-shell') || document.body)}
      {tab === 'Feed' && <Feed coach/>}
      {options && <ChatOptions client={options} prefs={prefs} onClose={() => setOptions(null)}/>}
    </>
  );
}


// Pin, mute or archive one conversation. Saved with the coach's workspace (never shown to
// clients); muted chats don't add to the Chats badge.
function ChatOptions({ client, prefs, onClose }) {
  const { save, saving, error } = useWorkspaceSave();
  const has = (list) => (prefs[list] || []).includes(client.id);
  async function toggle(list) {
    if (saving) return;
    if (await save((d) => { const p = d.coach.chatPrefs ||= {}; const set = new Set(p[list] || []); if (set.has(client.id)) set.delete(client.id); else set.add(client.id); p[list] = [...set]; })) { lightHaptic(); onClose(); }
  }
  return <Modal title={t(client.name)} onClose={onClose} canClose={!saving} className="chat-options">
    <button type="button" className="chat-attach-option" disabled={saving} onClick={() => toggle('pinned')}><Pin size={20}/><span><b>{has('pinned') ? t('Unpin chat') : t('Pin chat')}</b><small>{t('Keep it at the top of your chats')}</small></span></button>
    <button type="button" className="chat-attach-option" disabled={saving} onClick={() => toggle('muted')}><BellOff size={20}/><span><b>{has('muted') ? t('Unmute') : t('Mute')}</b><small>{t('New messages from this chat don’t add to your Chats badge')}</small></span></button>
    <button type="button" className="chat-attach-option" disabled={saving} onClick={() => toggle('archived')}><Archive size={20}/><span><b>{has('archived') ? t('Unarchive chat') : t('Archive chat')}</b><small>{t('Hide it from your list. Messages stay as they are.')}</small></span></button>
    {error && <p className="error" role="alert">{error}</p>}
  </Modal>;
}
