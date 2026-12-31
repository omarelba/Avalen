import React, {useState, useEffect, useLayoutEffect, useRef} from 'react';
import {ChevronLeft, Check, Minus, Plus, Link2, CalendarDays, MessageCircle, Dumbbell, Utensils, Activity, CheckCheck, ClipboardCheck, UserPlus, Settings, Layers} from 'lucide-react';
import {useApp} from './context.js';
import {connection} from './ecosystem/connection.js';
import {haptic} from './haptics.js';
import {lockPageScroll, unlockPageScroll} from './ui.jsx';
import {useMotionReduced} from './motion.jsx';
import {language} from './i18n.js';
import {RecoveryBody} from './RecoveryMap.jsx';
import {dayKey,scheduleDay} from './store.js';
import {recoveryMap} from './recovery.js';
import {hasProgram} from './plan-week.js';
import {tourKey, didFinish, rememberFinish} from './walkthrough-state.js';
import './walkthrough.css';

const L=(en,ar)=>language()==='ar'?ar:en;
const keyFor=(role,data)=>tourKey(role,data,connection()?.user);
// Automated browsers never get the tour on their own, so for them it counts as seen.
export const walkthroughSeen=(role,data)=>Boolean(navigator.webdriver)||didFinish(keyFor(role,data));
export const REPLAY_EVENT='avalen:walkthrough';
export const replayWalkthrough=()=>window.dispatchEvent(new Event(REPLAY_EVENT));
const tab=id=>[`.bottom-nav [data-nav="${id}"]`, `.desktop-sidebar [data-nav="${id}"]`];
export const CLIENT_STEPS=['lift','fuel','recovery','check'];
export const COACH_STEPS=['invite','plan','schedule','review'];

// A pending tour survives intake, loading and transient overlays. Only a deliberate
// dismissal/completion writes a receipt. A change of user or role resets local state.
export function useWalkthrough({role,data,ready,navigate}) {
  const id=keyFor(role,data);
  const [session,setSession]=useState(null);
  const [requested,request]=useState(null);
  const navigateRef=useRef(navigate);
  navigateRef.current=navigate;
  useEffect(()=>{
    const replay=()=>{request(id);navigateRef.current(role==='coach'?'dashboard':'today')};
    window.addEventListener(REPLAY_EVENT,replay);
    return ()=>window.removeEventListener(REPLAY_EVENT,replay);
  },[role,id]);
  useEffect(()=>{
    if(session && session!==id)setSession(null);
    if(requested && requested!==id)request(null);
    // Automated browsers (end-to-end tests) don't get the tour on their own; replay still opens it.
    const skip=()=>requested!==id && (didFinish(id) || navigator.webdriver);
    if(!ready || session===id || skip())return;
    let timer;
    const open=()=>{
      if(skip())return;
      if(document.hidden===true || document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')){
        timer=setTimeout(open,250);return;
      }
      setSession(id);
      request(null);
    };
    timer=setTimeout(open,requested===id?120:280);
    return ()=>clearTimeout(timer);
  },[ready,id,requested,session]);
  return [ready && session===id,()=>{rememberFinish(id);setSession(null);request(null)},id];
}

