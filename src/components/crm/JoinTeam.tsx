import React, { useState } from 'react';
import { View } from 'react-native';
import { restore } from '../../services/auth/bootstrap';
import { db, safeMessage } from '../../services/crm/data';
import { Action, Field, Info, Save } from './kit';

export default function JoinTeam() {
  const [open, show] = useState(false);
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) return <Action label="Join with an invitation" onPress={() => show(true)} />;
  return (
    <View style={{ gap: 10 }}>
      <Field
        label="Invitation code"
        value={token}
        onChangeText={setToken}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
      />
      {!!error && <Info warn>{error}</Info>}
      <Save
        label="Join workspace"
        loading={busy}
        disabled={!token.trim()}
        onPress={async () => {
          setBusy(true);
          try {
            const { data, error } = await db.rpc('join_workspace', { p_token: token.trim() });
            if (data && !error) await restore(data);
            else
              setError(
                error?.code === '22023'
                  ? 'Check the code, invited email and invitation expiry.'
                  : safeMessage(error),
              );
          } finally {
            setBusy(false);
          }
        }}
      />
      <Action
        label="Cancel"
        disabled={busy}
        onPress={() => {
          setToken('');
          setError('');
          show(false);
        }}
      />
    </View>
  );
}
