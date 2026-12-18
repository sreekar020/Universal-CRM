-- Local Sprint 2. Only a hash is stored. The recipient needs the separately
-- shared secret because registration alone does not prove mailbox ownership.
create function public.invite_teammate(p_workspace uuid,p_email text,p_role public.workspace_role)
returns text language plpgsql security definer set search_path='' as $$
declare secret text := encode(extensions.gen_random_bytes(24),'hex');
begin
  if not public.is_workspace_owner(p_workspace) or auth.uid() is null or p_role not in ('closer','caller') then
    raise insufficient_privilege;
  end if;
  update public.team_invitations set status='revoked'
    where workspace_id=p_workspace and normalized_email=lower(trim(p_email)) and status='pending';
  insert into public.team_invitations(workspace_id,invited_email,role,invited_by,token_hash,expires_at)
    values(p_workspace,lower(trim(p_email)),p_role,auth.uid(),encode(sha256(convert_to(secret,'UTF8')),'hex'),now()+interval '7 days');
  return secret;
end $$;

create function public.join_workspace(p_token text) returns uuid
language plpgsql security definer set search_path='' as $$
declare invitation public.team_invitations;
begin
  select i.* into invitation from public.team_invitations i join auth.users u
    on u.id=auth.uid() and lower(u.email)=i.normalized_email
    where i.token_hash=encode(sha256(convert_to(trim(p_token),'UTF8')),'hex')
      and i.status='pending' and i.expires_at>now() and not u.is_anonymous
    for update of i;
  if not found or exists (select 1 from public.workspace_members
    where user_id=auth.uid() and workspace_id=invitation.workspace_id) then
    raise exception 'Invitation unavailable' using errcode='22023';
  end if;
  insert into public.workspace_members(workspace_id,user_id,role,status,joined_at)
    values(invitation.workspace_id,auth.uid(),invitation.role,'active',now());
  update public.team_invitations set status='accepted',accepted_at=now() where id=invitation.id;
  insert into public.notifications(workspace_id,recipient_user_id,type,title,message)
    values(invitation.workspace_id,invitation.invited_by,'team','Invitation accepted','A new member joined your workspace.');
  return invitation.workspace_id;
end $$;

