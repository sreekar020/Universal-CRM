import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import {
  back,
  Field,
  Info,
  localTime,
  Page,
  Pick,
  Save,
  TimeField,
  timestamp,
  useAction,
} from '../../src/components/crm/kit';
import {
  checked,
  db,
  InputError,
  type Rows,
  useLead,
  useRows,
  useWorkspace,
} from '../../src/services/crm/data';
import { Constants, type Json } from '../../src/types/database.types';
type Lead = NonNullable<ReturnType<typeof useLead>>;
const enums = Constants.public.Enums;

export default function LeadEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useLead(id);
  const stages = useRows('stages').filter((s) => s.is_active || s.id === existing?.pipeline_stage_id);
  const values = useRows('values');
  if ((id && !existing) || !stages.length)
    return (
      <Page detail title="Lead">
        <Info>Waiting for lead and pipeline access…</Info>
      </Page>
    );
  return (
    <Editor
      key={existing?.id ?? 'new'}
      lead={existing}
      stages={stages}
      estimate={values.find((v) => v.lead_id === id)?.estimated_value}
    />
  );
}

function Editor({
  lead,
  stages,
  estimate,
}: {
  lead?: Lead;
  stages: Rows<'stages'>;
  estimate?: number | null;
}) {
  const { financial, uid, ws, business } = useWorkspace();
  const { busy, run } = useAction();
  const fields = useRows('fields'),
    members = useRows('members');
  const [name, setName] = useState(lead?.name ?? ''),
    [phone, setPhone] = useState(lead?.phone ?? ''),
    [email, setEmail] = useState(lead?.email ?? '');
  const [source, setSource] = useState<Lead['source']>(lead?.source ?? 'other'),
    [priority, setPriority] = useState<Lead['priority']>(lead?.priority ?? 'medium');
  const [status, setStatus] = useState<Lead['status']>(lead?.status ?? 'open');
  const [stage, setStage] = useState(lead?.pipeline_stage_id ?? stages[0].id);
  const [assigned, setAssigned] = useState(lead ? (lead.assigned_to ?? '') : uid);
  const [notes, setNotes] = useState(lead?.notes ?? ''),
    [follow, setFollow] = useState(localTime(lead?.follow_up_at));
  const [value, setValue] = useState<string | null>(null);
  const [custom, change] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(lead?.custom_fields ?? {}).map(([k, v]) => [k, String(v ?? '')])),
  );
  const [savedId, remember] = useState(lead?.id);
  const save = () =>
    run(
      async () => {
        if (
          name.trim().length < 2 ||
          phone.trim().length < 6 ||
          (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()))
        )
          throw new InputError('Check the lead name, phone and email.');
        if (value !== null && (!Number.isFinite(Number(value)) || Number(value) < 0))
          throw new InputError('Enter a positive amount.');
        const values: Record<string, Json> = {
          ...((lead?.custom_fields as Record<string, Json>) ?? {}),
        };
        for (const field of fields) {
          const v = custom[field.field_key]?.trim();
          if (!v) {
            delete values[field.field_key];
            if (field.is_required) throw new InputError('Complete ' + field.label);
            continue;
          }
          if (['number', 'currency'].includes(field.field_type)) {
            if (!Number.isFinite(Number(v))) throw new InputError('Check ' + field.label);
            values[field.field_key] = Number(v);
          } else values[field.field_key] = field.field_type === 'boolean' ? v === 'true' : v;
        }
        const payload = {
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          source,
          priority,
          status,
          pipeline_stage_id: stage,
          assigned_to: assigned || null,
          notes: notes.trim() || null,
          follow_up_at: follow.trim() ? timestamp(follow) : null,
          custom_fields: values,
        };
        const row = await checked<{ id: string }>(
          (savedId
            ? db.from('leads').update(payload).eq('workspace_id', ws).eq('id', savedId)
            : db.from('leads').insert({ ...payload, workspace_id: ws, created_by: uid })
          )
            .select('id')
            .single(),
        );
        if (!row) throw new Error();
        remember(row.id);
        if (financial && value !== null) {
          const result = await db.rpc('set_lead_estimated_value', {
            p_lead_id: row.id,
            p_estimated_value: Number(value),
          });
          if (result.error)
            throw new InputError('Lead saved. The estimate could not be saved. Retry here.');
        }
      },
      () => back('/(crm)/leads'),
    );
  return (
    <Page title={lead ? 'Edit lead' : 'Add lead'} detail>
      <Field label="Full name" value={name} onChangeText={setName} maxLength={80} />
      <Field
        label="Phone"
        value={phone}
        keyboardType="phone-pad"
        onChangeText={setPhone}
        maxLength={20}
      />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <Pick label="Source" options={enums.lead_source} value={source} onChange={setSource} />
      <Pick
        label="Pipeline stage"
        options={stages}
        value={stage}
        onChange={(id) => {
          setStage(id);
          setStatus(stages.find((s) => s.id === id)?.is_won_stage ? 'won' : 'open');
        }}
      />
      <Pick label="Status" options={enums.lead_status} value={status} onChange={setStatus} />
      <Pick label="Priority" options={enums.lead_priority} value={priority} onChange={setPriority} />
      {(financial || !lead) && (
        <Pick
          label="Assigned to"
          value={assigned}
          onChange={setAssigned}
          options={[
            { id: '', label: 'Unassigned' },
            ...members
              .filter((m) => m.status === 'active' && (financial || m.user_id === uid))
              .map((m) => ({ id: m.user_id, label: m.profiles?.full_name ?? 'Member' })),
          ]}
        />
      )}
      {financial && (
        <Field
          label={'Estimated value · ' + business.currency}
          keyboardType="decimal-pad"
          value={value ?? String(estimate ?? '')}
          onChangeText={setValue}
        />
      )}
      {fields.map((f) => {
        const update = (v: string) => change((c) => ({ ...c, [f.field_key]: v }));
        const label = f.label + (f.is_required ? ' *' : '') + (f.is_sensitive ? ' · sensitive' : '');
        const v = custom[f.field_key] ?? '';
        if (f.field_type === 'select' || f.field_type === 'boolean') {
          const opts =
            f.field_type === 'boolean'
              ? ['true', 'false']
              : Array.isArray(f.options)
                ? f.options.map(String)
                : [];
          return (
            <Pick
              key={f.id}
              label={label}
              value={v}
              options={[{ id: '', label: 'None' }, ...opts]}
              onChange={update}
            />
          );
        }
        return (
          <Field
            key={f.id}
            label={label}
            value={v}
            onChangeText={update}
            keyboardType={['number', 'currency'].includes(f.field_type) ? 'decimal-pad' : 'default'}
            placeholder={f.field_type === 'date' ? 'YYYY-MM-DD' : ''}
          />
        );
      })}
      <TimeField label="Next follow-up" value={follow} onChange={setFollow} />
      <Field label="Notes" value={notes} onChangeText={setNotes} maxLength={2000} />
      <Save label="Save lead" onPress={save} loading={busy} />
    </Page>
  );
}
