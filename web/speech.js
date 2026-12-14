// Privacy boundary: never send text to cloud voices. Prefer installed local
// voices, then exact bundled clips. A partial match may not stand in for a draft.
(() => {
  const clips=[new Map(),new Map(),new Map()];
  const normalize=s=>s.trim().replace(/\s+/g,' ').toLowerCase();
  for(const [key,rows] of Object.entries(Board.groups)){
    [Board.labels[key],...rows].forEach((row,i)=>{
      for(let j=0;j<3;j++){
        const stem='audio/'+key+'-'+i+'-'+Math.min(j,1);
        clips[j].set(normalize(row[j]),stem+'.mp3');
        if(i) clips[j].set(normalize(row[j+3]),stem+'-full.mp3');
      }
    });
  }
  Board.controls.forEach((row,i)=>row.forEach((text,j)=>{
    clips[j].set(normalize(text),'audio/control-'+i+'-'+Math.min(j,1)+'.mp3');
  }));
  function playlist(text,lang){
    const s=normalize(text), map=clips[lang];
    if (map.has(s)) return [map.get(s)];
    const parts=s.split(/(?<=[.?!۔؟])\s+/u);
    return parts.every(p=>map.has(p)) ? parts.map(p=>map.get(p)) : null;
  }
  let token=0, audio=null;
  const synth=window.speechSynthesis;
  synth?.getVoices();
  window.stopSpeech=()=>{
    token++;window.readingPhrase=false;
    if(audio)audio.pause();
    audio=null;
    synth?.cancel();
  };
  window.speak=(text,lang=0,rate=1,volume=1,onError=()=>{},report=null)=>{
    if(typeof text!=='string'||!text.trim())return false;
    stopSpeech();
    const job=token;
    window.readingPhrase=!!report;
    function status(phase){
      if(job!==token||failed)return;
      if(phase==='done')window.readingPhrase=false;
      report?.(phase)
    }
    rate=Math.max(.5,Math.min(2,Number(rate)||1));
    volume=Number.isFinite(+volume)?Math.max(0,Math.min(1,+volume)):1;
    lang=+lang===2?2:+lang===1?1:0;
    if(/[\u0600-\u06ff]/.test(text))lang=1;
    const list=playlist(text,lang);
    // Roman Urdu recordings share the corresponding Urdu utterance.
    const voice=lang===2 ? null : synth?.getVoices().find(v=>v.localService &&
      v.lang.toLowerCase().split(/[-_]/)[0]===(lang?'ur':'en'));
    let failed=false;
    function fail(msg){
      if(job===token&&!failed){failed=true;window.readingPhrase=false;onError(msg);}
      return false;
    }
    function play(i=0){
      if(job!==token)return false;
      if(!list)return fail('No offline voice for this text. Show the message or use a board phrase.');
      if(i>=list.length){status('done');return true}
      audio=new Audio(list[i]);
      audio.playbackRate=rate; audio.volume=volume;
      audio.onplaying=()=>status('playing');
      audio.onended=()=>play(i+1);
      audio.onerror=()=>fail('Audio unavailable. Please check your offline files.');
      audio.play().catch(()=>fail('Cannot play audio. Click or tap once, then repeat.'));
      return true;
    }
    if(report&&volume===0)return fail('Volume is zero. Turn it up in Settings and choose Repeat.');
    if(!voice)return play();
    try{
      const u=new SpeechSynthesisUtterance(text);
      u.voice=voice;u.lang=voice.lang;u.rate=rate;u.volume=volume;
      u.onstart=()=>status('playing');
      u.onend=()=>status('done');
      u.onerror=event=>{if(job!==token)return;if(['interrupted','canceled'].includes(event.error))return fail('Speech stopped. Choose Repeat to try again.');if(!['interrupted','canceled'].includes(event.error))play();};
      synth.speak(u);
      return true;
    }catch{return play();}
  };
})();
