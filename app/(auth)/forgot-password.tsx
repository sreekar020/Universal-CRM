// ─────────────────────────────────────────────────────────────
//  Screen 3 — Forgot Password
//  Route: /(auth)/forgot-password
// ─────────────────────────────────────────────────────────────

import { Resend } from '../../src/components/AuthFeedback';
import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  forgotPasswordEmailSchema,
  type ForgotPasswordEmailData,
} from '../../src/schemas';
import { verifyResetCode } from '../../src/services/auth/bootstrap';
import { authService, recoveryCodePattern, useRecoveryCode } from '../../src/services/auth/authService';
import { colors, textStyles, spacing, layout } from '../../src/theme';
import { FormInput } from '../../src/components/ui/FormInput';
import { PrimaryButton } from '../../src/components/ui/Button';
import { ArrowLeftIcon, MailIcon } from '../../src/components/ui/Icons';


export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Email form
  const emailForm = useForm<ForgotPasswordEmailData>({
    resolver: zodResolver(forgotPasswordEmailSchema),
    defaultValues: { email: '' },
    mode: 'onTouched',
  });

  const isSubmitting = emailForm.formState.isSubmitting;
  const busy = isSubmitting || verifying || resending;
  const delivery = useRecoveryCode ? 'an 8-digit password reset code' : 'a password reset link';
  const handleEmailSubmit = async ({ email: address }: ForgotPasswordEmailData) => {
    if (busy) return;
    setServerError(null);
    const result = await authService.requestPasswordReset(address);
    if (result.ok) setEmail(address);
    else setServerError(result.message);
  };

  const resendCode = async () => {
    setResending(true);
    setServerError(null);
    try {
      const result = await authService.requestPasswordReset(email);
      if (result.ok) setCode('');
      return result;
    } finally {
      setResending(false);
    }
  };

  const verifyCode = async () => {
    if (busy || !recoveryCodePattern.test(code)) return;
    setVerifying(true);
    setServerError(null);
    const error = await verifyResetCode(email, code);
    if (error) {
      setServerError(error);
      setVerifying(false);
    }
  };

  const goBack = () => {
    if (!email) return router.replace('/(auth)/login');
    setEmail('');
    setCode('');
    setServerError(null);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Back Button */}
        <TouchableOpacity
          style={styles.backBtn}
          disabled={busy}
          onPress={goBack}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <ArrowLeftIcon size={22} color={colors.textPrimary} />
        </TouchableOpacity>

        {/* Heading */}
        <View style={styles.heroSection}>
          <Text style={styles.heading}>{email ? 'Check your inbox' : 'Reset your password'}</Text>
          <Text style={styles.subheading}>
            {email
              ? 'If an account exists for ' + email + ', you will receive ' + delivery + '.'
              : 'Enter your email to receive ' + delivery + '.'}
          </Text>
        </View>
        {!email && (
          <View style={styles.formBlock}>
            <Controller
              control={emailForm.control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <FormInput
                  label="Work Email"
                  placeholder="you@company.com"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={emailForm.formState.errors.email?.message}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  rightIcon={<MailIcon size={18} color={colors.textSecondary} />}
                />
              )}
            />
            {serverError && (
              <Text style={styles.errorText}>{serverError}</Text>
            )}
            <PrimaryButton
              label={isSubmitting ? 'Sending…' : useRecoveryCode ? 'Send Code' : 'Send Reset Link'}
              onPress={emailForm.handleSubmit(handleEmailSubmit)}
              loading={isSubmitting}
              disabled={isSubmitting}
            />
          </View>
        )}

        {!!email && useRecoveryCode && (
          <View style={styles.formBlock}>
            <FormInput
              label="One-time code"
              placeholder="Enter the 8-digit code"
              value={code}
              onChangeText={value => {
                setCode(value.replace(/[^0-9]/g, '').slice(0, 8));
                setServerError(null);
              }}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              autoFocus
              editable={!busy}
              error={serverError ?? undefined}
              onSubmitEditing={verifyCode}
            />
            <PrimaryButton
              label="Verify Code"
              onPress={verifyCode}
              disabled={busy || !recoveryCodePattern.test(code)}
              loading={verifying}
            />
            <Resend send={resendCode} disabled={verifying} label="Resend Code" />
            <TouchableOpacity disabled={busy} onPress={goBack} style={styles.backToLogin}>
              <Text style={styles.backToLoginText}>Use a different email</Text>
            </TouchableOpacity>
          </View>
        )}
        {!!email && !useRecoveryCode && (
          <View style={styles.formBlock}>
            <Resend send={resendCode} />
          </View>
        )}

        {/* Back to Login */}
        <TouchableOpacity
          style={styles.backToLogin}
          disabled={busy}
          onPress={() => router.replace('/(auth)/login')}
        >
          <Text style={styles.backToLoginText}>Back to Login</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: layout.screenPaddingH,
    flexGrow: 1,
  },
  backBtn: {
    marginBottom: spacing[3],
    alignSelf: 'flex-start',
    padding: spacing[0.5],
  },
  heroSection: {
    gap: spacing[1],
    marginBottom: spacing[3],
  },
  heading: {
    ...textStyles.screenHeading,
    color: colors.textPrimary,
  },
  subheading: {
    ...textStyles.body,
    color: colors.textSecondary,
    lineHeight: 22,
  },
  formBlock: {
    gap: spacing[2],
    marginBottom: spacing[3],
  },
  errorText: {
    ...textStyles.caption,
    color: colors.textError,
  },
  backToLogin: {
    alignSelf: 'center',
    paddingVertical: spacing[1],
  },
  backToLoginText: {
    ...textStyles.bodyMedium,
    color: colors.primary,
    fontWeight: '600',
  },
});
