import React, { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { router } from 'expo-router';
import { colors, textStyles } from '../theme';
import { PrimaryButton } from './ui/Button';
import { PasswordInput } from './ui/PasswordInput';
import { authService } from '../services/auth/authService';
import { logout, restore } from '../services/auth/bootstrap';
import { useAppStore } from '../store/appStore';
import { registerSchema } from '../schemas';

function Panel({title,children}:React.PropsWithChildren<{title:string}>) {
  return <ScrollView keyboardShouldPersistTaps="handled" style={{backgroundColor:colors.bg}}
    contentContainerStyle={{paddingHorizontal:24,paddingVertical:80,gap:20}}>
    <Text style={textStyles.screenHeading}>{title}</Text>
    {children}
  </ScrollView>;
}

export function Resend({send, disabled = false, label = 'Resend email'}:{disabled?: boolean; label?: string; send:()=>Promise<{ok:true}|{ok:false;message:string;code?:string}>}) {
  const [seconds,tick]=useState(60);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    if (!seconds) return;
    const timer=setTimeout(()=>tick(seconds-1),1000);
    return ()=>clearTimeout(timer);
  },[seconds]);
  return <>
    {!!error && <Text style={textStyles.body}>{error}</Text>}
    <PrimaryButton label={seconds?'Resend in '+seconds+'s':label} loading={busy} disabled={disabled || !!seconds}
      onPress={async()=>{
        setBusy(true);
        const result=await send();
        setBusy(false);
        if (!result.ok && !['user_not_found','email_exists','user_already_exists'].includes(result.code ?? ''))
          return setError(result.message);
        setError('');
        tick(60);
      }}/>
  </>;
}

export function Verification({email,close}:{email:string;close:()=>void}) {
  return <Panel title="Check your inbox">
    <Text style={textStyles.body}>If verification is needed, open the email link on this device. Already verified? Sign in.</Text>
    <Resend send={()=>authService.resendVerificationEmail(email)}/>
    <PrimaryButton label="Back to Login" onPress={()=>{close();router.replace('/(auth)/login');}}/>
  </Panel>;
}

export function AuthFeedback() {
  const {status,message}=useAppStore();
  const [password,setPassword]=useState('');
  const [confirm,setConfirm]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  if (status==='recovery') return <Panel title="Reset password">
    <Text style={textStyles.body}>Use at least 8 characters, one uppercase letter and one number.</Text>
    <PasswordInput label="New password" value={password} onChangeText={setPassword}/>
    <PasswordInput label="Confirm new password" value={confirm} onChangeText={setConfirm}/>
    {!!error && <Text style={textStyles.body}>{error}</Text>}
    <PrimaryButton label="Reset password" loading={busy} onPress={async()=>{
      const validation=registerSchema.shape.password.safeParse(password);
      if (!validation.success) return setError(validation.error.issues[0].message);
      if (password!==confirm) return setError('Passwords do not match.');
      setBusy(true);
      const result=await authService.updatePassword(password);
      if (result.ok) return logout(true,true);
      setBusy(false);
      setError(result.message);
    }}/>
    <PrimaryButton label="Cancel and sign out" disabled={busy} onPress={()=>void logout()}/>
  </Panel>;
  if (status==='resetDone') return <Panel title="Password changed">
    <PrimaryButton label="Sign in again" onPress={()=>void restore()}/>
  </Panel>;
  return <Panel title={status==='linkError'?'Check your link':'Unable to continue'}>
    <Text style={textStyles.body}>{message}</Text>
    {status==='linkError' && <Text style={textStyles.body}>Try signing in or request a new link on this device.</Text>}
    <PrimaryButton label={status==='linkError'?'Continue':'Retry'} onPress={()=>void restore()}/>
    <PrimaryButton label="Sign out" onPress={()=>void logout()}/>
  </Panel>;
}
