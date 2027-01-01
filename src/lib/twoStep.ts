import { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export interface AuthenticatorDevice {
  id: string;
  name: string;
  addedAt: string;
}

function signInLevel(session: Session): string {
  try {
    const part = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part)).aal || 'aal1';
  } catch {
    return 'aal1';
  }
}

/** "aal2" means the code was entered. Keep in step with 09_two_step_sign_in.sql. */
export function twoStepState(session: Session | null): { enabled: boolean; codeNeeded: boolean } {
  if (!session) return { enabled: false, codeNeeded: false };
  const passed = signInLevel(session) === 'aal2';
  const hasDevice = !!session.user.factors?.some(f => f.status === 'verified');
  return { enabled: passed || hasDevice, codeNeeded: hasDevice && !passed };
}

export async function listDevices(): Promise<AuthenticatorDevice[]> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return data.totp.map(f => ({ id: f.id, name: f.friendly_name || 'Authenticator app', addedAt: f.created_at }));
}

/** Starts adding a device. It only counts once its first code has been checked. */
export async function startDevice(name: string) {
  const { data: existing, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) throw listError;
  // Left over from a setup that was not finished
  for (const f of existing.all.filter(f => f.status !== 'verified')) {
    await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: name, issuer: 'QA Buddy' });
  if (error) throw error;
  return { id: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyCode(deviceIds: string[], code: string): Promise<void> {
  let lastError: Error = new Error('No authenticator app is set up for this account.');
  for (const factorId of deviceIds) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (!error) return;
    lastError = error.code === 'mfa_verification_failed'
      ? new Error('That code is not correct. Check the newest code in your authenticator app and try again.')
      : error;
    if (error.code !== 'mfa_verification_failed') break;
  }
  throw lastError;
}

export async function removeDevice(id: string): Promise<void> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
  if (error) throw error;
  await supabase.auth.refreshSession();
}
