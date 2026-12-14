// Only the active, visible panel accepts input. Never replay an interrupted dwell.
const modal=document.querySelector('dialog'),dot=document.querySelector('#point');
let mode='Touch',paused=false,scanTimer,scanIndex=-1,row=null,focused=[],target=null,since=0,cool=0,lastFrame=0,calibrating=false,lossAt=0,locked=null;
function controls(){
 return [...(modal.open?modal:document.querySelector('main')).querySelectorAll('button:not(:disabled),a')].filter(b=>b.offsetWidth);
}
function unfocus(){
 for(let b of focused){b.classList.remove('active');b.style.removeProperty('--progress')}
 focused=[];target=null;dot.hidden=true;dot.classList.remove('aimed');
}
function resetInput(){
 blinkButton=null;scanDue=0;scanHeld=null;scanInterrupted=false;closing=false;
 unfocus();scanIndex=-1;row=null;cool=performance.now()+700;
}
function scanNext(){
 if(!['Switch','Pulse'].includes(mode)||calibrating||paused||busy)return;
 let list=controls(),rows=[];
 if(!modal.open){
   const core=list.filter(b=>b.closest('.grid,nav,footer')||b.classList.contains('sos-call')||b.classList.contains('sos-retry')||b.classList.contains('sos-silence')||b.classList.contains('sos-cancel'));
   list=mode==='Pulse'?core:[...core,...list.filter(b=>!core.includes(b))]
 }
 for(let b of list){
  let last=rows.at(-1);
  if(!last||Math.abs(last[0].offsetTop-b.offsetTop)>10)rows.push([b]);else last.push(b)
 }
 if(!prefs.rows||mode==='Pulse')rows=list.map(b=>[b]);
 if(row)rows=row.map(b=>[b]);
 unfocus();if(!rows.length)return;
 scanIndex=(scanIndex+1)%rows.length;focused=rows[scanIndex];
 focused.forEach(b=>b.classList.add('active'));focused[0].scrollIntoView({block:'nearest'});
 if(prefs.audio&&!window.readingPhrase)voice(focused.map(b=>b.innerText).join(', '))
}
function switchPress(){
 clearSosGesture();if(paused){paused=false;render();return}if(!focused.length)return scanNext();
 if(focused.length>1){row=focused;scanIndex=-1;scanNext()}
 else {let b=focused[0];resetInput();b.click()}
}
document.addEventListener('keydown',e=>{
 if(calibrating||e.target.matches('input,textarea,select')||document.hidden)return;
 if(e.code==='Tab'&&['Switch','Pulse'].includes(mode)&&!e.shiftKey&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();if(!e.repeat)recordSosGesture('tab');return}
 if(e.key==='Escape'){if(modal.open)modal.close();else if(mode!=='Touch')changeMode('Touch');else go('home');return}
 if(e.code==='Space'&&mode==='Pulse'){
   e.preventDefault();
   if(e.repeat||busy||paused||document.hidden)return;
   if(scanInterrupted||performance.now()-lastScanFrame>350){changeMode('Switch');return}
   if(!closing&&focused.length===1&&controls().includes(focused[0])&&performance.now()>=cool)switchPress();
   return
 }
 if(e.code==='Space'&&(mode==='Side'||mode==='Rail')){e.preventDefault();changeMode('Switch');return}
 if(e.code==='Space'&&lossAt&&modal.open){e.preventDefault();if(!e.repeat)changeMode('Switch');return}
 if(e.code==='Space'&&mode==='Switch'){e.preventDefault();if(!e.repeat&&!busy&&performance.now()>=cool)switchPress()}
});
function changeMode(next){
 if(typeof clearSosGesture==='function')clearSosGesture();sideReset();
 clearInterval(scanTimer);if(dot.parentNode!==document.body)document.body.append(dot);if(window.Vision)Vision.stop();resetInput();locked=null;calibrating=false;paused=false;
 mode=next;if(lossAt){log('recovered',Date.now()-lossAt);lossAt=0}
 if(modal.open)modal.close();render();publish();
 if(next==='Switch')scanTimer=setInterval(scanNext,prefs.speed)
}
function interrupted(reason){
 if(!camera())return;
 changeMode('Touch');lossAt=Date.now();log('loss');
 panel(T('Tracking paused','کیمرہ رک گیا','Tracking ruk gayi'),'<p>'+esc(reason)+'</p><p>'+T('Your draft is safe. Press Space for switch scanning or choose an input.','آپ کا پیغام محفوظ ہے','Paigham mehfooz hai')+'</p>'+modeButtons())
}
const camera=()=>['Gaze','Head','Blink','Side','Rail','Pulse'].includes(mode);
const isBlink=()=>mode==='Blink'||mode==='Rail';
let blinkButton=null,blinkStart=0;
function blinkNote(note){
 const info=document.getElementById('blinkStatus');
 if(info)info.textContent=note;
 if(window.Vision)Vision.stats.clickStatus=note
}
function railY(){
 const r=document.getElementById('rail')?.getBoundingClientRect();
 return r?(r.top+document.querySelector('#rail button').offsetHeight-22)/innerHeight:.5
}
function cursorAt(x,y){
 if(mode==='Rail')y=railY();

 if(!isBlink()||paused||calibrating||document.hidden)return;
 const parent=modal.open?modal:document.body;
 if(dot.parentNode!==parent)parent.append(dot);
 dot.hidden=false;dot.style.left=x*innerWidth+'px';dot.style.top=y*innerHeight+'px';
}
function rememberButton(){
 const now=performance.now();
 if(target&&now-since>=200&&now-lastFrame<220&&now>=cool){
  blinkButton=target;blinkStart=now
 }
}
function finishBlink(x,y){
 const held=blinkButton;blinkButton=null;
 if(held&&held===target&&held.isConnected&&performance.now()-blinkStart<1700){
  sample(x,y,1,true);blinkNote('Click accepted')
 }else blinkNote(held?'No click · reopen on the same button':'No click · wait for the mint ring')
}
function sample(x,y,q,blink=false){
 if(mode==='Rail'){if(modal.open||!document.getElementById('rail')){unfocus();return}y=railY()}
 let now=performance.now();
 if(!camera()||paused||calibrating||document.hidden||!Number.isFinite(q)||q<.42||!(x>0&&x<1&&y>0&&y<1)){unfocus();return}
 if(now-lastFrame>280)unfocus();lastFrame=now;
 if(isBlink())cursorAt(x,y);
 let px=x*innerWidth,py=y*innerHeight,b=document.elementFromPoint(px,py)?.closest('button');
 if(mode==='Rail'&&!b?.closest('#rail'))b=null;
 if(b!==target)unfocus();
 dot.hidden=false;dot.style.left=px+'px';dot.style.top=py+'px';
 if(!b||!controls().includes(b)||now<cool)return;
 let bounds=b.getBoundingClientRect();
 if(!isBlink()&&locked&&Math.hypot(px-locked.x,py-locked.y)<Math.min(innerWidth,innerHeight)*.1)return;
 locked=null;
 if(!target){
 if(Math.min(px-bounds.left,bounds.right-px,py-bounds.top,bounds.bottom-py)<6)return;
 target=b;focused=[b];b.classList.add('active');since=now
 }
 let progress=(now-since)/prefs.dwell;
 if(isBlink())dot.classList.toggle('aimed',now-since>=200);
 if(!isBlink())b.style.setProperty('--progress',Math.min(100,progress*100)+'%');
 if(isBlink()?blink:progress>=1){
 locked={x:px,y:py};resetInput();b.click()
 }
}
setInterval(()=>{if(camera()&&mode!=='Pulse'&&performance.now()-lastFrame>280)unfocus()},150)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&camera()&&!calibrating)interrupted('Window hidden')});
function begin(next){
 changeMode(next);calibrating=true;let started=performance.now();
 const ready=()=>{calibrating=false;log('calibrated',Math.round(performance.now()-started));resetInput();render()};
 try{
 Promise.resolve(Vision.start({onScan:scanFrame,onPause:()=>{armed=false;sideGap();resetInput()},onResume:()=>{armed=false;sideGap();resetInput()},onSwitch:()=>changeMode('Switch'),onEasy:()=>begin(next==='Blink'?'Rail':'Side'),mode:next==='Pulse'?'scan':next==='Rail'?'rail':next==='Side'?'side':next==='Head'?'head':'gaze',points:prefs.points,onPoint:next==="Side"?sidePoint:sample,onGap:()=>{if(mode!=='Pulse')unfocus();sideGap()},onLoss:interrupted,onReady:ready,onCancel:()=>changeMode('Touch'),...(['Blink','Rail'].includes(next)?{onBlink:finishBlink,onClose:rememberButton,onMove:cursorAt,onNotice:blinkNote,onInvalid:()=>{blinkButton=null}}:{})})).catch(e=>interrupted(e.message))
 }catch(e){interrupted(e.message)}
}

