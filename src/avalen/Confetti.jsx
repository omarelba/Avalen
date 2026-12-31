import { useEffect, useRef } from 'react';
import { useMotionReduced } from './motion.jsx';

// Two short, staggered fans. Integrate by elapsed time so 60 and 120 Hz
// screens have the same arcs. The canvas never owns focus or pointer events.
export function Confetti({burst=74}) {
  const ref=useRef(null), reduced=useMotionReduced();
  useEffect(()=>{
    const canvas=ref.current;
    if (!canvas || reduced) return;
    const ctx=canvas.getContext('2d');
    if (!ctx) return;
    const colors=document.documentElement.dataset.theme==='light'
      ? ['#99631c','#dcab4e','#227b60','#2da882','#625d51']
      : ['#e6c28e','#ffe8b6','#77d4ab','#fff9ea','#bda6fc'];
    const host=canvas.closest('dialog') || canvas;
    // Wait until the modal is in the top layer before measuring it.
    let cancelDraw;
    const measure=requestAnimationFrame(()=>{
    const w=host.clientWidth || innerWidth, h=host.clientHeight || innerHeight;
    const scale=Math.min(2,globalThis.devicePixelRatio||1);
    canvas.width=w*scale; canvas.height=h*scale;
    canvas.style.display='block'; ctx.scale(scale,scale);
    const pieces=Array.from({length:burst},(_,i)=>{
      const side=i%2?1:-1;
      return {side,delay:Math.random()*.12+(side > 0 ? .035 : 0),
        speed:(.30+Math.random()*.65)*w,
        rise:(.83+Math.random()*.68)*h, depth:.55+Math.random()*.6,
        phase:Math.random()*Math.PI*2, spin:4+Math.random()*8,
        tint:colors[i%colors.length],long:i%3===0};
    });
    let start,frame,disposed=false;
    function draw(now){
      if(disposed) return;
      start??=now;
      const elapsed=(now-start)/1000-.18;
      ctx.clearRect(0,0,w,h);
      if(elapsed>1.85 || document.hidden) {canvas.style.display='none';return;}
      for(const p of pieces){
        const t=elapsed-p.delay;
        if(t<=0)continue;
        const x=(p.side>0?0:w)+p.side*p.speed*(1-Math.exp(-2.1*t))*.92+Math.sin(t*6+p.phase)*10;
        const y=.49*h-p.rise*t+1.16*h*t*t;
        if(y>h+20||y< -20)continue;
        ctx.save();
        ctx.translate(x,y);ctx.rotate(p.phase+p.spin*t);
        ctx.globalAlpha=Math.max(0,Math.min(1,t*16,(1.66-t)*2.4));
        ctx.scale(p.depth, p.depth*(.18+.82*Math.abs(Math.cos(t*p.spin+p.phase))));
        ctx.fillStyle=p.tint;
        if(p.long)ctx.fillRect(-5,-1.7,10,3.4);
        else ctx.fillRect(-2.6,-2.6,5.2,5.2);
        ctx.restore();
      }
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
    cancelDraw=()=>{disposed=true;cancelAnimationFrame(frame);};
    });
    return ()=>{cancelAnimationFrame(measure);cancelDraw?.();};
  },[reduced,burst]);
  return reduced?null:<canvas ref={ref} className="confetti-burst" aria-hidden="true"/>;
}
