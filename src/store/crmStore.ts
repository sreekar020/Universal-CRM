// ─────────────────────────────────────────────────────────────
//  Universal CRM — Interactive CRM Store (Zustand)
//  Uses canonical types from src/types/models.ts and mock data
//  from src/data/mock.ts.
// ─────────────────────────────────────────────────────────────

import { create } from 'zustand';
import type {
  Lead,
  Contact,
  Task,
  AppNotification,
  Document,
} from '../types/models';
import { BUSINESS_NICHES, type BusinessNicheId } from '../types/niche';
import {
  INITIAL_LEADS,
  INITIAL_CONTACTS,
  INITIAL_TASKS,
  INITIAL_NOTIFICATIONS,
  INITIAL_DOCUMENTS,
} from '../data/mock';

export type NewLeadInput = Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>;
export type NewTaskInput = Omit<Task, 'id' | 'createdAt'>;

interface CrmState {
  currentNicheId: BusinessNicheId;
  leads: Lead[];
  contacts: Contact[];
  documents: Document[];
  tasks: Task[];
  notifications: AppNotification[];
  activePipelineStageId: string;

  // Actions
  setCurrentNiche: (nicheId: BusinessNicheId) => void;
  setActivePipelineStage: (stageId: string) => void;
  addLead: (lead: NewLeadInput) => Lead;
  moveLeadStage: (leadId: string, nextStageId: string) => void;
  toggleTaskDone: (taskId: string) => void;
  addTask: (task: NewTaskInput) => void;
  markAllNotificationsRead: () => void;
}

export const useCrmStore = create<CrmState>((set) => ({
  currentNicheId: 'real-estate',
  leads: INITIAL_LEADS,
  contacts: INITIAL_CONTACTS,
  documents: INITIAL_DOCUMENTS,
  tasks: INITIAL_TASKS,
  notifications: INITIAL_NOTIFICATIONS,
  activePipelineStageId: 'site-visit-done',

  setCurrentNiche: (nicheId: BusinessNicheId) => {
    const niche = BUSINESS_NICHES[nicheId];
    const firstStageId = niche.stages[0]?.id ?? 'inquiry';
    set({ currentNicheId: nicheId, activePipelineStageId: firstStageId });
  },

  setActivePipelineStage: (stageId: string) => {
    set({ activePipelineStageId: stageId });
  },

  addLead: (leadData) => {
    const now = new Date().toISOString();
    const newLead: Lead = {
      ...leadData,
      id: Date.now().toString(),
      createdAt: now,
      updatedAt: now,
    };

    set((state) => ({
      leads: [newLead, ...state.leads],
    }));

    return newLead;
  },

  moveLeadStage: (leadId, nextStageId) => {
    const now = new Date().toISOString();
    set((state) => ({
      leads: state.leads.map((lead) =>
        lead.id === leadId
          ? {
              ...lead,
              stageId: nextStageId,
              updatedAt: now,
            }
          : lead
      ),
    }));
  },

  toggleTaskDone: (taskId) => {
    set((state) => ({
      tasks: state.tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              status: task.status === 'completed' ? 'pending' : 'completed',
            }
          : task
      ),
    }));
  },

  addTask: (taskData) => {
    const newTask: Task = {
      ...taskData,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
    };
    set((state) => ({
      tasks: [newTask, ...state.tasks],
    }));
  },

  markAllNotificationsRead: () => {
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
    }));
  },
}));
