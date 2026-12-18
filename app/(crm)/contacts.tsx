import React, { useState } from 'react';
import { router } from 'expo-router';
import { Action, Card, Field, Info, List, Page, Title } from '../../src/components/crm/kit';
import { useRows } from '../../src/services/crm/data';
export default function Contacts() {
  const contacts = useRows('contacts');
  const [q, search] = useState('');
  const matches = contacts.filter((c) =>
    [c.name, c.phone, c.email, c.company].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <Page
      title="Contacts"
      detail
      action={
        <Action
          label="+ Contact"
          primary
          onPress={() => router.push({ pathname: '/(crm)/contact-details', params: { id: 'new' } })}
        />
      }
    >
      <Field
        label="Search contacts"
        value={q}
        onChangeText={search}
        placeholder="Name, phone, email or company"
      />
      <List
        items={matches}
        empty="No matching contacts."
        render={(c) => (
          <Card
            onPress={() => router.push({ pathname: '/(crm)/contact-details', params: { id: c.id } })}
          >
            <Title>{c.name}</Title>
            <Info>
              {c.phone} {c.company}
            </Info>
          </Card>
        )}
      />
    </Page>
  );
}
