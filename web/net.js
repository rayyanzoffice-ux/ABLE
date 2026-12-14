/* Same-origin offline relay. Display receipts only after the receiving client
   has successfully handled the snapshot. No queued writes or automatic retries. */
window.Net = (() => {
  let role, key, token, render, timer, generation = 0, revision = 0;
  const empty = () => ({online:false,paired:false,devices:[],events:[],profile:{}});
  let state = empty();
  async function request(action,data={}) {
    const res = await fetch('/api/'+action,{
      method:'POST', headers:{'Content-Type':'application/json','X-Nayan':'1',Authorization:'Bearer '+(token||'guest')},
      body: JSON.stringify(data),signal:AbortSignal.timeout(4500)
    });
    if (!res.ok) {
      const err = new Error((await res.text()).trim());
      err.status = res.status;
      throw err;
    }
    return res.json();
  }
  function update(next) {
    if (JSON.stringify(state) === JSON.stringify(next)) return;
    state = next;
    render(next);
  }
  function forget() {
    token = '';
    sessionStorage.removeItem(key);
    revision = 0;
  }
  async function poll() {
    const job = ++generation;
    clearTimeout(timer);
    try {
      if (!token && role==='patient') {
        const session=await request('local');
        if(job!==generation)return;
        token=session.token;
      }
      if (!token) {
        await request('ping');
        if(job===generation)update({...empty(),online:true});
        return;
      }
      const result=await request('state',{revision});
      if(job!==generation)return;
      if(result.events) {
        update({...result,online:true,paired:true});
        revision=result.revision;
        const ids=result.events.filter(e=>!e.delivered && (e.role==='patient')!==(role==='patient')).map(e=>e.id);
        if(ids.length)await request('received',{ids});
      }
    } catch(e) {
      if(job!==generation)return;
      if(e.status===401) {forget(); update({...empty(),online:true});}
      else {revision=0;update({...state,online:false});}
    } finally {
      if(job===generation)timer=setTimeout(poll,800);
    }
  }
  const api = {
    id:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join(''),
    start(r,cb) {
      role=r;render=cb;key='nayan.session.'+role;
      token=role==='patient'?'':(sessionStorage.getItem(key)||'');
      revision=0;state=empty();
      return poll();
    },
    async pair(code,name) {
      const result=await request('pair',{code:String(code).trim(),name,role});
      token=result.token;sessionStorage.setItem(key,token);revision=0;
      await poll();
    },
    async logout() {
      try {if(token)await request('logout');}
      finally {forget();update(empty());poll();}
    },
    async send(event) {
      const result=await request('send',{...event,id:event.id||api.id()});
      poll();return result;
    },
    profile:profile=>request('profile',profile).then(()=>poll()),
    code:()=>request('code'),
    revoke:id=>request('revoke',{id}).then(()=>poll()),
    clear:()=>request('clear').then(()=>poll()),
    refresh:poll
  };
  return api;
})();