function content(id,context) {
  const {empty,join,waiting,rest,resume,finished}=context;
  const inviteLabel=empty?L('Home','الرئيسية'):L('More','المزيد');
  const overview=join?[]:tab('plan');
  switch(id){
    case 'lift':return {
      section:L('Client tour  /  Train','جولة المتدرّب  /  التدريب'), icon:Dumbbell,
      title:L('Log your first set','سجّل أول مجموعة'),
      hint:join?L('Once you join a coach, your workouts appear on Home. Try the logger here.','بعد الانضمام لمدرّب، ستجد تمارينك في الرئيسية. جرّب تسجيل مجموعة هنا.'):
        waiting?L('Your plan will appear here when your coach assigns it. Try a practice set now.','ستظهر خطتك هنا عندما يضيفها مدرّبك. جرّب تسجيل مجموعة الآن.'):
        rest||finished||resume?L('See your week in Train. Try this set without changing your workout.','راجع أسبوعك في التدريب. جرّب هذه المجموعة من دون تغيير تمرينك.'):
        L('Start from Home or open Train for the week. Adjust the numbers and try a set.','ابدأ من الرئيسية أو استعرض أسبوعك في التدريب. عدّل الأرقام وجرّب تسجيل مجموعة.'),
      targets:join?[]:['.home-today-session',...overview]};
    case 'fuel':return {section:L('Nutrition','التغذية'),icon:Utensils,title:L('Try logging a meal','جرّب تسجيل وجبة'),
      hint:L('Log food by search, barcode or photo. Try adding a meal to see your targets update.','سجّل طعامك بالبحث أو الباركود أو الصورة. أضف وجبة لتشاهد تقدّمك نحو أهدافك.'),
      targets:join?[]:['.home-nutrition-glance',...tab('nutrition')]};
    case 'recovery':return {section:L('Home  /  Live recovery','الرئيسية  /  التعافي المباشر'),icon:Activity,title:L('Watch recovery change','تابع تعافي عضلاتك'),
      hint:L('Tap Live Recovery on Home to see which muscles you trained. Explore the next two days below.','اضغط على التعافي المباشر في الرئيسية لترى العضلات التي درّبتها. جرّب توقّعات اليومين القادمين.'),
      targets:join?[]:['.recovery-glance',...tab('progress')]};
    case 'check':return {section:join?L('Coach','المدرّب'):L('Home  /  Check-in','الرئيسية  /  المتابعة'),icon:MessageCircle,title:join?L('Connect with your coach','تواصل مع مدرّبك'):L('Keep your coach in the loop','شارك مدرّبك تقدّمك'),
      hint:join?L('Enter your coach’s code on the next screen. Your earlier history stays private.','أدخل رمز مدرّبك في الشاشة التالية. يظل سجلّك السابق خاصاً بك.'):L('Use Check-in on Home when an update is due. Open Chat for messages, voice notes and videos.','أرسل متابعتك من الرئيسية في موعدها. استخدم المحادثة للرسائل والتسجيلات الصوتية والفيديو.'),
      targets:join?['.coachless form']:['.home-essentials > button:first-child','.checkin-due-card',...tab('chat')]};
    case 'invite':return {section:L('Coach tour  /  ','جولة المدرّب  /  ')+inviteLabel,icon:UserPlus,title:empty?L('Invite your first client','ادعُ أول عميل'):L('Invite a new client','ادعُ عميلاً جديداً'),
      hint:empty?L('Share your coach code from this screen. When a client joins, your workspace opens.','شارك رمز المدرّب من هذه الشاشة. عند انضمام أول عميل ستظهر لوحة التدريب.'):L('Your coach code lives in More. New clients use it to join your roster.','ستجد رمز المدرّب في المزيد. يستخدمه العملاء الجدد للانضمام إلى قائمتك.'),
      targets:empty?['.coach-code-card','.first-client']:['.coach-code-card',...tab('more')]};
    case 'plan':return {section:L('Programs','البرامج'),icon:Layers,title:L('Build a training week','صمّم أسبوع التدريب'),
      hint:L('Try both training splits. In Programs, save a plan with exercise videos and assign it from the client’s profile.','جرّب تقسيمتَي التمرين. احفظ خطة بفيديوهات التمارين في «البرامج» ثم عيّنها من ملف العميل.'),
      targets:empty?[]:tab('programs')};
    case 'schedule':return {section:L('Clients  /  Check-ins','العملاء  /  المتابعات'),icon:CalendarDays,title:L('Schedule check-ins','حدّد مواعيد المتابعة'),
      hint:L('Open a client’s Check-ins to set their schedule or request an update today. Try a frequency.','افتح المتابعات في ملف العميل لجدولتها أو طلب تحديث اليوم. جرّب تكراراً للمتابعة.'),
      targets:empty?[]:tab('clients')};
    default:return {section:L('Chats','المحادثات'),icon:MessageCircle,title:L('Review a check-in','راجع متابعة العميل'),
      hint:L('New check-ins arrive in Chats. Review the details before replying by text or voice.','تصلك المتابعات الجديدة في المحادثات. راجع التفاصيل ثم ردّ برسالة نصية أو صوتية.'),
      targets:empty?[]:tab('inbox')};
  }
}

