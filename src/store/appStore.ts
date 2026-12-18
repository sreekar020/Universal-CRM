import { create } from 'zustand';
import type { loadAccount } from '../services/auth/account';
import type { BusinessNicheId } from '../types/niche';

interface State {
  status:'loading'|'guest'|'error'|'recovery'|'onboarding'|'ready'|'linkError'|'resetDone';
  resolution:'idle'|'loading'|'resolved'|'error';
  account:Awaited<ReturnType<typeof loadAccount>> | null;
  user:{id:string;fullName:string;email:string}|null;
  niche:BusinessNicheId|null;
  message:string;
  setOnboardingNiche:(niche:BusinessNicheId)=>void;
}

export const useAppStore = create<State>(set=>({
  status:'loading', resolution:'idle', account:null, user:null, niche:null, message:'',
  setOnboardingNiche:niche=>set({niche}),
}));
export const selectSelectedNiche = (s:State)=>s.niche;
export const selectWorkspace = (s:State)=>s.account?.membership?.workspaces;
export const selectUser = (s:State)=>s.user;
