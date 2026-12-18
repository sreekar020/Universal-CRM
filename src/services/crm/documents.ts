import { Platform } from 'react-native';
import type { Rows } from './data';
import type { Json } from '../../types/database.types';

export function snapshot(value: Json) {
  const fields = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return [fields.name, fields.company, fields.address, fields.phone, fields.email]
    .filter(Boolean)
    .join(' · ');
}
export function documentHtml(
  doc: Rows<'documents'>[number],
  items: { description: string; quantity: number; unit_price: number }[],
) {
  const escape = (v: unknown) =>
    String(v ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const amount = (n: number) => escape(doc.currency) + ' ' + n.toFixed(2);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font:14px Arial;color:#244238;padding:30px;line-height:1.6}h1{text-transform:capitalize}
    table{width:100%;border-collapse:collapse;margin:26px 0}td,th{padding:10px;text-align:right;border-bottom:1px solid #ccc}
    td:first-child,th:first-child{text-align:left}th{background:#e8ede4}tr{break-inside:avoid}section{text-align:right}
    </style></head><body><h1>${escape(doc.type)} ${escape(doc.document_number)}</h1>
    <p>${escape(snapshot(doc.business_snapshot))}</p><b>Bill to</b><p>${escape(snapshot(doc.customer_snapshot))}</p>
    <p>Issued ${escape(doc.issue_date)} · Due ${escape(doc.due_date ?? '—')} · ${escape(doc.status)}</p>
    <table><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody>
    ${items.map((i) => '<tr><td>' + escape(i.description) + '</td><td>' + escape(i.quantity) + '</td><td>' + amount(i.unit_price) + '</td><td>' + amount(i.quantity * i.unit_price) + '</td></tr>').join('')}
    </tbody></table><section>Subtotal ${amount(doc.subtotal)}<br>Discount ${amount(doc.discount)}<br>
    Tax (${doc.tax_percent}%) ${amount(doc.tax_amount)}<h2>Total ${amount(doc.total)}</h2></section>
    <p>${escape(doc.notes)}</p></body></html>`;
}

export async function exportPdf(html: string) {
  const print = await import('expo-print');
  if (Platform.OS === 'web') return print.printAsync({ html });
  const sharing = await import('expo-sharing');
  if (!(await sharing.isAvailableAsync())) return print.printAsync({ html });
  const { uri } = await print.printToFileAsync({ html });
  await sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}
