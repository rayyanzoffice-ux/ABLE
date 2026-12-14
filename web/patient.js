const $=s=>document.querySelector(s),main=$('main'),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const defaults={alias:'Demo 01',room:'A',bed:'01',lang:0,dwell:1400,speed:2200,points:5,rate:1,volume:1,scale:1,gap:16,layout:'Simple',keyboard:'Grouped',rows:false,audio:false,light:false,high:false};
let data=JSON.parse(localStorage.nayan||'{}'),prefs={...defaults,...data.prefs},lang=prefs.lang,
 view=data.view||'home',draft=data.draft||'',undo=data.undo||[],redo=[],reply=data.reply||null,kind=data.kind||'message',pending=data.pending||null,historyStack=data.stack||[],busy=false,net={devices:[],events:[]},pairInfo=null,toastTimer,tech=false;
data.favs??=[];data.logs??=[];data.freq??={};
const save=()=>{Object.assign(data,{prefs,view,draft,undo,reply,kind,pending,stack:historyStack});localStorage.nayan=JSON.stringify(data)};
function log(action,value=1){data.logs.push({time:Date.now(),mode,action,value});data.logs=data.logs.slice(-2000);save()}
const T=(e,u,r)=>[e,u,r][lang]||e,locale=()=>['en','ur','ur-Latn'][lang],nameOf=k=>Board.labels[k]?.[lang]||k;
function notify(text){clearTimeout(toastTimer);$('#notice').textContent=text;toastTimer=setTimeout(()=>$('#notice').textContent='',4300)}
function voice(s){if(s)window.speak(s,/[؀-ۿ]/.test(s)?1:lang===2?2:0,prefs.rate,prefs.volume,e=>notify(e?.message||e||'Voice unavailable'))}
function profile(){return {alias:prefs.alias,bed:prefs.bed,room:prefs.room,lang:locale(),mode}}
function publish(){if(net.online&&net.paired)Net.profile(profile()).catch(e=>notify(e.message))}
const icon=k=>k?Board.icon(k):'';
let callbacks=new Map(),serial=0;
const SOS_TEXT='EMERGENCY CALL — I need immediate caregiver assistance.';
let sosAudio=null,sosTimer=null,sosId=null,sosPending=false,sosAccepted=false,sosError='',sosMuted=false,sosCount=0,sosKind='',sosStart=0;
let incomingSeen=new Set(),unreadIncoming=new Set(),incomingReady=false;
function unlockPatientAudio(){
 try{if(!sosAudio)sosAudio=new AudioContext();if(sosAudio.state==='suspended')sosAudio.resume().catch(()=>{})}catch{}
}
document.addEventListener('pointerdown',unlockPatientAudio,{capture:true});
document.addEventListener('keydown',unlockPatientAudio,{capture:true});
function createSiren(ctx){
 if(!ctx||ctx.state!=='running')return null;
 const carrier=ctx.createOscillator(), sweep=ctx.createOscillator(), depth=ctx.createGain(), volume=ctx.createGain();
 carrier.type='triangle';carrier.frequency.value=820;sweep.type='sine';sweep.frequency.value=0.9;depth.gain.value=320;
 sweep.connect(depth).connect(carrier.frequency);carrier.connect(volume).connect(ctx.destination);
 volume.gain.setValueAtTime(0,ctx.currentTime);volume.gain.linearRampToValueAtTime(0.24,ctx.currentTime+0.06);
 carrier.start();sweep.start();
 return ()=>{try{volume.disconnect();carrier.stop();sweep.stop();carrier.disconnect();sweep.disconnect();depth.disconnect()}catch{}};
}
let stopPatientSiren=null,sosCancelling=false,cancelId=null;
function sosClosed(id=sosId){return !!id&&net.events.some(e=>e.replyTo===id&&['cancel','close'].includes(e.type))}
async function cancelEmergency(){
 if(!sosId||sosClosed()||sosCancelling||sosPending)return;
 const id=sosId;sosCancelling=true;silenceSos();updateAlertUI();
 try{if(!net.online)throw Error('Offline');cancelId??=Net.id();await Net.send({id:cancelId,type:'cancel',text:'Emergency cancelled by patient',replyTo:id});}
 catch(e){sosError='Cancellation not confirmed. Other devices may still be sounding. Retry when connected.';notify(sosError)}finally{sosCancelling=false;updateAlertUI()}
}
function patientTone(alarm=false){
 if(!sosAudio||sosAudio.state!=='running')return;
 if(alarm){if(!stopPatientSiren)stopPatientSiren=createSiren(sosAudio);return}
 try{for(let i=0;i<(alarm?3:2);i++){let o=sosAudio.createOscillator(),g=sosAudio.createGain(),t=sosAudio.currentTime+i*.23;o.frequency.value=alarm?(i%2?880:660):520+i*260;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.09,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.18);o.connect(g).connect(sosAudio.destination);o.start(t);o.stop(t+.2)}}catch{}
}
function clearSosGesture(){sosCount=0;sosStart=0;sosKind='';updateAlertUI()}
function recordSosGesture(k){
 const now=performance.now(),limit=k==='blink'?20000:4000;
 if(sosKind!==k||now-sosStart>limit){sosCount=0;sosStart=now;sosKind=k}
 if(++sosCount===5){clearSosGesture();raiseSos()}else updateAlertUI();
}
function startSosTone(){
 sosMuted=false;patientTone(true);clearInterval(sosTimer);sosTimer=setInterval(()=>patientTone(true),2000);
}
function silenceSos(){sosMuted=true;clearInterval(sosTimer);sosTimer=null;stopPatientSiren?.();stopPatientSiren=null;updateAlertUI()}
function alertEvent(){return sosId&&net.events.find(e=>e.id===sosId)}
function sosAcknowledged(){return sosId&&net.events.some(e=>e.replyTo===sosId&&['ack','close'].includes(e.type)&&e.role!=='patient')}
function updateAlertUI(){
 const el=document.getElementById('sosState'),gesture=document.getElementById('sosGesture');
 if(gesture)gesture.textContent=sosCount?sosCount+'/5 '+(sosKind==='blink'?'long blinks':'Tab presses'):'';
 const now=performance.now();if(sosCount&&now-sosStart>(sosKind==='blink'?20000:4000)){sosCount=0;sosKind='';if(gesture)gesture.textContent=''}
 if(!el)return;
 if(sosId&&sosClosed()){if(sosTimer||stopPatientSiren)silenceSos();sosId=null;sosAccepted=false;cancelId=null;sosError='';}
 let e=alertEvent(),ack=sosAcknowledged();
 if(ack&&sosTimer)silenceSos();
 el.hidden=!sosId;
 const label=document.getElementById('sosLabel');
 if(label)label.textContent=ack?'Caregiver acknowledged the demo alert.':sosPending?'Calling caregiver — local alarm active.':e?.delivered?'Alert reached a paired device — awaiting caregiver acknowledgement.':sosAccepted||e?'Accepted by relay — caregiver receipt not confirmed.':sosError||'Local alarm only — caregiver not reached.';
 const r=document.querySelector('.sos-retry'),m=document.querySelector('.sos-silence');document.querySelectorAll('.modal-silence').forEach(b=>b.hidden=!sosId||sosMuted||!!ack);
 if(r)r.hidden=!!(ack||sosPending||sosAccepted||e);
 if(m)m.hidden=!!(sosMuted||ack);
 if(label&&sosMuted&&!ack)label.textContent+=' · Alarm silenced; request still active.';
 if(label&&sosCancelling)label.textContent='Cancelling emergency on all devices…';else if(label&&sosError.startsWith('Cancellation'))label.textContent=sosError;
 document.querySelectorAll('.sos-cancel').forEach(b=>{b.hidden=!sosId;b.disabled=sosCancelling||sosPending});
 document.title=unreadIncoming.size?'('+unreadIncoming.size+') NAYAN AI — new message':'NAYAN AI · Communication board';
}
async function raiseSos(){
 if(sosPending)return;
 if(sosId&&!sosClosed()&&(sosAccepted||alertEvent())){if(sosMuted&&!sosAcknowledged())startSosTone();updateAlertUI();return}
 if(!sosId||sosClosed()){sosId=Net.id();sosAccepted=false;cancelId=null}
 sosError='';sosPending=true;startSosTone();updateAlertUI();
 try{
   if(!net.online)throw Error('Relay offline');
   await Net.send({id:sosId,type:'message',text:SOS_TEXT,lang:'en',replyTo:''});
   sosAccepted=true;
 }catch(e){sosError='Delivery not confirmed — local alarm only. Check connection and retry.'}
 finally{sosPending=false;updateAlertUI()}
}
function observeIncoming(state){
 if(!state.paired){incomingSeen.clear();unreadIncoming.clear();incomingReady=false;return}
 if(!sosId){const open=(state.events||[]).filter(e=>e.role==='patient'&&e.type==='message'&&String(e.text).startsWith('EMERGENCY CALL —')&&!sosClosed(e.id));if(open.length){sosId=open.at(-1).id;sosAccepted=true;if(!sosAcknowledged())startSosTone()}}
 const messages=(state.events||[]).filter(e=>e.role!=='patient'&&['question','ack','close','reopen','cancel'].includes(e.type));
 if(!incomingReady){messages.forEach(e=>incomingSeen.add(e.id));incomingReady=true;return}
 let added=false;for(const e of messages)if(!incomingSeen.has(e.id)){incomingSeen.add(e.id);unreadIncoming.add(e.id);added=true}
 if(added&&!sosTimer)patientTone(false);
 updateAlertUI();
}
setInterval(updateAlertUI,500);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearSosGesture()});

