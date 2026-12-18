import React, { useEffect, useSyncExternalStore } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, View } from 'react-native';
import { useIsFetching } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, textStyles } from '../../theme';
import { queryClient, restore } from '../auth/bootstrap';
import { db, useWorkspace } from './data';
import { useAppStore } from '../../store/appStore';

const cache = queryClient.getQueryCache();
const subscribe = (fn: () => void) => cache.subscribe(fn);
function failed() {
  return cache.findAll({ queryKey: ['crm'], type: 'active' }).some((q) => q.state.status === 'error');
}

export function CrmSync() {
  const { ws, uid, role } = useWorkspace();
  const loading = useIsFetching({ queryKey: ['crm', uid, ws] });
  const error = useSyncExternalStore(subscribe, failed, failed);
  const inset = useSafeAreaInsets();
  useEffect(() => {
    let disposed = false;
    let active = AppState.currentState !== 'background';
    let timer: ReturnType<typeof setTimeout>;
    let refreshing = false;
    const refresh = async () => {
      if (!active || disposed || refreshing) return;
      refreshing = true;
      try {
        const { data, error } = await db
          .from('workspace_members')
          .select('role,status')
          .eq('user_id', uid)
          .eq('workspace_id', ws)
          .maybeSingle();
        if (disposed || useAppStore.getState().status !== 'ready') return;
        if (error) {
          if (error.code === '42501' || error.code === 'PGRST301') await restore();
          return;
        }
        if (data?.status !== 'active' || data.role !== role) {
          queryClient.removeQueries({ queryKey: ['crm', uid, ws] });
          await restore();
          return;
        }
        void queryClient.invalidateQueries({ queryKey: ['crm', uid, ws] });
      } finally {
        refreshing = false;
      }
    };
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 350);
    };
    const channel = db
      .channel('workspace-' + ws + '-' + uid)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crm_revisions', filter: 'workspace_id=eq.' + ws },
        changed,
      )
      .subscribe();
    const app = AppState.addEventListener('change', (state) => {
      active = state === 'active';
      if (active) void refresh();
    });
    // Reconcile missed events, revoked access and servers without the publication.
    const interval = setInterval(refresh, 60000);
    return () => {
      disposed = true;
      clearInterval(interval);
      clearTimeout(timer);
      app.remove();
      void db.removeChannel(channel);
    };
  }, [ws, uid, role]);
  if (!error && !loading) return null;
  return (
    <View style={{ position: 'absolute', right: 16, top: inset.top, zIndex: 10 }}>
      {error ? (
        <Pressable
          onPress={() => void queryClient.refetchQueries({ queryKey: ['crm'], type: 'active' })}
          style={{ padding: 10, backgroundColor: colors.bgMuted, borderRadius: 14 }}
        >
          <Text style={[textStyles.label, { color: colors.textError }]}>Sync failed · Retry</Text>
        </Pressable>
      ) : (
        <ActivityIndicator size="small" color={colors.accent} />
      )}
    </View>
  );
}
