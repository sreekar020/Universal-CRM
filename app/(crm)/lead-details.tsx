import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Action,
  back,
  Card,
  Communication,
  confirmAction,
  Field,
  Group,
  Info,
  List,
  localTime,
  money,
  Page,
  Pick,
  Save,
  Title,
  useAction,
} from '../../src/components/crm/kit';
import { checked, db, useHistory, useLead, useRows, useWorkspace } from '../../src/services/crm/data';
import { type Json } from '../../src/types/database.types';
export default function LeadDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ws, uid, owner, financial, business } = useWorkspace();
  const lead = useLead(id);
  const stages = useRows('stages'),
    fields = useRows('fields'),
    members = useRows('members');
  const estimate = useRows('values').find((v) => v.lead_id === id)?.estimated_value;
  const links = useRows('links').filter((l) => l.lead_id === id);
  const contacts = useRows('contacts');
  const history = useHistory(id);
  const { busy, run } = useAction();
  const [note, setNote] = useState(''),
    [contact, setContact] = useState('');
  const [kind, setKind] = useState<'note' | 'call' | 'email' | 'follow-up'>('note');
  if (!lead)
    return (
      <Page detail title="Lead">
        <Info>Lead unavailable.</Info>
      </Page>
    );
  const custom = lead.custom_fields as Record<string, Json>;
  const nameOf = (user: string | null) =>
    members.find((m) => m.user_id === user)?.profiles?.full_name ?? 'Unassigned';
  return (
    <Page
      detail
      title={lead.name}
      action={
        <Action
          label="Edit"
          onPress={() => router.push({ pathname: '/(crm)/add-lead', params: { id } })}
        />
      }
    >
      <Card>
        <Title>{lead.phone}</Title>
        <Info>
          {lead.email || lead.source} · {lead.priority} · {lead.status}
        </Info>
        <Communication phone={lead.phone} email={lead.email} />
        <Info>Assigned to {nameOf(lead.assigned_to)}</Info>
        {!!lead.follow_up_at && <Info>Follow up {localTime(lead.follow_up_at)}</Info>}
        {financial && estimate != null && <Title>{money(estimate, business.currency)}</Title>}
        {fields
          .filter((f) => custom[f.field_key] != null)
          .map((f) => (
            <Info key={f.id}>
              {f.label} · {String(custom[f.field_key])}
            </Info>
          ))}
        {!!lead.notes && <Info>{lead.notes}</Info>}
      </Card>
      <Pick
        label="Move to stage"
        value={lead.pipeline_stage_id}
        options={stages.filter((s) => s.is_active)}
        onChange={(stage) =>
          void run(() =>
            checked(
              db
                .from('leads')
                .update({
                  pipeline_stage_id: stage,
                  status: stages.find((s) => s.id === stage)?.is_won_stage ? 'won' : 'open',
                })
                .eq('workspace_id', ws)
                .eq('id', id)
                .select('id')
                .single(),
            ),
          )
        }
      />
      <Action
        label="+ Follow-up task"
        onPress={() => router.push({ pathname: '/(crm)/tasks', params: { lead: id } })}
      />
      <Title>Linked contacts</Title>
      {contacts
        .filter((c) => links.some((l) => l.contact_id === c.id))
        .map((c) => (
          <Action
            key={c.id}
            label={c.name}
            onPress={() => router.push({ pathname: '/(crm)/contact-details', params: { id: c.id } })}
          />
        ))}
      {financial && (
        <Pick
          label="Link another contact"
          value={contact}
          onChange={setContact}
          options={contacts
            .filter((c) => !links.some((l) => l.contact_id === c.id))
            .map((c) => ({ id: c.id, label: c.name }))}
        />
      )}
      <Group>
        {!!contact && (
          <Action
            label="Link contact"
            onPress={() =>
              void run(
                () =>
                  checked(
                    db
                      .from('lead_contacts')
                      .insert({ workspace_id: ws, lead_id: id, contact_id: contact }),
                  ),
                () => setContact(''),
              )
            }
          />
        )}
        <Action label="+ Contact" onPress={() => router.push('/(crm)/contacts')} />
      </Group>
      <Title>Activity history</Title>
      <Pick
        label="Log activity"
        options={['note', 'call', 'email', 'follow-up'] as const}
        value={kind}
        onChange={setKind}
      />
      <Field label="Details" value={note} onChangeText={setNote} maxLength={2000} />
      <Save
        label="Log activity"
        disabled={!note.trim()}
        loading={busy}
        onPress={() =>
          void run(
            () =>
              checked(
                db.from('lead_activities').insert({
                  workspace_id: ws,
                  lead_id: id,
                  actor_id: uid,
                  type: kind,
                  title: kind,
                  body: note.trim(),
                }),
              ),
            () => setNote(''),
          )
        }
      />
      <List
        items={history}
        render={(a) => (
          <Card>
            <Title>{a.title}</Title>
            {!!a.body && <Info>{a.body}</Info>}
            <Info>
              {nameOf(a.actor_id)} · {localTime(a.created_at)}
            </Info>
          </Card>
        )}
      />
      {owner && (
        <Action
          label="Delete lead"
          danger
          onPress={() =>
            confirmAction(
              'Delete this lead?',
              () =>
                void run(
                  () =>
                    checked(db.rpc('archive_crm_record', { p_workspace: ws, p_id: id, p_kind: 'lead' })),
                  () => back('/(crm)/leads'),
                ),
            )
          }
        />
      )}
    </Page>
  );
}
