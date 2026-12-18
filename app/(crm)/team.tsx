import React, { useState } from 'react';
import {
  Action,
  Card,
  Communication,
  confirmAction,
  Field,
  Group,
  Info,
  List,
  Page,
  Pick,
  Save,
  Title,
  useAction,
} from '../../src/components/crm/kit';
import { checked, db, useRows, useWorkspace } from '../../src/services/crm/data';
import { Constants, type Tables } from '../../src/types/database.types';
import { Alert, Share } from 'react-native';
import JoinTeam from '../../src/components/crm/JoinTeam';

export default function Team() {
  const { owner, ws, uid, business } = useWorkspace();
  const members = useRows('members'),
    invites = useRows('invitations');
  const [email, change] = useState(''),
    [role, setRole] = useState<'caller' | 'closer'>('caller'),
    [code, setCode] = useState('');
  const { run, busy } = useAction();
  const invite = () =>
    run(async () => {
      const token = await checked<string>(
        db.rpc('invite_teammate', {
          p_workspace: ws,
          p_email: email.trim().toLowerCase(),
          p_role: role,
        }),
      );
      if (token) setCode(token);
    });
  function update(id: string, patch: Partial<PickMember>) {
    confirmAction(
      'Change member access?',
      () =>
        void run(() =>
          checked(
            db
              .from('workspace_members')
              .update(patch)
              .eq('id', id)
              .eq('workspace_id', ws)
              .select('id')
              .single(),
          ),
        ),
    );
  }
  return (
    <Page detail title="Team">
      <JoinTeam />
      {owner && (
        <Card>
          <Title>Invite a teammate</Title>
          <Field
            label="Email"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={(v) => {
              change(v);
              setCode('');
            }}
          />
          <Pick
            label="Access"
            value={role}
            onChange={(v) => {
              setRole(v);
              setCode('');
            }}
            options={['caller', 'closer'] as const}
          />
          <Info>
            Callers work on their own assignments. Closers also manage customer records and documents.
          </Info>
          {!code ? (
            <Save label="Create invitation" disabled={!email.trim()} loading={busy} onPress={invite} />
          ) : (
            <>
              <Info>
                Share privately with {email}. Valid for 7 days. Creating another invitation replaces this
                code.
              </Info>
              <Info>{code}</Info>
              <Action
                primary
                label="Share invitation"
                onPress={() =>
                  void Share.share({
                    message:
                      'Join ' +
                      business.name +
                      ' in UnivCRM using ' +
                      email +
                      '. Choose Join with an invitation and paste this code: ' +
                      code,
                  }).catch(() =>
                    Alert.alert('Sharing is unavailable. Copy the invitation code instead.'),
                  )
                }
              />
              <Action
                label="Done"
                onPress={() => {
                  setCode('');
                  change('');
                }}
              />
            </>
          )}
          {invites.map((i) => (
            <Group key={i.id}>
              <Info>
                {i.invited_email} · {i.role} · {'expires ' + i.expires_at.slice(0, 10)}
              </Info>
              <Action
                label="Revoke"
                danger
                onPress={() =>
                  void run(
                    () =>
                      checked(
                        db
                          .from('team_invitations')
                          .update({ status: 'revoked' })
                          .eq('workspace_id', ws)
                          .eq('id', i.id)
                          .eq('status', 'pending')
                          .select('id')
                          .single(),
                      ),
                    () => setCode(''),
                  )
                }
              />
            </Group>
          ))}
        </Card>
      )}
      <Title>Members · {members.length}</Title>
      <List
        items={members}
        render={(m) => (
          <Card>
            <Title>
              {m.profiles?.full_name ?? 'Inactive member'}
              {m.user_id === uid ? ' · You' : ''}
            </Title>
            <Info>
              {m.status} · {m.role}
            </Info>
            {m.profiles?.phone && <Communication phone={m.profiles.phone} />}
            {owner && m.user_id !== uid && (
              <>
                <Pick
                  label="Role"
                  options={Constants.public.Enums.workspace_role}
                  value={m.role}
                  onChange={(role) => update(m.id, { role })}
                />
                <Action
                  label={m.status === 'active' ? 'Suspend access' : 'Activate'}
                  danger={m.status === 'active'}
                  onPress={() =>
                    update(m.id, { status: m.status === 'active' ? 'suspended' : 'active' })
                  }
                />
              </>
            )}
          </Card>
        )}
      />
    </Page>
  );
}
type PickMember = {
  role: Tables<'workspace_members'>['role'];
  status: Tables<'workspace_members'>['status'];
};
