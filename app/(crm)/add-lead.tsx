// ─────────────────────────────────────────────────────────────
//  Universal CRM — Add / Edit Lead (Screen 10)
//  Sections: Basic Info, Lead Info, Niche Details
// ─────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle, Polyline, Line } from 'react-native-svg';
import { colors, textStyles, layout, radius } from '../../src/theme';
import { leadSchema, type LeadFormData } from '../../src/schemas';
import { useAppStore, selectWorkspace } from '../../src/store/appStore';
import { useCrmStore } from '../../src/store/crmStore';
import { BUSINESS_NICHES } from '../../src/types/niche';
import { DEFAULT_WORKSPACE_ID, getStageLabel } from '../../src/data/mock';
import { FormInput } from '../../src/components/ui/FormInput';

function CloseIcon({ color = '#252A26', size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="18" y1="6" x2="6" y2="18" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
      <Line x1="6" y1="6" x2="18" y2="18" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
    </Svg>
  );
}

function ChevronDownIcon({ color = '#77786F', size = 16 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="6 9 12 15 18 9" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function LocationIcon({ color = '#77786F', size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx="12" cy="10" r="3" stroke={color} strokeWidth={1.75} />
    </Svg>
  );
}

function CalendarIcon({ color = '#77786F', size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 4h16c1.1 0 2 .9 2 2v14c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1="16" y1="2" x2="16" y2="6" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
      <Line x1="8" y1="2" x2="8" y2="6" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
      <Line x1="3" y1="10" x2="21" y2="10" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
    </Svg>
  );
}

const TAGS = ['Hot', 'Site visit', '+ Tag'];

interface SelectProps {
  value: string;
  onPress: () => void;
}

function SelectField({ value, onPress }: SelectProps) {
  return (
    <TouchableOpacity style={styles.selectField} activeOpacity={0.75} onPress={onPress}>
      <Text style={styles.selectValue}>{value}</Text>
      <ChevronDownIcon />
    </TouchableOpacity>
  );
}

export default function AddLeadScreen() {
  const insets = useSafeAreaInsets();
  const workspace = useAppStore(selectWorkspace);
  const currentNicheId = useCrmStore((s) => s.currentNicheId);
  const addLead = useCrmStore((s) => s.addLead);

  const niche = BUSINESS_NICHES[currentNicheId];
  const [selectedStageId, setSelectedStageId] = useState(
    niche.stages[0]?.id ?? 'inquiry'
  );
  const [selectedTags, setSelectedTags] = useState<string[]>(['Hot']);
  const [budget, setBudget] = useState('');
  const [preferredArea, setPreferredArea] = useState('');
  const [siteVisit, setSiteVisit] = useState('');

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LeadFormData>({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      notes: '',
    },
    mode: 'onTouched',
  });

  const showComingSoon = (feature: string) => {
    Alert.alert(feature, 'Coming soon');
  };

  const handleStageSelect = () => {
    Alert.alert(
      'Select Stage',
      `Choose a ${niche.title} pipeline stage`,
      [
        ...niche.stages.map((stage) => ({
          text: stage.id === selectedStageId ? `${stage.label} (selected)` : stage.label,
          onPress: () => setSelectedStageId(stage.id),
        })),
        { text: 'Cancel', style: 'cancel' as const },
      ]
    );
  };

  const onSubmit = (data: LeadFormData) => {
    const cleanEmail = data.email?.trim() || undefined;
    const cleanNotes = data.notes?.trim() || undefined;
    const cleanBudget = budget.trim();
    const cleanArea = preferredArea.trim();
    const cleanVisit = siteVisit.trim();

    addLead({
      workspaceId: workspace?.id ?? DEFAULT_WORKSPACE_ID,
      name: data.name.trim(),
      phone: data.phone.trim(),
      email: cleanEmail,
      source: 'social-media',
      stageId: selectedStageId,
      assigneeId: 'Priya Nair',
      notes: cleanNotes,
      followUpAt: cleanVisit || undefined,
      customFields: {
        amount: cleanBudget || '—',
        detail: cleanArea || niche.title,
        preferredArea: cleanArea || '—',
        propertyType: niche.title,
        siteVisit: cleanVisit || '—',
        budgetRange: cleanBudget || '—',
        tags: selectedTags.join(','),
        createdLabel: 'Just now',
      },
    });

    router.back();
  };

  const selectedStageLabel = getStageLabel(currentNicheId, selectedStageId);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 12, paddingBottom: 100 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Top Bar ── */}
        <View style={styles.topBar}>
          <View style={styles.topLeft}>
            <TouchableOpacity style={styles.closeBtn} onPress={() => router.back()}>
              <CloseIcon />
            </TouchableOpacity>
            <View>
              <Text style={styles.pageTitle}>Add new lead</Text>
              <Text style={styles.pageSubtitle}>{niche.title} workspace</Text>
            </View>
          </View>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>

        {/* ── A: Basic Information ── */}
        <View style={styles.section}>
          <Text style={styles.sectionLetter}>A · BASIC INFORMATION</Text>
          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Full Name"
                placeholder="Enter full name"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.name?.message}
                autoCapitalize="words"
              />
            )}
          />
          <Controller
            control={control}
            name="phone"
            render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Phone"
                placeholder="+91 98..."
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.phone?.message}
                keyboardType="phone-pad"
              />
            )}
          />
          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Email (optional)"
                placeholder="name@example.com"
                value={value ?? ''}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.email?.message}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            )}
          />
          <Controller
            control={control}
            name="notes"
            render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Notes (optional)"
                placeholder="Requirement or follow-up notes"
                value={value ?? ''}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.notes?.message}
              />
            )}
          />
        </View>

        {/* ── B: Lead Information ── */}
        <View style={styles.section}>
          <Text style={styles.sectionLetter}>B · LEAD INFORMATION</Text>
          <View style={styles.fieldRow}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={styles.fieldLabel}>Source</Text>
              <SelectField value="WhatsApp" onPress={() => showComingSoon('Source')} />
            </View>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={styles.fieldLabel}>Stage</Text>
              <SelectField value={selectedStageLabel} onPress={handleStageSelect} />
            </View>
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Assign To</Text>
            <SelectField value="Priya Nair" onPress={() => showComingSoon('Assign To')} />
          </View>
          {/* Tags */}
          <View style={styles.tagsRow}>
            {TAGS.map((tag) => {
              const isSelected = selectedTags.includes(tag);
              const isAdd = tag === '+ Tag';
              return (
                <TouchableOpacity
                  key={tag}
                  style={[
                    styles.tag,
                    isSelected && !isAdd && styles.tagSelected,
                    isAdd && styles.tagAdd,
                  ]}
                  onPress={() => {
                    if (isAdd) {
                      showComingSoon('Custom tags');
                      return;
                    }
                    setSelectedTags((prev) =>
                      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                    );
                  }}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.tagText, isSelected && !isAdd && styles.tagTextSelected]}>
                    {tag}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ── C: Niche Details ── */}
        <View style={[styles.section, styles.sectionHighlighted]}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionLetter}>C · DETAILS</Text>
            <Text style={styles.nicheLabel}>{niche.title}</Text>
          </View>
          <View style={styles.fieldRow}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <FormInput
                label="Budget"
                placeholder="₹80–90L"
                value={budget}
                onChangeText={setBudget}
              />
            </View>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={styles.fieldLabel}>{niche.customFields[0] ?? 'Type'}</Text>
              <SelectField
                value="Select"
                onPress={() => showComingSoon(niche.customFields[0] ?? 'Type')}
              />
            </View>
          </View>
          <FormInput
            label={niche.customFields[2] ?? 'Preferred Area'}
            placeholder="Location or preference"
            value={preferredArea}
            onChangeText={setPreferredArea}
            rightIcon={<LocationIcon />}
          />
          <FormInput
            label="Follow-up / Visit Date"
            placeholder="Today, 5:00 PM"
            value={siteVisit}
            onChangeText={setSiteVisit}
            rightIcon={<CalendarIcon />}
          />
        </View>
      </ScrollView>

      {/* ── Save Button ── */}
      <View style={[styles.saveBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <TouchableOpacity
          style={styles.saveBtn}
          activeOpacity={0.85}
          onPress={handleSubmit(onSubmit)}
        >
          <Text style={styles.saveBtnText}>Save Lead</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: layout.screenPaddingH,
    gap: 16,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: { fontFamily: 'Manrope_700Bold', fontSize: 17, color: colors.textPrimary },
  pageSubtitle: { ...textStyles.caption, color: colors.textSecondary, fontSize: 12 },
  cancelText: { fontFamily: 'Manrope_600SemiBold', fontSize: 14, color: colors.accent },
  section: {
    backgroundColor: colors.bgSurface,
    borderRadius: radius.cardLg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
  },
  sectionHighlighted: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  sectionLetter: { ...textStyles.overline, color: colors.textSecondary, letterSpacing: 1 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nicheLabel: { fontFamily: 'Manrope_600SemiBold', fontSize: 12, color: colors.accent },
  fieldGroup: { gap: 6 },
  fieldRow: { flexDirection: 'row', gap: 10 },
  fieldLabel: { ...textStyles.caption, color: colors.textPrimary, fontFamily: 'Manrope_600SemiBold', fontSize: 13 },
  selectField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bg,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  selectValue: { ...textStyles.body, color: colors.textPrimary, fontSize: 14 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.bgSurface,
  },
  tagSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  tagAdd: { backgroundColor: 'transparent', borderStyle: 'dashed' },
  tagText: { fontFamily: 'Manrope_500Medium', fontSize: 13, color: colors.textSecondary },
  tagTextSelected: { color: colors.textInverse, fontFamily: 'Manrope_600SemiBold' },
  saveBar: {
    paddingHorizontal: layout.screenPaddingH,
    paddingTop: 12,
    backgroundColor: colors.bgSurface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.button,
    paddingVertical: 16,
    alignItems: 'center',
  },
  saveBtnText: { ...textStyles.button, color: colors.textInverse, fontSize: 16 },
});
