import test from 'node:test';
import assert from 'node:assert/strict';
import { workoutCard } from '../src/avalen/workout-card.js';

test('workout PNGs keep the selected aspect ratio and draw only the intended fields in both directions', async () => {
  const previous = {document:globalThis.document, Image:globalThis.Image};
  try {
    for(const rtl of [false,true]) for (const layout of ['story','stats','square']) {
      const painted = [];
      const ctx = {
        save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},drawImage(){},
        createLinearGradient(){return {addColorStop(){}};},
        measureText(text){return {width:text.length*32};},
        fillText(value,x,y){painted.push({value,x,y,dir:this.direction});},
      };
      const canvas={getContext:() => ctx,toBlob(callback,type){callback(new Blob(['example'],{type}));}};
      globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return canvas;}};
      globalThis.Image=class {width=1400;height=900;async decode(){}};
      const title=rtl?'الجزء العلوي أ':'Upper Body A';
      const data={image:'equipment.webp',brand:'Avalen',title,layout,rtl,date:'18 Dec',
        caption:rtl?'اكتمل التمرين':'Workout complete',stats:[['42','min'],['15','sets'],['6,440','kg']],
        client:'private',notes:'sensitive',coachMessage:'personal'};
      const result=await workoutCard(data);
      assert.equal(result.type,'image/png');
      assert.equal(canvas.width,1080);
      assert.equal(canvas.height,layout==='square'?1080:1920);
      const values=painted.map(row=>row.value);
      for(const value of [title,'42','15','6,440','Avalen',data.caption])assert.ok(values.includes(value));
      assert.equal(values.some(value=>['private','sensitive','personal'].includes(value)),false);
      assert.ok(painted.every(row=>row.y>0&&row.y<canvas.height&&row.x>0&&row.x<1080&&row.dir===(rtl?'rtl':'ltr')));
      assert.equal(painted.find(row=>row.value===title).x,rtl?1008:72);
    }
  } finally {
    for(const [key,value] of Object.entries(previous)) {
      if(value === undefined) delete globalThis[key];
      else globalThis[key]=value;
    }
  }
});