// Two horizontal choices at a time. A center hold unlocks each new decision.
let sideList=null,armed=false,middleAt=0,choice=0,sideSince=0,sourceGrid=null;
function sideReset(){
 sideList=null;sourceGrid=null;armed=false;middleAt=choice=sideSince=0;
 document.querySelector('#sideBar')?.remove();
 document.querySelectorAll('.sidePick').forEach(b=>b.classList.remove('sidePick'))
}
function sideGap(){choice=sideSince=middleAt=0;document.querySelectorAll('.sidePick').forEach(b=>b.classList.remove('sidePick'))}
function sidePoint(x,y,q){
 const now=performance.now(),grid=document.querySelector('main .grid');
 if(mode!=='Side'||calibrating||!grid||modal.open||document.hidden||paused||busy||!(q>=.42)){sideReset();return}
 if(now-lastFrame>280)sideGap();lastFrame=now;
 if(grid!==sourceGrid){
  sideReset();sourceGrid=grid;
  sideList=[...grid.querySelectorAll('button')];
  if(sideList.length<2){sideReset();return}
  grid.insertAdjacentHTML('beforebegin','<div id="sideBar"><b></b><span></span><b></b></div>');
 }
 const bar=document.querySelector('#sideBar'),half=Math.ceil(sideList.length/2);
 const halves=[sideList.slice(0,half),sideList.slice(half)];
 for(let i=0;i<2;i++){
  const label=halves[i].map(b=>b.innerText).join('  /  ');
  const cell=bar.children[i*2];
  if(cell.textContent!==label)cell.textContent=label;
 }
 const cue=bar.children[1];
 if(!armed){
  cue.textContent='Look here until arrows appear';
  if(Math.abs(x-.5)<.115){if(!middleAt)middleAt=now;if(now-middleAt>350){armed=true;middleAt=0}}
  else middleAt=0;
  return
 }
 const dir=x<.34?-1:x>.66?1:0;
 if(choice!==dir){sideGap();choice=dir;sideSince=now}
 if(!dir){cue.textContent=sideList.length>2?'← Look at a group →':'← Look at a card →';return}
 const picked=halves[dir<0?0:1];
 picked.forEach(b=>b.classList.add('sidePick'));
 const frac=Math.min(1,(now-sideSince)/prefs.dwell);
 cue.textContent=(dir<0?'Hold left · ':'Hold right · ')+Math.round(frac*100)+'%';
 if(frac<1)return;
 armed=false;sideGap();
 if(picked.length===1){const b=picked[0];sideReset();if(b.isConnected)b.click()}
 else sideList=picked
}

