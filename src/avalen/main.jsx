import { AISharingPreference } from "./ecosystem/updates.jsx";
import { deviceTimezone } from "./ecosystem/time.js";
import React, { lazy, Suspense, useEffect, useMemo, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  Clock3,
  Search,
  Layers,
  MoreHorizontal,
  BarChart3,
  Bell,
  Check,
  ChevronRight,
  ChevronDown,
  Download,
  FileText,
  Home,
  MessageCircle,
  Settings,
  Shield,
  User,
  Users,
  Utensils,
  X,
} from "lucide-react";
import { motionReduced, MotionProvider, MovingIndicator, useSectionReveal } from "./motion.jsx";
import { watchViewport } from "./viewport.js";
import { MotionDetails } from "./motion.jsx";
import { useAppRoute } from "./navigation.js";
import { AccountGate, AccountSettings, CoachlessHome, SignOutSection } from "./ecosystem/accounts.jsx";
import { connection, connectedCommand, unsavedAction, retryUnsent, discardUnsent, refreshConnection } from "./ecosystem/connection.js";
import { command } from "./ecosystem/actions.js";
import { CoachingMemory } from "./ecosystem/memory.jsx";

import { AppContext } from "./context.js";
import { useWorkspaceSave } from "./workspace-save.js";
import {
  useWorkspace,
  dayKey,
  uid,
  deleteDeviceFile,
  download,
  attentionFor,
  shortDate,
  scheduleDay,
} from "./store.js";
import { newClient } from "./seed.js";
import {
  Avatar,
  BrandLogo,
  Button,
  Empty,
  Field,
  Heading,
  SectionHead,
  IconButton,
  Mark,
  Modal,
  Notice,
  releaseStalePageLock,
  Skeleton,
} from "./ui.jsx";
import { Plan, Progress, Nutrition } from "./client.jsx";
import { Appearance, ConnectedDevices } from "./preferences.jsx";
import { CoachCodeCard } from "./CoachCode.jsx";
import { openDevicesOnReturn } from "./wearables.jsx";
import { t, lines } from "./i18n.js";
import { startDomTranslation } from "./i18n-dom.js";
import { ResumeWorkout } from "./resume.jsx";
import { IntakeFlow } from "./IntakeFlow.jsx";
import { EditorialHome, SessionDetail, SessionSearch, Splash } from "./editorial.jsx";
import { ExerciseDetail } from "./ExerciseDetail.jsx";
import { leaveBoot } from "./BrandMark.jsx";
import { findExercise } from "./exercise-stats.js";
import { CoachHome } from "./communication.jsx";
import { Welcome } from "./more/Welcome.jsx";
import { FirstClient } from "./more/FirstClient.jsx";
import { CoachMore } from "./more/CoachMore.jsx";
import { You } from "./more/You.jsx";
const coachPage = (name) => lazy(() => import('./coach.jsx').then(module => ({ default: module[name] })));
const Dashboard = coachPage('Dashboard');
const Clients = coachPage('Clients');
const Programs = coachPage('Programs');
const Inbox = coachPage('Inbox');
const Business = coachPage('Business');
import { Workout, ShareWorkout, makeDraft } from "./workout.jsx";
import { ChatScreen } from "./Chat.jsx";
import { MegaCelebration, useMegaMilestone } from "./Milestones.jsx";
import { CheckinDuePrompt } from "./checkin-due.jsx";
import { Walkthrough, useWalkthrough, walkthroughSeen } from "./Walkthrough.jsx";
import { errorHaptic, installTapHaptics, tickHaptic } from './haptics.js';
import "./tokens.css";
import "./avalen.css";
import "./refinements.css";
import "./workout-logger.css";
import "./reference-design.css";
import "./editorial.css";
import "./product-refinements.css";
import "./checkins.css";
import "./ecosystem/ecosystem.css";
import "./auth/auth.css";
import "./motion.css";
import "./essential-flows.css";
import "./experience-polish.css";
import "./finish.css";
import "./exercise.css";
import "./logger-premium.css";
import "./assistant.css";
import "./food-scan.css";
import "./polish.css";
import "./payments.css";
import "./native.css";
import "./refresh.css";
import "./rtl.css";
import "./motion-language.css";
import "./programme-builder.css";
import "./coach-home.css";
import "./photo.css";
import "./editorial-pass.css";
import "./workout-focus.css";
import "./today-full-bleed.css";
import "./interaction.css";
import { nextEditorialVisit } from "./editorial-photos.js";
import { newMembers, joinedLabel } from "./coach-today.js";
import { ClientPayments } from "./payments.jsx";
import { AvalenAssistant } from "./AvalenAssistant.jsx";


