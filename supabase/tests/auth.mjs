import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import ts from 'typescript';
import { z } from 'zod';

function check(value,label) {
  if (!value) throw new Error(label);
  console.log('PASS',label);
}
const config = JSON.parse(execFileSync('npx',['supabase','status','-o','json'],{shell:true,stdio:['ignore','pipe','ignore']}));
const url='http://127.0.0.1:54321';
const mail='http://127.0.0.1:54324';
check(config.API_URL===url && config.MAILPIT_URL===mail,'local target');
const storage=new Map();
storage.setItem=storage.set.bind(storage);
storage.getItem=storage.get.bind(storage);
storage.removeItem=storage.delete.bind(storage);
const options={auth:{flowType:'pkce',autoRefreshToken:false,storage}};
const supabase=createClient(url,config.PUBLISHABLE_KEY,options);
const admin=createClient(url,config.SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
function load(file) {
  const exports={};
  const code=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const getSupabaseEnv=()=>({url,publishableKey:config.PUBLISHABLE_KEY});
  new Function('exports','require',code)(exports,()=>({z,supabase,storage,getSupabaseEnv,BUSINESS_NICHES:{'real-estate':true,'gym-fitness':true}}));
  return exports;
}
const {authService:a}=load('src/services/auth/authService.ts');
const {completeWorkspaceSetup}=load('src/services/workspace/workspaceService.ts');
const {loadAccount}=load('src/services/auth/account.ts');
const email=crypto.randomUUID()+'@example.test';
const password='A7'+crypto.randomUUID();
const form={role:'owner',workspace_id:crypto.randomUUID(),email,identifier:email,password,fullName:'Local Test',phone:'12345678'};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const ids=new Set();
async function recoveryCode() {
  for(let i=0;i<15;i++){
    const box=await (await fetch(mail+'/api/v1/messages')).json();
    for(const item of box.messages.filter(m=>m.To.some(t=>t.Address===email)&&!ids.has(m.ID))){
      const msg=await (await fetch(mail+'/api/v1/message/'+item.ID)).json();
      ids.add(item.ID);
      check(!/href=|verify\?/i.test(msg.HTML),'recovery email contains no reset link');
      const code=msg.HTML.match(/>([0-9]{8})</)?.[1];
      check(!!code,'eight-digit recovery email');
      return code;
    }
    await pause(400);
  }
  throw new Error('No local recovery email');
}
async function cleanup(){
  const {data}=await admin.auth.admin.listUsers();
  const user=data.users.find(u=>u.email===email);
  if(user) {
    // Local test teardown only. Final-owner protection prevents normal removal.
    if (!/^[0-9a-f-]{36}$/.test(user.id)) throw new Error('Invalid fixture ID');
    const owned = "select id from public.workspaces where created_by='"+user.id+"'";
    execFileSync('docker',['exec','supabase_db_Universal_CRM','psql','-U','postgres','-v','ON_ERROR_STOP=1','-c',
      'begin; delete from public.pipeline_stages where workspace_id in ('+owned+'); '+
      'delete from public.custom_field_definitions where workspace_id in ('+owned+'); '+
      'set local session_replication_role=replica; delete from public.workspace_members where workspace_id in ('+owned+'); '+
      'set local session_replication_role=origin; delete from public.workspaces where id in ('+owned+'); commit;']);
  }
  if(user) check(!(await admin.auth.admin.deleteUser(user.id)).error,'fixture removed');
  for(const id of ids) await fetch(mail+'/api/v1/messages',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({IDs:[id]})});
}
try {
  const {registerSchema}=load('src/schemas/index.ts');
  check(!registerSchema.safeParse({...form,email:'bad',confirmPassword:password,agreedToTerms:true}).success,'invalid registration');
  check(!(await a.updatePassword(password)).ok,'unauthorized reset blocked');
  check(!(await a.handleAuthCallback('evil://auth/reset-password?code=x')).ok,'invalid origin');
  check(!(await a.signUp({...form,password:'x'})).ok,'weak password');
  const webCrypto=Object.getOwnPropertyDescriptor(globalThis,'crypto');
  let signup;
  try {
    Object.defineProperty(globalThis,'crypto',{configurable:true,value:undefined});
    signup=await a.signUp(form);
    check(![...storage.keys()].some(key=>key.includes('code-verifier')),'signup without WebCrypto or PKCE verifier');
  } finally {
    Object.defineProperty(globalThis,'crypto',webCrypto);
  }
  check(signup.ok && !!(await supabase.auth.getSession()).data.session,'immediate registration session');
  const user=(await supabase.auth.getUser()).data.user;
  check(!!user?.email_confirmed_at,'server auto-confirmed signup');
  const id=user.id;
  await pause(1000);
  const inbox=await (await fetch(mail+'/api/v1/messages')).json();
  check(!inbox.messages.some(m=>m.To.some(t=>t.Address===email)),'no signup email');
  const {data:workspaces}=await admin.from('workspaces').select('id').eq('created_by',id);
  check(workspaces?.length===0,'registration created no workspace');
  const account=await loadAccount(id,new AbortController().signal,'unauthorized');
  check(account.profile.full_name===form.fullName && !!account.preferences && !account.membership,'trigger and empty memberships');
  check(!('role' in (await supabase.auth.getUser()).data.user.user_metadata),'privileged fields discarded');
  const workspaceIds=[crypto.randomUUID(),crypto.randomUUID()].sort();
  try {
    const seeded=await admin.from('workspaces').insert(workspaceIds.map(idValue=>({
      id:idValue,name:'Test',niche_id:'real-estate',email,phone:form.phone,created_by:id
    })));
    check(!seeded.error,'workspace fixtures');
    const joined=await admin.from('workspace_members').insert(workspaceIds.map(workspace_id=>({
      workspace_id,user_id:id,role:'caller',status:'active',joined_at:new Date().toISOString()
    })));
    check(!joined.error,'membership fixtures');
    const first=await loadAccount(id,new AbortController().signal,'unauthorized');
    check(first.membership.workspace_id===workspaceIds[0] && first.membership.role==='caller','authorized fallback');
    const second=await loadAccount(id,new AbortController().signal,workspaceIds[1]);
    check(second.membership.workspace_id===workspaceIds[1],'multiple memberships');
  } finally {
    const list=workspaceIds.map(value=>"'"+value+"'").join(',');
    execFileSync('docker',['exec','supabase_db_Universal_CRM','psql','-U','postgres','-v','ON_ERROR_STOP=1','-c',
      'begin; delete from public.workspace_members where workspace_id in ('+list+'); delete from public.workspaces where id in ('+list+'); commit;']);

  }
  const business={businessName:'Test Gym',businessEmail:email,businessPhone:form.phone,businessAddress:'Main Road'};
  const invalid=await completeWorkspaceSetup('invalid',business).then(()=>false,()=>true);
  check(invalid,'invalid niche rejected');
  const [workspace,retry]=await Promise.all([completeWorkspaceSetup('gym-fitness',business),completeWorkspaceSetup('gym-fitness',business)]);
  check(workspace===retry,'concurrent setup returns the same workspace');
  const saved=await loadAccount(id,new AbortController().signal);
  check(saved.membership?.role==='owner' && saved.membership.workspace_id===workspace && saved.niche==='gym-fitness' &&
    saved.membership.workspaces.name===business.businessName && saved.membership.workspaces.address===business.businessAddress,'gym setup and owner access');
  const fields=await supabase.from('custom_field_definitions').select('field_key,is_sensitive').eq('workspace_id',workspace);
  const stages=await supabase.from('pipeline_stages').select('stage_key').eq('workspace_id',workspace);
  check(fields.data?.some(f=>f.field_key==='health_conditions' && f.is_sensitive) && stages.data?.length>0,'gym fields and stages');
  check((await a.signOut()).ok && !(await supabase.auth.getSession()).data.session,'local logout');
  check(!(await a.signIn({...form,password:'incorrect'})).ok,'wrong password');
  check((await a.signIn(form)).ok,'login');
  check((await loadAccount(id,new AbortController().signal)).membership?.workspace_id===workspace,'login restores saved workspace');
  check((await supabase.auth.refreshSession()).data.session,'refresh');
  const restored=createClient(url,config.PUBLISHABLE_KEY,options);
  check((await restored.auth.getUser()).data.user?.id===id,'restored from shared storage');
  const reopened=await restored.from('workspace_members').select('workspaces(name,niche_id)').eq('user_id',id).eq('status','active').single();
  check(reopened.data?.workspaces.niche_id==='gym-fitness' && reopened.data.workspaces.name===business.businessName,'reopen restores gym');
  await a.signOut();
  check((await a.requestPasswordReset(email)).ok,'reset request');
  const expired=await recoveryCode();
  check(!(await a.handleAuthCallback('universal-crm://auth/reset-password?code=fake')).ok,'reset URL blocked');
  check(!(await a.verifyRecoveryCode(email,'123')).ok,'malformed code rejected');
  check(/^[0-9a-f-]{36}$/.test(id),'local fixture ID');
  execFileSync('docker',['exec','supabase_db_Universal_CRM','psql','-U','postgres','-v','ON_ERROR_STOP=1','-c',
    "update auth.users set recovery_sent_at=now()-interval '2 hours' where id='"+id+"'"]);
  check(!(await a.verifyRecoveryCode(email,expired)).ok,'expired code rejected');
  await pause(1200);
  check((await a.requestPasswordReset(email)).ok,'resend recovery code');
  const recovery=await recoveryCode();
  const wrong=recovery==='00000000'?'11111111':'00000000';
  check(!(await a.verifyRecoveryCode(email,wrong)).ok,'wrong code rejected');
  check(!(await a.updatePassword(password)).ok,'wrong code cannot authorize reset');
  const result=await a.verifyRecoveryCode(email,recovery);
  check(result.ok,'verified recovery code');
  const next='B8'+crypto.randomUUID();
  check((await a.updatePassword(next)).ok,'password changed');
  await a.signOut('global');
  check(!(await a.verifyRecoveryCode(email,recovery)).ok,'replay blocked');
  check(!(await a.signIn(form)).ok,'old password rejected');
  check((await a.signIn({...form,password:next})).ok,'new password accepted');
  await a.signOut();
  const badRefresh=await supabase.auth.refreshSession({refresh_token:crypto.randomUUID()});
  check(!!badRefresh.error && !badRefresh.data.session,'invalid refresh token');
  const duplicate=await a.signUp(form);
  check(!duplicate.ok && duplicate.code==='registration_incomplete','duplicate registration');
} finally { await cleanup(); }