// Only advance on fresh, open-eye frames. Freeze the highlighted element during closure.
let scanDue=0,scanHeld=null,scanChanged=0,lastScanFrame=0,scanInterrupted=false,closing=false;
function scanFeedback(text){
 const hint=document.querySelector('.tip');
 if(hint&&hint.textContent!==text)hint.textContent=text
}
function scanFrame(state,t,reason){
 if(mode!=='Pulse'||calibrating||paused||document.hidden)return;
 const gap=lastScanFrame&&t-lastScanFrame>350;lastScanFrame=t;
 if(state==='lost'||gap){
   scanHeld=null;closing=false;scanInterrupted=true;unfocus();clearSosGesture();
   scanFeedback('Paused · '+(reason||'Camera delayed')+' · Face camera or press Space for switch mode');
   return
 }
 if(scanInterrupted){
   if(state!=='open')return;
   scanInterrupted=false;scanChanged=t;scanDue=focused[0]?.isConnected?t+Math.max(1000,prefs.speed):0;
   scanFeedback('Tracking restored · Wait for the highlight, then blink again');return
 }
 if(state==='closed'){
   if(!closing){
     closing=true;
     scanHeld=focused.length===1&&t-scanChanged>=120?focused[0]:null;
   }
   scanFeedback(scanHeld?'Highlight held · Reopen both eyes':'Wait for a steady highlight');
   return
 }
 const candidate=scanHeld;scanHeld=null;closing=false;
 if(state==='sos-blink'){recordSosGesture('blink');scanDue=t+Math.max(1000,prefs.speed);return}
 if(state==='select')clearSosGesture();
 if(!busy&&state==='select'&&performance.now()>=cool&&candidate&&candidate===focused[0]&&candidate.isConnected&&controls().includes(candidate)){
   resetInput();candidate.click();return
 }
 if(candidate)scanDue=Math.max(scanDue,t+500);
 if(!scanDue||t>=scanDue){
   scanNext();scanChanged=t;scanDue=t+Math.max(1000,prefs.speed)
 }
 const label=focused[0]?.innerText||'';
 scanFeedback(t-scanChanged<120?'Next choice · '+label:'Ready · '+label+' · Press Space or blink for about one second')
}
