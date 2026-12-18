// ─────────────────────────────────────────────────────────────
//  Universal CRM — Shared Mock Data Source
//  Uses canonical domain types from src/types/models.ts
// ─────────────────────────────────────────────────────────────

import type {
  Lead,
  LeadSource,
  Contact,
  Task,
  AppNotification,
  Document,
} from '../types/models';

import {
  BUSINESS_NICHES,
  type BusinessNicheId,
} from '../types/niche';

export const DEFAULT_WORKSPACE_ID = 'ws_001';

export function getStageLabel(nicheId: BusinessNicheId, stageId: string): string {
  const stage = BUSINESS_NICHES[nicheId].stages.find((s) => s.id === stageId);
  if (stage) return stage.label;
  return stageId
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

const AVATAR_PALETTE = ['#B8C5B2', '#C66A4A', '#87947A', '#D8AF62'] as const;

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function getAvatarBg(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash += id.charCodeAt(i);
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function formatLeadSource(source: LeadSource): string {
  switch (source) {
    case 'social-media':
      return 'WhatsApp';
    case 'website':
      return 'Website';
    case 'referral':
      return 'Referral';
    case 'walk-in':
      return 'Walk-in';
    case 'phone-call':
      return 'Phone';
    case 'email':
      return 'Email';
    case 'other':
      return 'Manual';
  }
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function getDocumentTotal(doc: Document): number {
  const subtotal = doc.lineItems.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );
  return subtotal + Math.round((subtotal * doc.taxPercent) / 100);
}

// ── Seeded Leads ──────────────────────────────────────────────

export const INITIAL_LEADS: Lead[] = [
  {
    id: '1',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Aarav Mehta',
    phone: '+91 98200 12345',
    email: 'aarav.m@gmail.com',
    source: 'social-media',
    stageId: 'site-visit-done',
    assigneeId: 'Priya',
    customFields: {
      amount: '₹85L',
      detail: '2BHK, Gachibowli',
      preferredArea: 'Gachibowli',
      propertyType: '2BHK Apartment',
      siteVisit: '13 Oct · 11 AM',
      budgetRange: '₹80–90L',
      tags: 'Hot,Site visit',
      createdLabel: '12 Oct 2026',
    },
    notes: 'Prefers high floor, ready to close by month end.',
    createdAt: '2026-10-12T09:00:00Z',
    updatedAt: '2026-10-13T11:30:00Z',
    followUpAt: 'Today, 4:30 PM',
  },
  {
    id: '2',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Diya Sharma',
    phone: '+91 99870 44556',
    email: 'diya.s@gmail.com',
    source: 'social-media',
    stageId: 'offer',
    assigneeId: 'You',
    customFields: {
      amount: '₹92L',
      detail: '3BHK, Madhapur',
      preferredArea: 'Madhapur',
      propertyType: '3BHK Apartment',
      siteVisit: '11 Oct · 5 PM',
      budgetRange: '₹90–95L',
      tags: 'Hot',
      createdLabel: '10 Oct 2026',
    },
    notes: 'Loan pre-approved for ₹95L. Husband joins site visits on weekends.',
    createdAt: '2026-10-10T10:15:00Z',
    updatedAt: '2026-10-13T09:00:00Z',
    followUpAt: 'Today, 6 PM',
  },
  {
    id: '3',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Kabir Malhotra',
    phone: '+91 98333 44556',
    email: 'kabir.m@gmail.com',
    source: 'social-media',
    stageId: 'site-visit-done',
    assigneeId: 'Arjun',
    customFields: {
      amount: '₹1.1 Cr',
      detail: '3BHK · Kokapet',
      preferredArea: 'Kokapet',
      propertyType: '3BHK Apartment',
      siteVisit: '12 Oct · 4 PM',
      budgetRange: '₹1.0–1.2 Cr',
      tags: 'Site visit',
      createdLabel: '09 Oct 2026',
    },
    notes: 'Interested in corner unit with lake view.',
    createdAt: '2026-10-09T08:00:00Z',
    updatedAt: '2026-10-12T17:00:00Z',
    followUpAt: 'Tomorrow 11 AM',
  },
  {
    id: '4',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Sana Sheikh',
    phone: '+91 98444 55667',
    email: 'sana.s@gmail.com',
    source: 'other',
    stageId: 'site-visit-done',
    assigneeId: 'Arjun',
    customFields: {
      amount: '₹1.4 Cr',
      detail: 'Villa · Adibatla',
      preferredArea: 'Adibatla',
      propertyType: 'Villa',
      siteVisit: '14 Oct · 10 AM',
      budgetRange: '₹1.3–1.5 Cr',
      createdLabel: '08 Oct 2026',
    },
    notes: 'Booking quote drafted for weekend review.',
    createdAt: '2026-10-08T11:30:00Z',
    updatedAt: '2026-10-12T16:00:00Z',
    followUpAt: 'Fri, 5 PM',
  },
  {
    id: '5',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Rohan Iyer',
    phone: '+91 98111 22334',
    email: 'rohan.i@gmail.com',
    source: 'other',
    stageId: 'negotiation',
    assigneeId: 'Priya',
    customFields: {
      amount: '₹1.6 Cr',
      detail: 'Villa, Kondapur',
      preferredArea: 'Kondapur',
      propertyType: 'Villa',
      siteVisit: '07 Oct · 3 PM',
      budgetRange: '₹1.5–1.7 Cr',
      createdLabel: '05 Oct 2026',
    },
    notes: 'Finalizing payment milestones and registration date.',
    createdAt: '2026-10-05T14:20:00Z',
    updatedAt: '2026-10-12T12:00:00Z',
    followUpAt: 'Tomorrow',
  },
  {
    id: '6',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Fatima Khan',
    phone: '+91 97654 33221',
    email: 'fatima.k@gmail.com',
    source: 'other',
    stageId: 'inquiry',
    customFields: {
      amount: '₹48L',
      detail: 'Plot, Shadnagar',
      preferredArea: 'Shadnagar',
      propertyType: 'Plot',
      budgetRange: '₹45–50L',
      createdLabel: '13 Oct 2026',
    },
    notes: 'Asked about HMDA approval and plot dimensions.',
    createdAt: '2026-10-13T10:00:00Z',
    updatedAt: '2026-10-13T10:00:00Z',
  },
];

// ── Seeded Contacts ───────────────────────────────────────────

export const INITIAL_CONTACTS: Contact[] = [
  {
    id: '1',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Aarav Mehta',
    phone: '+91 98200 12345',
    email: 'aarav.m@gmail.com',
    company: '—',
    leadIds: ['1'],
    createdAt: '2026-10-12T09:00:00Z',
  },
  {
    id: '2',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Ananya Rao',
    phone: '+91 98490 22110',
    email: 'ananya.rao@gmail.com',
    company: '—',
    leadIds: [],
    createdAt: '2026-10-04T09:00:00Z',
  },
  {
    id: '3',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Diya Sharma',
    phone: '+91 99870 44556',
    email: 'diya.s@gmail.com',
    company: '—',
    leadIds: ['2'],
    createdAt: '2026-10-10T10:15:00Z',
  },
  {
    id: '4',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Deepak Verma',
    phone: '+91 98765 11220',
    email: 'deepak@vermapartners.in',
    company: 'Verma Partners',
    leadIds: [],
    createdAt: '2026-09-20T09:00:00Z',
  },
  {
    id: '5',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Rohan Iyer',
    phone: '+91 98111 22334',
    email: 'rohan.i@gmail.com',
    company: '—',
    leadIds: ['5'],
    createdAt: '2026-10-05T14:20:00Z',
  },
  {
    id: '6',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Sana Sheikh',
    phone: '+91 98444 55667',
    email: 'sana.s@gmail.com',
    company: '—',
    leadIds: ['4'],
    createdAt: '2026-10-08T11:30:00Z',
  },
];

export interface ContactDisplayMeta {
  role: string;
  detail: string;
  location: string;
  birthday: string;
  notes: string;
}

export const CONTACT_META: Record<string, ContactDisplayMeta> = {
  '1': {
    role: 'Buyer',
    detail: 'Site Visit Done',
    location: 'Gachibowli, Hyderabad',
    birthday: '18 Aug',
    notes: 'Prefers high floor 2BHK near Financial District. Ready to close this month.',
  },
  '2': {
    role: 'Seller',
    detail: 'Kondapur Villa',
    location: 'Kondapur, Hyderabad',
    birthday: '11 Nov',
    notes: 'Listing a 4BHK independent villa. Flexible on inspection slots.',
  },
  '3': {
    role: 'Buyer',
    detail: 'Offer Stage',
    location: 'Madhapur, Hyderabad',
    birthday: '4 Mar',
    notes: 'Prefers high-floor, east-facing units. Loan pre-approved for ₹95L. Husband joins site visits on weekends.',
  },
  '4': {
    role: 'Channel Partner',
    detail: '',
    location: 'Banjara Hills, Hyderabad',
    birthday: '22 Jan',
    notes: 'Refers 3–4 premium buyers every quarter. 2% standard brokerage agreement.',
  },
  '5': {
    role: 'Buyer',
    detail: 'Negotiation',
    location: 'Kondapur, Hyderabad',
    birthday: '9 Jun',
    notes: 'Negotiating registration timeline on Kondapur villa.',
  },
  '6': {
    role: 'Buyer',
    detail: 'Site Visit Done',
    location: 'Adibatla, Hyderabad',
    birthday: '29 Sep',
    notes: 'Reviewed villa floor plans; awaiting final booking quote confirmation.',
  },
};

// ── Seeded Documents ──────────────────────────────────────────

export const INITIAL_DOCUMENTS: Document[] = [
  {
    id: '1',
    workspaceId: DEFAULT_WORKSPACE_ID,
    contactId: '3',
    type: 'quote',
    status: 'sent',
    lineItems: [
      { id: 'li-1', description: 'Token Advance — 3BHK, Madhapur', quantity: 1, unitPrice: 100000 },
      { id: 'li-2', description: 'Registration assistance', quantity: 1, unitPrice: 15000 },
      { id: 'li-3', description: 'Interior consultation (optional)', quantity: 1, unitPrice: 25000 },
    ],
    taxPercent: 0,
    notes: 'Includes payment schedule · 10% token, 80% on registration, 10% on handover.',
    createdAt: '2026-10-12T10:00:00Z',
  },
  {
    id: '2',
    workspaceId: DEFAULT_WORKSPACE_ID,
    contactId: '5',
    type: 'invoice',
    status: 'paid',
    lineItems: [
      { id: 'li-4', description: 'Brokerage fee — Villa, Kondapur', quantity: 1, unitPrice: 160000 },
    ],
    taxPercent: 0,
    notes: 'Payment received via UPI. Thank you for your business.',
    createdAt: '2026-10-11T15:00:00Z',
  },
  {
    id: '3',
    workspaceId: DEFAULT_WORKSPACE_ID,
    contactId: '6',
    type: 'quote',
    status: 'draft',
    lineItems: [
      { id: 'li-5', description: 'Booking advance — Adibatla Villa', quantity: 1, unitPrice: 120000 },
      { id: 'li-6', description: 'Legal documentation & verification', quantity: 1, unitPrice: 20000 },
    ],
    taxPercent: 0,
    notes: 'Draft quotation awaiting client site confirmation before sending.',
    createdAt: '2026-10-13T08:30:00Z',
  },
];

export interface DocumentDisplayMeta {
  ref: string;
  summary: string;
  validTill: string;
}

export const DOCUMENT_META: Record<string, DocumentDisplayMeta> = {
  '1': {
    ref: 'QT-2041',
    summary: 'Token advance · 3BHK Madhapur',
    validTill: '28 Oct 2026',
  },
  '2': {
    ref: 'INV-1893',
    summary: 'Brokerage invoice · Villa',
    validTill: 'Paid on 12 Oct 2026',
  },
  '3': {
    ref: 'QT-2040',
    summary: 'Booking quote · Adibatla Villa',
    validTill: '30 Oct 2026',
  },
};

// ── Seeded Tasks ──────────────────────────────────────────────

export const INITIAL_TASKS: Task[] = [
  {
    id: '1',
    workspaceId: DEFAULT_WORKSPACE_ID,
    title: 'Call Rohan Iyer — overdue by 1 day',
    description: 'Negotiation · Villa Kondapur · ₹1.6 Cr',
    dueAt: 'Yesterday',
    status: 'overdue',
    leadId: '5',
    createdAt: '2026-10-11T09:00:00Z',
  },
  {
    id: '2',
    workspaceId: DEFAULT_WORKSPACE_ID,
    title: 'Aarav Mehta',
    description: 'Site visit recap · 4:30 PM',
    dueAt: 'Today, 4:30 PM',
    status: 'completed',
    assigneeId: 'Priya',
    leadId: '1',
    createdAt: '2026-10-12T09:00:00Z',
  },
  {
    id: '3',
    workspaceId: DEFAULT_WORKSPACE_ID,
    title: 'Diya Sharma',
    description: 'Share offer letter · 6:00 PM',
    dueAt: 'Today, 6:00 PM',
    status: 'pending',
    assigneeId: 'You',
    leadId: '2',
    createdAt: '2026-10-12T10:00:00Z',
  },
  {
    id: '4',
    workspaceId: DEFAULT_WORKSPACE_ID,
    title: 'Sana Sheikh',
    description: 'Confirm visit slot · 7:15 PM',
    dueAt: 'Today, 7:15 PM',
    status: 'pending',
    assigneeId: 'Arjun',
    leadId: '4',
    createdAt: '2026-10-12T11:00:00Z',
  },
  {
    id: '5',
    workspaceId: DEFAULT_WORKSPACE_ID,
    title: 'Follow up on booking quote',
    description: 'Sana Sheikh · Adibatla Villa',
    dueAt: 'Tomorrow',
    status: 'pending',
    assigneeId: 'You',
    leadId: '4',
    createdAt: '2026-10-13T08:00:00Z',
  },
];

// ── Seeded Notifications ──────────────────────────────────────

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: '1',
    workspaceId: DEFAULT_WORKSPACE_ID,
    type: 'reminder',
    title: 'Follow-up in 30 minutes',
    body: 'Aarav Mehta · Site visit recap · 4:30 PM',
    read: false,
    relatedId: '1',
    createdAt: '10 min ago',
  },
  {
    id: '2',
    workspaceId: DEFAULT_WORKSPACE_ID,
    type: 'lead',
    title: 'New WhatsApp enquiry',
    body: 'Fatima Khan asked about Shadnagar plots',
    read: false,
    relatedId: '6',
    createdAt: '1 hr ago',
  },
  {
    id: '3',
    workspaceId: DEFAULT_WORKSPACE_ID,
    type: 'lead',
    title: 'Stage moved to Offer',
    body: 'Diya Sharma · by Priya · ₹92L',
    read: true,
    relatedId: '2',
    createdAt: 'Yesterday',
  },
  {
    id: '4',
    workspaceId: DEFAULT_WORKSPACE_ID,
    type: 'system',
    title: 'Payment received ₹1,60,000',
    body: 'INV-1893 · Rohan Iyer · via UPI',
    read: true,
    relatedId: '2',
    createdAt: 'Yesterday',
  },
  {
    id: '5',
    workspaceId: DEFAULT_WORKSPACE_ID,
    type: 'team',
    title: 'New team invite accepted',
    body: 'Sneha joined as Coordinator',
    read: true,
    createdAt: 'Yesterday',
  },
];
