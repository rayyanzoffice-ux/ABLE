'use strict';
(() => {
const $ = id => document.getElementById(id);
const family = new URLSearchParams(location.search).has('family');
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const clock = e => new Date(e.ts).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
const truncate = s => s.length > 48 ? s.slice(0,45)+'…' : s;
let state = {events:[]}, active, requests=[], sound, busy=false, failed, pinned=false, alarmTimer=null;
const labels={read:'Marked read',ack:'Acknowledged',confirm:'Meaning confirmed by patient',cancel:'Cancelled',reopen:'Reopened',close:'Closed by caregiver'};
if(family){
  document.body.className='family';
  $('workspace').textContent='Family view';
  $('role').textContent='Switch to caregiver view';
  $('role').href='care.html';
  document.title='NAYAN AI • Family';
}
$('welcome').hidden=false;
$('pair').onsubmit=async e=>{
  e.preventDefault();
  $('pairError').textContent='';
  try{await Net.pair($('code').value,$('name').value.trim());$('pair').reset()}
  catch(err){$('pairError').textContent=err.message}
};
$('leave').onclick=async()=>{
  try{await Net.logout()}catch{$('pairError').textContent='Signed out locally. Revoke access at the patient board.'}
};
function createSiren(ctx){
 if(!ctx||ctx.state!=='running')return null;
 const carrier=ctx.createOscillator(), sweep=ctx.createOscillator(), depth=ctx.createGain(), volume=ctx.createGain();
 carrier.type='triangle';carrier.frequency.value=820;sweep.type='sine';sweep.frequency.value=0.9;depth.gain.value=320;
 sweep.connect(depth).connect(carrier.frequency);carrier.connect(volume).connect(ctx.destination);
 volume.gain.setValueAtTime(0,ctx.currentTime);volume.gain.linearRampToValueAtTime(0.24,ctx.currentTime+0.06);
 carrier.start();sweep.start();
 return ()=>{try{volume.disconnect();carrier.stop();sweep.stop();carrier.disconnect();sweep.disconnect();depth.disconnect()}catch{}};
}
let stopCareSiren=null,mutedAlarms=new Set(),currentAlarms=[],openEmergency=[],cancelling=false;const cancelIds=new Map();
async function cancelCareEmergency(id){
 if(cancelling||!state.online)return false;
 const e=openEmergency.find(e=>e.id===id);if(!e)return false;
 cancelling=true;$('careCancel').disabled=true;$('cancelError').textContent='Cancelling on all devices…';
 try{if(!cancelIds.has(id))cancelIds.set(id,Net.id());await Net.send({id:cancelIds.get(id),type:'close',text:'Emergency cancelled by caregiver',replyTo:id});$('cancelError').textContent='Cancellation sent';return true}
 catch(err){$('cancelError').textContent='Cancellation not confirmed. Retry. '+err.message;return false}finally{cancelling=false;$('careCancel').disabled=!state.online;}
}
$('careCancel').onclick=()=>{const e=openEmergency.find(e=>e.id===active)||openEmergency[0];if(e)cancelCareEmergency(e.id)};
window.addEventListener('message',e=>{if(e.source!==window.parent||e.origin!=='http://127.0.0.1:8743'||e.data?.type!=='nayan-ward-cancel')return;cancelCareEmergency(e.data.id).then(ok=>window.parent.postMessage({type:'nayan-ward-cancel-result',id:e.data.id,ok},e.origin))});
function stopCareAudio(){clearInterval(alarmTimer);alarmTimer=null;stopCareSiren?.();stopCareSiren=null}
function updateCareAlarm(){
 const sounding=currentAlarms.some(e=>!mutedAlarms.has(e.id));
 $('careStop').disabled=!sounding;
 $('careStop').textContent=sounding?'Mute locally':'Alarm stopped';
 if(sounding&&window.parent===window){if(!alarmTimer){beep(true);alarmTimer=setInterval(()=>beep(true),1000)}}
 else stopCareAudio();
}
$('careStop').onclick=()=>{
 currentAlarms.forEach(e=>mutedAlarms.add(e.id));updateCareAlarm();
 if(window.parent!==window)window.parent.postMessage({type:'nayan-ward-silence',ids:currentAlarms.map(e=>e.id)},'http://127.0.0.1:8743');
};
function beep(alarm=false){
  if(!sound||sound.state!=='running')return;
  if(alarm){if(!stopCareSiren)stopCareSiren=createSiren(sound);return}
  const o=sound.createOscillator(), g=sound.createGain();
  o.connect(g).connect(sound.destination);
  g.gain.value=.075;
  g.gain.exponentialRampToValueAtTime(.001,sound.currentTime+.4);
  o.frequency.value=alarm?880:580;o.start();o.stop(sound.currentTime+.42);
}
$('chime').onclick=()=>{
  if(sound){stopCareAudio();sound.close();sound=null}
  else {sound=new AudioContext();sound.resume().then(()=>{beep();updateCareAlarm()})}
  $('chime').setAttribute('aria-pressed',String(!!sound));
  $('chime').textContent=sound?'Sound on':'Enable alert sound';
};
function requestStatus(e){
  const updates=state.events.filter(x=>x.replyTo===e.id);
  const last=updates.filter(x=>['cancel','close','reopen'].includes(x.type)).at(-1);
  if(last && last.type!=='reopen')return last.type==='close'&&String(last.text).startsWith('Emergency cancelled')?labels.cancel:labels[last.type];
  const lastQuestion=updates.filter(x=>x.type==='question').at(-1);
  if(lastQuestion && state.events.some(y=>y.role==='patient' && y.type==='confirm' && y.replyTo===lastQuestion.id))return 'Verified';
  if(lastQuestion&&!state.events.some(y=>y.role==='patient'&&y.replyTo===lastQuestion.id))return 'Awaiting response';
  if(lastQuestion)return 'Response received';
  if(updates.some(x=>x.type==='ack'))return 'Acknowledged';
  return updates.some(x=>x.type==='read')?'Read':'Unread';
}
const closed=s=>s===labels.close||s===labels.cancel;
const emergency=e=>String(e.text||'').startsWith('EMERGENCY CALL —');
const awaitingAlarm=e=>emergency(e)&&!state.events.some(x=>x.replyTo===e.id&&['ack','close','cancel'].includes(x.type));
const emergencyOpen=e=>emergency(e)&&!closed(requestStatus(e));
const priority=e=>/chest (?:pain|hurts)|(?:difficulty|trouble) breathing|cannot breathe|can't breathe|سانس لینے میں دشواری|سینے میں درد|saans lene mein dushwari|seenay mein dard|urgent help|immediate help/i.test([e.text,e.translation].join(' '));
const order=(a,b)=>Number(closed(a.status))-Number(closed(b.status)) || Number(awaitingAlarm(b))-Number(awaitingAlarm(a)) || Number(priority(b))-Number(priority(a)) || b.ts-a.ts;
function stats(){
 const open=requests.filter(r=>!closed(r.status));
 const data=[['Open',open.length,'open'],['Flagged',open.filter(priority).length,'priority'],['Unread',open.filter(r=>r.status==='Unread').length,'unread'],['Waiting',open.filter(r=>r.status==='Awaiting response').length,'waiting']];
 $('stats').innerHTML=data.map(([name,n,f])=>'<button class="stat" data-filter="'+f+'"><strong>'+n+'</strong><small>'+name+'</small></button>').join('');
}
$('stats').onclick=e=>{const f=e.target.closest('[data-filter]')?.dataset.filter;if(f){$('filter').value=f;list()}};

function list(){
  const term=$('search').value.toLowerCase(), filter=$('filter').value;
  const hits=requests.filter(r=>
    [r.text,r.translation].join(' ').toLowerCase().includes(term) &&
    ({all:true,closed:closed(r.status),open:!closed(r.status),unread:r.status==='Unread',priority:!closed(r.status)&&priority(r),waiting:r.status==='Awaiting response'})[filter]);
  $('picker').hidden=!requests.length;
  $('picker').innerHTML=requests.map(r=>'<option value="'+esc(r.id)+'">'+clock(r)+' · '+r.status+' · '+esc(truncate(r.text))+'</option>').join('');
  $('picker').value=active||'';
  $('list').innerHTML=hits.map(r=>'<button class="item '+(r.id===active?'selected':'')+' '+(priority(r)&&!closed(r.status)?'flagged':'')+'" data-id="'+esc(r.id)+'"><bdi>'+esc(r.text)+'</bdi><small>'+clock(r)+' · '+r.status+(emergency(r)?' · EMERGENCY CALL':priority(r)&&!closed(r.status)?' · Priority flag':'')+'</small></button>').join('')||'<p>'+(requests.length?'No matches':'Waiting for a request')+'</p>';
}
$('search').oninput=list;
$('filter').onchange=list;
$('list').onclick=e=>{
  const id=e.target.closest('[data-id]')?.dataset.id;
  choose(id);
};
$('picker').onchange=e=>choose(e.target.value);
function choose(id){
  if(!id)return;
  active=id;pinned=true;document.title='NAYAN Care';$('careNew').hidden=true;list();actions();
  document.getElementById('e'+id)?.scrollIntoView({block:'nearest'});
};
function actions(){
  const r=requests.find(x=>x.id===active);
  const b=(type,text)=>'<button data-action="'+type+'">'+text+'</button>';
  $('actions').innerHTML=r?'<span>'+r.status+' · <bdi>'+esc(truncate(r.text))+'</bdi></span>'+
    (pinned?b('latest','Top request'):'')+
    (r.status===labels.cancel?'':closed(r.status)?b('reopen','Reopen'):
      (r.status==='Unread'?b('read','Mark read'):'')+
      (state.events.some(e=>e.type==='ack'&&e.replyTo===active)?'':b('ack','Acknowledge'))+b('close','Resolve request')):'';
  $('actions').querySelectorAll('button').forEach(el=>el.disabled=busy||!state.online);
  $('ask').disabled=busy||!state.online;
}
$('actions').onclick=e=>{
  const type=e.target.dataset.action;
  if(type==='latest'){pinned=false;active=requests[0]?.id;list();actions();$('feed').scrollTop=$('feed').scrollHeight}
  else if(type){if(type==='close'&&!confirm('Mark this request resolved? Confirm that appropriate assistance has been provided.'))return;send({type,text:labels[type],replyTo:active});}
};
function historyRow(e){
  const incoming=e.role==='patient';
  const ref=state.events.find(r=>r.id===e.replyTo);
  const context=ref?' '+esc(truncate(ref.text)):'';
  if(labels[e.type])return '<div class="event '+(e.type==='confirm'?'verified':'')+'">'+clock(e)+' · '+esc(e.name)+' · '+(e.type==='close'&&String(e.text).startsWith('Emergency cancelled')?'Emergency cancelled by caregiver':labels[e.type])+(context?' ·'+context:'')+'</div>';
  return '<div id="e'+esc(e.id)+'" class="row '+(incoming?'':'mine')+'"><small>'+esc(e.name)+' · '+clock(e)+(incoming?'':e.delivered?' · Delivered':' · Sent, awaiting device')+'</small><div class="bubble">'+
    (context?'<small>'+context+'</small>':'')+'<bdi '+(/[\u0600-\u06ff]/.test(e.text)?'lang="ur"':'')+'>'+esc(e.text)+'</bdi>'+
    (e.translation&&e.translation!==e.text?'<small><bdi>'+esc(e.translation)+'</bdi></small>':'')+
    (e.choices?.length?'<small>'+e.choices.map(esc).join(' · ')+'</small>':'')+'</div></div>';
}
function render(next){
  const prev=state;state=next;
  if(window.parent!==window){
    const open=state.paired?state.events.filter(e=>e.role==='patient'&&e.type==='message'&&!e.replyTo&&!closed(requestStatus(e))):[];
    window.parent.postMessage({type:'nayan-ward-status',paired:!!state.paired,online:!!state.online,alias:state.paired?state.profile?.alias:'',open:open.length,flagged:open.filter(priority).length,unread:open.filter(e=>requestStatus(e)==='Unread').length,emergencies:open.filter(awaitingAlarm).length,emergencyIds:open.filter(awaitingAlarm).map(e=>e.id),openEmergencyIds:open.filter(emergencyOpen).map(e=>e.id),lastIncoming:state.paired?state.events.filter(e=>e.role==="patient").at(-1)?.id||"":""},'http://127.0.0.1:8743');
  }
  const paired=state.paired;
  const alarms=paired?state.events.filter(e=>e.role==='patient'&&awaitingAlarm(e)):[];
  openEmergency=paired?state.events.filter(e=>e.role==='patient'&&e.type==='message'&&emergencyOpen(e)):[];
 $('careAlert').hidden=!openEmergency.length;$('careCancel').disabled=cancelling||!state.online;
  $('careAlertText').textContent=openEmergency.length?'EMERGENCY CALL · '+(state.profile?.alias||'Patient')+' · '+openEmergency.length+' active · '+alarms.length+' awaiting acknowledgement'+(!state.online?' · OFFLINE, status may be stale':''):'';
  currentAlarms=alarms;updateCareAlarm();if(alarms.length&&alarms.every(e=>mutedAlarms.has(e.id)))$('careAlertText').textContent+=' · Alarm stopped locally; request still active';
  $('link').className=state.online?'ok':'';
  $('link').textContent=!state.online?'Offline':paired?'Connected':'Local relay';
  $('leave').hidden=$('desk').hidden=!paired;
  $('welcome').hidden=paired;
  if(!paired){
    if(prev.paired){
      $('pairError').textContent='Session ended. Pair again to reconnect.';
      $('send').reset();$('search').value='';$('error').textContent='';
      for(const id of ['feed','actions','list','profile','announce','summary'])$(id).replaceChildren();
      active=failed=undefined;requests=[];pinned=false;
    }
    return;
  }
  const p=state.profile||{}, alias=p.alias||'Patient';
  const live=state.devices.some(d=>d.role==='patient'&&d.online);
  $('profile').innerHTML='<div class="line"><div class="avatar" aria-hidden="true">'+esc(alias[0].toUpperCase())+'</div><div><h2>'+esc(alias)+'</h2><small>'+
    (family?'Family board':esc([p.room&&'Room '+p.room,p.bed&&'Bed '+p.bed].filter(Boolean).join(' · ')||'Patient board'))+
    ' · '+(!state.online?'Unknown':live?'Online':'Away')+'</small></div></div><dl><dt>Language</dt><dd>'+esc(({en:'English',ur:'Urdu','ur-Latn':'Roman Urdu'})[p.lang]||p.lang||'—')+'</dd><dt>Input</dt><dd>'+esc(p.mode?.replace(/^./,c=>c.toUpperCase())||'—')+'</dd></dl>';
  requests=state.events.filter(e=>e.role==='patient'&&e.type==='message'&&!e.replyTo).map(e=>({...e,status:requestStatus(e)})).sort(order);stats();
  $('summary').textContent=requests.filter(r=>!closed(r.status)).length+' open · '+requests.filter(r=>r.status==='Unread').length+' unread';
  const feed=$('feed'),latest=requests[0]?.id;
  const added=state.events.at(-1)?.id!==prev.events.at(-1)?.id;
  const previousIds=new Set((prev.events||[]).map(e=>e.id));
  const incoming=state.events.filter(e=>e.role==='patient'&&!previousIds.has(e.id));
  if(!requests.some(r=>r.id===active))pinned=false;
  if(!pinned && (!$('msg').value||!active))active=latest;
  if(active!==latest && $('msg').value && active)pinned=true;
  if(prev.paired&&incoming.length){$('announce').textContent='New patient message. '+incoming.at(-1).text;document.title='New message · NAYAN Care';$('careNew').hidden=false;$('careNew').textContent='New message · View';if(!alarms.length)beep();}
  feed.innerHTML=state.events.map(historyRow).join('')||'<p>Messages from this board will appear here. You can ask a question below.</p>';
  list();actions();
  if(added&&!pinned)feed.scrollTop=feed.scrollHeight;
}
async function send(data){
  if(busy)return;
  busy=true;actions();$('error').textContent='';
  const payload=JSON.stringify(data);
  const id=failed?.payload===payload?failed.id:Net.id();
  try{
    await Net.send({...data,id});
    if(data.type==='question'){
      $('send').reset();$('options').hidden=true;$('custom').setAttribute('aria-expanded','false');pinned=false;
    }
    failed=null;
  }catch(err){failed={payload,id};$('error').textContent='Check conversation before retrying. '+err.message}
  finally{busy=false;actions()}
}
$('custom').onclick=()=>{
  const box=$('options');
  box.hidden=!box.hidden;
  $('custom').setAttribute('aria-expanded',String(!box.hidden));
  if(!box.hidden)$('choices').focus();
};
for(const [id,name] of [['brother','brother'],['mother','mother'],['check','']]){
  $(id).onclick=()=>{
    const lang=String(state.profile?.lang).toLowerCase();
    const ur=lang==='ur'||lang==='urdu'||lang==='1';
    const roman=lang==='ur-latn'||lang.includes('roman')||lang==='2';
    $('msg').value=ur?(name?'کیا آپ کا مطلب '+(name==='mother'?'اپنی والدہ':'اپنے بھائی')+' سے ہے؟':'کیا میں نے درست سمجھا؟'):
      roman?(name?'Kya aap ka matlab '+(name==='mother'?'ammi':'bhai')+' se hai?':'Kya main sahi samjha?'):
      name?'Do you mean your '+name+'?':'Have I understood you correctly?';
    $('msg').focus();
  };
}
$('send').onsubmit=e=>{
  e.preventDefault();
  const text=$('msg').value.trim();
  const choices=$('options').hidden?[]:$('choices').value.split(/[,،]/).map(x=>x.trim()).filter(Boolean);
  if(!text||choices.length===1||choices.length>4||choices.some(s=>s.length>128)||new Set(choices).size!==choices.length){
    $('error').textContent='Enter a question and either no choices or 2–4 different choices, up to 128 characters each.';return;
  }
  const r=requests.find(x=>x.id===active);
  send({type:'question',text,choices,replyTo:r&&!closed(r.status)?active:undefined});
};
const templates={
 pain:['How strong is the pain?','درد کتنا ہے؟','Dard kitna hai?',['Mild','Moderate','Severe','Not sure'],['ہلکا','درمیانہ','شدید','معلوم نہیں'],['Halka','Darmiyana','Shadeed','Maloom nahi']],
 location:['Where does it hurt?','درد کہاں ہے؟','Dard kahaan hai?',['Head','Chest','Stomach','Other'],['سر','سینہ','پیٹ','اور جگہ'],['Sar','Seena','Pait','Aur jagah']],
 comfort:['Are you more comfortable now?','کیا اب آپ کو زیادہ آرام ہے؟','Kya ab aap ko zyada aaram hai?',[],[],[]],
 need:['Do you need anything else?','کیا آپ کو اور کچھ چاہیے؟','Kya aap ko aur kuch chahiye?',[],[],[]]
};
function langIndex(){return state.profile?.lang==='ur'?1:state.profile?.lang==='ur-Latn'?2:0}
for(const [id,t] of Object.entries(templates))$(id).onclick=()=>{
 const i=langIndex();$('msg').value=t[i];$('choices').value=t[3+i].join(', ');
 $('options').hidden=!t[3+i].length;$('custom').setAttribute('aria-expanded',String(!$('options').hidden));$('msg').focus();
};
$('quickActions').innerHTML='<button data-phrase="0">I received your request</button><button data-phrase="1">I will check with you shortly</button><button data-phrase="2">Has your request been addressed?</button>';
const phrases=[['I received your request. Is that correct?','آپ کا پیغام موصول ہوا۔ کیا یہ درست ہے؟','Aap ka paigham mosool hua. Kya yeh durust hai?'],['I will check with you shortly. Is that okay?','میں جلد آپ سے رابطہ کروں گا۔ کیا یہ ٹھیک ہے؟','Main jald aap se rabta karunga. Kya yeh theek hai?'],['Has your request been addressed?','کیا آپ کی درخواست پوری ہو گئی ہے؟','Kya aap ki darkhwast poori ho gayi hai?']];
$('quickActions').onclick=e=>{const i=e.target.closest('[data-phrase]')?.dataset.phrase;if(i!==undefined){$('msg').value=phrases[+i][langIndex()];$('choices').value='';$('options').hidden=true;$('custom').setAttribute('aria-expanded','false');$('msg').focus()}};
$('export').onclick=()=>{
 if(!state.paired)return;
 if(!confirm('Export this fictional demonstration conversation to a local JSON file?'))return;
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({profile:state.profile,events:state.events},null,2)],{type:'application/json'}));a.download='nayan-demo-log.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('careNew').onclick=()=>{ $('careNew').hidden=true;document.title='NAYAN Care';$('feed').scrollTop=$('feed').scrollHeight;};
Net.start(family?'family':'care',render);
})();