function btn(label,fn,ic='',cls='',art=-1){
 callbacks.set(++serial,fn);
 return '<button data-action="'+serial+'" class="'+cls+'">'+(art>=0?'<span aria-hidden="true" class="art a'+art+'"></span>':icon(ic))+'<span>'+esc(label)+'</span></button>'
}
document.addEventListener('click',async e=>{
 let b=e.target.closest('[data-action]');if(!b)return;const urgent=b.matches('.sos-call,.sos-retry,.sos-silence,.sos-cancel');if(!urgent&&(busy||calibrating||(paused&&b.closest('main')&&!b.closest('header')&&b.innerText!=='Resume')))return;
 let fn=callbacks.get(+b.dataset.action);if(!fn)return;
 resetInput();log('selection');try{await fn()}catch(err){notify(err.message)}
})
const pictureKeys={needs:'🍽️',body:'🩹',medical:'🩺',replies:'💬',comfort:'🛏️',family:'👪',help:'🤝',people:'👥',room:'💡',feelings:'🙂',routine:'🕒',activities:'🎵',water:'🥛',heart:'🩹',door:'🚻',person:'👤',phone:'📞',home:'🏠',moon:'😴',blanket:'🛌',repeat:'🔁',speak:'🔊',quiet:'🔇',pause:'⏸️',questions:'❓',sun:'☀️',cold:'❄️',yes:'✅',no:'❌',confirm:'✅',cancel:'❌',music:'🎵',study:'📖',edit:'✏️',eye:'👁️',send:'📨',star:'⭐',more:'➕',back:'↩️',message:'💬',talk:'💬',worried:'😟',sad:'😢',preferences:'⚙️'};
const specificPictures={'Water':'🥛','Pain':'🩹','Bathroom':'🚽','Change position':'🛏️','Food':'🍲','Hungry':'🍲','Dry mouth':'🥛','Personal care':'🧼','Call nurse':'👩‍⚕️','Call doctor':'👨‍⚕️','Breathing difficulty':'🫁','Medication question':'💊','Medication concern':'💊','Immediate help':'🚨','Nausea':'🤢','Dizziness':'😵‍💫','Head':'🤕','Back':'🧍','Stomach':'🩹','Chest':'🫁','Neck':'🧍','Arms':'💪','Legs':'🦵','Mother':'👩','Father':'👨','Husband':'👨','Wife':'👩','Son':'👦','Daughter':'👧','Brother':'👦','Sister':'👧','Grandmother':'👵','Grandfather':'👴','Uncle':'👨','Aunt':'👩','Cousin':'👥','Friend':'🤝','Grandchild':'🧒','Someone else':'👤','Any family member':'👪','Speak with someone':'💬','Ask for a phone call':'📞','Request a visit':'🚪','Ask caregiver to contact':'📲','Turn left':'⬅️','Turn right':'➡️','Sit up':'🪑','Lie down':'🛌','Raise head':'⬆️','Adjust legs':'🦵','Other position':'🛏️','More people':'👥','Pillow':'🛏️','Glasses':'👓','Wash':'🧼','Clothes':'👕'};
function pictureFor(label,ic){
 let en=label;
 for(const rows of Object.values(Board.groups)){const r=rows.find(x=>x.slice(0,3).includes(label));if(r){en=r[0];break}}
 if(typeof familyPeople!=='undefined'){const r=familyPeople.find(x=>x.includes(label));if(r)en=r[0]}
 if(typeof familyActions!=='undefined'){const r=familyActions.find(x=>x.slice(1,4).includes(label));if(r)en=r[1]}
 return specificPictures[en]||pictureKeys[ic]||'💬';
}
const card=(label,fn,ic,art)=>{const b=btn(label,fn,ic,'card',art);if(/^\d+$/.test(label))return b;return b.replace(/<svg[\s\S]*?<\/svg>/,'<span class="card-picture" aria-hidden="true">'+pictureFor(label,ic)+'</span>')};
function panel(title,body){
 resetInput();modal.innerHTML='<div class="bar"><h2 class="grow">'+esc(title)+'</h2>'+btn('Cancel Emergency · All devices',cancelEmergency,'cancel','sos-cancel')+btn(T('Mute locally','الارم بند کریں','Alarm band karein'),silenceSos,'quiet','sos-silence modal-silence')+btn(T('Done','بند کریں','Band'),()=>modal.close(),'cancel')+'</div>'+body;
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
modal.addEventListener('close',()=>{resetInput();render()});
function go(page){if(page==='home')historyStack=[];else if(page!==view)historyStack.push(view);view=page;render()}
function back(){view=historyStack.pop()||'home';render()}
function edit(s){
 if(s!==draft){undo.push(draft);undo=undo.slice(-35);redo=[];draft=s;pending=null;kind='message';save()}
}
function append(s){edit((draft.trim()?draft.trim()+' ':'')+s);go('review')}
function correct(reverse=false){
 let list=reverse?redo:undo;if(!list.length)return;
 (reverse?undo:redo).push(draft);draft=list.pop();kind='message';pending=null;log('correction');render()
}
const rows=Object.values(Board.groups).flat();
function equivalent(s){let r=rows.find(r=>r.slice(3,6).includes(s));return r?r[s===r[3]?4:3]:''}
function latest(){return net.events.at(-1)}
function status(){
 let recipient=net.devices.some(d=>d.role!=='patient'&&d.online);
 return !net.online?'Local only':recipient?T('Caregiver online','نگہبان موجود ہے','Caregiver online'):T('No caregiver online','نگہبان موجود نہیں','Caregiver offline')
}
async function confirmSend(local=false){
 if(busy||!draft.trim()){notify('Choose a message first');return}
 if(!local&&!net.devices.some(d=>d.online&&d.role!=='patient')){notify('No caregiver online. Draft kept. Choose Speak only or pair a device.');log('failed');return}
 busy=true;
 try{
 let s=draft.trim();if(!local){
 pending??={id:Net.id(),type:kind,text:s,lang:locale(),translation:equivalent(s),replyTo:reply?.id||''};save();
 let start=performance.now();await Net.send(pending);log('server_ms',Math.round(performance.now()-start))
 }
 data.last=s;data.freq[s]=(Number(data.freq[s])||0)+1;log(local?'spoken_request':'sent',s.length);
 draft='';undo=[];redo=[];reply=null;kind='message';pending=null;go('home');if(local){
   notify('Preparing speech on this device. Nothing sent.');
   window.speak(s,lang,prefs.rate,prefs.volume,
     error=>notify(error+' Nothing sent.'),
     phase=>notify(phase==='playing'?'Speaking on this device. Nothing sent.':'Playback finished. Nothing sent. Choose Repeat to hear it again.'))
 }else{notify('Sent to relay · check Messages for delivery');voice(s)}
 }catch(e){notify('Delivery uncertain. Check Messages before retrying. '+e.message);log('failed')}finally{busy=false}
}
function modeButtons(){return '<div class="bar">'+[['Pulse','Deep blink + switch','eye'],['Switch','Physical switch · Space','scan'],['Touch','Direct touch','person']].map(([v,l,i])=>btn(l,()=>['Touch','Switch'].includes(v)?changeMode(v):begin(v),i)).join('')+'</div>'}
function modes(){
 panel(T('Choose input','طریقہ منتخب کریں','Input chunein'),modeButtons()+'<p>Switch + blink highlights one option at a time. Close both eyes for about one second on the highlighted choice and reopen. No aiming required. Press Space to choose the highlight or Escape for touch. Camera stays on this device. No gaze cursor is required. Escape stops camera control on the board.</p><p>Switch scans buttons. Press Space to choose. A partner can read and point through the same options. Use an agreed signal and wait for explicit confirmation.</p><a href="print.html" target="_blank">Printable board</a>')
}
// Fixed relationship choices: no typing and no inferred contacts.
const familyPeople=[
 ['Mother','امی','Ammi'],['Father','ابو','Abu'],['Husband','شوہر','Shohar'],['Wife','بیوی','Biwi'],
 ['Son','بیٹا','Beta'],['Daughter','بیٹی','Beti'],['Brother','بھائی','Bhai'],['Sister','بہن','Behen'],
 ['Grandmother','دادی یا نانی','Dadi ya Nani'],['Grandfather','دادا یا نانا','Dada ya Nana'],
 ['Uncle','چچا یا ماموں','Chacha ya Mamoo'],['Aunt','خالہ یا پھوپھی','Khala ya Phuppo'],
 ['Cousin','کزن','Cousin'],['Friend','دوست','Dost'],['Grandchild','پوتا یا نواسہ','Pota ya Nawasa'],
 ['Someone else','کوئی اور','Koi aur'],['Any family member','کوئی گھر والا','Koi ghar wala']
];
const familyActions=[
 ['talk','Speak with someone','کسی سے بات کریں','Kisi se baat karein','talk'],
 ['call','Ask for a phone call','فون پر بات کریں','Phone par baat karein','phone'],
 ['visit','Request a visit','ملاقات کریں','Mulaqat karein','home'],
 ['contact','Ask caregiver to contact','رابطہ کروائیں','Rabta karwayen','family']
];
function familyMessage(action,person){
 const [en,ur,ro]=person;
 const other=en==='Someone else',any=en==='Any family member';
 const e=other?'someone else':any?'a family member':'my '+en.toLowerCase();
 const u=other?'کسی اور':any?'کسی گھر والے':'میرے '+ur;
 const r=other?'kisi aur':any?'kisi ghar walay':'mere '+ro;
 return ({talk:['I would like to speak with '+e+'.','مجھے '+u+' سے بات کرنی ہے۔','Mujhe '+r+' se baat karni hai.'],
 call:['Please help me call '+e+'.','براہ کرم '+u+' سے فون پر بات کروائیں۔','Barah-e-karam '+r+' se phone par baat karwayen.'],
 visit:['I would like '+e+' to visit me.','براہ کرم '+u+' کو ملاقات کے لیے بلائیں۔','Barah-e-karam '+r+' ko mulaqat ke liye bulayen.'],
 contact:['Please contact '+e+'.','براہ کرم '+u+' سے رابطہ کریں۔','Barah-e-karam '+r+' se rabta karein.']})[action||'contact'][lang];
}
function render(){
 if(modal.open)return;
 if(view==='type'||view.startsWith('keys'))view='more';
 callbacks.clear();resetInput();save();
 document.documentElement.lang=locale();document.body.dir=lang===1?'rtl':'ltr';document.body.className=(prefs.light?'light ':'')+(prefs.high?'high':'');
 document.body.style.setProperty('--scale',prefs.scale);document.body.style.setProperty('--gap',prefs.gap+'px');
 const home=view==='home',type=view==='type'||view.startsWith('keys'),review=view==='review',more=view==='more';
 const category=k=>card(nameOf(k),()=>go(k),k),keyboard=T('Type','لکھیں','Likhein'),yes=T('Yes','ہاں','Haan'),no=T('No','نہیں','Nahi'),someone=T('Someone else','کوئی اور','Koi aur');
 let title=nameOf(view),cards=[],pre='',nav=[],cols=4;
 if(home){
 title=T('What would you like to say?','آپ کیا کہنا چاہتے ہیں؟','Aap kya kehna chahte hain?');
 cards=['needs','body','medical','replies','comfort','family'].map(category);cols=3;
 if(prefs.layout==='Standard')cards.push(...['help','people','room','feelings','routine','activities'].map(category));
 if(prefs.layout==='Minimal'){cards=Board.groups.replies.slice(0,2).map(r=>card(r[lang],()=>append(r[3+lang]),r[6]));cols=2}
 }else if(more){
 title=T('More choices','مزید انتخاب','Mazeed');cards=Object.keys(Board.groups).filter(k=>!['family','comfort','talk'].includes(k)).map(category);
 cards.push(card(T('Saved','محفوظ','Mehfooz'),()=>go('saved'),'star'))
 }else if(view==='saved'){
 title=T('Saved & frequent','محفوظ پیغامات','Mehfooz');cards=[...new Set([...data.favs,...Object.keys(data.freq).sort((a,b)=>data.freq[b]-data.freq[a])])].slice(0,12).map(s=>card(s,()=>append(s),'star'));
 if(!cards.length)pre='<p>Choose any card and select Save on the review screen.</p>'
 }else if(review){
 title=T('Is this what you want to say?','کیا آپ یہی کہنا چاہتے ہیں؟','Kya aap yehi kehna chahte hain?');
 cards=[card(T('Choose again','دوبارہ چنیں','Dobara chunein'),()=>{edit('');go(reply?'answer':'home')},'back'),card(T('Add more','مزید شامل کریں','Aur'),()=>go('home'),'more'),card(T('Speak only','صرف بولیں','Sirf bolein'),()=>confirmSend(true),'speak'),card(T('Confirm & send','تصدیق اور ارسال','Tasdeeq aur bhejein'),()=>confirmSend(),'send')];
 nav.push(btn(data.favs.includes(draft)?'Unsave':'Save',()=>{data.favs=data.favs.includes(draft)?data.favs.filter(x=>x!==draft):[draft,...data.favs];render()},'star'))
 }else if(view==='answer'&&reply){
 title=reply.text;let choices=reply.choices||[];
 cards=choices.map(s=>card(s,()=>append(s),'message'));
 cards.push(card(yes,()=>append(Board.groups.replies[0][3+lang]),'yes'),card(no,()=>go('disagree'),'no'),card(someone,()=>go('people'),'people'),card(T('Repeat','دہرائیں','Dohrayein'),()=>append(Board.groups.help[1][3+lang]),'repeat'));
 nav.push(btn(T('Meaning is correct','مطلب درست ہے','Matlab durust hai'),()=>{edit(Board.groups.replies[2][3+lang]);kind='confirm';go('review')},'confirm','ok'),btn('Other replies',()=>go('more'),'more'))
 }else if(view==='disagree'){
 title=no;cards=[card(no,()=>append(Board.groups.replies[1][3+lang]),'no'),card(someone,()=>{edit(Board.groups.replies[1][3+lang]);go('people')},'people'),card(T('More choices','مزید انتخاب','Mazeed'),()=>go('more'),'more')];cols=3
 }else if(view==='family'){
 title=T('What would you like to do?','آپ کیا کرنا چاہتے ہیں؟','Aap kya karna chahte hain?');cols=2;
 cards=familyActions.map(([key,en,ur,ro,ic])=>card(T(en,ur,ro),()=>{data.familyAction=key;go('familyPerson')},ic));
 }else if(view==='familyPerson'||view==='familyMore'){
 title=T('Who would you like to contact?','آپ کس سے رابطہ کرنا چاہتے ہیں؟','Aap kis se rabta karna chahte hain?');cols=3;
 const action=familyActions.find(a=>a[0]===data.familyAction)||familyActions[3];
 pre='<div class="tip">'+esc(T(action[1],action[2],action[3]))+'</div>';
 const people=view==='familyPerson'?familyPeople.slice(0,8):familyPeople.slice(8);
 cards=people.map(person=>card(person[lang],()=>append(familyMessage(action[0],person)),'person'));
 if(view==='familyPerson')cards.push(card(T('More people','مزید لوگ','Mazeed log'),()=>go('familyMore'),'more'));
 }else if(view==='people'){
 title=T('Which person?','کون سا فرد؟','Kaun sa fard?');cols=3;
 cards=familyPeople.slice(0,8).map(person=>card(person[lang],()=>append(familyMessage('contact',person)),'person'));
 cards.push(card(T('More people','مزید لوگ','Mazeed log'),()=>{data.familyAction='contact';go('familyMore')},'more'));
 }else if(view==='position'){
 title=T('How should we move you?','آپ کی پوزیشن کیسے بدلیں؟','Aap ki position kaise badlein?');cols=3;
 const options=[
 ['Turn left','بائیں کروٹ','Baen karwat','Please help me turn left.','میری بائیں کروٹ بدل دیں۔','Meri baen karwat badal dein.'],
 ['Turn right','دائیں کروٹ','Daen karwat','Please help me turn right.','میری دائیں کروٹ بدل دیں۔','Meri daen karwat badal dein.'],
 ['Sit up','بٹھائیں','Bithayen','Please help me sit up.','مجھے بٹھانے میں مدد کریں۔','Mujhe bithane mein madad karein.'],
 ['Lie down','لٹائیں','Litayen','Please help me lie down.','مجھے لٹانے میں مدد کریں۔','Mujhe litane mein madad karein.'],
 ['Raise head','سر اونچا کریں','Sar ooncha karein','Please raise my head support.','میرے سر کا سہارا اونچا کریں۔','Mere sar ka sahara ooncha karein.'],
 ['Adjust legs','ٹانگیں ٹھیک کریں','Taangein theek karein','Please help adjust my legs.','میری ٹانگوں کی پوزیشن درست کریں۔','Meri taangon ki position durust karein.'],
 ['Other position','دوسری پوزیشن','Doosri position','Please help me change position.','میری پوزیشن بدلنے میں مدد کریں۔','Meri position badalne mein madad karein.']
 ];
 cards=options.map(r=>card(r[lang],()=>append(r[3+lang]),'comfort'));
 }else if(view==='intensity'){ title=T('How strong is the pain?','درد کتنا ہے؟','Dard kitna hai?');cols=3;pre='<div class="draft">'+esc(data.pain||'')+'</div>';cards=[1,2,3,4,5,6,7,8,9,10].map(n=>card(String(n),()=>{const pain=data.pain||'';delete data.pain;append(pain+' '+T('My pain level is '+n+' out of 10.','میرا درد دس میں سے '+n+' ہے۔','Mera dard 10 mein se '+n+' hai.'))},'heart'));cards.push(card(T('Skip','چھوڑ دیں','Chhor dein'),()=>{const pain=data.pain||'';delete data.pain;append(pain)},'back'));}else if(Board.groups[view]){
 cards=Board.groups[view].map(r=>card(r[lang],()=>{if(view==='needs'&&r[0]==='Pain')return go('body');if(view==='needs'&&r[0]==='Change position')return go('position');if(view==='body'){data.pain=r[3+lang];return go('intensity')}append(r[3+lang])},r[6]))
 }else{view='home';return render()}
 if(camera()&&cards.length===4)cols=2;
 if(isBlink())pre='<div id="blinkStatus" class="tip" role="status">Wait for the mint ring. Blink for about one second and reopen on the same button.</div>'+pre;
 if(mode==='Switch')pre='<div class="tip">Press Space when your choice lights up. SOS: press Tab 5 times in 4 seconds, or select Emergency call. Escape for touch.</div>'+pre;
 if(mode==='Pulse')pre='<div class="tip">Deep blink + switch · Close both eyes for about one second when your choice lights up. Reopen to select. Press Space to select. SOS: 5 longer blinks (1.25–1.8 s) in 20 seconds, or 5 Tab presses in 4 seconds.</div>'+pre;
 document.body.classList.toggle('tracking',camera());
 if(!home)nav.unshift(btn(T('Back','واپس','Wapas'),back,'back'),btn(T('Home','گھر','Home'),()=>go('home'),'home'));
 if((mode==='Switch'||mode==='Pulse')&&home&&prefs.layout==='Simple'){
   cols=3
 }
 if(home&&prefs.layout==='Minimal')nav.push(...['family','comfort','talk'].map(k=>btn(nameOf(k),()=>go(k),k)));if(home&&!(['Pulse','Switch'].includes(mode)&&prefs.layout==='Simple'))nav.push(btn(T('Yes / No','ہاں / نہیں','Haan / Nahi'),()=>go('replies'),'yes'),btn(nameOf('help'),()=>go('help'),'help'));if(home)nav.push(btn(T('Saved','محفوظ','Mehfooz'),()=>go('saved'),'star'),btn(T('More','مزید','Mazeed'),()=>go('more'),'more'));
 if(review)pre+='<div class="playHint">'+T('Speak only plays aloud here. Confirm & send shares the message with a paired caregiver.','صرف بولیں سے آواز یہیں سنائی دے گی۔ تصدیق اور ارسال سے پیغام نگہبان کو جائے گا۔','Sirf bolein se awaaz yahin chalegi. Tasdeeq aur bhejein se paigham caregiver ko jaye ga.')+'</div>';
 if(draft&&!review)nav.push(btn(T('Review','جائزہ','Jaiza'),()=>go('review'),'send','ok'));
 if(undo.length)nav.push(btn('Undo',()=>correct(),'undo'));if(redo.length)nav.push(btn('Redo',()=>correct(true),'redo'));
 if(draft)nav.push(btn(T('Clear','صاف کریں','Saaf'),()=>{edit('');reply=null;go('home')},'delete'));
 if(data.last&&home)nav.push(btn(T('Repeat','دہرائیں','Dobara'),()=>voice(data.last),'repeat'));
 let header='<header><strong><i></i>nayan</strong><span class="grow"></span><span id="connection">'+esc(status())+'</span>'+btn('Patients',patients,'person')+(prefs.speaks?btn('Voice',voicePanel,'speak'):'')+btn(T('Pair','جوڑیں','Jorein'),pair,'phone')+btn(camera()?(mode==='Rail'?'Blink ↔':mode==='Pulse'?'Deep blink + switch':mode)+' · Camera on':mode,modes,camera()?'eye':'person')+btn(paused?'Resume':T('Pause','توقف','Rokein'),()=>{if(camera())changeMode('Touch');paused=!paused;stopSpeech();render()},'pause')+btn(T('Settings','ترتیبات','Settings'),settings,'settings')+btn(T('Emergency call','فوری مدد','Fori madad'),raiseSos,'help','sos-call')+'</header><div id="sosGesture" role="status"></div><div id="sosState" hidden role="alert"><strong id="sosLabel"></strong><div>'+btn('Retry call',raiseSos,'repeat','sos-retry')+btn('Cancel Emergency · All devices',cancelEmergency,'cancel','sos-cancel')+btn(T('Mute locally','الارم بند کریں','Alarm band karein'),silenceSos,'quiet','sos-silence')+'</div></div>';
 let languages=['EN','اردو','Roman'].map((s,i)=>btn(s,()=>{lang=prefs.lang=i;if(type)view='type';render();publish()},'',lang===i?'blue':'')).join('');
 main.innerHTML=header+(paused?'<h1>Paused</h1>'+btn('Resume',()=>{paused=false;render()},'yes','ok'):'<section><h1>'+esc(title)+'</h1>'+languages+'</section>'+(reply&&view!=='answer'?'<div class="bar">'+esc(reply.text)+btn('Detach reply',()=>{reply=null;kind='message';pending=null;go('home')})+'</div>':'')+(draft&&!type?'<div class="draft" dir="auto">'+esc(draft)+'</div>':'')+pre+'<div class="grid '+(cards.length>4||type?'dense':'')+'" style="--cols:'+cols+'">'+cards.join('')+'</div><nav>'+nav.join('')+'</nav>')+'<footer><span>'+esc(prefs.alias)+' · Research prototype · Not an emergency call system</span>'+btn(T('Messages','پیغامات','Paigham'),inbox,'message')+'</footer>';

 if(mode==='Rail'&&!paused&&!calibrating)buildRail();
 updateStatus();updateAlertUI()
}
function buildRail(){
 const grid=main.querySelector('.grid'),all=[...grid.querySelectorAll('button')];
 if(!all.length)return;
 grid.insertAdjacentHTML('beforebegin','<section id="rail" dir="ltr"></section>');
 const bar=$('#rail');
 function choices(list){
  resetInput();
  const middle=Math.ceil(list.length/2);
  const halves=[list.slice(0,middle),list.slice(middle)];
  const choose=items=>{
   if(items.length===1){items[0].click();return}
   choices(items)
  };
  bar.innerHTML=halves.map((items,i)=>items.length?btn(items.map(b=>b.innerText).join(' / '),()=>choose(items)):'').join('')+
   '<small>Look left or right. When the dot turns mint, close both eyes for about one second and reopen. '+(list===all?'':'Choose again to select a card.')+'</small>';
  if(list!==all)bar.insertAdjacentHTML('beforeend',btn('Restart choices',()=>choices(all),'back','restart'));
  for(const b of all)b.style.opacity=list.includes(b)?'1':'.48'
 }
 choices(all)
}
const accessNames={Assisted:'Caregiver-assisted',Pulse:'Switch + blink',Rail:'Horizontal cursor + blink',Blink:'Full cursor + blink',Gaze:'Gaze dwell',Side:'Left / right dwell',Touch:'Finger touch',Switch:'One finger · Space',Head:'Head movement'};
function patients(){
 const profiles=JSON.parse(localStorage.nayanProfiles||'[]');
 const field=(id,label,values,current)=>'<label>'+label+'<select id="'+id+'">'+values.map(([value,name])=>'<option value="'+value+'" '+(value===current?'selected':'')+'>'+name+'</option>').join('')+'</select></label>';
 panel('Patient access','<p>Choose the movements this person wants to use. Touch remains available throughout.</p><div class="field"><label>Demo alias<input id="personAlias" maxlength="32" value="'+esc(prefs.alias)+'"></label>'+
 field('finger','Finger movement',[['tap','Tap anywhere'],['single','One switch or key'],['none','No finger input']],prefs.finger||'tap')+
 field('eyes','Eye control',[['both','Can deliberately blink'],['move','Can move eyes but not blink reliably'],['none','No eye input']],prefs.eyes||'both')+
 field('speaking','Speech',[['no','Uses board speech'],['yes','Can speak · add voice recorder']],prefs.speaks?'yes':'no')+'</div><h3>Preferred input</h3><div id="accessList" class="bar"></div><p id="advice"></p>'+
 '<div class="bar">'+btn('Save and start',startProfile,'yes','ok')+btn('New patient',()=>{$('#personAlias').value='';$('#personAlias').focus()})+'</div><small>A new alias switches patients. This ends the current relay conversation and unpairs partners. Each alias keeps its own draft and settings on this browser. Use fictional names.</small>'+
 profiles.map((item,i)=>'<article>'+esc(item.prefs.alias)+' · '+esc(accessNames[item.prefs.preferred]||'Touch')+' '+btn('Switch to '+item.prefs.alias,()=>switchTo(item,profiles))+' '+btn('Remove',()=>{profiles.splice(i,1);localStorage.nayanProfiles=JSON.stringify(profiles);patients()})+'</article>').join(''));
 let preferred;
 function options(initial){
  const f=$('#finger').value,e=$('#eyes').value;
  const list=[...(e==='both'?['Pulse']:[]),...(f==='tap'?['Touch','Switch']:f==='single'?['Switch']:[]),'Assisted'];
  preferred=initial&&list.includes(prefs.preferred)?prefs.preferred:f==='single'?'Switch':f==='tap'?'Touch':list[0];
  function draw(){
   $('#accessList').innerHTML=list.map(m=>btn(accessNames[m],()=>{preferred=m;draw()},'',m===preferred?'blue':'')).join('');
   $('#advice').textContent=({Pulse:'Press Space or close both eyes for about one second to pick the highlighted card. No gaze calibration required.',Rail:'Three points. A visible dot moves left and right. Blink once to choose a group, then blink again to select a card.',Blink:'Five or nine points. Look anywhere on the board and blink once to click.',Switch:'Press Space as each option lights up. A partner can assist.',Touch:'Tap a card and review the wording before sharing.',Assisted:'A caregiver reads the options and confirms the patient’s agreed response. No autonomous input.'})[preferred]||'Hold your gaze to select. Blinking is optional.'
  }
  draw()
 }
 options(true);$('#finger').onchange=$('#eyes').onchange=()=>options(false);
 async function startProfile(){
  const alias=$('#personAlias').value.trim();
  if(!alias||profiles.some(x=>x.prefs.alias.toLowerCase()===alias.toLowerCase())){ $('#advice').textContent='Enter a unique alias or switch to a saved patient below.';return }
  const next={...(alias===prefs.alias?prefs:defaults),alias,preferred,finger:$('#finger').value,eyes:$('#eyes').value,speaks:$('#speaking').value==='yes'};
  if(alias!==prefs.alias)return switchTo({prefs:next},profiles);
  prefs=next;save();startAccess()
 }
}
function startAccess(){
 const m=prefs.preferred||'Touch';
 if(m==='Assisted'){changeMode('Touch');notify('Caregiver-assisted: use an agreed patient signal.')}else if(['Switch','Touch'].includes(m))changeMode(m);else begin(m)
}
async function switchTo(next,profiles){
 if(!net.online)throw Error('Reconnect the local relay before switching patients.');
 if(!confirm('Switch to '+next.prefs.alias+'? This clears the current relay conversation and disconnects paired devices. The local draft will be saved.'))return;
 changeMode('Touch');stopSpeech();save();
 const archive=profiles.filter(item=>item.prefs.alias!==next.prefs.alias);
 archive.push({prefs,draft,undo,favs:data.favs,freq:data.freq,logs:data.logs});
 await Net.profile({alias:next.prefs.alias,room:next.prefs.room,bed:next.prefs.bed,lang:['en','ur','ur-Latn'][next.prefs.lang],mode:'Touch'});
 localStorage.nayanProfiles=JSON.stringify(archive);
 localStorage.nayan=JSON.stringify({...next,view:next.draft?'review':'home'});
 sessionStorage.startAccess='yes';location.reload()
}
function voicePanel(){
 let stream,rec,url,chunks=[];
 panel('Voice playback','<p>Record up to 15 seconds and play it aloud at the bedside. Closing this panel discards the clip.</p><p id="recordState">Microphone off</p><div class="bar">'+btn('Record',async()=>{
  if(rec?.state==='recording')return;
  const state=$('#recordState');
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!modal.open||!state.isConnected){stop();return}
   chunks=[];rec=new MediaRecorder(stream);
   rec.ondataavailable=e=>chunks.push(e.data);
   rec.onstop=()=>{stop();if(!modal.open||!state.isConnected)return;
    if(url)URL.revokeObjectURL(url);
    url=URL.createObjectURL(new Blob(chunks,{type:rec.mimeType}));$('#voiceClip').src=url;state.textContent='Ready to play · microphone off'};
   rec.start();state.textContent='Recording… Select Stop when finished.';const active=rec;setTimeout(()=>{if(active.state==='recording')active.stop()},15000)
  }catch{stop();state.textContent='Microphone unavailable. Use the communication board.'}
 },'speak')+btn('Stop',()=>{if(rec?.state==='recording')rec.stop()})+'</div><audio id="voiceClip" controls></audio>');
 function stop(){stream?.getTracks().forEach(t=>t.stop())}
 modal.addEventListener('close',()=>{stop();if(url)URL.revokeObjectURL(url);$('#voiceClip')?.remove()},{once:true})
}
