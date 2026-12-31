import React,{useState,useEffect,useRef} from 'react';
import {Check, Download, Share2} from 'lucide-react';
import {Modal, Button, IMAGES, BACKGROUNDS, Notice} from './ui.jsx';
import {download,saveFile,useFile} from './store.js';
import {useApp} from './context.js';
import {direction,t,locale} from './i18n.js';
import {workoutCard} from './workout-card.js';

export function WorkoutShare({session,stats,onClose}) {
  const {data}=useApp(), coach=data.coach;
  const [layout,setLayout]=useState('story');
  const [selected,select]=useState(IMAGES[session.cover]?session.cover:0);
  const [custom,setCustom]=useState(session.coverFile||null);
  const [prepared,setPrepared]=useState(null),[pending,setPending]=useState(false);
  const [error,setError]=useState(''),[note,setNote]=useState('');
  const [retry,setRetry]=useState(0);
  const lock=useRef(false), logo=useFile(coach.logo?.id), photo=useFile(custom?.id);
  const bg=custom?photo:IMAGES[selected];
  const title=t(session.title);
  const labels=[stats[0][0]===1?t('minute'):t('minutes'),stats[1][0]===1?t('set'):t('sets'),t('kg lifted')];
  const values=stats.map(([v],i)=>[v.toLocaleString(locale()),labels[i]]);
  const key=JSON.stringify([session.id,title,coach.brand,values,layout,retry]);
  const date=new Date(session.date+'T12:00:00').toLocaleDateString(locale(),{month:'short',day:'numeric',year:'numeric'});
  const card=prepared?.key===key && prepared.image===bg && prepared.logo===logo?prepared:null;
  useEffect(()=>{
    let alive=true,objectURL;
    setNote('');setError('');
    if (custom && bg===null){setError(t('This photo is unavailable. Choose a background or upload it again.'));return;}
    if(!bg || (coach.logo && logo===''))return;
    workoutCard({layout,date,image:bg,logo,brand:coach.brand,title,caption:t('WORKOUT COMPLETE'),stats:values,rtl:direction()==='rtl'})
      .then(blob=>{
        if(!alive)return;
        const file=new File([blob],'avalen-progress.png',{type:'image/png'});
        objectURL=URL.createObjectURL(blob);
        // Decode offscreen. Keep the last visible card until the replacement is ready.
        const image=new Image();
        image.src=objectURL;
        return image.decode().then(()=>{
          if(alive)setPrepared({key,image:bg,logo,file,url:objectURL});
          else URL.revokeObjectURL(objectURL);
        });
      }).catch(()=>{if(objectURL)URL.revokeObjectURL(objectURL);if(alive)setError(t('Could not export your image. Please try again.'));});
    return ()=>{alive=false;};
  },[key,bg,logo,custom,coach.logo?.id]);
  useEffect(()=>()=>{if(prepared)URL.revokeObjectURL(prepared.url);},[prepared]);
  const nativeShare=Boolean(navigator.share && navigator.canShare);
  function save(){
    if(!card||pending)return;
    try{download(card.file,card.file.name);setNote(t('Image download started.'));}
    catch{setError(t('Could not export your image. Please try again.'));}
  }
  async function share(){
    if(lock.current||!card)return;
    lock.current=true;setPending(true);setError('');setNote('');
    try{
      const files=[card.file];
      // Prepare before the gesture so WebKit retains user activation.
      if(navigator.share && navigator.canShare?.({files})) await navigator.share({files,title});
      else save();
    }catch(e){if(e.name!=='AbortError')setError(t('Sharing is unavailable. Save the image instead.'));}
    finally{lock.current=false;setPending(false);}
  }
  return <Modal title={t('Share workout')} className="workout-share-sheet studio-share" onClose={onClose} canClose={!pending}>
    <div className="layout-choices" role="group" aria-label={t('Card layout')}>
      {[['story','Story'],['stats','Stats'],['square','Square']].map(([id,label])=><button key={id} type="button" aria-pressed={layout===id} disabled={pending} onClick={()=>setLayout(id)}>{t(label)}</button>)}
    </div>
    <div className="artwork" data-layout={layout} aria-busy={!card&&!error}>
      {prepared&&(!error||card)?<img key={prepared.url} src={prepared.url} alt={[title,...values.map(v=>v.join(' '))].join(' · ')}/>:<span>{error||t('Preparing image…')}</span>}
    </div>
    <div className="background-picker" role="group" aria-label={t('Make it yours')}>
      {IMAGES.map((src,i)=><button type="button" key={i} style={{backgroundImage:'url('+src+')'}} aria-pressed={!custom&&i===selected} disabled={pending} aria-label={t('{value} background',{value:BACKGROUNDS[i]})} onClick={()=>{select(i);setCustom(null);if(error)setRetry(v=>v+1);}}>
        {!custom && selected===i && <Check size={18}/>}</button>)}
    </div>
    <div className="share-actions" data-native={nativeShare}>
      {nativeShare && <Button disabled={!card||pending} onClick={share}><Share2 size={18}/>{t('Share workout')}</Button>}
      <Button secondary={nativeShare} disabled={!card||pending} onClick={save}><Download size={17}/>{t('Save image')}</Button>
    </div>
    {error && <p role="alert" className="error">{card?error:<button className="text-link" onClick={()=>setRetry(v=>v+1)}>{t('Try again')}</button>}</p>}
    {note&&<Notice>{note}</Notice>}
    <div className="share-extras">
      <label className="upload-inline">{t('Use your own photo')}<input type="file" accept="image/*" disabled={pending} onChange={async event=>{
        const file=event.target.files?.[0];event.target.value='';
        if(!file||lock.current)return;
        lock.current=true;setPending(true);
        try{setCustom(await saveFile(file));}catch(e){setError(e.message);}
        finally{setPending(false);lock.current=false;}
      }}/></label>
      <button className="text-link" onClick={async()=>{
        const caption=[title,...values.map(v=>v.join(' ')),coach.brand].join(' · ');
        try{await navigator.clipboard.writeText(caption);setNote(t('Caption copied.'));}catch{setNote(caption);}
      }}>{t('Copy caption')}</button>
    </div>
  </Modal>;
}