// UI-only practice. None of these controls has access to a workspace writer.
const starting={kg:60,reps:10,logged:false,food:false,horizon:0,joined:false,plan:0,interval:0,reviewed:false,feeling:1};
function Stepper({label,amount,step,lower,upper,change,locked}){
  return <div className="wt-field">
    <span>{label}</span>
    <div className="wt-stepper">
      <button disabled={locked||amount<=lower} aria-label={L('Decrease ','أنقص ')+label} onClick={()=>change(amount-step)}><Minus/></button>
      <bdi key={amount} dir="ltr">{amount}</bdi>
      <button disabled={locked||amount>=upper} aria-label={L('Increase ','زد ')+label} onClick={()=>change(amount+step)}><Plus/></button>
    </div>
  </div>
}
function Picker({label,options,selected,onPick}){
  return <div className="wt-picker" role="group" aria-label={label} style={{'--items':options.length,'--index':selected}}>
    <i aria-hidden="true"/>
    {options.map((s,i)=><button type="button" key={s} aria-pressed={i===selected} onClick={()=>onPick(i)}>{s}</button>)}
  </div>
}
function Meal({added}) {
 const rings=[[L('kcal','سعرة'),1200,480,2400,'var(--tour-accent)'],[L('Protein','بروتين'),90,30,120,'#8ad3b9'],[L('Carbs','كربوهيدرات'),120,54,300,'#91b9fa'],[L('Fat','دهون'),40,16,80,'#d1a4e6']];
 return <>
   <div className="wt-rings">{rings.map(([label,start,add,target,color],i)=>{
     const value=start+(added?add:0);
     return <div key={label} aria-label={label+' '+value+' / '+target}>
       <div><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28"/><circle cx="32" cy="32" r="28" pathLength="100" style={{stroke:color,strokeDashoffset:100-(100*value/target),transitionDelay:(45*i)+'ms'}}/></svg>
         <b key={value} dir="ltr">{value}{i?'g':''}</b></div><small>{label}</small>
     </div>
   })}</div>
   <div className="wt-meal"><span>{L('Chicken & rice','دجاج وأرز')}</span><bdi>+480 {L('kcal','سعرة')}</bdi>{added&&<Check/>}</div>
 </>
}
function Muscles({value,change}){
 const now=Date.UTC(2026,0,2,12);
 const sample={clientId:'practice',finishedAt:new Date(now).toISOString(),title:L('Bench press','ضغط الصدر'),sets:[{name:'Bench press'}]};
 const {muscles}=recoveryMap({sessions:[sample],library:[{name:'Bench press',group:'Chest'}]},'practice',now+value*86400000);
 const states=Object.fromEntries(muscles.map(m=>[m.id,m.state]));
 const status={hot:L('Just trained','تدرّبت الآن'),recovering:L('Recovering','قيد التعافي'),ready:L('Ready','جاهزة')};
 return <>
    <div className="wt-muscles">
      <div aria-hidden="true"><RecoveryBody side="front" states={states}/><RecoveryBody side="back" states={states}/></div>
      <ul aria-live="polite">{muscles.filter(m=>m.state!=='idle').map(m=><li key={m.id}><i className={'is-'+m.state}/><span>{m.label}<small>{status[m.state]}</small></span></li>)}</ul>
    </div>
    <Picker label={L('Preview recovery','معاينة التعافي')} options={[L('Now','الآن'),L('Tomorrow','غداً'),L('In 2 days','بعد يومين')]} selected={value} onPick={change}/>
    <small className="wt-note">{L('Estimated from your practice set.','تقدير مبني على مجموعتك التجريبية.')}</small>
 </>
}
function Practice({id,s,update,context}) {
 const {join}=context;
 switch(id) {
  case 'lift':return <>
    <div className="wt-line"><b>{L('Bench press','ضغط الصدر')}</b><span>{s.logged?<><Check/>{L('Set logged','سُجّلت المجموعة')}</>:L('Practice set','مجموعة تجريبية')}</span></div>
    <div className="wt-fields">
      <Stepper label={L('Weight (kg)','الوزن (كغ)')} amount={s.kg} step={2.5} lower={0} upper={250} locked={s.logged} change={kg=>update({kg})}/>
      <Stepper label={L('Reps','التكرارات')} amount={s.reps} step={1} lower={1} upper={99} locked={s.logged} change={reps=>update({reps})}/>
    </div>
    </>;
  case 'fuel':return <Meal added={s.food}/>;
  case 'recovery':return <Muscles value={s.horizon} change={horizon=>update({horizon})}/>;
  case 'check':return join?<div className="wt-contact"><Link2/><span><b>{L('Have a coach code?','لديك رمز المدرّب؟')}</b><small>{L('Ask your coach for it before you join.','اطلب الرمز من مدرّبك قبل الانضمام.')}</small></span></div>:<>
    <div className="wt-line"><b>{L('How was your energy?','كيف كانت طاقتك؟')}</b><span>{L('Practice','تجربة')}</span></div>
    <Picker label={L('Energy','الطاقة')} options={[L('Low','منخفضة'),L('Steady','مستقرة'),L('Great','ممتازة')]} selected={s.feeling} onPick={feeling=>update({feeling})}/>
    <small className="wt-note">{L('Private practice. Nothing is sent.','تجربة خاصة. لن يتم إرسال أي شيء.')}</small></>;
  case 'invite':return <>
    <div className="wt-line"><b>{L('Practice invitation','دعوة تجريبية')}</b><span>{s.joined?<><Check/>{L('Joined','انضمّت')}</>:L('Preview','معاينة')}</span></div>
    <div className="wt-contact"><i>{s.joined?L('MA','م'): <UserPlus/>}</i>
      <span><b>{s.joined?L('Maya Ali','مايا علي'):L('New client','عميل جديد')}</b><small>{s.joined?L('Waiting for a plan','بانتظار الخطة'):L('Joins with your coach code','ينضم باستخدام رمز المدرّب')}</small></span>
      {s.joined?<CheckCheck/>:<Link2/>}</div>
    </>;
  case 'plan':return <>
    <div className="wt-line"><b>{L('Maya’s first week','أسبوع مايا الأول')}</b><span>{L('Sample','مثال')}</span></div>
    <Picker label={L('Sample program','مثال للبرنامج')} options={[L('Full body','الجسم كامل'),L('Upper / lower','علوي وسفلي')]} selected={s.plan} onPick={plan=>update({plan})}/>
    <div className="wt-week" aria-live="polite">{[L('M','ن'),L('T','ث'),L('W','ر'),L('T','خ'),L('F','ج'),L('S','س'),L('S','ح')].map((day,i)=>{
      const active=(s.plan?[0,1,3,4]:[0,2,4]).includes(i);
      return <span key={i} aria-hidden="true" data-on={active}>{day}<i>{active?<Dumbbell/>:'·'}</i></span>
    })}</div>
    <small className="wt-note" aria-live="polite">{s.plan?L('4 sessions · Alternating upper and lower body','٤ حصص بالتناوب بين الجزء العلوي والسفلي'):L('3 sessions · A rest day between lifts','٣ حصص مع يوم راحة بين التمارين')}</small></>;
  case 'schedule':return <>
    <div className="wt-contact"><CalendarDays/><span><b>{L('Maya’s check-ins','متابعات مايا')}</b><small aria-live="polite">{[L('Every Monday','كل اثنين'),L('Every other Monday','يوم الاثنين كل أسبوعين'),L('Once a month','مرة كل شهر')][s.interval]}</small></span></div>
    <Picker label={L('Check-in schedule','جدول المتابعة')} options={[L('Weekly','أسبوعياً'),L('2 weeks','كل أسبوعين'),L('Monthly','شهرياً')]} selected={s.interval} onPick={interval=>update({interval})}/></>;
  case 'review':return <>
    <div className="wt-line"><b>{L('Maya Ali','مايا علي')}</b><span>{L('Sample check-in','متابعة تجريبية')}</span></div>
    <button className="wt-check" aria-expanded={s.reviewed} onClick={()=>update({reviewed:!s.reviewed})}><ClipboardCheck/>{s.reviewed?(s.plan?L('4 sessions · Energy 4/5','٤ حصص · الطاقة ٤ من ٥'):L('3 sessions · Energy 4/5','٣ حصص · الطاقة ٤ من ٥')):[L('View weekly update','عرض المتابعة الأسبوعية'),L('View two-week update','عرض متابعة الأسبوعين'),L('View monthly update','عرض المتابعة الشهرية')][s.interval]}<Plus/></button>
    {s.reviewed&&<p className="wt-quote">{L('“I felt stronger on my last set.”','«شعرت بقوة أكبر في مجموعتي الأخيرة.»')}</p>}</>;
 }
}

