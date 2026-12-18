import React, { useState } from 'react';
import { router } from 'expo-router';
import {
  Action,
  Card,
  Field,
  Info,
  List,
  localTime,
  Page,
  Pick,
  Title,
} from '../../src/components/crm/kit';
import { useRows, useWorkspace } from '../../src/services/crm/data';
export default function Leads() {
  const { uid } = useWorkspace();
  const leads = useRows('leads'),
    stages = useRows('stages'),
    members = useRows('members');
  const [q, search] = useState(''),
    [filter, setFilter] = useState('all'),
    [stage, setStage] = useState('');
  const names = new Map(members.map((m) => [m.user_id, m.profiles?.full_name]));
  const labels = new Map(stages.map((s) => [s.id, s.label]));
  const filtered = leads.filter(
    (l) =>
      (!stage || l.pipeline_stage_id === stage) &&
      (filter === 'all' ||
        filter === l.status ||
        filter === l.priority ||
        (filter === 'mine' && l.assigned_to === uid)) &&
      [l.name, l.phone, l.email, l.source].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <Page
      title="Leads"
      action={<Action primary label="+ Add lead" onPress={() => router.push('/(crm)/add-lead')} />}
    >
      <Field
        label="Search leads"
        value={q}
        onChangeText={search}
        placeholder="Name, phone, email or source"
      />
      <Pick
        label="Filter"
        options={['all', 'mine', 'hot', 'open', 'won', 'lost', 'archived']}
        value={filter}
        onChange={setFilter}
      />
      <Pick
        label={'Pipeline · ' + filtered.length}
        options={[{ id: '', label: 'All stages' }, ...stages]}
        value={stage}
        onChange={setStage}
      />
      <List
        items={filtered}
        empty="No matching leads."
        render={(l) => (
          <Card onPress={() => router.push({ pathname: '/(crm)/lead-details', params: { id: l.id } })}>
            <Title>{l.name}</Title>
            <Info>
              {l.phone} · {labels.get(l.pipeline_stage_id)}
            </Info>
            <Info warn={l.priority === 'hot'}>
              {l.status} · {l.priority} · {names.get(l.assigned_to ?? '') ?? 'Unassigned'}
            </Info>
            {!!l.follow_up_at && <Info>Follow up {localTime(l.follow_up_at)}</Info>}
          </Card>
        )}
      />
    </Page>
  );
}
