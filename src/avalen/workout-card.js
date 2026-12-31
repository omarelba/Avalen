// Each design is rendered once, locally. Only the public fields passed to this
// function are drawn. No exercise notes, user names, coaching messages or PRs.
export async function workoutCard({image,brand,logo,title,caption,stats,rtl,layout='story',date=''}) {
  const canvas=document.createElement('canvas');
  const square=layout==='square', ledger=layout==='stats';
  const height=square?1080:1920;
  canvas.width=1080;canvas.height=height;
  const c=canvas.getContext('2d');
  if(!c)throw new Error('canvas');
  const load=async src=>{const im=new Image();im.src=src;await im.decode();return im;};
  const [im,mark]=await Promise.all([load(image),logo?load(logo):null]);
  const x=rtl?1008:72, dir=rtl?-1:1;
  const paper='#f6f5f0', mint='#a8f0ce';
  c.textAlign=rtl?'right':'left';c.direction=rtl?'rtl':'ltr';
  function write(value,y,size,weight=600,color=paper,px=x,width=936){
    c.fillStyle=color;
    c.font=weight+' '+size+'px -apple-system,BlinkMacSystemFont,Arial,sans-serif';
    c.fillText(String(value),px,y,width);
  }
  function band(y){c.fillStyle='#ffffff59';c.fillRect(72,y,936,2);}
  function crop(y,h) {
    const scale=Math.max(1080/im.width,h/im.height);
    c.save();c.beginPath();c.rect(0,y,1080,h);c.clip();
    c.drawImage(im,(1080-im.width*scale)/2,y+(h-im.height*scale)/2,im.width*scale,im.height*scale);
    c.restore();
  }
  function masthead(y){
    if(mark){
      const size=Math.min(70/mark.width,70/mark.height);
      c.drawImage(mark,rtl?938:72,y-54,mark.width*size,mark.height*size);
    }
    write(brand||'Avalen',y,46,700,paper,x+dir*(mark?90:0),535);
    c.textAlign=rtl?'left':'right';
    write(date,y,30,500,paper,1080-x,300);
    c.textAlign=rtl?'right':'left';
  }
  function measures(y){
    stats.forEach(([value,label],index)=>{
      const pos=x+dir*index*322;
      write(value,y,75,660,paper,pos,295);
      write(label,y+66,34,500,'#e3e5e1',pos,290);
    });
  }
  if(ledger){
    c.fillStyle='#0a0b0b';c.fillRect(0,0,1080,height);
    masthead(164);band(234);
    write(caption,335,33,650,mint);write(title,470,97,700);
    crop(562,514);
    for(let i=0;i<3;i++){
      const y=1235+205*i;
      const [value,label]=stats[i];
      write(value,y,110,660,i===2?mint:paper,x,598);
      c.textAlign=rtl?'left':'right';write(label,y-12,40,500,paper,1080-x,322);c.textAlign=rtl?'right':'left';
      band(y+54);
    }
  }else{
    crop(0,height);
    const shade=c.createLinearGradient(0,0,0,height);
    for(const [at,color] of [[0,'#060708c9'],[.31,'#06070820'],[.57,'#060708b0'],[1,'#060708fa']])shade.addColorStop(at,color);
    c.fillStyle=shade;c.fillRect(0,0,1080,height);
    masthead(square?110:178);
    const base=square?721:1400;
    const size=square?87:106;
    c.font='700 '+size+'px -apple-system,BlinkMacSystemFont,Arial,sans-serif';
    const lines=[];
    for(const word of title.trim().split(/\s+/)){
      const line=lines.at(-1);
      if(line && c.measureText(line+' '+word).width<932)lines[lines.length-1]+=' '+word;
      else lines.push(word);
    }
    if(lines.length>3){lines.length=3;lines[2]+='…';}
    const start=base-(lines.length-1)*size*1.21;
    write(caption,start-size*1.26,34,640,mint);
    lines.forEach((line,i)=>write(line,start+i*size*1.21,size,700));
    band(base+78);
    measures(base+(square?191:219));
  }
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('export')),'image/png'));
}