// Preserve the original controls behind a focus-contained modal. A hidden widget,
// large text or a very short screen falls back to a self-contained illustration.
function positionFor(targets, panel) {
  const height=window.innerHeight, width=window.innerWidth;
  const baseGap=parseFloat(getComputedStyle(panel.parentElement).paddingBottom)||10;
  const maxH=height-panel.offsetHeight-baseGap-22;
  const el=targets.flatMap(s=>[...document.querySelectorAll(s)]).find(node=>{
    const box=node.getBoundingClientRect();
    return box.width>0&&box.height>0&&!node.closest('[inert],.is-hidden')&&getComputedStyle(node).visibility!=='hidden';
  });
  if(!el || maxH<104)return null;
  const bottom=!!el.closest('.bottom-nav');
  const dock=!!el.closest('.desktop-sidebar');
  let r=el.getBoundingClientRect();
  const topBar=document.querySelector('.app-header');
  const top=topBar && ['sticky','fixed'].includes(getComputedStyle(topBar).position)?topBar.getBoundingClientRect().height+8:12;
  if(!bottom&&!dock){
    if(r.height>maxH-top) return null;
    const desired=Math.max(top,Math.round((maxH-r.height)/2)+9);
    if(Math.abs(r.top-desired)>2){
      window.scrollTo({top:Math.max(0,window.scrollY+r.top-desired),behavior:'instant'});
      r=el.getBoundingClientRect()
    }
  }
  const x=Math.max(3,r.left-5), y=Math.max(3,r.top-5);
  const right=Math.min(width-3,r.right+5),low=Math.min(height-3,r.bottom+5);
  if(r.bottom>height||r.top<0||x>=right||low<=y)return null;
  if(!bottom&&!dock&&low>height-panel.offsetHeight-baseGap-11)return null;
  if(bottom&&y-panel.offsetHeight<30)return null;
  return {bounds:{top:y,left:x,width:right-x,height:low-y,borderRadius:Math.min(21,(low-y)/2)},bottom:bottom?height-y+14:null};
}
export function Walkthrough({role,onDone}){
 const {data,client,navigate}=useApp();
 const reduced=useMotionReduced(),coach=role==='coach';
 const steps=coach?COACH_STEPS:CLIENT_STEPS;
 const [index,setIndex]=useState(0),[s,set]=useState(starting),[light,setLight]=useState(null);
 const dialog=useRef(null),card=useRef(null),body=useRef(null),focus=useRef(null),startY=useRef(0),closing=useRef(false),unlock=useRef(null);
 const [switching,lock]=useState(false);
 function protectTap(){
   if(unlock.current!==null)return false;
   lock(true);
   unlock.current=setTimeout(()=>{unlock.current=null;lock(false)},140);
   return true;
 }
 const id=steps[index],last=index===steps.length-1;
 const empty=coach&&!data.clients.length,join=!!data.coachless;
 const today=dayKey();
 const context={coach,empty,join,waiting:!hasProgram(client),rest:!scheduleDay(client,today),resume:!!data.drafts?.[client.id],finished:data.sessions?.some(row=>row.clientId===client.id&&row.date===today)};
 const step=content(id,context),Icon=step.icon;
 const tryKey={lift:'logged',fuel:'food',invite:'joined'}[id];
 const practiced=tryKey&&s[tryKey];
 const testLabel={lift:L('Log practice set','سجّل مجموعة تجريبية'),fuel:L('Add sample meal','أضف وجبة تجريبية'),invite:L('Preview a client joining','شاهد كيف ينضمّ عميل')}[id];
 const finalLabel=coach?(empty?L('View invitation options','عرض خيارات الدعوة'):L('Open my dashboard','افتح لوحة التحكم')):join?L('Enter coach code','أدخل رمز المدرّب'):L('Go to Home','العودة للرئيسية');
 const action=last?finalLabel:tryKey&&!practiced?testLabel:L('Continue','متابعة');
 const targetKey=step.targets.join(',');
 function update(change){haptic('select');set(prev=>({...prev,...change}))}
 function finish(goHome){
   if(closing.current)return;
   closing.current=true;haptic(goHome?'success':'tap');
   onDone();
   if(goHome){
     navigate(coach?'dashboard':'today');
     requestAnimationFrame(()=>{
       if(join||empty){
         const el=document.querySelector(join?'.coachless input':'.coach-code-card');
         el?.scrollIntoView?.({block:'center',behavior:reduced?'instant':'smooth'});
         if(join)el?.focus({preventScroll:true});
       }else window.scrollTo({top:0,behavior:'instant'});
     });
   }
 }
 function go(to){
   if(to<0||to>=steps.length||!protectTap())return;
   haptic('select');setIndex(to);
 }
 function primary(event){
   if(unlock.current!==null)return;
   if(tryKey&&!practiced){if(event.detail>0)protectTap();haptic('success');set(prev=>({...prev,[tryKey]:true}));return}
   if(last)finish(true);else go(index+1);
 }
 useLayoutEffect(()=>{
   const el=dialog.current;
   const previous=document.activeElement;
   startY.current=window.scrollY;
   lockPageScroll();
   if(!el.open){if(el.showModal)el.showModal();else el.setAttribute('open','')}

   return ()=>{
     clearTimeout(unlock.current);unlock.current=null;
     el.close?.();unlockPageScroll();
     window.scrollTo({top:startY.current,behavior:'instant'});
     if(previous?.isConnected)previous.focus?.({preventScroll:true});
   };
 },[]);
 useLayoutEffect(()=>{
   let frame=0;
   const measure=()=>{
     if(!card.current)return;
     const result=positionFor(step.targets,card.current);
     setLight(old=>JSON.stringify(old)===JSON.stringify(result)?old:result);
   };
   const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure)};
   body.current.scrollTop=0;measure();schedule();
   focus.current?.focus({preventScroll:true});
   const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(schedule):null;
   observer?.observe(card.current);
   window.addEventListener('resize',schedule);
   window.visualViewport?.addEventListener('resize',schedule);
   return ()=>{observer?.disconnect();cancelAnimationFrame(frame);window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule)};
 },[index,targetKey]);
 const arrow=event=>{
   if(event.key==='Escape'){event.preventDefault();finish(false);return}
   if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
   event.preventDefault();
   const dir=(event.key==='ArrowRight'?1:-1)*(language()==='ar'?-1:1);
   if(event.target.closest?.('.wt-picker')){
      const list=[...event.target.parentElement.querySelectorAll('button')];
      const next=list[list.indexOf(event.target)+dir];if(next){next.focus();next.click()}return;
   }
   go(index+dir);
 };
 const fallback=!light;
 return <dialog className="walkthrough wt" data-no-translate="" data-haptic="off" data-step={id} data-role={role} ref={dialog} aria-modal="true" aria-labelledby="wt-title" aria-describedby="wt-caption" onKeyDown={arrow} onCancel={e=>{e.preventDefault();finish(false)}} data-still={reduced}>
   {light?<div aria-hidden="true" className="walkthrough-hole" style={light.bounds}/>:<div className="wt-dim" aria-hidden="true"/>}
   <section ref={card} className="walkthrough-card" style={light?.bottom?{bottom:light.bottom}:undefined} data-fallback={fallback}>
     <div className="wt-steps" role="progressbar" aria-label={L('Walkthrough','الجولة')} aria-valuenow={index+1} aria-valuemin={1} aria-valuemax={steps.length}>
       {steps.map((k,i)=><i key={k} data-filled={i<=index}/>)}
     </div>
     <header className="wt-top">
       <span><Icon size={15}/>{step.section}</span>
       <button className="walkthrough-skip" onClick={()=>finish(false)}>{last?L('Close','إغلاق'):L('Skip','تخطّي')}</button>
     </header>
     <div className="wt-scroll" ref={body}>
      <article key={id}>
       <h2 id="wt-title" ref={focus} tabIndex={-1}>{step.title}</h2>
       <p id="wt-caption">{step.hint}</p>
       <div className="wt-sample" data-success={!!practiced}><Practice id={id} context={context} s={s} update={update}/></div>
       {last&&<small className="wt-replay"><Settings size={14}/>{join||empty?L('Replay this tour from your welcome screen.','أعد هذه الجولة من شاشة الترحيب.'):L('Replay anytime from More.','أعد الجولة في أي وقت من «المزيد».')}</small>}
      </article>
     </div>
     <footer className="wt-actions">
       {index>0&&<button className="walkthrough-back" disabled={switching} onClick={()=>go(index-1)} aria-label={L('Back','رجوع')}><ChevronLeft/></button>}
       <button className="walkthrough-next" disabled={switching} onClick={primary} data-confirmed={!!practiced}>
        <span key={action}>{practiced&&<Check size={19}/>}{action}</span>
       </button>
     </footer>
     <span role="status" className="wt-sr">{practiced?({lift:L('Practice set logged','تم التسجيل التجريبي'),fuel:L('Sample meal added','أُضيفت وجبة تجريبية'),invite:L('Sample client joined','انضمّ عميل تجريبي')})[id]:''}</span>
   </section>
   {fallback&&<div className="wt-cover" aria-hidden="true"><img alt="" src={['/editorial/pairs.webp','/editorial/bar.webp','/editorial/steel.webp','/editorial/rack.webp'][index]}/><span>AVALEN</span></div>}
 </dialog>
}