// The coach conversation has its own tab; More (profile, settings) is the avatar and the
// settings button at the top, which keeps the tab bar to five on a phone.
const clientNav = [
  ["today", "Home", Home],
  ["plan", "Train", Layers],
  ["chat", "Chat", MessageCircle],
  ["nutrition", "Nutrition", Utensils],
  ["progress", "Progress", BarChart3],
];
const coachNav = [
  ["dashboard", "Home", Home],
  ["clients", "Clients", Users],
  ["programs", "Programs", FileText],
  ["inbox", "Chats", MessageCircle],
  ["business", "Business", BarChart3],
  ["more", "More", MoreHorizontal],
];
function savedRole() {
  try { return sessionStorage.getItem('avalen.role') === 'coach' ? 'coach' : 'client'; }
  catch { return 'client'; }
}
function App() {
  useEffect(watchViewport, []);
  // A warning haptic when a form can't be submitted because a field is invalid (once per attempt).
  useEffect(() => {
    let last = 0;
    const onInvalid = () => { const now = Date.now(); if (now - last > 600) { last = now; errorHaptic(); } };
    document.addEventListener('invalid', onInvalid, true);
    return () => document.removeEventListener('invalid', onInvalid, true);
  }, []);
  const { data, update, storageError, recovery } = useWorkspace();
  const bottomNav = useRef(null);
  // The header slot the assistant's button renders into (see AvalenAssistant).
  const [assistantSlot, setAssistantSlot] = useState(null);
  const [route,visit] = useAppRoute(savedRole());
  const { screen, subtab, selectedClientId, clientTab } = route;
  const role = connection()?.user.role || route.role;
  const chatOpen = role === 'client' && screen === 'chat' && !data.coachless;
  const [accountSettings,setAccountSettings]=useState(false);
  useEffect(()=>{if(connection() && route.role!==role) visit({role,screen:role==='coach'?'dashboard':'today',subtab:'',clientTab:'Overview'} ,true);},[route.role,role]);
  const setSubtab = subtab => visit({ ...route, subtab });
  const setClientTab = clientTab => visit({ ...route, clientTab });
  const [toast,setToast] = useState(null);
  function notify(message, undo = null) { setToast({ message, undo, id: uid() }); }
  useEffect(() => { if (toast) { const timer = setTimeout(() => setToast(null),8000); return () => clearTimeout(timer); } },[toast]);
  useEffect(() => { try { sessionStorage.setItem('avalen.role',role); } catch {} },[role]);
  // Load the coach screens in the background, so the first visit to each never shows a loader.
  useEffect(() => { if (role !== 'coach') return; const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 600)); idle(() => { import('./coach.jsx').catch(() => {}); }); }, [role]);
  const [search, setSearch] = useState(false);
  const [welcomePreview, setWelcomePreview] = useState(() => new URLSearchParams(location.search).get('preview') === 'welcome');
  const [splash, setSplash] = useState(() => {
    try { return !sessionStorage.getItem('avalen.editorial.splash') || new URLSearchParams(location.search).get('preview') === 'splash'; } catch { return true; }
  });
  const [curtainUp, setCurtainUp] = useState(false);
  useEffect(() => { if (!splash) leaveBoot(); }, []);
  function dismissSplash() {
    try { sessionStorage.setItem('avalen.editorial.splash', 'seen'); } catch {}
    setSplash(false);
  }
  // 'handoff' when the intake follows straight on from joining (it replaces the welcome in one
  // step, without sliding over Home); 'sheet' when opened from Home.
  const [intakeOpen, setIntakeOpen] = useState(() => { try { return sessionStorage.getItem('avalen.intake.open') === '1' ? 'handoff' : false; } catch { return false; } });
  function closeIntake() {
    try { sessionStorage.removeItem('avalen.intake.open'); } catch {}
    setIntakeOpen(false);
  }
  const [workout, setWorkout] = useState(false),
    [share, setShare] = useState(null),
    [messageContext, setMessageContext] = useState(null),
    [notifications, setNotifications] = useState(false);
  // A new coach account has no clients until the first one joins; the screens below
  // read an active client, so they get a stand-in and only the first-client screen shows.
  const noClients = !data.clients.length;
  const standIn = useMemo(() => ({ ...newClient('', ''), id: 'no-client' }), []);
  const client = data.clients.find(c => c.id === data.activeClientId) || data.clients[0] || standIn;
  // The 100th workout: celebrated once on this device, after the workout result closes.
  const [megaMilestone, closeMegaMilestone] = useMegaMilestone(data, role === 'client' && client !== standIn ? client : null, !workout && !share);
  // First open of a new account: a short walkthrough of where things are (replayable from More).
  const [walkthroughOpen, closeWalkthrough, walkthroughId] = useWalkthrough({ role, data, navigate, ready: !splash && data.onboarded && !welcomePreview && !intakeOpen && !workout && !share && !megaMilestone && !recovery && !accountSettings && !search && !notifications && !route.sessionId && !route.exercise && screen !== 'chat' && route.role===role });
  // Records the client's own time zone from their phone (again if they travel), so
  // check-in days and reminders follow their clock instead of UTC.
  useEffect(() => {
    if (role !== 'client' || noClients || recovery || data.coachless) return;
    const zone = deviceTimezone();
    if (client.timezone !== zone) update(d => { const own = d.clients.find(c => c.id === client.id); if (own) own.timezone = zone; });
  }, [role, client.id, client.timezone, noClients, recovery]);
  const scheduledDetail = route.date && scheduleDay(client, route.date);
  const detailDay = scheduledDetail?.id === route.sessionId ? scheduledDetail : client.program.days.find(day => day.id === route.sessionId);
  const sessionDetail = detailDay ? { day: detailDay, date: route.date } : null;
  const viewedClient = role === 'coach' && selectedClientId ? data.clients.find(item => item.id === selectedClientId) || client : client;
  const exerciseDetail = route.exercise ? findExercise(data, viewedClient, route.exercise) : null;
  const [navigatingBack,setNavigatingBack]=useState(false);
  function closeSession() {
    if (history.state?.avalenParent) {setNavigatingBack(true);history.back();}
    else visit({ ...route, sessionId: null, date: null }, true);
  }
  function closeExercise() {
    if (history.state?.avalenParent) {setNavigatingBack(true);history.back();}
    else visit({ ...route, exercise: null }, true);
  }
  const nav = role === 'coach' ? coachNav : clientNav.filter(([id]) => id !== 'chat' || !data.coachless);
  // Once per screen: switching a sub-tab swaps content in place (no fade from blank).
  useSectionReveal(`${role}:${screen}:${route.clientTab}`, (!splash || curtainUp) && data.onboarded && !welcomePreview && !sessionDetail && !exerciseDetail);
  function navigate(page, tab = '') {
    if (page === screen && !tab && !route.subtab && !route.sessionId && !route.exercise &&
        !route.selectedClientId && !route.viewDate && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: motionReduced() ? 'instant' : 'smooth' });
      return;
    }
    if (role === 'client' && page === 'today' && screen !== 'today' && !data.drafts?.[client?.id]) nextEditorialVisit();
    if (role === 'client' && page === 'plan' && tab === 'Nutrition') { page = 'nutrition'; tab = ''; }
    // The client's coach conversation opens full screen, from every link that used to show the Messages tab.
    if (role === 'client' && page === 'coach' && tab === 'Messages') { page = 'chat'; tab = ''; }
    visit({ ...route, screen: page, subtab: tab, viewDate: page === screen ? route.viewDate : null, sessionId: null, date: null, exercise: null, selectedClientId: page === 'clients' ? null : selectedClientId });
  }
  function changeRole(role) {
    setMessageContext(null);
    visit({ role, screen: role === 'coach' ? 'dashboard' : 'today', subtab: '', selectedClientId: null, clientTab: 'Overview', sessionId: null, date: null });
  }
  function selectClient(id, tab = 'Overview') {
    visit({ ...route, screen: 'clients', selectedClientId: id, clientTab: tab, subtab:id === selectedClientId ? route.subtab : '', sessionId: null, date: null, exercise: null });
  }
  function ask(title, text = "", clientId = client.id) {
    if (role === 'coach' && data.clients.some(item => item.id === clientId)) update(d => { d.activeClientId = clientId; });
    setMessageContext({ title, text, clientId });
    navigate(role === "coach" ? "inbox" : "coach", "Messages");
  }
  function viewSession(day, date) {
    visit({ ...route, sessionId: day.id, date: date || null });
  }
  // After the workout, its result or a screen changes, the page can always scroll again
  // unless a sheet is genuinely still open (see releaseStalePageLock in ui.jsx).
  useEffect(() => { const frame = requestAnimationFrame(releaseStalePageLock); return () => cancelAnimationFrame(frame); }, [workout, share, screen]);
  const openingWorkout = useRef(false);
  const [startingWorkout,setStartingWorkout] = useState(false);
  async function openWorkout(day, date) {
    if (openingWorkout.current) return;
    openingWorkout.current = true;
    const slow = setTimeout(() => setStartingWorkout(true), 240);
    try { return await (day ? beginWorkout(day,date) : continueDraft()); }
    finally { clearTimeout(slow); setStartingWorkout(false); openingWorkout.current = false; }
  }
  async function beginWorkout(day, date) {
    if (
      date !== dayKey() ||
      data.sessions.some((s) => s.clientId === client.id && s.date === date)
    )
      return;
    if (data.drafts[client.id]) return continueDraft();
    const result = await update((d) => (d.drafts[client.id] = makeDraft(d, client, day, date)));
    if (!result?.error) setWorkout(true);
  }
  function resumeWorkout() {return openWorkout(null);}
  async function continueDraft() {
    if (!data.drafts[client.id]) return;
    if (data.drafts[client.id].pausedAt) {
      const result = await update((d) => {
        const draft = d.drafts[client.id];
        draft.startedAt += Date.now() - draft.pausedAt;
        delete draft.pausedAt;
      });
      if (result?.error) return;
    }
    setWorkout(true);
  }
  async function pauseWorkout({ unsaved } = {}) {
    if (unsaved) { setWorkout(false); return true; }
    const result = await update((d) => {
      if (d.drafts[client.id]) d.drafts[client.id].pausedAt = Date.now();
    });
    if(result?.error) return false;
    setWorkout(false);
    return true;
  }
  useEffect(() => {
    function leaveOverlay() {
      setNavigatingBack(false);setSearch(false); setNotifications(false); setShare(null);
      if (workout) pauseWorkout();
    }
    window.addEventListener('popstate',leaveOverlay);
    return () => window.removeEventListener('popstate',leaveOverlay);
  },[workout,client.id]);
  async function runAction(action,clientId,payload,key) {
    if(connection())return connectedCommand({action,clientId,payload},key);
    const actor={role,id:'device-preview',client_id:role==='client'?client.id:null};command(structuredClone(data),actor,{action,clientId,payload});const result=await update(d=>command(d,actor,{action,clientId,payload}));if(result?.error)throw new Error(result.error);if(action==='form.delete'){const row=data.formSubmissions.find(r=>r.id===payload.id);if(row)await deleteDeviceFile(row.file.id);}
  }
  const context = {
    runAction,
    data,
    update,
    client,
    role,
    screen,
    notify,
    navigate,
    subtab,
    setSubtab,
    viewDate: route.viewDate,
    setViewDate: viewDate => visit({ ...route, viewDate }),
    openTrainingDate: viewDate => visit({...route, screen:'plan', subtab:'Training', viewDate, sessionId:null, date:null, exercise:null}),
    openExercise: exercise => visit({ ...route, exercise }),
    selectedClientId,
    selectClient,
    clientTab,
    setClientTab,
    openWorkout, startingWorkout,
    viewSession,
    resumeWorkout,
    openShare: setShare,
    ask,
    messageContext,
    setMessageContext,
    intakeDue: role === 'client' && !client.intake && (client.needsIntake || Boolean(connection())),
    openIntake: () => setIntakeOpen('sheet'),
  };
  const unread = data.messages.filter(
    (m) =>
      (role === 'coach' ? !data.coach.chatPrefs?.muted?.includes(m.clientId) : m.clientId === client.id) &&
      m.from === (role === "coach" ? "client" : "coach") &&
      !m.read,
  ).length;
  const freshMembers = role === "coach" ? newMembers(data).length : 0;
  useEffect(() => {
    document.documentElement.dataset.motion = data.settings.reducedMotion
      ? "reduced"
      : "full";
    document.title = `${data.coach.brand} · ${role === "coach" ? "Coach workspace" : "Your coaching"}`;
  }, [data.settings.reducedMotion, data.coach.brand, role]);
  useEffect(() => {
    if (!recovery && data.settings.designVersion !== 'editorial-v1') {
      update(d => { d.settings.theme = 'dark'; d.settings.designVersion = 'editorial-v1'; });
    }
  }, [data.settings.designVersion, recovery]);
  useEffect(() => {
    const theme = data.settings.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f6f4ef' : '#0a0a0a');
    try { localStorage.setItem('avalen.appearance', theme); } catch {}
  }, [data.settings.theme]);
  if (recovery) return (
    <div className="error-screen">
      <Mark large />
      <h1>{t('Your records come first.')}</h1>
      <p role="alert">{recovery.message}</p>
      {recovery.raw !== null && <Button onClick={() => download(new Blob([recovery.raw], { type: 'application/json' }), 'avalen-recovery.json')}>{t('Download recovery copy')}</Button>}
      <Button secondary onClick={() => location.reload()}>{t('Try loading again')}</Button>
    </div>
  );
  return (
    <AppContext.Provider value={context}>
      <MotionProvider value={`${role}:${role === 'coach' ? selectedClientId || 'workspace' : client.id}:${route.viewDate || dayKey()}`}>
      {splash && <Splash onLift={() => setCurtainUp(true)} onDone={dismissSplash} preview={new URLSearchParams(location.search).get('preview') === 'splash'}/>}
      {splash && !curtainUp ? null : !data.onboarded || welcomePreview ? (
        <Welcome onDismiss={() => setWelcomePreview(false)} onJoined={() => setIntakeOpen('handoff')}/>
      ) : (
        <div className={`app-shell role-${role} ${sessionDetail ? 'viewing-session' : ''} ${exerciseDetail ? 'viewing-exercise' : ''}`}>
          <div className="status-bar-scrim" aria-hidden="true"/>
          <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); const main = document.getElementById('main-content'); main?.focus(); main?.scrollIntoView({behavior:'instant'}); }}>{t('Skip to content')}</a>
          <aside className="desktop-sidebar">
            <div className="sidebar-brand">
              <BrandLogo brand={data.coach} />
              <span>{data.coach.brand}</span>
            </div>
            <span className="eyebrow">
              {role === "coach" ? t('COACH WORKSPACE') : t('YOUR COACHING')}
            </span>
            <nav aria-label={t('Workspace navigation')}>
              {nav.map(([id, label, Icon]) => (
                <button
                  key={id}
                  aria-label={t(label)}
                  data-nav={id}
                  aria-current={screen === id ? 'page' : undefined}
                  className={screen === id || (role === "client" && id === "you" && screen === "coach") ? "active" : ""}
                  onClick={() => navigate(id)}
                >
                  <Icon size={19} />
                  {t(label)}
                  {id === (role === "coach" ? "inbox" : "you") &&
                    unread > 0 && <i>{unread}</i>}
                </button>
              ))}
            </nav>
            <div className="sidebar-bottom">
              {connection() && <div className="workspace-label">
                <span />
                {t('Connected workspace')}
              </div>}
              <p>
                {t('Thoughtful coaching.')}
                <br />
                {t('Meaningful progress.')}
              </p>
              {connection() && <small>{t('Saved to your private account')}</small>}
            </div>
          </aside>
          <div className={`app-content ${role === 'client' && data.drafts[client.id] ? 'has-workout' : ''}`}>
            {role === 'client' && screen === 'chat' && !data.coachless && <ChatScreen onBack={() => (history.state?.avalenParent ? history.back() : navigate('today'))} />}
            <header className="app-header" inert={chatOpen || undefined}>
              <div className="header-identity">
                <button className="profile-button" aria-label={role === 'coach' ? t('Coach brand settings') : t('Your profile')} onClick={() => navigate(role === 'coach' ? 'business' : 'you', role === 'coach' ? 'Brand' : '')}><Avatar name={role === 'coach' ? data.coach.name : client.name} photo={role === 'coach' ? data.coach.photo : client.photo}/></button>
                <span className="header-wordmark">AVALEN</span>
                {connection()?<button className="text-link" onClick={()=>setAccountSettings(true)}>{t('Account')}</button>:<label className="role-select"><select aria-label={t('Workspace role')} value={role} onChange={e => changeRole(e.target.value)}><option value="client">{t('Client')}</option><option value="coach">{t('Coach')}</option></select><ChevronDown aria-hidden="true" size={13} strokeWidth={2}/></label>}
              </div>
              <div className="header-actions"><span className="assistant-slot" ref={setAssistantSlot}/>{role === 'client' && <><IconButton label={t('Search sessions')} disabled={navigatingBack} onClick={()=>setSearch(true)}><Search size={22}/></IconButton></>}{role === "client"
                ? <IconButton label={t('More')} className={`icon-btn header-more ${['you', 'coach'].includes(screen) ? 'is-active' : ''}`} aria-current={['you', 'coach'].includes(screen) ? 'page' : undefined} onClick={() => { if (screen !== 'you') tickHaptic(); navigate('you'); }}><Settings size={21}/></IconButton>
                : <IconButton label={t('Notifications')} onClick={() => setNotifications(true)}><Bell size={20}/>{(unread > 0 || freshMembers > 0) && <i className="notification-dot"/>}</IconButton>}</div>
            </header>
            <main
              inert={chatOpen || undefined}
              key={`${screen}-${client.id}`}
              className={`page page-${screen}`}
              id="main-content"
              tabIndex={-1}
            >
              {storageError && <Notice>{storageError}{unsavedAction()&&<div className="button-row"><Button small onClick={async()=>{try{await retryUnsent();notify(t('Action saved. Reload this view before repeating it.'));}catch(e){notify(e.message);}}}>{t('Retry unsaved action')}</Button><Button small secondary onClick={()=>download(new Blob([JSON.stringify(unsavedAction(),null,2)],{type:'application/json'}),'avalen-unsaved-action.json')}>{t('Download recovery copy')}</Button><button className="text-link muted" onClick={()=>{discardUnsent();notify(t('Unconfirmed action removed from this device. Reload to check the server before entering it again.'));}}>{t('Discard local retry')}</button></div>}</Notice>}
              <Suspense fallback={<Skeleton className="route-loader route-skeleton" block lines={3} label={t('Loading workspace')}/>}>
              {data.coachless ? <CoachlessHome coachless={data.coachless} /> : noClients ? <FirstClient onAccount={() => setAccountSettings(true)} /> : exerciseDetail ? <ExerciseDetail key={exerciseDetail.name} exercise={exerciseDetail} client={viewedClient} coachView={role === 'coach'} onBack={closeExercise}/> : sessionDetail ? <SessionDetail key={sessionDetail.day.id} session={sessionDetail} onBack={closeSession}/> : screen === "today" ? (
                <EditorialHome />
              ) : screen === "plan" ? (
                <Plan />
              ) : screen === "nutrition" ? (
                <><Heading title={t('Nutrition.')}/><Nutrition /></>
              ) : screen === "progress" ? (
                <Progress />
              ) : screen === "coach" || screen === "chat" ? (
                <CoachHome />
              ) : screen === "you" ? (
                <You />
              ) : screen === "dashboard" ? (
                <Dashboard />
              ) : screen === "clients" ? (
                <Clients />
              ) : screen === "programs" ? (
                <Programs />
              ) : screen === "inbox" ? (
                <Inbox />
              ) : screen === "more" ? (
                <CoachMore onAccount={() => setAccountSettings(true)} />
              ) : (
                <Business />
              )}
              </Suspense>
              {/* Where data is saved is explained once, in More → Privacy & this preview, not under every screen. */}
            </main>
            {role === 'client' && screen !== 'today' && !(screen === 'plan' && ['', 'Training'].includes(subtab) && (!route.viewDate || route.viewDate === dayKey())) && data.drafts[client.id] && <ResumeWorkout compact />}
            <nav ref={bottomNav} className={`bottom-nav ${noClients || data.coachless || chatOpen ? 'is-hidden' : ''}`} aria-label={t('Main navigation')} style={{'--nav-count': nav.length}}>
              
              <MovingIndicator container={bottomNav} value={screen} selector='[aria-current="page"]' className="motion-nav-indicator"/>
              {nav.map(([id, label, Icon]) => (
                <button
                  key={id}
                  aria-label={t(label)}
                  data-nav={id}
                  aria-description={id === (role === "coach" ? "inbox" : "chat") && unread > 0 ? `${unread} unread messages` : undefined}
                  aria-current={screen === id || (role === "client" && id === "you" && screen === "coach") ? "page" : undefined}
                  className={screen === id || (role === "client" && id === "you" && screen === "coach") ? "active" : ""}
                  onClick={() => { if (screen !== id) tickHaptic(); navigate(id); }}
                >
                  <Icon size={21} strokeWidth={screen === id ? 2.4 : 1.5} />
                  <span>{t(label)}</span>
                  {id === (role === "coach" ? "inbox" : "chat") && unread > 0 && <i aria-label={t('{unread} unread messages', { unread })}>{unread}</i>}
                  {role === "coach" && ["dashboard", "clients"].includes(id) && freshMembers > 0 && <i className="nav-new" aria-label={freshMembers === 1 ? t('1 new member') : t('{count} new members', { count: freshMembers })}>{freshMembers}</i>}
                </button>
              ))}
            </nav>
            <AvalenAssistant slot={assistantSlot}/>
          </div>
        </div>
      )}
      {intakeOpen && role === 'client' && <IntakeFlow handoff={intakeOpen === 'handoff'} onClose={closeIntake}/>}
      {megaMilestone && role === 'client' && <MegaCelebration client={client} onClose={closeMegaMilestone}/>}
      {walkthroughOpen && <Walkthrough key={walkthroughId} role={role} onDone={closeWalkthrough}/>}
      {role === 'client' && <CheckinDuePrompt enabled={!splash && data.onboarded && !welcomePreview && !intakeOpen && !workout && !share && !megaMilestone && !walkthroughOpen && walkthroughSeen(role, data) && !data.coachless && screen !== 'chat' && !(screen === 'coach' && subtab === 'Check-in')}/>}
      {accountSettings && <AccountSettings onClose={()=>setAccountSettings(false)}/>}
      {search && <SessionSearch onClose={() => setSearch(false)}/>}
      {toast && <div className="app-toast" role="status" key={toast.id}><Check size={17}/><span>{toast.message}</span>{toast.undo && <button onClick={() => { toast.undo(); setToast(null); }}>{t('Undo')}</button>}<button aria-label={t('Dismiss notification')} onClick={() => setToast(null)}><X size={17}/></button></div>}
      {workout && (
        <Workout
          onClose={pauseWorkout}
          onFinish={(id) => {
            setWorkout(false);
            setShare({ sessionId: id, celebrate: true });
          }}
        />
      )}
      {share && (!share.sessionId || data.sessions.some(s=>s.id===share.sessionId)) && (
        <ShareWorkout
          celebrate={Boolean(share.celebrate)}
          showSummary={Boolean(share.showSummary)}
          session={
            share.sessionId
              ? data.sessions.find((s) => s.id === share.sessionId)
              : share
          }
          onClose={() => setShare(null)}
        />
      )}
      {notifications && (
        <Modal title={t('Your updates')} onClose={() => setNotifications(false)}>
          {role === "coach"
            ? [...newMembers(data).map(({ client: c, joinedDays, next }) => (
                  <button
                    className="simple-row"
                    key={`new-${c.id}`}
                    onClick={() => {
                      setNotifications(false);
                      navigate("dashboard");
                    }}
                  >
                    <span>
                      <b>{t('{name} joined', { name: c.name })}</b>
                      <small className="amber">{joinedLabel(joinedDays)}{next ? ` · ${next.label}` : ''}</small>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                )), ...data.clients.flatMap((c) =>
                attentionFor(data, c).map((f) => (
                  <button
                    className="simple-row"
                    key={c.id + f.key}
                    onClick={() => {
                      setNotifications(false);
                      selectClient(c.id, f.tab);
                    }}
                  >
                    <span>
                      <b>{t(c.name)}</b>
                      <small className={f.tone}>{t(f.title)}</small>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                )),
              )]
            : data.messages
                .filter((m) => m.clientId === client.id && m.from === "coach")
                .slice(-5)
                .reverse()
                .map((m) => (
                  <button
                    className="simple-row"
                    key={m.id}
                    onClick={() => {
                      setNotifications(false);
                      navigate("coach", "Messages");
                    }}
                  >
                    <MessageCircle size={19} />
                    <span>
                      <b>{t('From your coach')}</b>
                      <small>{m.text.slice(0, 95)}</small>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                ))}
          <Notice>
            {t('In-app updates only. Push notifications are not enabled in this local preview.')}
          </Notice>
        </Modal>
      )}
      </MotionProvider>
    </AppContext.Provider>
  );
}

class ErrorBoundary extends React.Component {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch() {
    leaveBoot();
  }
  render() {
    return this.state.error ? (
      <div className="error-screen">
        <Mark large />
        <h1>{t('Let’s get you back on track.')}</h1>
        <p>
          {t('The screen couldn’t load. Your saved records haven’t been cleared.')}
        </p>
        <Button onClick={() => location.reload()}>{t('Reload app')}</Button>
      </div>
    ) : (
      this.props.children
    );
  }
}
startDomTranslation();
installTapHaptics(); // before sign-in, so the welcome screen and sign-up have haptics too
createRoot(document.getElementById("root")).render(
  <ErrorBoundary>
    <AccountGate><App /></AccountGate>
  </ErrorBoundary>,
);