-- Create the sequence, snapshots and line items in one transaction. Amounts
-- are derived on the server from rounded quantities and unit prices.
create function public.create_crm_document(p_workspace uuid,p_contact uuid,p_type public.document_type,
  p_items jsonb,p_discount numeric,p_tax numeric,p_due date default null,p_notes text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  business public.workspaces;
  customer public.contacts;
  seq public.document_sequences;
  doc uuid;
  amount numeric(14,2);
  tax numeric(14,2);
  serial text;
begin
  if auth.uid() is null or not public.has_workspace_role(p_workspace,array['owner','closer']::public.workspace_role[]) then
    raise insufficient_privilege;
  end if;
  select * into strict business from public.workspaces where id=p_workspace;
  select * into strict customer from public.contacts where workspace_id=p_workspace and id=p_contact and deleted_at is null;
  if p_items is null or jsonb_array_length(p_items) not between 1 and 100
    or p_discount < 0 or p_tax not between 0 and 100 or p_tax<>round(p_tax,2) or p_discount<>round(p_discount,2) then
    raise invalid_parameter_value;
  end if;
  select sum(round((i->>'quantity')::numeric(12,3)*(i->>'price')::numeric(14,2),2))
    into amount from jsonb_array_elements(p_items) i;
  tax := round((amount-p_discount)*p_tax/100,2);
  insert into public.document_sequences(workspace_id,document_type,prefix,next_number)
    values(p_workspace,p_type,case when p_type='quote' then 'Q-' else 'INV-' end,2)
    on conflict(workspace_id,document_type,period_key) do update
    set next_number=public.document_sequences.next_number+1 returning * into seq;
  serial := (seq.next_number-1)::text;
  insert into public.documents(workspace_id,contact_id,type,document_number,customer_snapshot,business_snapshot,
    currency,due_date,notes,created_by,subtotal,discount,tax_percent,tax_amount,total)
  values(p_workspace,p_contact,p_type,seq.prefix||lpad(serial,greatest(length(serial),seq.padding),'0'),
    jsonb_build_object('name',customer.name,'email',customer.email,'phone',customer.phone,'company',customer.company),
    jsonb_build_object('name',business.name,'email',business.email,'phone',business.phone,'address',business.address),
    business.currency,p_due,p_notes,auth.uid(),amount,p_discount,p_tax,tax,amount-p_discount+tax)
  returning id into doc;
  insert into public.document_line_items(workspace_id,document_id,description,quantity,unit_price,position)
    select p_workspace,doc,trim(i->>'description'),(i->>'quantity')::numeric,(i->>'price')::numeric,ord
      from jsonb_array_elements(p_items) with ordinality as items(i,ord);
  return doc;
end $$;

create function public.archive_crm_record(p_workspace uuid,p_id uuid,p_kind text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_workspace_owner(p_workspace) then raise insufficient_privilege; end if;
  if p_kind='lead' then
    update public.leads set deleted_at=now() where workspace_id=p_workspace and id=p_id and deleted_at is null;
  elsif p_kind='contact' then
    update public.contacts set deleted_at=now() where workspace_id=p_workspace and id=p_id and deleted_at is null;
  else raise invalid_parameter_value;
  end if;
  if not found then raise no_data_found; end if;
end $$;

revoke all on function public.invite_teammate(uuid,text,public.workspace_role),
  public.join_workspace(text),public.archive_crm_record(uuid,uuid,text),
  public.create_crm_document(uuid,uuid,public.document_type,jsonb,numeric,numeric,date,text) from public,anon;
grant execute on function public.invite_teammate(uuid,text,public.workspace_role),
  public.join_workspace(text),public.archive_crm_record(uuid,uuid,text),
  public.create_crm_document(uuid,uuid,public.document_type,jsonb,numeric,numeric,date,text) to authenticated;

-- Persist stage changes and assignments without putting customer data into alerts.
create function public.crm_activity_event() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
  if auth.uid() is null then return new; end if;
  if tg_table_name='leads' then
    if tg_op='INSERT' or old.pipeline_stage_id is distinct from new.pipeline_stage_id then
      insert into public.lead_activities(workspace_id,lead_id,actor_id,type,title)
      select new.workspace_id,new.id,auth.uid(),'stage-change',
        case when tg_op='INSERT' then 'Created in ' else 'Moved to ' end || label
        from public.pipeline_stages where id=new.pipeline_stage_id and workspace_id=new.workspace_id;
    end if;
  elsif tg_table_name='tasks' then
    if new.status='completed' and old.status is distinct from new.status and new.lead_id is not null
      and public.can_access_lead(new.workspace_id,new.lead_id) then
      insert into public.lead_activities(workspace_id,lead_id,actor_id,type,title)
        values(new.workspace_id,new.lead_id,auth.uid(),'task-completed','Task completed');
    end if;
  end if;
  recipient := new.assigned_to;
  if recipient is not null and (tg_op='INSERT' or old.assigned_to is distinct from recipient) then
    if not exists (select 1 from public.workspace_members where user_id=recipient and workspace_id=new.workspace_id and status='active') then
      raise invalid_parameter_value;
    end if;
    insert into public.notifications(workspace_id,recipient_user_id,type,title,message,related_entity_type,related_entity_id)
    values(new.workspace_id,recipient,
      case when tg_table_name='leads' then 'lead' else 'reminder' end::public.notification_type,
      case when tg_table_name='leads' then 'Lead assigned' else 'Task assigned' end,
      'You have a new assignment.',case when tg_table_name='leads' then 'lead' else 'task' end,new.id);
  end if;
  return new;
end $$;
revoke all on function public.crm_activity_event() from public,anon,authenticated;
create trigger crm_lead_event after insert or update of pipeline_stage_id,assigned_to on public.leads
  for each row execute function public.crm_activity_event();
create trigger crm_task_event after insert or update of status,assigned_to on public.tasks
  for each row execute function public.crm_activity_event();

-- Publish a small invalidation hint only. Client queries still go through RLS.
create table public.crm_revisions(
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  changed_at timestamptz not null default clock_timestamp()
);
alter table public.crm_revisions enable row level security;
revoke all on public.crm_revisions from public,anon,authenticated;
grant select on public.crm_revisions to authenticated;
create policy revisions_member on public.crm_revisions for select to authenticated using(public.is_workspace_member(workspace_id));
create function public.bump_crm_revision() returns trigger language plpgsql security definer set search_path='' as $$
declare ws uuid;
begin
  if tg_table_name='workspaces' then ws:=new.id;
  elsif tg_op='DELETE' then ws:=old.workspace_id;
  else ws:=new.workspace_id;
  end if;
  insert into public.crm_revisions(workspace_id) values(ws)
    on conflict(workspace_id) do update set changed_at=clock_timestamp();
  return null;
end $$;
revoke all on function public.bump_crm_revision() from public,anon,authenticated;
do $$
declare target text;
begin
  foreach target in array array['leads','contacts','lead_contacts','lead_activities','tasks','documents',
    'document_line_items','workspace_members','notifications','custom_field_definitions','pipeline_stages','team_invitations']
  loop
    execute format('create trigger crm_refresh after insert or update or delete on public.%I for each row execute function public.bump_crm_revision()',target);
  end loop;
end $$;
create trigger crm_refresh after update on public.workspaces for each row execute function public.bump_crm_revision();
alter publication supabase_realtime add table public.crm_revisions;
create index tasks_due_by_member on public.tasks(workspace_id,assigned_to,due_at) where status='pending';
create index invites_lookup on public.team_invitations(token_hash) where status='pending';

