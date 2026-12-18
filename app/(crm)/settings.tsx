import React, { useState } from 'react';
import { router } from 'expo-router';
import {
  Action,
  Card,
  Field,
  Group,
  Info,
  Page,
  Pick,
  Save,
  Title,
  useAction,
} from '../../src/components/crm/kit';
import { checked, db, useWorkspace } from '../../src/services/crm/data';
import { Switch } from 'react-native';
import { restore, logout } from '../../src/services/auth/bootstrap';
import { BUSINESS_NICHES } from '../../src/types/niche';
export default function Settings() {
  const { ws, uid, account, user, business, role, owner, financial } = useWorkspace();
  const { run, busy } = useAction();
  const [edit, setEdit] = useState(''),
    [name, setName] = useState(account.profile.full_name),
    [phone, setPhone] = useState(account.profile.phone ?? '');
  const [company, change] = useState({
    name: business.name,
    email: business.email,
    phone: business.phone,
    address: business.address ?? '',
  });
  const [reminders, setReminders] = useState(account.preferences.follow_up_reminders_enabled);
  const save = () =>
    run(async () => {
      if (edit === 'profile') {
        await checked(
          db
            .from('profiles')
            .update({ full_name: name.trim(), phone: phone.trim() || null })
            .eq('id', uid)
            .select('id')
            .single(),
        );
      } else if (edit === 'business' && owner) {
        await checked(db.from('workspaces').update(company).eq('id', ws).select('id').single());
      } else {
        await checked(
          db
            .from('user_preferences')
            .update({ follow_up_reminders_enabled: reminders })
            .eq('user_id', uid)
            .select('user_id')
            .single(),
        );
      }
      await restore();
    });
  return (
    <Page title="More">
      <Card>
        <Title>
          {user.fullName} · {role}
        </Title>
        <Info>{user.email}</Info>
        <Group>
          <Action label="Edit profile" onPress={() => setEdit('profile')} />
          <Action label="Preferences" onPress={() => setEdit('preferences')} />
        </Group>
        {edit === 'profile' && (
          <>
            <Field label="Full name" value={name} onChangeText={setName} maxLength={80} />
            <Field label="Phone" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          </>
        )}
        {edit === 'preferences' && (
          <Group>
            <Info>In-app follow-up reminders</Info>
            <Switch value={reminders} onValueChange={setReminders} />
          </Group>
        )}
        {(edit === 'profile' || edit === 'preferences') && (
          <Save label="Save changes" loading={busy} onPress={save} />
        )}
      </Card>
      <Card>
        <Title>{business.name}</Title>
        <Info>
          {BUSINESS_NICHES[account.niche!].title} · {business.currency}
        </Info>
        {account.memberships.length > 1 && (
          <Pick
            label="Switch workspace"
            value={ws}
            options={account.memberships
              .filter((m) => m.workspaces)
              .map((m) => ({ id: m.workspace_id, label: m.workspaces!.name }))}
            onChange={(id) => {
              if (id !== ws) void restore(id);
            }}
          />
        )}
        {owner && <Action label="Business settings" onPress={() => setEdit('business')} />}
        {edit === 'business' && owner && (
          <>
            {(Object.keys(company) as (keyof typeof company)[]).map((k) => (
              <Field
                label={'Business ' + k}
                key={k}
                value={company[k]}
                onChangeText={(v) => change({ ...company, [k]: v })}
              />
            ))}
            <Save label="Save business" loading={busy} onPress={save} />
          </>
        )}
      </Card>
      <Title>Workspace tools</Title>
      <Card onPress={() => router.push('/(crm)/contacts')}>
        <Title>Contacts</Title>
        <Info>Customers, notes and linked leads</Info>
      </Card>
      {financial && (
        <Card onPress={() => router.push('/(crm)/quotes')}>
          <Title>Quotes & invoices</Title>
          <Info>Create documents and export PDFs</Info>
        </Card>
      )}
      <Card onPress={() => router.push('/(crm)/team')}>
        <Title>Team & invitations</Title>
        <Info>Members, roles and workspace access</Info>
      </Card>
      <Card onPress={() => router.push('/(crm)/notifications')}>
        <Title>Notifications</Title>
        <Info>Assignments and reminders</Info>
      </Card>
      <Action label="Log out" danger onPress={() => void logout()} />
    </Page>
  );
}
