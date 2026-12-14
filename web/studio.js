function updateStatus(){
 if(!$('#connection'))return;
 $('#connection').textContent=status();
 let b=$('footer button span');
 if(b){b.textContent=unreadIncoming.size?T('NEW MESSAGE','نیا پیغام','Naya paigham')+' · '+unreadIncoming.size:T('Messages','پیغامات','Paigham')+(net.events.length?' · '+net.events.length:'');b.parentElement.classList.toggle('new-message',unreadIncoming.size>0)}
}
function inbox(){
 unreadIncoming.clear();updateStatus();updateAlertUI();let lines=[...net.events].reverse().map(e=>{
 let mine=e.role==='patient';
 return '<article><small>'+esc(e.name)+' · '+new Date(e.ts).toLocaleTimeString()+' · '+esc(e.type)+' · '+(e.delivered?'Delivered':'Sent to relay')+'</small><h2 dir="auto">'+esc(e.text)+'</h2>'+
 (mine?'':btn(T('Reply','جواب','Jawab'),()=>{reply=e;pending=null;kind='message';modal.close();go('answer')},'message')+btn('Read aloud',()=>voice(e.text),'speak'))+'</article>'
 }).join('');
 panel(T('Messages','پیغامات','Paigham'),btn('Refresh',inbox,'repeat')+(lines||'<p>No messages yet.</p>'))
}
async function pair(){
 let p=await Net.code();
 panel('Connect a caregiver','<p>Use a private hotspot and fictional data only. Traffic across Wi-Fi is unencrypted. Open a matching address on the second device and enter this one-use code within three minutes.</p><strong id="code">'+esc(p.code)+'</strong>'+p.urls.map(u=>'<article>'+esc(u)+'</article>').join('')+'<div class="bar"><a href="care.html" target="_blank">Caregiver on this laptop</a><a href="care.html?family=1" target="_blank">Family</a>'+btn('New code',pair)+'</div>'+net.devices.filter(d=>d.role!=='patient').map(d=>'<article>'+esc(d.name)+' · '+(d.online?'Online':'Offline')+' '+btn('Revoke',async()=>{await Net.revoke(d.id);await pair()})+'</article>').join(''))
}
function settings(){
 let fields=[['room','Room'],['bed','Bed'],['layout','Board',['Simple','Standard','Minimal']],['dwell','Dwell · ms',[800,1100,1400,1800,2400,3000]],['speed','Scan · ms',[1000,1500,2000,2200,3000,4500]],['points','Calibration points',[5,9]],['rate','Speech rate',[.7,1,1.3,1.6]],['volume','Volume',[.25,.5,.75,1]],['scale','Text scale',[.85,1,1.2,1.5]],['gap','Card gap',[10,16,22,30]],['rows','Row scanning'],['audio','Audio scanning'],['light','Light mode'],['high','High contrast']];
 panel('Profile & accessibility','<p>Local demo profile. Use Patients to change the active person.</p><div class="field">'+fields.map(([k,l,opts])=>{
 let v=prefs[k];if(typeof v==='boolean')opts=[false,true];
 return '<label>'+l+(opts?'<select id="f'+k+'">'+opts.map(o=>'<option value="'+o+'" '+(v===o?'selected':'')+'>'+(o===true?'On':o===false?'Off':o)+'</option>').join('')+'</select>':'<input maxlength="32" id="f'+k+'" value="'+esc(v)+'">')+'</label>'
 }).join('')+'</div><div class="bar">'+btn('Save profile',async()=>{
 let next={...prefs};for(let [k] of fields){let v=$('#f'+k).value.trim();next[k]=typeof prefs[k]==='number'?+v:typeof prefs[k]==='boolean'?v==='true':v||defaults[k]}
 if(next.alias!==prefs.alias){
 if(!net.online)throw Error('Reconnect before changing alias');
 await Net.profile({...profile(),alias:next.alias});data={logs:[],freq:{},favs:[]};undo=[];redo=[];draft='';reply=pending=null;view='home';historyStack=[];kind='message'
 }
 prefs=next;changeMode(mode==='Switch'?'Switch':'Touch');save()
 },'yes','ok')+btn('Input studio',modes,'eye')+btn('Measurements',metrics,'scan')+btn('Fullscreen',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())+btn('Reset demo',resetDemo,'delete')+'<a href="print.html" target="_blank">Print board</a></div>')
}
function resetDemo(){
 panel('Clear this demonstration?','<p>Deletes all saved patient profiles and this browser’s Nayan draft, saved phrases, profile and measurements. Clears relay messages and revokes caregivers. Export measurements first if needed.</p>'+btn('Delete demo data',async()=>{
 if(net.online){for(let d of net.devices.filter(d=>d.role!=='patient'))await Net.revoke(d.id);await Net.clear();await Net.profile({alias:'',mode:'Touch'})}
 localStorage.removeItem('nayanProfiles');localStorage.removeItem('nayan');location.reload()
 },'delete'))
}
function metrics(){
 let a=data.logs,of=k=>a.filter(e=>e.action===k),n=k=>of(k).length,last=k=>of(k).at(-1)?.value??'—',v=Vision.stats||{};
 let task=a.slice(a.findLastIndex(e=>e.action==='start')+1),start=of('start').at(-1),stop=task.find(e=>e.action==='end'),seconds=start?((stop?.time||Date.now())-start.time)/1000:null;
 let c=k=>task.filter(e=>e.action===k).length;
 let cost=seconds===null?'—':(.4*c('selection')/10+.3*seconds/60+.2*c('correction')/3+.1*c('failed')/3).toFixed(3);
 let values={'Selections':n('selection'),'Corrections':n('correction'),'Accepted by relay':n('sent'),'Send issues':n('failed'),'Interruptions':n('loss'),'Last recovery · ms':last('recovered'),'Last relay response · ms':last('server_ms'),'Meaning confirmations':net.events.filter(e=>e.type==='confirm').length,'Calibration · ms':last('calibrated'),'Validation error · px':v.errorPx??'—','Trial duration · s':seconds?.toFixed(1)??'—','Trial effort J':cost};
 panel('Session measurements','<small>Local events, including navigation. Trial cost is an experimental index. No intended-target accuracy is inferred.</small><div class="field">'+Object.entries(values).map(([k,v])=>'<article>'+esc(k)+'<h2>'+esc(v)+'</h2></article>').join('')+'</div><div class="bar">'+btn('Start trial',()=>{log('start');modal.close()})+btn('End trial',()=>{log('end');metrics()})+btn('Toggle overlay',()=>{tech=!tech;modal.close()})+btn('Export JSON',()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({values,events:data.logs},null,2)],{type:'application/json'}));a.download='nayan-trial.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)})+'</div>')
}
setInterval(()=>{let a=$('aside');a.hidden=!tech;if(tech){let v=Vision.stats;a.textContent=[mode,view,...['fps','inferenceMs','jitter','quality','errorPx'].map(k=>k+' '+(v[k]??'—'))].join(' · ')}},400)
render();let sync=false;
Net.start('patient',state=>{
 net=state;observeIncoming(state);updateStatus();updateAlertUI();
 if(!state.online||!state.paired)sync=false;
 else if(!sync){sync=true;publish()}
})

if(sessionStorage.startAccess){sessionStorage.removeItem('startAccess');startAccess()}
window.addEventListener('storage',event=>{
 if(event.key==='nayan'&&(!event.newValue||JSON.parse(event.newValue).prefs?.alias!==prefs.alias)){
 Vision.stop();clearInterval(scanTimer);location.reload()
 }
})
