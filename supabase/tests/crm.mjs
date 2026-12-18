import { renderRoutes } from './crm-render.mjs';
// Local only. Real Auth, PostgREST and Realtime sessions, no service key in the app.
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import ts from 'typescript';
import { readFileSync } from 'node:fs';
const config = JSON.parse(
  execFileSync('npx', ['supabase', 'status', '-o', 'json'], {
    shell: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
);
const url = 'http://127.0.0.1:54321';
if (config.API_URL !== url) throw Error('Expected isolated Supabase');
const client = (key = config.PUBLISHABLE_KEY) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = client(config.SECRET_KEY);
const users = [],
  workspaces = [];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (ok, label) => {
  if (!ok) throw Error(label);
  console.log('PASS', label);
};
async function data(request, label) {
  const { data, error } = await request;
  if (error) throw Error(label + ' failed: ' + error.code);
  return data;
}
function load(file, bindings) {
  const result = {};
  new Function(
    'exports',
    'require',
    ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
  )(result, () => bindings);
  return result;
}
async function account() {
  const api = client();
  const email = crypto.randomUUID() + '@example.test';
  const result = await data(
    api.auth.signUp({
      email,
      password: 'R9' + crypto.randomUUID(),
      options: { data: { full_name: 'Test' } },
    }),
    'sign up',
  );
  const user = { api, email, id: result.user.id };
  users.push(user);
  return user;
}
async function setup(user) {
  const id = await data(
    user.api.rpc('complete_workspace_setup', {
      p_name: 'Test CRM',
      p_niche: 'gym-fitness',
      p_email: user.email,
      p_phone: '123456789',
      p_address: '',
    }),
    'setup',
  );
  workspaces.push(id);
  return id;
}
try {
  const owner = await account(),
    closer = await account(),
    caller = await account();
  const db = owner.api,
    ws = await setup(owner),
    other = await setup(closer);
  const issue = (user, role) =>
    db.rpc('invite_teammate', { p_workspace: ws, p_email: user.email, p_role: role });
  const join = (user, token) => user.api.rpc('join_workspace', { p_token: token });
  check((await issue(caller, 'owner')).error, 'invite cannot create an owner');
  for (const [user, role] of [
    [caller, 'caller'],
    [closer, 'closer'],
  ]) {
    const code = await data(issue(user, role), 'issue invite');
    check((await join(owner, code)).error, 'wrong email denied');
    check((await data(join(user, code), 'redeem')) === ws, 'join ' + role);
    check((await join(user, code)).error, 'replay denied');
  }
  check(
    (
      await caller.api.rpc('invite_teammate', {
        p_workspace: ws,
        p_email: owner.email,
        p_role: 'closer',
      })
    ).error,
    'caller invitation denied',
  );
  const { loadAccount } = load('src/services/auth/account.ts', {
    supabase: closer.api,
    BUSINESS_NICHES: { 'gym-fitness': true },
  });
  for (const id of [ws, other])
    check(
      (await loadAccount(closer.id, new AbortController().signal, id)).membership.workspace_id === id,
      'authorized workspace switch',
    );
  check(
    !(await data(db.from('workspaces').select('id').eq('id', other), 'visibility')).length,
    'workspace isolation',
  );
  const members = await data(
    db
      .from('workspace_members')
      .select('user_id,role,status,profiles(full_name,phone)')
      .eq('workspace_id', ws),
    'members',
  );
  check(members.length === 3 && members.every((m) => m.profiles.full_name === 'Test'), 'team profiles');
  let received = false,
    subscribed = false;
  const channel = db
    .channel('test-' + ws)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'crm_revisions', filter: 'workspace_id=eq.' + ws },
      () => {
        received = true;
      },
    )
    .subscribe((status) => {
      subscribed = status === 'SUBSCRIBED';
    });
  for (let n = 0; n < 30 && !subscribed; n++) await pause(200);
  await data(
    db
      .from('contacts')
      .insert({ workspace_id: ws, created_by: owner.id, name: 'Person', phone: '123456789' }),
    'contact',
  );
  const contact = await data(
    db.from('contacts').select('id').eq('workspace_id', ws).single(),
    'saved contact',
  );
  const stages = await data(
    db.from('pipeline_stages').select('id').eq('workspace_id', ws).order('position'),
    'stages',
  );
  const lead = await data(
    db
      .from('leads')
      .insert({
        workspace_id: ws,
        created_by: owner.id,
        assigned_to: caller.id,
        name: 'Customer',
        phone: '123456789',
        pipeline_stage_id: stages[0].id,
        custom_fields: { fitness_goal: 'Strength' },
      })
      .select('id')
      .single(),
    'lead',
  );
  await data(
    db.from('lead_contacts').insert({ workspace_id: ws, contact_id: contact.id, lead_id: lead.id }),
    'link',
  );
  await data(
    db
      .from('leads')
      .update({ pipeline_stage_id: stages[1].id, follow_up_at: new Date().toISOString() })
      .eq('id', lead.id)
      .select('id')
      .single(),
    'stage',
  );
  await data(
    db.rpc('set_lead_estimated_value', { p_lead_id: lead.id, p_estimated_value: 500 }),
    'estimate',
  );
  check(
    !(await data(caller.api.from('lead_financials').select('*').eq('workspace_id', ws), 'caller values'))
      .length,
    'caller financial isolation',
  );
  await data(
    caller.api.from('lead_activities').insert({
      workspace_id: ws,
      actor_id: caller.id,
      lead_id: lead.id,
      type: 'note',
      title: 'Note',
      body: 'Called',
    }),
    'note',
  );
  const task = await data(
    db
      .from('tasks')
      .insert({
        workspace_id: ws,
        created_by: owner.id,
        assigned_to: caller.id,
        lead_id: lead.id,
        title: 'Review',
        due_at: new Date(Date.now() - 300000).toISOString(),
      })
      .select('id')
      .single(),
    'task',
  );
  check(
    (
      await data(
        caller.api.from('tasks_with_status').select('is_overdue').eq('id', task.id).single(),
        'overdue',
      )
    ).is_overdue,
    'overdue task',
  );
  await data(
    caller.api.from('tasks').update({ status: 'completed' }).eq('id', task.id).select('id').single(),
    'complete task',
  );
  const events = await data(db.from('lead_activities').select('type').eq('lead_id', lead.id), 'events');
  check(
    events.length === 4 && events.some((e) => e.type === 'task-completed'),
    'lead creation, movement, note and completion history',
  );
  const alerts = await data(
    caller.api
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('workspace_id', ws)
      .select('id'),
    'read alerts',
  );
  check(alerts.length === 2, 'recipient-only assignments and read state');
  const payload = {
    p_workspace: ws,
    p_type: 'invoice',
    p_contact: contact.id,
    p_items: [{ description: '<Test>', quantity: 2, price: 125 }],
    p_discount: 50,
    p_tax: 18,
  };
  check((await caller.api.rpc('create_crm_document', payload)).error, 'caller document denied');
  check(
    (await db.rpc('create_crm_document', { ...payload, p_items: [] })).error,
    'empty document denied',
  );
  const docs = await Promise.all(
    [db, closer.api].map((api) => data(api.rpc('create_crm_document', payload), 'invoice')),
  );
  const rows = await data(db.from('documents').select('*').in('id', docs), 'documents');
  check(
    rows.length === 2 &&
      rows[0].document_number !== rows[1].document_number &&
      rows.every((d) => d.total === 236),
    'concurrent unique numbers, discount and tax',
  );
  const lines = await data(
    db.from('document_line_items').select('*').eq('document_id', docs[0]),
    'items',
  );
  const html = load('src/services/crm/documents.ts', {}).documentHtml(
    rows.find((d) => d.id === docs[0]),
    lines,
  );
  check(html.includes('&lt;Test&gt;') && html.includes('236.00'), 'escaped PDF source');
  for (const status of ['sent', 'paid'])
    await data(
      db.from('documents').update({ status }).eq('id', docs[0]).select('id').single(),
      'status',
    );
  check(
    (await db.from('documents').update({ total: 1 }).eq('id', docs[0])).error,
    'paid document immutable',
  );
  const quote = await data(db.rpc('create_crm_document', { ...payload, p_type: 'quote' }), 'quote');
  check(!!quote, 'quote created');
  const ownerAccount = load('src/services/auth/account.ts', {
    supabase: db,
    BUSINESS_NICHES: { 'gym-fitness': true },
  });
  await renderRoutes(
    db,
    await ownerAccount.loadAccount(owner.id, new AbortController().signal),
    { id: owner.id, fullName: 'Test', email: owner.email },
    {
      'lead-details': lead.id,
      'add-lead': lead.id,
      'contact-details': contact.id,
      'document-preview': docs[0],
    },
  );
  check(
    (await caller.api.rpc('archive_crm_record', { p_workspace: ws, p_id: lead.id, p_kind: 'lead' }))
      .error,
    'caller delete denied',
  );
  await data(
    db.rpc('archive_crm_record', { p_workspace: ws, p_id: lead.id, p_kind: 'lead' }),
    'delete lead',
  );
  check(
    !(await data(db.from('leads').select('id').eq('id', lead.id), 'deleted')).length,
    'soft deletion',
  );
  await data(
    db.rpc('archive_crm_record', { p_workspace: ws, p_id: contact.id, p_kind: 'contact' }),
    'delete contact',
  );
  await data(
    db
      .from('workspace_members')
      .update({ status: 'suspended' })
      .eq('workspace_id', ws)
      .eq('user_id', caller.id)
      .select('id')
      .single(),
    'suspend',
  );
  check(
    !(await data(caller.api.from('workspaces').select('id'), 'suspended')).length,
    'suspended user denied',
  );
  for (let n = 0; n < 25 && !received; n++) await pause(200);
  await db.removeChannel(channel);
  check(received, 'realtime revision received');
} finally {
  for (const u of users) await u.api.removeAllChannels();
  if (workspaces.length) {
    if (!workspaces.every((id) => /^[0-9a-f-]{36}$/.test(id))) throw Error('Invalid fixture ID');
    const ids = workspaces.map((id) => "'" + id + "'").join(',');
    const tables = [
      'lead_contacts',
      'lead_activities',
      'notifications',
      'document_line_items',
      'documents',
      'document_sequences',
      'tasks',
      'contacts',
      'leads',
      'pipeline_stages',
      'custom_field_definitions',
      'team_invitations',
      'workspace_members',
      'crm_revisions',
    ];
    const sql =
      'begin; set local session_replication_role=replica; ' +
      tables.map((t) => 'delete from public.' + t + ' where workspace_id in (' + ids + ');').join(' ') +
      'delete from public.workspaces where id in (' +
      ids +
      '); commit;';
    execFileSync('docker', [
      'exec',
      'supabase_db_Universal_CRM',
      'psql',
      '-U',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      sql,
    ]);
  }
  for (const u of users) await data(admin.auth.admin.deleteUser(u.id), 'cleanup');
  console.log('Local fixtures removed');
}
