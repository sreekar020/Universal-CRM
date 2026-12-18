import React, { useState } from 'react';
import { router } from 'expo-router';
import {
  Action,
  Card,
  Field,
  Info,
  List,
  money,
  Page,
  Pick,
  Save,
  Title,
  useAction,
} from '../../src/components/crm/kit';
import { checked, db, InputError, useRows, useWorkspace } from '../../src/services/crm/data';
import { snapshot } from '../../src/services/crm/documents';
export default function Documents() {
  const { financial } = useWorkspace();
  const [filter, choose] = useState('all'),
    [creating, create] = useState(false);
  const docs = useRows('documents');
  if (!financial)
    return (
      <Page detail title="Documents">
        <Info>Only Owners and Closers can access documents.</Info>
      </Page>
    );
  if (creating) return <Composer close={() => create(false)} />;
  return (
    <Page
      detail
      title="Quotes & invoices"
      action={<Action primary label="+ New" onPress={() => create(true)} />}
    >
      <Pick
        label="Document type"
        value={filter}
        onChange={choose}
        options={['all', 'quote', 'invoice']}
      />
      <List
        items={docs.filter((d) => filter === 'all' || filter === d.type)}
        render={(d) => (
          <Card
            onPress={() => router.push({ pathname: '/(crm)/document-preview', params: { id: d.id } })}
          >
            <Title>
              {d.document_number} · {money(d.total, d.currency)}
            </Title>
            <Info>{snapshot(d.customer_snapshot)}</Info>
            <Info>
              {d.issue_date} · {d.status}
            </Info>
          </Card>
        )}
      />
    </Page>
  );
}
const blank = () => ({ description: '', quantity: '1', price: '' });
function Composer({ close }: { close: () => void }) {
  const { ws, business } = useWorkspace();
  const contacts = useRows('contacts');
  const { run, busy } = useAction();
  const [type, change] = useState<'quote' | 'invoice'>('quote'),
    [customer, select] = useState('');
  const [items, setItems] = useState([blank()]);
  const [tax, setTax] = useState('0'),
    [discount, setDiscount] = useState('0'),
    [notes, setNotes] = useState(''),
    [due, setDue] = useState('');
  const lines = items.map((i) => ({
    description: i.description.trim(),
    quantity: Number(i.quantity),
    price: Number(i.price),
  }));
  const subtotal = lines.reduce(
    (sum, i) => sum + Math.round((i.price * 100 * Math.round(i.quantity * 1000)) / 1000),
    0,
  );
  const base = subtotal - Math.round(Number(discount) * 100);
  const total = (base + Math.round((base * Number(tax)) / 100)) / 100;
  const save = () =>
    run(async () => {
      if (
        items.some(
          (i) =>
            !i.description.trim() ||
            !/^\d+(\.\d{1,3})?$/.test(i.quantity) ||
            Number(i.quantity) <= 0 ||
            !/^\d+(\.\d{1,2})?$/.test(i.price),
        ) ||
        ![tax, discount].every((v) => /^\d+(\.\d{1,2})?$/.test(v)) ||
        Number(tax) > 100 ||
        base < 0
      )
        throw new InputError('Check each line, discount and tax percentage.');
      const id = await checked<string>(
        db.rpc('create_crm_document', {
          p_workspace: ws,
          p_contact: customer,
          p_type: type,
          p_items: lines,
          p_discount: Number(discount),
          p_tax: Number(tax),
          p_due: due.trim() || undefined,
          p_notes: notes,
        }),
      );
      if (id) {
        close();
        router.push({ pathname: '/(crm)/document-preview', params: { id } });
      }
    });
  return (
    <Page detail title="New document" action={<Action label="Cancel" onPress={close} />}>
      <Pick label="Type" value={type} options={['quote', 'invoice'] as const} onChange={change} />
      <Pick
        label="Customer"
        value={customer}
        options={contacts.map((c) => ({ id: c.id, label: c.name }))}
        onChange={select}
      />
      <Action
        label="+ New contact"
        onPress={() => router.push({ pathname: '/(crm)/contact-details', params: { id: 'new' } })}
      />
      {items.map((item, index) => (
        <Card key={index}>
          <Title>Item {index + 1}</Title>
          {(['description', 'quantity', 'price'] as const).map((k) => (
            <Field
              key={k}
              label={k === 'description' ? 'Description' : k === 'price' ? 'Unit price' : 'Quantity'}
              keyboardType={k === 'description' ? 'default' : 'decimal-pad'}
              value={item[k]}
              onChangeText={(v) =>
                setItems(items.map((line, n) => (n === index ? { ...line, [k]: v } : line)))
              }
            />
          ))}
          {items.length > 1 && (
            <Action
              label="Remove"
              danger
              onPress={() => setItems(items.filter((_, n) => n !== index))}
            />
          )}
        </Card>
      ))}
      <Action
        label="+ Line item"
        disabled={items.length >= 100}
        onPress={() => setItems([...items, blank()])}
      />
      <Field
        label={'Discount · ' + business.currency}
        keyboardType="decimal-pad"
        value={discount}
        onChangeText={setDiscount}
      />
      <Field label="Tax %" keyboardType="decimal-pad" value={tax} onChangeText={setTax} />
      <Field label="Due date" placeholder="YYYY-MM-DD" value={due} onChangeText={setDue} />
      <Field label="Notes" value={notes} onChangeText={setNotes} maxLength={2000} />
      <Title>Total · {Number.isFinite(total) ? money(total, business.currency) : 'Check amounts'}</Title>
      <Save label="Create draft" loading={busy} disabled={!customer} onPress={save} />
    </Page>
  );
}
