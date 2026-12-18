// ─────────────────────────────────────────────────────────────
//  Universal CRM — Pipeline Screen (Screen 8)
//  Stage column tabs, progress bar, lead cards with Move button
// ─────────────────────────────────────────────────────────────

import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Polyline, Line, Rect } from 'react-native-svg';
import { colors, textStyles, spacing, layout, radius } from '../../src/theme';
import { useCrmStore } from '../../src/store/crmStore';
import { BUSINESS_NICHES } from '../../src/types/niche';
import { getInitials, getAvatarBg } from '../../src/data/mock';
import TabBar from '../../src/components/ui/TabBar';

function FilterIcon({ color = '#252A26' }: { color?: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Line x1="4" y1="6" x2="20" y2="6" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
      <Line x1="8" y1="12" x2="16" y2="12" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
      <Line x1="11" y1="18" x2="13" y2="18" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
    </Svg>
  );
}

function ArrowRightIcon({ color = '#252A26', size = 14 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="12 5 19 12 12 19" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ChevronRightIcon({ color = '#252A26', size = 16 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="9 18 15 12 9 6" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function InfoIcon({ color = '#252A26', size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth={1.75} />
      <Line x1="12" y1="16" x2="12" y2="12" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
      <Line x1="12" y1="8" x2="12.01" y2="8" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
    </Svg>
  );
}

function ClockIcon({ size = 12, color = '#C66A4A' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth={1.75} />
      <Polyline points="12 6 12 12 16 14" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export default function PipelineScreen() {
  const insets = useSafeAreaInsets();
  const leads = useCrmStore((s) => s.leads);
  const currentNicheId = useCrmStore((s) => s.currentNicheId);
  const activePipelineStageId = useCrmStore((s) => s.activePipelineStageId);
  const setActivePipelineStage = useCrmStore((s) => s.setActivePipelineStage);
  const moveLeadStage = useCrmStore((s) => s.moveLeadStage);

  const niche = BUSINESS_NICHES[currentNicheId];
  const stages = niche.stages;
  const activeStageIndex = Math.max(
    0,
    stages.findIndex((s) => s.id === activePipelineStageId)
  );
  const stage = stages[activeStageIndex];
  const nextStage = stages[activeStageIndex + 1];
  const stageLeads = leads.filter((l) => l.stageId === stage.id);
  const stageProgress = stage.order / stages.length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 16, paddingBottom: 16 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Pipeline</Text>
            <Text style={styles.subtitle}>{niche.title} · {stages.length} stages</Text>
          </View>
          <TouchableOpacity style={styles.filterBtn} activeOpacity={0.75}>
            <FilterIcon color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        {/* ── Stage Tabs (Horizontal Scroll) ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stageTabs}
        >
          {stages.map((s) => {
            const isActive = s.id === stage.id;
            const count = leads.filter((l) => l.stageId === s.id).length;
            return (
              <TouchableOpacity
                key={s.id}
                style={[styles.stageTab, isActive && styles.stageTabActive]}
                onPress={() => setActivePipelineStage(s.id)}
                activeOpacity={0.75}
              >
                <Text style={[styles.stageTabLabel, isActive && styles.stageTabLabelActive]}>
                  {s.label}
                </Text>
                <View style={[styles.stageCountBadge, isActive && styles.stageCountBadgeActive]}>
                  <Text style={[styles.stageCountText, isActive && styles.stageCountTextActive]}>
                    {count}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* ── Progress Bar ── */}
        <View style={styles.progressSection}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressBar, { width: `${stageProgress * 100}%` }]} />
          </View>
          <Text style={styles.progressLabel}>
            Stage {stage.order} of {stages.length} · {stage.label}
          </Text>
        </View>

        {/* ── Lead Cards ── */}
        {stageLeads.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No leads in this stage</Text>
          </View>
        ) : (
          stageLeads.map((lead) => (
            <TouchableOpacity
              key={lead.id}
              style={styles.leadCard}
              activeOpacity={0.75}
              onPress={() =>
                router.push({ pathname: '/(crm)/lead-details', params: { id: lead.id } })
              }
            >
              <View style={[styles.avatar, { backgroundColor: getAvatarBg(lead.id) }]}>
                <Text style={styles.avatarText}>{getInitials(lead.name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.leadTopRow}>
                  <Text style={styles.leadName}>{lead.name}</Text>
                  {nextStage ? (
                    <TouchableOpacity
                      style={styles.moveBtn}
                      activeOpacity={0.75}
                      onPress={() => moveLeadStage(lead.id, nextStage.id)}
                    >
                      <ArrowRightIcon color={colors.textPrimary} size={12} />
                      <Text style={styles.moveBtnText}>Move</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <Text style={styles.leadDetail}>
                  {lead.customFields.detail ?? lead.phone}
                  {lead.customFields.amount ? ` · ${lead.customFields.amount}` : ''}
                </Text>
                {lead.followUpAt ? (
                  <View style={styles.followupRow}>
                    <ClockIcon size={12} color={colors.accent} />
                    <Text style={styles.followupText}>{lead.followUpAt}</Text>
                  </View>
                ) : null}
              </View>
              <TouchableOpacity
                onPress={() =>
                  router.push({ pathname: '/(crm)/lead-details', params: { id: lead.id } })
                }
              >
                <ChevronRightIcon color={colors.textSecondary} size={16} />
              </TouchableOpacity>
            </TouchableOpacity>
          ))
        )}

        {/* ── Info Banner ── */}
        <View style={styles.infoBanner}>
          <InfoIcon color={colors.textSecondary} size={16} />
          <Text style={styles.infoText}>
            Switch niche in Settings to preview Gym, Agency or Travel stages.
          </Text>
        </View>
      </ScrollView>
      <TabBar />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: layout.screenPaddingH,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  title: { fontFamily: 'Manrope_800ExtraBold', fontSize: 30, color: colors.textPrimary, letterSpacing: -0.5 },
  subtitle: { ...textStyles.caption, color: colors.textSecondary, marginTop: 2 },
  filterBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageTabs: { gap: 8, paddingRight: 4 },
  stageTab: {
    flexDirection: 'column',
    alignItems: 'center',
    backgroundColor: colors.bgSurface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
    minWidth: 72,
  },
  stageTabActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  stageTabLabel: { fontFamily: 'Manrope_600SemiBold', fontSize: 13, color: colors.textPrimary },
  stageTabLabelActive: { color: colors.textInverse },
  stageCountBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.bgMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageCountBadgeActive: { backgroundColor: colors.accent },
  stageCountText: { fontFamily: 'Manrope_700Bold', fontSize: 13, color: colors.textPrimary },
  stageCountTextActive: { color: colors.textInverse },
  progressSection: { gap: 6 },
  progressTrack: { height: 6, backgroundColor: colors.bgMuted, borderRadius: 3, overflow: 'hidden' },
  progressBar: { height: '100%', backgroundColor: colors.accent, borderRadius: 3 },
  progressLabel: { ...textStyles.caption, color: colors.textSecondary, textAlign: 'right', fontSize: 12 },
  leadCard: {
    backgroundColor: colors.bgSurface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: -4,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: colors.textInverse },
  leadTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  leadName: { fontFamily: 'Manrope_700Bold', fontSize: 15, color: colors.textPrimary, flex: 1 },
  moveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.bgMuted,
    borderRadius: radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  moveBtnText: { fontFamily: 'Manrope_600SemiBold', fontSize: 12, color: colors.textPrimary },
  leadDetail: { ...textStyles.caption, color: colors.textSecondary, fontSize: 13 },
  followupRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  followupText: { ...textStyles.caption, color: colors.accent, fontFamily: 'Manrope_600SemiBold', fontSize: 12 },
  emptyCard: {
    backgroundColor: colors.bgSurface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 32,
    alignItems: 'center',
  },
  emptyText: { ...textStyles.body, color: colors.textSecondary },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.bgMuted,
    borderRadius: radius.card,
    padding: 14,
    marginTop: -4,
  },
  infoText: { ...textStyles.caption, color: colors.textSecondary, flex: 1, lineHeight: 18 },
});

