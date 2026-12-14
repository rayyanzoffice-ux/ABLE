/* NAYAN • local camera adapter. Exports only projected screen coordinates and telemetry. */
(() => {
  'use strict';
  const avg = a => a.reduce((s,v)=>s+v,0)/a.length;
  const median = a => [...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
  const center = a => [0,1].map(i=>median(a.map(p=>p[i])));
  const distance = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const unit = x => Math.max(0,Math.min(1,x));
  const round = Math.round;
  // Construct local eye axes from both canthi. Correct for the camera aspect ratio.
  function signal(faces, aspect, mode){
    if(faces.length!==1) return {error:faces.length?'Multiple faces in view':'Face outside view'};
    const f=faces[0];
    if(f.length<478 || [33,263,1,468,473].some(k=>!(f[k].x>.015 && f[k].x<.985 && f[k].y>.015 && f[k].y<.985)))
      return {error:'Center your face'};
    function project(a,b,p) {
      const x=(f[b].x-f[a].x)*aspect,y=f[b].y-f[a].y;
      const u=(f[p].x-f[a].x)*aspect,v=f[p].y-f[a].y;
      const n=x*x+y*y;
      return [(x*u+y*v)/n,(x*v-y*u)/n];
    }
    if(f[263].x-f[33].x<.115) return {error:'Move closer to the camera'};
    const l=project(33,133,468),r=project(362,263,473);
    const open = [project(33,133,145)[1]-project(33,133,159)[1],project(362,263,374)[1]-project(362,263,386)[1]];
    if(!open.every(Number.isFinite)) return {error:'Eye landmarks unavailable'};
    const head=project(33,263,1);
    if(!head.every(Number.isFinite)||(mode!=='scan'&&Math.abs(head[0]-.5)>.32)) return {error:'Look toward the display'};
    if(mode==='scan'){
      const widths=[Math.abs(f[133].x-f[33].x),Math.abs(f[263].x-f[362].x)];
      if(Math.min(...widths)<.023||Math.min(...widths)/Math.max(...widths)<.5)return {error:'Face the camera so both eyes are visible'}
    }
    const point=mode==='head'?head:[(l[0]+r[0])/2,(l[1]+r[1])/2];
    const badEye=[l,r].some(([x,y])=>!(x>.07&&x<.93&&Math.abs(y)<.37));
    return {point,open,badEye,head};
  }
  // Standardized ridge regression with intercept, solving a 2x2 normal equation per axis.
  function fit(rows) {
    const mu=[0,1].map(i=>avg(rows.map(r=>r.p[i])));
    const sd=mu.map((m,i)=>Math.sqrt(avg(rows.map(r=>(r.p[i]-m)**2))));
    if(sd.some(v=>!(v>.002))) return null;
    const normalize=p=>p.map((v,i)=>(v-mu[i])/sd[i]);
    const z=rows.map(r=>normalize(r.p));
    const b=avg(z.map(([x,y])=>x*y)), a=1.035;
    if(Math.abs(b)>.975) return null;
    const predict=[0,1].map(k=>{
      const y=rows.map(r=>r.target[k]),m=avg(y);
      const [u,v]=[0,1].map(i=>avg(z.map((p,j)=>p[i]*(y[j]-m))));
      return ([x,h])=>m+((a*u-b*v)*x+(a*v-b*u)*h)/(a*a-b*b);
    });
    return p=>predict.map(fn=>fn(normalize(p)));
  }
  // A complete bilateral closure, followed by a clear reopening, emits one candidate.
  function blinkDetector(){
    let start=null,last=null,depths=[],invalid=false,minMs=650,maxDepth=.50,lastDuration=0;
    function reset(){start=last=null;depths=[];invalid=false}
    function update(closed,t,depth=0,practice=false,feedback=()=>{}){
      if(start!==null&&t-last>350)invalid=true;
      last=t;
      if(closed){
        if(start===null)start=t;
        depths.push(depth);return false
      }
      if(start===null)return false;
      const duration=Math.round(t-start),depth2=depths.sort((a,b)=>a-b)[1]??1;
      lastDuration=duration;const needed=practice?550:minMs;
      const ok=!invalid&&duration>=needed&&duration<=1800&&depth2<(practice?.55:maxDepth);
      if(ok&&practice){
        minMs=Math.max(500,Math.min(1000,Math.round(duration*.70)));
        maxDepth=Math.max(.4,Math.min(.55,depth2+.09))
      }
      const why=invalid?'Frames missing':duration<needed?'Hold a little longer':duration>1800?'Open sooner':!ok?'Close both eyes fully':'Blink detected';
      feedback(why+' · '+duration+' ms',ok,minMs);
      reset();return ok
    }
    return {update,reset,get duration(){return lastDuration}};
  }
  if(typeof window==='undefined'){module.exports={signal,fit,blinkDetector};return;}
  let current=null;
  const clock=()=>performance.now();
  function stop(){
    const s=current; if(!s)return;
    current=null;
    clearInterval(s.guard);cancelAnimationFrame(s.frame);
    window.removeEventListener('pagehide',stop);
    document.removeEventListener('visibilitychange',s.visibility);
    s.stream?.getTracks().forEach(track=>track.stop());
    s.video.srcObject=null;
    s.dialog.remove();
    s.model?.close();
    delete s.stats.signalX;delete s.stats.signalY;s.stats.status='Off';s.stats.quality=0;
  }
  async function start(options){
    stop();
    const {mode='gaze',points=5,onGap,onPoint,onBlink,onCancel,onLoss,onReady}=options;
    const scan=mode==='scan',easy=mode==='side'||mode==='rail',head=mode==='head', blink=scan||typeof onBlink==='function';
    const dialog=document.createElement('dialog');
    dialog.style.cssText='padding:0;border:0;margin:0;width:100vw;height:100dvh;max-width:none;max-height:none;background:#0b1028;color:white;position:fixed;inset:0;z-index:2147483647;direction:ltr';
    dialog.setAttribute('aria-label','Camera studio');
    const host=document.createElement('div');dialog.append(host);
    const root=host.attachShadow({mode:'open'});
    root.innerHTML=`<style>
    *{box-sizing:border-box}main{width:100%;height:100%;display:grid;place-items:center;font:17px/1.45 system-ui,sans-serif;text-align:center;overflow:auto;background:radial-gradient(ellipse at center,#17264a,#0b1028)}
    section{width:min(580px,96vw);padding:20px}small{font-weight:700;color:#b8c5ff;letter-spacing:.12em}
    h2{margin:8px 0;font-size:clamp(23px,4vw,34px)}p{color:#d5dff9;margin:.65em 0}figure{margin:auto;position:relative;width:fit-content}
    video{display:block;width:min(440px,75vw);max-height:37vh;object-fit:contain;border-radius:18px;transform:scaleX(-1)}
    canvas{position:absolute;inset:0;width:100%;height:100%;transform:scaleX(-1)}
    button{font:inherit;background:#263554;color:white;border:none;border-radius:12px;padding:13px 21px;margin:5px;cursor:pointer;font-weight:650}
    button:focus-visible{outline:4px solid #ffdb84}button:disabled{opacity:.5;cursor:default}
    #go{background:#caf6e5;color:#0e2840}#metrics{font:15px system-ui;color:#bad8ff}
    #dot{position:absolute;border-radius:50%;width:58px;height:58px;transform:translate(-50%,-50%);background:conic-gradient(#65f6d1 var(--s,0%),#596a98 0);display:grid;place-items:center;box-shadow:0 0 0 8px #a5c8ff17}
    #dot:after{content:'';border:12px solid #152042;background:white;width:18px;height:18px;border-radius:50%}
    #progress{position:absolute;top:1%;left:8%;width:84%;color:white;font-size:clamp(16px,2vw,25px);font-weight:650;padding:5px}
    #guide{position:absolute;inset:0;background:#0b1028;display:grid;grid-template-rows:1fr 100px 1fr;align-items:center;justify-items:center;padding:0 5%;font-size:clamp(17px,2vw,26px)}
    #guide header{align-self:end;padding-bottom:3vh}#guide footer{align-self:start;padding-top:3vh}
    #anchor{width:76px;height:76px;border-radius:50%;background:conic-gradient(#68f4d1 var(--pct,0%),#475174 0);display:grid;place-items:center}
    #anchor:after{content:"";width:30px;height:30px;border:14px solid #101836;border-radius:50%;background:white}
    #hint{color:#a8f4df}#guide button{font-size:17px}
    #exit{position:absolute;bottom:0;left:50%;transform:translateX(-50%);padding:8px 18px}
    [hidden]{display:none!important}</style>
    <main><section><small id="step">STEP 1 OF 4 · GET IN POSITION</small>
    <h2>${scan?'Switch + blink':easy?(blink?'Horizontal cursor':'Left / right gaze'):head?'Head control':'Eye gaze'}${blink&&!scan?' + deep blink':''}</h2>
    <figure><video muted playsinline></video><canvas></canvas></figure>
    <p id="msg" role="status">Allow camera access. Frames stay on this device.</p>
    <p id="metrics"></p><button id="go" disabled>Preparing…</button><button id="alt">Left / right gaze</button><button id="cancel">Use another input</button>
    </section><div hidden id="dot"></div><div id="progress"></div><button hidden id="exit">Cancel</button>
    <div hidden id="guide"><header><small>SELECTION PAUSED · YOUR PLACE IS SAVED</small>
    <h2>Face the screen again</h2><p>Return to your earlier position. Look at the white dot until the ring fills.</p></header>
    <div id="anchor"></div><footer><p id="hint" role="status"></p>
    <button id="resume" hidden>Resume control</button><button id="adjust">Set up again</button><button id="touch">Use touch</button><button id="scan">Use Space switch</button></footer></div></main>`;
    const $=id=>root.querySelector(id);
    const video=$('video'),go=$('#go'),dot=$('#dot'),msg=$('#msg'),metrics=$('#metrics'),progress=$('#progress');
    const stats=Vision.stats={mode,status:'Starting',frames:0,validFrames:0,fps:0,inferenceMs:null,errorPx:null,calibrationMs:null,quality:0,jitter:null};
    const s=current={video,dialog,stats};
    const active=()=>current===s;
    function cancel(){if(active()){stop();onCancel?.();}}
    function lost(reason){if(active()){stop();stats.status=reason;onLoss?.(reason);}}
    $('#alt').textContent=blink?'Try horizontal blink cursor':'Left / right gaze';$('#alt').hidden=scan||easy||!options.onEasy;
    $('#alt').onclick=()=>{stop();options.onEasy?.()};
    $('#cancel').onclick=$('#exit').onclick=cancel;
    dialog.oncancel=e=>{e.preventDefault();cancel();};
    dialog.onkeydown=e=>e.stopPropagation();
    document.body.append(dialog);dialog.showModal();
    window.addEventListener('pagehide',stop);
    s.visibility=()=>{if(document.hidden)lost('Camera suspended while page was hidden');};
    document.addEventListener('visibilitychange',s.visibility);
    const training=easy?[[.5,.5],[.08,.5],[.92,.5]]:points===9?[.1,.5,.9].flatMap(x=>[.13,.5,.87].map(y=>[x,y])):[[.5,.5],[.1,.13],[.9,.13],[.1,.87],[.9,.87]];
    const validation=easy?[[.82,.5],[.18,.5],[.5,.5]]:[[.27,.3],[.73,.7],[.73,.3],[.27,.7]];
    let retry=[],again=false,stage='setup',index=0,targetAt,started,rows,samples,test,baseline,openness=[],mapper;
    let lastFrame=clock(),lastProcessed=-1,lastValid=clock(),fpsAt=clock(),count=0,ema=null;
    let referenceHead,width,height,stable=[],anchor=null,blinkPending=0;
    const gesture=blinkDetector();
    function feedback(note,ok,minMs){
      stats.lastBlink=note;stats.minimumMs=minMs;
      if(stage==='practice'&&!ok)msg.textContent=note+'. Try again for about one second.';
      if(stage==='live'&&!scan)options.onNotice?.(note)
    }
    function aim(){
      const targets=stage==='fit'?training:validation;
      const [x,y]=targets[index];stats.step=index+1;stats.phase=stage;
      dot.style.left=x*100+'%';dot.style.top=y*100+'%';dot.style.setProperty('--s','0%');
      samples=[];targetAt=clock();
      progress.textContent=(again?'Retry · ':'')+(stage==='fit'?'Step 2 · Learn':'Step 3 · Check')+' · '+(index+1)+' / '+targets.length+(head?' · Point your nose at the dot':' · Look at the dot');
    }
    function begin(){
      if(!active())return;
      retry=[];again=false;stage='fit';lastValid=clock();width=innerWidth;height=innerHeight;index=0;rows=[];test=[];started=clock();
      baseline=center(openness);stats.errorPx=null;
      if(scan){
        stage='practice';go.onclick=accept;gesture.reset();$('#step').textContent='STEP 2 · PRACTICE';
        msg.textContent='Close both eyes for about one second, then reopen. This practice cannot select a card.';
        go.textContent='Waiting for one deep blink…';go.disabled=true;return
      }
      $('section').hidden=true;dot.hidden=$('#exit').hidden=false;aim();
    }
    function report(reason){
      $('#step').textContent='SETUP · TRY AGAIN';stage='setup';stats.status='Review';stats.result=reason;gesture.reset();
      $('section').hidden=false;dot.hidden=$('#exit').hidden=true;progress.textContent='';
      msg.textContent=reason;go.disabled=true;go.textContent='Recalibrate';go.onclick=begin;
    }
    function accept(){
      stage='live';stats.status='Tracking';lastValid=clock();ema=null;stable=[];anchor=null;gesture.reset();
      dialog.close();onReady?.({...stats});
    }
    function evaluate(){
      const errors=test.map(({p,target})=>{
        const [x,y]=mapper(p);
        return Math.hypot(width*(x-target[0]),height*(y-target[1]));
      });
      stats.errorPx=round(avg(errors));stats.calibrationMs=round(clock()-started);
      const ok=test.map(({p,target})=>{
        const [x,y]=mapper(p);
        if(easy)return Math.abs(x-target[0])<(target[0]===.5?.105:.16);
        return (x-.5)*(target[0]-.5)>0&&(y-.5)*(target[1]-.5)>0;
      });
      const hits=ok.filter(Boolean).length;
      stats.validationHits=hits;
      const summary=easy?'Left/right check · '+hits+'/3 positions. ':'Validation · '+stats.errorPx+' px mean error · '+hits+'/4 quadrants. ';
      if(hits<validation.length || (!easy&&avg(errors)>.155*Math.hypot(width,height))){
        if(!again){
          again=true;
          retry=ok.map((pass,i)=>pass?-1:i).filter(i=>i>=0);
          if(!retry.length)retry=[errors.indexOf(Math.max(...errors))];
          index=retry.shift();aim();return;
        }
        return report(summary+(blink&&easy?'Practice one deep blink. Close both eyes for about one second, then reopen. This practice cannot click.':easy?'Keep your nose still and follow the dots with your eyes. Switch scanning also works without a camera.':'Try Left / right gaze. It does not require looking up or down.'));
      }
      report(summary+(blink&&easy?'Practice one deep blink. Close both eyes for about one second, then reopen. This practice cannot click.':easy?'Click Start control. Look at the middle cue until arrows appear. Hold your gaze on a side label to choose a group. Look back at the middle before choosing a card.':blink?'Practice one deep blink. Close both eyes for about about one second, then reopen. This practice cannot click.':'Use large targets. Recalibrate after moving.'));
      $('#step').textContent='STEP 4 OF 4 · READY';stage=blink?'practice':'ready';go.textContent=blink?'Waiting for one deep blink…':'Start control';go.onclick=accept;
    }
    function collect(v,t){
      if(t-targetAt<850)return;
      if(!samples.length)progress.textContent=(again?'Retry · ':'')+(stage==='fit'?'Step 2 · Learn':'Step 3 · Check')+' · '+(index+1)+' / '+(stage==='fit'?training:validation).length+' · Watch the white dot until it moves';
      samples.push(v);
      const amount=Math.min(1,(t-targetAt-850)/800,samples.length/7);
      dot.style.setProperty('--s',amount*100+'%');
      if(amount<1)return;
      const data={p:center(samples.map(x=>x.point)),head:center(samples.map(x=>x.head))};
      if(stage==='fit'){
        rows.push({...data,target:training[index]});
        if(++index===training.length){
          if(easy){
            const [c,l,r]=rows.map(a=>a.p[0]);
            if(Math.abs(l-r)<.018||(l-c)*(r-c)>=0||Math.min(Math.abs(l-c),Math.abs(r-c))<.006)
              return report('Left and right were too similar. Look all the way to the side dots, with your nose facing the camera.');
            mapper=([x])=>[.5+(x-c)*.42/Math.abs((x-c)*(l-c)>0?l-c:r-c)*Math.sign(r-l),.5];
          }else mapper=fit(rows);
          if(!mapper)return report('Too little distinct movement. Try again or use another input.');
          referenceHead=center(rows.map(r=>r.head));index=0;stage='check';
        }
      }else{
        test[index]={...data,target:validation[index]};
        if(again){if(!retry.length)return evaluate();index=retry.shift();aim();return}
        if(++index===validation.length)return evaluate();
      }
      aim();
    }
    const guide=$('#guide'),hint=$('#hint'),ring=$('#anchor');
    let alignedAt=0,shiftAt=0;
    function resetHold(){
      alignedAt=0;ring.style.setProperty('--pct','0%');$('#resume').hidden=true;
    }
    function pauseForMovement(){
      stage='return';stats.status='Waiting for center';stats.quality=0;
      stable=[];ema=null;anchor=null;gesture.reset();blinkPending=0;
      onGap?.();options.onPause?.();resetHold();
      guide.hidden=false;hint.textContent='Keep your nose pointing toward the middle of the screen.';
      if(!dialog.open)dialog.showModal();
    }
    function resume(){
      if(stage!=='return'||!alignedAt||clock()-lastValid>260||clock()-alignedAt<900)return;
      guide.hidden=true;dialog.close();stage='live';stats.status='Tracking';lastValid=clock();
      shiftAt=0;resetHold();options.onResume?.();
    }
    $('#resume').onclick=resume;
    $('#touch').onclick=cancel;
    $('#scan').onclick=()=>{cancel();options.onSwitch?.()};
    dialog.onkeydown=e=>{e.stopPropagation();if(stage==='return'&&e.code==='Space'){e.preventDefault();if(!e.repeat)$('#scan').click()}};
    $('#adjust').onclick=()=>{guide.hidden=true;shiftAt=0;openness=[];report('Center your face. When the button lights up, start a new calibration.')};
    function guideReturn(v,t){
      lastValid=t;
      if(distance(v.head,referenceHead)>.095){
        resetHold();hint.textContent='Straighten your head and return to the position you used during setup.';return
      }
      const [x,y]=mapper(v.point);
      if(!(Math.abs(x-.5)<.135&&Math.abs(y-.5)<.18)){
        resetHold();hint.textContent='Head position looks good. Focus on the center dot.';return
      }
      if(!alignedAt)alignedAt=t;
      const pct=Math.min(100,Math.floor((t-alignedAt)/9));
      ring.style.setProperty('--pct',pct+'%');
      hint.textContent='Hold your gaze here · '+pct+'%';
      if(pct===100){
        if(easy)resume();
        else{$('#resume').hidden=false;hint.textContent='Position restored. Press Resume control.'}
      }
    }
    function gap(reason,t,closure=false){
      if(stage==='return'){
        resetHold();hint.textContent=reason+' · Face the camera, then look at the dot.';
        if(t-lastValid>12000)lost('Camera signal lost. Choose touch or switch scanning, or restart camera setup.');
        return
      }
      if(scan&&stage==='live')options.onScan(closure?'closed':'lost',t,reason);
      stats.status=reason;stats.quality=0;ema=null;stable=[];
      if(stage==='setup'&&t-lastValid>350)openness=[];
      if(!closure){gesture.reset();anchor=null;blinkPending=0;options.onInvalid?.()}
      if(stage==='live'){onGap?.();if(t-lastValid>(scan?5500:blink?2100:1200))lost(reason);}
      else if(stage==='fit'||stage==='check'){
        if(!closure||t-lastValid>350){samples=[];targetAt=t;dot.style.setProperty('--s','0%');}
        progress.textContent=reason+' · Hold still to continue';
        if(t-lastValid>2000)report(reason+'. Try again with one face clearly visible.');
      }else{go.disabled=true;metrics.textContent=reason;}
    }
    function process(v,t){
      if(v.error)return gap(v.error,t);
      if(!scan&&stage!=='setup' && (innerWidth!==width||innerHeight!==height))return lost('Display changed. Recalibrate.');
      const ratios=v.open.map((x,i)=>x/(stage==='setup' ? .25 : (baseline?.[i]||.25)));
      if(blink&&stage==='live'){
        stats.leftOpen=round(ratios[0]*100);stats.rightOpen=round(ratios[1]*100);
      }
      const closed=ratios.every(x=>x<.56);
      if(closed && blink && (stage==='live'||stage==='practice')){
        if(stage==='live'&&anchor&&t-lastValid<220)options.onClose?.();
        gesture.update(true,t,Math.max(...ratios));
        return gap('Eyes closed',t,true);
      }
      if(blink&&(stage==='practice'||stage==='live')&&Math.min(...ratios)<.68&&Math.max(...ratios)<.83)
        {if(stage==='live'&&anchor&&t-lastValid<220)options.onClose?.();return gap('Open both eyes',t,true);}
      if((!scan&&v.badEye)||v.open.some(x=>x<.075)||Math.min(...ratios)<.68)
        return gap('Keep both eyes visible',t,closed&&stage!=='live');
      if(stage==='setup'){
        openness.push(v.open);if(openness.length>30)openness.shift();
      }
      if(stage==='return')return guideReturn(v,t);
      stats.validFrames++;
      stats.signalX=+v.point[0].toFixed(3);stats.signalY=+v.point[1].toFixed(3);
      if(stage!=='live')stats.status=({setup:'Positioning',fit:'Calibrating',check:'Validating',practice:'Blink practice',ready:'Ready'})[stage];
      if(stage!=='live'){
        lastValid=t;
        if(stage==='fit'||stage==='check')return collect(v,t);
        metrics.textContent=stage==='setup'?(openness.length<8?'Hold still for a moment…':'Both eyes visible · Ready to begin'):'Camera tracking · '+stats.fps+' fps';
        if(stage==='practice'&&gesture.update(false,t,0,stage==='practice',feedback)){
          if(scan)$('#step').textContent='STEP 3 · READY';
          stage='ready';msg.textContent=scan?'Practice passed. Select Start control. Wait for the highlight, then press Space or blink for about one second.':easy?'Practice passed. Click Start control. Look at a side label until the dot turns mint, then blink for about one second. Repeat to choose a card.':'Blink detected. Select Start control. Aim the dot at a button, wait for the bright ring, then blink once for about one second.';go.textContent='Start control';
        }
        go.disabled=stage==='practice'||openness.length<8;return;
      }
      if(scan){
        lastValid=t;const matched=gesture.update(false,t,0,stage==='practice',feedback);
        stats.status=matched?'Blink detected':'Scanning';
        if(matched)stats.detected=(stats.detected||0)+1;
        options.onScan(matched?(gesture.duration>=1250?'sos-blink':'select'):'open',t);return
      }
      if(!head&&distance(v.head,referenceHead)>.12){
        if(!shiftAt)shiftAt=t;
        if(t-shiftAt>280)return pauseForMovement();
        onGap?.();options.onPause?.();stable=[];ema=null;anchor=null;gesture.reset();blinkPending=0;stats.quality=0;lastValid=t;return;
      }
      shiftAt=0;
      const raw=mapper(v.point);
      if(!raw.every(p=>p>=-.17&&p<=1.17)){if(!head&&t-lastValid>550)return pauseForMovement();return gap('Outside calibrated range',t)}
      const matched=blink&&gesture.update(false,t,0,stage==='practice',feedback);
      if(matched&&anchor)blinkPending=t;
      ema=ema?ema.map((p,i)=>p*.69+raw[i]*.31):raw;
      if(blink)options.onMove?.(...ema.map(x=>Math.max(.025,Math.min(.975,x))));
      stable.push(ema);if(stable.length>6)stable.shift();
      stats.jitter=avg(stable.map(p=>distance(p,ema)));
      if(stable.length<4||stats.jitter>.115){
        stats.quality=0;stats.status='Settling';onGap?.();if(blink)options.onMove?.(...ema.map(x=>Math.max(.025,Math.min(.975,x))));
        if(t-lastValid>1600){if(head)lost('Unstable signal');else pauseForMovement()}
        return;
      }
      stats.status='Tracking';
      stats.quality=unit(1-stats.jitter/.115)*unit(1-stats.errorPx/Math.hypot(width,height));
      if(stats.quality<.42){
        stats.status='Low stability';anchor=null;blinkPending=0;gesture.reset();onGap?.();
        if(t-lastValid>1600){if(head)lost('Unstable signal');else pauseForMovement()}
        return;
      }
      lastValid=t;
      const p=ema.map(x=>blink?Math.max(.025,Math.min(.975,x)):unit(x));
      onPoint?.(...p,stats.quality);
      if(blinkPending&&active()){
        if(stats.quality>.5&&anchor&&t-blinkPending<700)onBlink?.(...p);
        else options.onNotice?.('No click · wait for steady tracking')
      }
      blinkPending=0;anchor=p;
    }
    function tick(t){
      if(!active())return;
      s.frame=requestAnimationFrame(tick);
      if(video.readyState<2||video.currentTime===lastProcessed||t-lastFrame<36)return;
      lastProcessed=video.currentTime;
      if(t-lastFrame>275&&stage!=='setup')gap('Frame delay',t);
      if(!active())return;
      lastFrame=t;
      let faces;
      const t0=clock();
      try{faces=s.model.detectForVideo(video,t).faceLandmarks;}
      catch(e){console.warn(e);lost('Camera inference stopped');return;}
      stats.inferenceMs=round(clock()-t0);
      stats.frames++;count++;
      if(t-fpsAt>1000){stats.fps=round(1000*count/(t-fpsAt));count=0;fpsAt=t;}
      if(stage!=='live'&&stage!=='return'&&!$('section').hidden){
        const canvas=$('canvas'),ctx=canvas.getContext('2d');
        canvas.width=video.videoWidth;canvas.height=video.videoHeight;
        ctx.fillStyle='#6ffbd6';
        for(const face of faces)for(const i of [1,33,133,263,362,468,473]){
          const p=face[i];ctx.beginPath();ctx.arc(p.x*canvas.width,p.y*canvas.height,4,0,7);ctx.fill();
        }
      }
      if(stats.inferenceMs>270)return gap('Inference too slow',t);
      process(signal(faces,video.videoWidth/video.videoHeight,mode),t);
    }
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error('Open the laptop localhost address to enable the camera.');
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:960},height:{ideal:720},frameRate:{ideal:30}}});
      if(!active()){stream.getTracks().forEach(track=>track.stop());return;}
      s.stream=stream;stream.getVideoTracks()[0].onended=()=>lost('Camera disconnected');
      video.srcObject=stream;await video.play();if(!active())return;
      msg.textContent='Loading the local vision model…';
      const {FaceLandmarker,FilesetResolver}=await import('./vision/vision_bundle.mjs');
      const model=await FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('/vision/wasm'),{
        baseOptions:{modelAssetPath:'/vision/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:2,
        minFaceDetectionConfidence:.6,minFacePresenceConfidence:.6,minTrackingConfidence:.6
      });
      if(!active()){model.close();return;}
      s.model=model;lastFrame=fpsAt=clock();
      msg.textContent=scan?'Face the camera with both eyes open. Choose Practice blink when ready. There are no dots to follow.':easy?'Center your face in the preview. Click Calibrate when it lights up. Follow the white dot with your eyes and keep your nose facing forward.':head?'Slowly point your nose toward each dot. Keep your eyes open.':'Keep your head steady. Look at the center of each dot until it moves.';
      go.textContent=scan?'Practice blink':'Calibrate · '+training.length+' points';go.onclick=begin;
      s.guard=setInterval(()=>{if(clock()-lastFrame>1800)lost('Camera stopped producing frames');},300);
      s.frame=requestAnimationFrame(tick);
    }catch(e){if(active())lost('Camera unavailable · '+e.message);}
  }
  window.Vision={start,stop,stats:{status:'Off'}};
})();
