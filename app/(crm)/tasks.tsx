import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Action,
  back,
  Card,
  confirmAction,
  Field,
  Group,
  Info,
  List,
  localTime,
  Page,
  Pick,
  Save,
  TimeField,
  timestamp,
  Title,
  useAction,
} from '../../src/components/crm/kit';
import { checked, db, type Rows, useRows, useWorkspace } from '../../src/services/crm/data';
import { Constants } from '../../src/types/database.types';
type Task = Rows<'tasks'>[number];
export default function Tasks() {
  const { lead } = useLocalSearchParams<{ lead?: string }>();
  const [editing, edit] = useState<Task | 'new' | null>(lead ? 'new' : null);
  const [filter, choose] = useState('pending');
  const tasks = useRows('tasks'),
    members = useRows('members'),
    leads = useRows('leads');
  const { ws, uid, financial } = useWorkspace();
  const { run, busy } = useAction();
  const [now, tick] = useState(() => Date.now());
  React.useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const late = (t: Task) => t.status === 'pending' && Date.parse(t.due_at) < now;
  const today = localTime(new Date(now).toISOString()).slice(0, 10);
  const rows = tasks.filter((t) =>
    filter === 'overdue'
      ? late(t)
      : filter === 'mine'
        ? t.assigned_to === uid && t.status === 'pending'
        : filter === 'today'
          ? t.status === 'pending' && localTime(t.due_at).slice(0, 10) === today
          : filter === t.status,
  );
  if (editing)
    return (
      <Editor
        task={editing === 'new' ? undefined : editing}
        lead={lead}
        close={() => {
          edit(null);
          if (lead) back();
        }}
      />
    );
  return (
    <Page title="Tasks" action={<Action primary label="+ Task" onPress={() => edit('new')} />}>
      <Pick
        label="Show"
        value={filter}
        options={['pending', 'today', 'overdue', 'mine', 'completed']}
        onChange={choose}
      />
      <Title>Lead follow-ups</Title>
      <List
        items={leads
          .filter((l) => l.follow_up_at && l.status === 'open')
          .sort((a, b) => String(a.follow_up_at).localeCompare(String(b.follow_up_at)))}
        empty="No open follow-ups."
        render={(l) => (
          <Card onPress={() => router.push({ pathname: '/(crm)/lead-details', params: { id: l.id } })}>
            <Title>{l.name}</Title>
            <Info warn={Date.parse(l.follow_up_at!) < now}>{localTime(l.follow_up_at)}</Info>
          </Card>
        )}
      />
      <Title>Tasks · {rows.length}</Title>
      <List
        items={rows}
        render={(t) => (
          <Card>
            <Title>{t.title}</Title>
            <Info warn={late(t)}>
              {late(t) ? 'Overdue · ' : ''}
              {localTime(t.due_at)} · {t.priority}
            </Info>
            <Info>
              {members.find((m) => m.user_id === t.assigned_to)?.profiles?.full_name ?? 'Unassigned'}
            </Info>
            {!!t.description && <Info>{t.description}</Info>}
            <Group>
              <Action
                primary
                label={t.status === 'completed' ? 'Reopen' : 'Complete'}
                disabled={busy}
                onPress={() =>
                  void run(() =>
                    checked(
                      db
                        .from('tasks')
                        .update({ status: t.status === 'completed' ? 'pending' : 'completed' })
                        .eq('workspace_id', ws)
                        .eq('id', t.id)
                        .select('id')
                        .single(),
                    ),
                  )
                }
              />
              <Action label="Edit" onPress={() => edit(t)} />
              {financial && (
                <Action
                  danger
                  label="Delete"
                  onPress={() =>
                    confirmAction(
                      'Delete task?',
                      () =>
                        void run(() =>
                          checked(
                            db
                              .from('tasks')
                              .delete()
                              .eq('workspace_id', ws)
                              .eq('id', t.id)
                              .select('id')
                              .single(),
                          ),
                        ),
                    )
                  }
                />
              )}
            </Group>
          </Card>
        )}
      />
    </Page>
  );
}
function Editor({ task, lead, close }: { task?: Task; lead?: string; close: () => void }) {
  const { ws, uid, financial } = useWorkspace();
  const members = useRows('members'),
    leads = useRows('leads'),
    contacts = useRows('contacts');
  const [title, setTitle] = useState(task?.title ?? ''),
    [description, describe] = useState(task?.description ?? '');
  const [due, schedule] = useState(() =>
    localTime(task?.due_at ?? new Date(Date.now() + 3600000).toISOString()),
  );
  const [priority, setPriority] = useState<Task['priority']>(task?.priority ?? 'medium');
  const [assigned, assign] = useState(task ? (task.assigned_to ?? '') : uid);
  const [leadId, setLead] = useState(task?.lead_id ?? lead ?? ''),
    [contactId, setContact] = useState(task?.contact_id ?? '');
  const { busy, run } = useAction();
  const save = () =>
    run(async () => {
      const payload = {
        title: title.trim(),
        description,
        due_at: timestamp(due),
        priority,
        assigned_to: assigned || null,
        contact_id: contactId || null,
        lead_id: leadId || null,
      };
      await checked(
        (task
          ? db.from('tasks').update(payload).eq('workspace_id', ws).eq('id', task.id)
          : db.from('tasks').insert({ ...payload, workspace_id: ws, created_by: uid })
        )
          .select('id')
          .single(),
      );
    }, close);
  return (
    <Page title={task ? 'Edit task' : 'New task'} action={<Action label="Cancel" onPress={close} />}>
      <Field label="Title" value={title} maxLength={160} onChangeText={setTitle} />
      <Field label="Details" value={description} maxLength={2000} onChangeText={describe} />
      <TimeField label="Due" value={due} onChange={schedule} />
      <Pick
        label="Priority"
        options={Constants.public.Enums.task_priority}
        value={priority}
        onChange={setPriority}
      />
      {(financial || !task) && (
        <Pick
          label="Assigned to"
          options={[
            { id: '', label: 'Unassigned' },
            ...members
              .filter((m) => m.status === 'active' && (financial || m.user_id === uid))
              .map((m) => ({ id: m.user_id, label: m.profiles?.full_name ?? 'Member' })),
          ]}
          value={assigned}
          onChange={assign}
        />
      )}
      <Pick
        label="Lead"
        options={[{ id: '', label: 'None' }, ...leads.map((l) => ({ id: l.id, label: l.name }))]}
        value={leadId}
        onChange={setLead}
      />
      <Pick
        label="Contact"
        options={[{ id: '', label: 'None' }, ...contacts.map((c) => ({ id: c.id, label: c.name }))]}
        value={contactId}
        onChange={setContact}
      />
      <Save label="Save task" disabled={!title.trim()} loading={busy} onPress={save} />
    </Page>
  );
}
