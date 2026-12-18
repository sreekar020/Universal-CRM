import React, { useState } from 'react';
import { router } from 'expo-router';
import {
  Action,
  Card,
  Field,
  Group,
  Info,
  List,
  Page,
  Pick,
  Title,
  useAction,
} from '../../src/components/crm/kit';
import { checked, db, useRows, useWorkspace } from '../../src/services/crm/data';
import { Constants, type Tables } from '../../src/types/database.types';
export default function Pipeline() {
  const stages = useRows('stages').filter((s) => s.is_active),
    leads = useRows('leads'),
    fields = useRows('fields');
  const { ws, owner } = useWorkspace();
  const { run, busy } = useAction();
  const [selected, choose] = useState(''),
    [manage, show] = useState(false);
  const [label, rename] = useState(''),
    [field, setField] = useState(''),
    [type, setType] = useState<Tables<'custom_field_definitions'>['field_type']>('text');
  const [options, setOptions] = useState('');
  const active = stages.find((s) => s.id === selected) ?? stages[0];
  const next = stages[stages.findIndex((s) => s.id === active?.id) + 1];
  const filtered = leads.filter((l) => l.pipeline_stage_id === active?.id);
  const key = (name: string) =>
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 50);
  return (
    <Page
      title="Pipeline"
      action={owner && <Action label={manage ? 'Done' : 'Configure'} onPress={() => show(!manage)} />}
    >
      <Pick
        label="Stages"
        value={active?.id ?? ''}
        options={stages.map((s) => ({
          id: s.id,
          label: s.label + ' · ' + leads.filter((l) => l.pipeline_stage_id === s.id).length,
        }))}
        onChange={choose}
      />
      {owner && manage && (
        <Card>
          <Field label="Stage name" value={label} onChangeText={rename} maxLength={80} />
          <Group>
            <Action
              label="+ Stage"
              disabled={busy || !label.trim()}
              onPress={() =>
                void run(async () => {
                  const row = await checked<{ id: string }>(
                    db
                      .from('pipeline_stages')
                      .insert({
                        workspace_id: ws,
                        label: label.trim(),
                        stage_key: 's-' + key(label),
                        position: (stages.at(-1)?.position ?? 0) + 1,
                      })
                      .select('id')
                      .single(),
                  );
                  if (!row) throw new Error();
                  choose(row.id);
                  rename('');
                })
              }
            />
            {active && (
              <Action
                label="Rename selected"
                disabled={!label.trim()}
                onPress={() =>
                  void run(
                    () =>
                      checked(
                        db
                          .from('pipeline_stages')
                          .update({ label: label.trim() })
                          .eq('workspace_id', ws)
                          .eq('id', active.id)
                          .select('id')
                          .single(),
                      ),
                    () => rename(''),
                  )
                }
              />
            )}
            {active && (
              <Action
                label={active.is_won_stage ? 'Remove win flag' : 'Mark as won stage'}
                onPress={() =>
                  void run(() =>
                    checked(
                      db
                        .from('pipeline_stages')
                        .update({ is_won_stage: !active.is_won_stage })
                        .eq('workspace_id', ws)
                        .eq('id', active.id)
                        .select('id')
                        .single(),
                    ),
                  )
                }
              />
            )}
          </Group>
          <Title>Lead fields</Title>
          {fields.map((f) => (
            <Info key={f.id}>
              {f.label} · {f.field_type}
            </Info>
          ))}
          <Field label="New field" value={field} onChangeText={setField} maxLength={80} />
          <Pick
            label="Type"
            options={Constants.public.Enums.custom_field_type}
            value={type}
            onChange={setType}
          />
          {type === 'select' && (
            <Field label="Choices, separated by commas" value={options} onChangeText={setOptions} />
          )}
          <Action
            label="Add field"
            disabled={!field.trim() || busy}
            onPress={() =>
              void run(
                () =>
                  checked(
                    db.from('custom_field_definitions').insert({
                      workspace_id: ws,
                      label: field.trim(),
                      field_key: 'f_' + key(field).replace(/-/g, '_'),
                      field_type: type,
                      position: (fields.at(-1)?.position ?? 0) + 1,
                      options:
                        type === 'select'
                          ? options
                              .split(',')
                              .map((o) => o.trim())
                              .filter(Boolean)
                          : [],
                    }),
                  ),
                () => {
                  setField('');
                  setOptions('');
                },
              )
            }
          />
        </Card>
      )}
      <Title>
        {active?.label} · {filtered.length}
      </Title>
      <List
        items={filtered}
        empty="No leads in this stage."
        render={(l) => (
          <Card>
            <Title>{l.name}</Title>
            <Info>
              {l.phone} · {l.priority} · {l.status}
            </Info>
            <Group>
              <Action
                label="Details"
                onPress={() => router.push({ pathname: '/(crm)/lead-details', params: { id: l.id } })}
              />
              {next && (
                <Action
                  primary
                  label={'Move to ' + next.label}
                  disabled={busy}
                  onPress={() =>
                    void run(() =>
                      checked(
                        db
                          .from('leads')
                          .update({
                            pipeline_stage_id: next.id,
                            status: next.is_won_stage ? 'won' : 'open',
                          })
                          .eq('workspace_id', ws)
                          .eq('id', l.id)
                          .eq('pipeline_stage_id', active.id)
                          .select('id')
                          .single(),
                      ),
                    )
                  }
                />
              )}
            </Group>
          </Card>
        )}
      />
      <Action primary label="+ Add lead" onPress={() => router.push('/(crm)/add-lead')} />
    </Page>
  );
}
