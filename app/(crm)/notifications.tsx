import React, { useState } from 'react';
import { router } from 'expo-router';
import {
  Action,
  Card,
  Info,
  List,
  localTime,
  Page,
  Title,
  useAction,
} from '../../src/components/crm/kit';
import { checked, db, useRows, useWorkspace } from '../../src/services/crm/data';

export default function Notifications() {
  const { ws, uid, account } = useWorkspace();
  const alerts = useRows('alerts'),
    tasks = useRows('tasks'),
    leads = useRows('leads');
  const { busy, run } = useAction();
  const [now, tick] = useState(() => Date.now());
  React.useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const reminders = account.preferences.follow_up_reminders_enabled
    ? [
        ...tasks
          .filter(
            (t) =>
              t.status === 'pending' &&
              (t.assigned_to === uid || !t.assigned_to) &&
              Date.parse(t.due_at) <= now,
          )
          .map((t) => ({ id: t.id, title: t.title, due: t.due_at, task: true })),
        ...leads
          .filter(
            (l) =>
              l.status === 'open' &&
              (l.assigned_to === uid || (!l.assigned_to && l.created_by === uid)) &&
              l.follow_up_at &&
              Date.parse(l.follow_up_at) <= now,
          )
          .map((l) => ({ id: l.id, title: l.name, due: l.follow_up_at!, task: false })),
      ].sort((a, b) => a.due.localeCompare(b.due))
    : [];
  const mark = (id?: string) =>
    run(async () => {
      const request = db
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('workspace_id', ws)
        .eq('recipient_user_id', uid)
        .is('read_at', null);
      await checked(id ? request.eq('id', id) : request);
    });
  return (
    <Page
      detail
      title="Notifications"
      action={
        <Action
          label="Mark all read"
          disabled={busy || !alerts.some((a) => !a.read_at)}
          onPress={() => void mark()}
        />
      }
    >
      {!!reminders.length && (
        <>
          <Title>Due now</Title>
          <List
            items={reminders}
            render={(r) => (
              <Card
                onPress={() =>
                  r.task
                    ? router.push('/(crm)/tasks')
                    : router.push({ pathname: '/(crm)/lead-details', params: { id: r.id } })
                }
              >
                <Title>{r.title}</Title>
                <Info warn>
                  {r.task ? 'Task' : 'Follow up'} · {localTime(r.due)}
                </Info>
              </Card>
            )}
          />
        </>
      )}
      <Title>Inbox</Title>
      <List
        items={alerts}
        empty="Your inbox is empty."
        render={(a) => (
          <Card
            onPress={() => {
              if (!a.read_at) void mark(a.id);
              if (a.related_entity_type === 'lead' && a.related_entity_id)
                router.push({ pathname: '/(crm)/lead-details', params: { id: a.related_entity_id } });
              if (a.related_entity_type === 'task') router.push('/(crm)/tasks');
            }}
          >
            <Title>
              {!a.read_at ? '●  ' : ''}
              {a.title}
            </Title>
            <Info>{a.message}</Info>
            <Info>{localTime(a.created_at)}</Info>
          </Card>
        )}
      />
    </Page>
  );
}
