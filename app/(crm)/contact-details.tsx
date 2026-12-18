import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Action,
  back,
  Card,
  Communication,
  confirmAction,
  Field,
  Info,
  List,
  Page,
  Save,
  Title,
  useAction,
} from '../../src/components/crm/kit';
import { checked, db, InputError, type Rows, useRows, useWorkspace } from '../../src/services/crm/data';
export default function ContactPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const contact = useRows('contacts').find((c) => c.id === id);
  if (!contact && id !== 'new')
    return (
      <Page detail title="Contact">
        <Info>Contact unavailable.</Info>
      </Page>
    );
  return <Contact key={id} contact={contact} />;
}

function Contact({ contact: c }: { contact?: Rows<'contacts'>[number] }) {
  const { ws, uid, owner, financial } = useWorkspace();
  const [editing, edit] = useState(!c);
  const [form, set] = useState({
    name: c?.name ?? '',
    phone: c?.phone ?? '',
    email: c?.email ?? '',
    company: c?.company ?? '',
    role_label: c?.role_label ?? '',
    location: c?.location ?? '',
    notes: c?.notes ?? '',
  });
  const { busy, run } = useAction();
  const links = useRows('links').filter((l) => l.contact_id === c?.id);
  const linked = useRows('leads').filter((l) => links.some((x) => x.lead_id === l.id));
  const labels = {
    name: 'Name',
    phone: 'Phone',
    email: 'Email',
    company: 'Company',
    role_label: 'Job title',
    location: 'Location',
    notes: 'Notes',
  };
  const save = () =>
    run(
      async () => {
        if (form.name.trim().length < 2 || form.phone.trim().length < 6)
          throw new InputError('Enter a name and phone number.');
        const payload = {
          ...form,
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || null,
        };
        // SELECT visibility checks the saved contact through a stable RLS helper.
        // Postgres cannot see it in the INSERT statement's own snapshot.
        if (c)
          await checked(
            db
              .from('contacts')
              .update(payload)
              .eq('workspace_id', ws)
              .eq('id', c.id)
              .select('id')
              .single(),
          );
        else
          await checked(db.from('contacts').insert({ ...payload, workspace_id: ws, created_by: uid }));
      },
      () => (c ? edit(false) : back('/(crm)/contacts')),
    );
  if (editing || !c)
    return (
      <Page detail title={c ? 'Edit contact' : 'Add contact'}>
        {(Object.keys(form) as (keyof typeof form)[]).map((k) => (
          <Field
            key={k}
            label={labels[k]}
            value={form[k]}
            onChangeText={(v) => set({ ...form, [k]: v })}
            keyboardType={k === 'email' ? 'email-address' : k === 'phone' ? 'phone-pad' : 'default'}
            autoCapitalize={k === 'email' ? 'none' : 'sentences'}
          />
        ))}
        <Save label="Save contact" loading={busy} onPress={save} />
      </Page>
    );
  return (
    <Page detail title={c.name} action={financial && <Action label="Edit" onPress={() => edit(true)} />}>
      <Card>
        <Title>{c.phone}</Title>
        <Info>{[c.email, c.company, c.role_label, c.location].filter(Boolean).join(' · ')}</Info>
        <Communication phone={c.phone} email={c.email} />
        {!!c.notes && <Info>{c.notes}</Info>}
      </Card>
      <Title>Linked leads</Title>
      <List
        items={linked}
        render={(l) => (
          <Card>
            <Action
              label={l.name}
              onPress={() => router.push({ pathname: '/(crm)/lead-details', params: { id: l.id } })}
            />
            {financial && (
              <Action
                label="Unlink"
                onPress={() =>
                  void run(() =>
                    checked(
                      db
                        .from('lead_contacts')
                        .delete()
                        .eq('workspace_id', ws)
                        .eq('contact_id', c.id)
                        .eq('lead_id', l.id),
                    ),
                  )
                }
              />
            )}
          </Card>
        )}
      />
      {owner && (
        <Action
          danger
          label="Delete contact"
          onPress={() =>
            confirmAction(
              'Delete this contact?',
              () =>
                void run(
                  () =>
                    checked(
                      db.rpc('archive_crm_record', { p_workspace: ws, p_id: c.id, p_kind: 'contact' }),
                    ),
                  () => back('/(crm)/contacts'),
                ),
            )
          }
        />
      )}
    </Page>
  );
}
