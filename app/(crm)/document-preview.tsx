import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import {
  Action,
  Card,
  confirmAction,
  Group,
  Info,
  money,
  Page,
  Save,
  Title,
  useAction,
} from '../../src/components/crm/kit';
import { checked, db, useLines, useRows, useWorkspace } from '../../src/services/crm/data';
import { type Tables } from '../../src/types/database.types';
import { Alert } from 'react-native';
import { documentHtml, exportPdf, snapshot } from '../../src/services/crm/documents';
export default function Preview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ws } = useWorkspace();
  const doc = useRows('documents').find((d) => d.id === id);
  const items = useLines(id);
  const { run, busy } = useAction();
  const [printing, print] = useState(false);
  if (!doc)
    return (
      <Page detail title="Document">
        <Info>Document unavailable.</Info>
      </Page>
    );
  const amount = (v: number) => money(v, doc.currency);
  const next: Tables<'documents'>['status'][] =
    doc.status === 'draft'
      ? ['sent']
      : doc.status === 'sent'
        ? [doc.type === 'quote' ? 'accepted' : 'paid', 'void']
        : doc.status === 'accepted'
          ? ['void']
          : [];
  return (
    <Page detail title={doc.document_number ?? doc.type}>
      <Card>
        <Title>
          {doc.type} · {doc.status}
        </Title>
        <Info>{snapshot(doc.business_snapshot)}</Info>
        <Title>Bill to</Title>
        <Info>{snapshot(doc.customer_snapshot)}</Info>
        <Info>
          Issued {doc.issue_date} · Due {doc.due_date ?? '—'}
        </Info>
      </Card>
      {items.map((i) => (
        <Card key={i.id}>
          <Title>{i.description}</Title>
          <Info>
            {i.quantity} × {amount(i.unit_price)} · {amount(i.quantity * i.unit_price)}
          </Info>
        </Card>
      ))}
      <Card>
        <Info>Subtotal · {amount(doc.subtotal)}</Info>
        <Info>Discount · {amount(doc.discount)}</Info>
        <Info>
          Tax ({doc.tax_percent}%) · {amount(doc.tax_amount)}
        </Info>
        <Title>Total · {amount(doc.total)}</Title>
        {!!doc.notes && <Info>{doc.notes}</Info>}
      </Card>
      <Save
        label="Export PDF"
        loading={printing}
        disabled={!items.length}
        onPress={async () => {
          print(true);
          try {
            await exportPdf(documentHtml(doc, items));
          } catch {
            Alert.alert('PDF export unavailable', 'Use a build with Expo Print and Sharing installed.');
          } finally {
            print(false);
          }
        }}
      />
      <Group>
        {next.map((status) => (
          <Action
            key={status}
            disabled={busy}
            label={'Mark ' + status}
            danger={status === 'void'}
            onPress={() =>
              confirmAction(
                'Mark document ' + status + '?',
                () =>
                  void run(() =>
                    checked(
                      db
                        .from('documents')
                        .update({ status })
                        .eq('workspace_id', ws)
                        .eq('id', id)
                        .eq('status', doc.status)
                        .select('id')
                        .single(),
                    ),
                  ),
              )
            }
          />
        ))}
      </Group>
    </Page>
  );
}
