// Exercise the real Zustand store, QueryClient and bootstrap with simulated native events.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {create} from 'zustand';
import {QueryClient} from '@tanstack/react-query';

function load(file,bindings) {
  const exports={};
  const code=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022
  }}).outputText;
  new Function('exports','require',code)(exports,()=>bindings);
  return exports;
}
const {useAppStore:store}=load('src/store/appStore.ts',{create});
let event,link,stop,initial=null,user=null,member=null,offline=false,broken=false,callbacks=0;
const map=new Map();
const ok=value=>({ok:true,value});
const bootstrap=load('src/services/auth/bootstrap.ts',{
  useEffect:fn=>{stop=fn();},QueryClient,useAppStore:store,
  storage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},
  recoveryKey:'recovery',
  addEventListener:(_,fn)=>{link=fn;return {remove(){link=null;}};},
  getInitialURL:async()=>initial,
  supabase:{auth:{onAuthStateChange:fn=>{
    event=fn;
    return {data:{subscription:{unsubscribe(){event=null;}}}};
  }}},
  authService:{
    getSession:async()=>ok({data:{session:user}}),
    getCurrentUser:async()=>offline?{ok:false,message:'offline'}:ok({data:{user}}),
    signOut:async()=>{user=null;return ok({});},
    handleAuthCallback:async()=>{callbacks++;return {ok:false,message:'Invalid link'};},
    verifyRecoveryCode:async(_,code)=>{
      if(code!=='valid') return {ok:false,message:'Invalid code'};
      user={id:'a',email_confirmed_at:'today'};
      event('PASSWORD_RECOVERY',{user});
      return ok({});
    },
  },
  loadAccount:async()=>{
    if(broken) throw new Error('Could not load workspace memberships.');
    return {profile:{full_name:'User'},membership:member};
  },
});
bootstrap.queryClient.setDefaultOptions({queries:{retry:false,gcTime:Infinity}});
const settle=()=>new Promise(resolve=>setTimeout(resolve,20));
const status=expected=>assert.equal(store.getState().status,expected);
bootstrap.useAuthBootstrap();
await settle();
status('guest');
user={id:'a',email_confirmed_at:'today'};
event('SIGNED_IN',{user});
await settle();
status('onboarding');
member={workspace_id:'workspace'};
await bootstrap.restore();
status('ready');
offline=true;
await bootstrap.restore();
status('error');
offline=false;
broken=true;
await bootstrap.restore();
status('error');
broken=false;
await bootstrap.restore();
status('ready');
bootstrap.queryClient.setQueryData(['crm','a','workspace','leads'],['private']);
user={...user,id:'b'};
event('SIGNED_IN',{user});
await settle();
assert.equal(bootstrap.queryClient.getQueryData(['account','a']),undefined);
assert.equal(bootstrap.queryClient.getQueryData(['crm','a','workspace','leads']),undefined);
status('ready');
const url='universal-crm://auth/reset-password?code=fake';
link({url});
link({url});
await settle();
status('linkError');
assert.equal(callbacks,1);
await bootstrap.logout();
status('guest');
assert.equal(bootstrap.queryClient.getQueryCache().getAll().length,0);
stop();
assert.equal(event,null);
assert.equal(link,null);
initial=null;
bootstrap.useAuthBootstrap();
await settle();
status('guest');
assert.equal(await bootstrap.verifyResetCode('a@example.test','wrong'),'Invalid code');
status('guest');
assert.equal(await bootstrap.verifyResetCode('a@example.test','valid'),null);
status('recovery');
event('USER_UPDATED',{user});
await settle();
status('recovery');
await bootstrap.logout(true,true);
status('resetDone');
stop();
console.log('PASS bootstrap simulation, account isolation, retry, logout and callback delivery');
