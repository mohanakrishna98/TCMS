import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { supabase } from '../lib/supabase';
import { logSecurityEvent } from '../lib/auditLogger';

export const MAX_FAILED_UNLOCK_ATTEMPTS = 5;
export const LOGIN_NOTICE_STORAGE_KEY = 'qa_nexus_login_notice';

export type UnlockStatus = 'unlocked' | 'empty' | 'invalid_password' | 'locked_out' | 'error';

export interface UnlockResult {
  success: boolean;
  status: UnlockStatus;
  message?: string;
  remainingAttempts?: number;
}

interface SessionSecurityContextType {
  isLocked: boolean;
  lockNow: () => void;
  unlockSession: (providedSecret?: string) => Promise<UnlockResult>;
  clearLockState: (targetUserId?: string) => void;
  failedUnlockAttempts: number;
  maxFailedAttempts: number;
  remainingUnlockAttempts: number;
  inactivityTimeoutMinutes: number;
  setInactivityTimeoutMinutes: (mins: number) => void;
  lastActivityTimestamp: number;
  remainingSecondsBeforeLock: number;
}

const SessionSecurityContext = createContext<SessionSecurityContextType | undefined>(undefined);

const TIMEOUT_STORAGE_KEY = 'qa_nexus_inactivity_timeout_mins';
const LOCK_STORAGE_PREFIX = 'qa_nexus_session_locked_';
const ATTEMPTS_STORAGE_PREFIX = 'qa_nexus_failed_unlock_attempts_';

const getLockStorageKey = (userId: string) => `${LOCK_STORAGE_PREFIX}${userId}`;
const getAttemptsStorageKey = (userId: string) => `${ATTEMPTS_STORAGE_PREFIX}${userId}`;

const readStoredLockFlag = (userId: string): boolean => {
  try {
    return localStorage.getItem(getLockStorageKey(userId)) === 'true';
  } catch {
    return false;
  }
};

const writeStoredLockFlag = (userId: string, locked: boolean) => {
  try {
    if (locked) {
      localStorage.setItem(getLockStorageKey(userId), 'true');
    } else {
      localStorage.removeItem(getLockStorageKey(userId));
    }
  } catch {
    // Ignore storage quota/access errors
  }
};

const readStoredFailedAttempts = (userId: string): number => {
  try {
    const raw = localStorage.getItem(getAttemptsStorageKey(userId));
    const parsed = raw ? parseInt(raw, 10) : 0;
    if (Number.isNaN(parsed) || parsed < 0) return 0;
    return Math.min(parsed, MAX_FAILED_UNLOCK_ATTEMPTS);
  } catch {
    return 0;
  }
};

const writeStoredFailedAttempts = (userId: string, attempts: number) => {
  try {
    if (attempts > 0) {
      localStorage.setItem(getAttemptsStorageKey(userId), String(attempts));
    } else {
      localStorage.removeItem(getAttemptsStorageKey(userId));
    }
  } catch {
    // Ignore storage quota/access errors
  }
};

const setLoginNotice = (type: 'lockout' | 'reset_sent', message: string) => {
  try {
    sessionStorage.setItem(LOGIN_NOTICE_STORAGE_KEY, JSON.stringify({ type, message }));
  } catch {
    // Ignore storage access errors
  }
};

const isInvalidCredentialError = (err: { status?: number; code?: string; name?: string; message?: string }): boolean => {
  if (err.name === 'AuthRetryableFetchError' || err.status === 0 || (err.status && err.status >= 500) || err.status === 429) {
    return false;
  }
  const code = (err.code || '').toLowerCase();
  const msg = (err.message || '').toLowerCase();
  return (
    code === 'invalid_credentials' ||
    err.status === 400 ||
    msg.includes('invalid login credentials') ||
    msg.includes('invalid credentials') ||
    msg.includes('wrong password')
  );
};

export const SessionSecurityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, loading: authLoading, signOut } = useAuth();
  const userId = user?.id ?? null;

  const [inactivityTimeoutMinutes, setInactivityTimeoutMinutesState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(TIMEOUT_STORAGE_KEY);
      const parsed = saved ? parseInt(saved, 10) : 15;
      return Number.isNaN(parsed) ? 15 : parsed; // Default 15 minutes (Enterprise Security Standard)
    } catch {
      return 15;
    }
  });

  const [isLocked, setIsLocked] = useState(false);
  const [failedUnlockAttempts, setFailedUnlockAttempts] = useState(0);
  const [lastActivity, setLastActivity] = useState(Date.now());
  const [remainingSecondsBeforeLock, setRemainingSecondsBeforeLock] = useState(inactivityTimeoutMinutes * 60);

  const lastActivityRef = useRef(Date.now());
  const isLockedRef = useRef(false);
  const lastUserIdRef = useRef<string | null>(null);
  isLockedRef.current = isLocked;

  const clearLockState = useCallback((targetUserId?: string) => {
    const idToClear = targetUserId || lastUserIdRef.current || userId;
    if (idToClear) {
      writeStoredLockFlag(idToClear, false);
      writeStoredFailedAttempts(idToClear, 0);
    }
    setIsLocked(false);
    isLockedRef.current = false;
    setFailedUnlockAttempts(0);
    lastActivityRef.current = Date.now();
    setLastActivity(Date.now());
  }, [userId]);

  const setInactivityTimeoutMinutes = (mins: number) => {
    setInactivityTimeoutMinutesState(mins);
    try {
      localStorage.setItem(TIMEOUT_STORAGE_KEY, mins.toString());
    } catch {
      // Ignore storage errors
    }
    lastActivityRef.current = Date.now();
    setLastActivity(Date.now());
  };

  // Restore lock state on refresh ONLY if the session was already locked for this user.
  // Normal refreshes while unlocked remain unlocked.
  useEffect(() => {
    if (authLoading) return;

    if (userId) {
      lastUserIdRef.current = userId;
      if (readStoredLockFlag(userId)) {
        const storedAttempts = readStoredFailedAttempts(userId);
        setIsLocked(true);
        isLockedRef.current = true;
        setFailedUnlockAttempts(storedAttempts);
      } else {
        setIsLocked(false);
        isLockedRef.current = false;
        setFailedUnlockAttempts(0);
        lastActivityRef.current = Date.now();
        setLastActivity(Date.now());
      }
      return;
    }

    // User signed out: clear previous user's lock state so next login starts unlocked
    if (lastUserIdRef.current) {
      writeStoredLockFlag(lastUserIdRef.current, false);
      writeStoredFailedAttempts(lastUserIdRef.current, 0);
      lastUserIdRef.current = null;
    }
    setIsLocked(false);
    isLockedRef.current = false;
    setFailedUnlockAttempts(0);
  }, [userId, authLoading]);

  const lockNow = useCallback(() => {
    if (!isLockedRef.current && user) {
      writeStoredLockFlag(user.id, true);
      writeStoredFailedAttempts(user.id, 0);
      setFailedUnlockAttempts(0);
      setIsLocked(true);
      isLockedRef.current = true;
      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email || 'user',
        actorRole: profile?.role || 'user',
        action: 'SESSION_LOCK_ACTIVATED',
        category: 'security_policy',
        severity: 'info',
        resourceType: 'session',
        resourceId: user.id,
        details: { reason: 'User lock or inactivity timeout reached' }
      });
    }
  }, [user, profile]);

  const unlockSession = async (providedSecret?: string): Promise<UnlockResult> => {
    const trimmed = (providedSecret ?? '').trim();
    if (!trimmed) {
      return {
        success: false,
        status: 'empty',
        message: 'Please enter your password to resume.',
        remainingAttempts: Math.max(0, MAX_FAILED_UNLOCK_ATTEMPTS - failedUnlockAttempts)
      };
    }

    // Fail closed if account email is missing
    if (!user?.email) {
      if (user?.id) {
        logSecurityEvent({
          actorId: user.id,
          actorEmail: 'unknown',
          actorRole: profile?.role || 'user',
          action: 'SESSION_LOCKOUT_SIGN_OUT',
          category: 'authentication',
          severity: 'critical',
          resourceType: 'session',
          resourceId: user.id,
          details: { reason: 'missing_user_email_during_reauth' }
        });
      }
      clearLockState();
      await signOut();
      return {
        success: false,
        status: 'error',
        message: 'Unable to verify your account email. Please sign in again.'
      };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: providedSecret ?? ''
      });

      if (error || !data?.user || data.user.id !== user.id) {
        const shouldCountAttempt = !error || isInvalidCredentialError(error);

        if (!shouldCountAttempt) {
          return {
            success: false,
            status: 'error',
            message: error?.message || 'Unable to verify your password right now. Please try again.',
            remainingAttempts: Math.max(0, MAX_FAILED_UNLOCK_ATTEMPTS - failedUnlockAttempts)
          };
        }

        const nextAttempts = Math.min(MAX_FAILED_UNLOCK_ATTEMPTS, readStoredFailedAttempts(user.id) + 1);
        setFailedUnlockAttempts(nextAttempts);
        writeStoredFailedAttempts(user.id, nextAttempts);

        if (nextAttempts >= MAX_FAILED_UNLOCK_ATTEMPTS) {
          await logSecurityEvent({
            actorId: user.id,
            actorEmail: user.email,
            actorRole: profile?.role || 'user',
            action: 'SESSION_LOCKOUT_SIGN_OUT',
            category: 'authentication',
            severity: 'critical',
            resourceType: 'session',
            resourceId: user.id,
            details: {
              attemptNumber: nextAttempts,
              maxAttempts: MAX_FAILED_UNLOCK_ATTEMPTS,
              reason: 'max_failed_unlock_attempts_reached'
            }
          });
          setLoginNotice(
            'lockout',
            `Your session was automatically signed out after ${MAX_FAILED_UNLOCK_ATTEMPTS} failed unlock attempts. Please sign in again.`
          );
          clearLockState(user.id);
          await signOut();
          return {
            success: false,
            status: 'locked_out',
            message: 'Maximum attempts reached. Signing you out...',
            remainingAttempts: 0
          };
        }

        const remaining = MAX_FAILED_UNLOCK_ATTEMPTS - nextAttempts;
        logSecurityEvent({
          actorId: user.id,
          actorEmail: user.email,
          actorRole: profile?.role || 'user',
          action: 'SESSION_UNLOCK_FAILED',
          category: 'authentication',
          severity: 'warn',
          resourceType: 'session',
          resourceId: user.id,
          details: {
            attemptNumber: nextAttempts,
            maxAttempts: MAX_FAILED_UNLOCK_ATTEMPTS,
            remainingAttempts: remaining
          }
        });

        return {
          success: false,
          status: 'invalid_password',
          message: `Incorrect password. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining before automatic sign-out.`,
          remainingAttempts: remaining
        };
      }

      // Successful server-side password verification
      clearLockState(user.id);
      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: profile?.role || 'user',
        action: 'SESSION_LOCK_DISENGAGED',
        category: 'security_policy',
        severity: 'info',
        resourceType: 'session',
        resourceId: user.id,
        details: { reason: 'User verified account password to unlock session' }
      });

      return {
        success: true,
        status: 'unlocked',
        remainingAttempts: MAX_FAILED_UNLOCK_ATTEMPTS
      };
    } catch {
      return {
        success: false,
        status: 'error',
        message: 'Unable to reach the authentication service. Please check your connection and try again.',
        remainingAttempts: Math.max(0, MAX_FAILED_UNLOCK_ATTEMPTS - failedUnlockAttempts)
      };
    }
  };

  // Activity tracking listeners
  const recordActivity = useCallback(() => {
    if (!isLockedRef.current) {
      lastActivityRef.current = Date.now();
    }
  }, []);

  useEffect(() => {
    if (!user) return;

    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    const handler = () => recordActivity();

    events.forEach(evt => window.addEventListener(evt, handler, { passive: true }));

    // Periodic heartbeat to evaluate timeout
    const interval = setInterval(() => {
      if (isLockedRef.current || !user || inactivityTimeoutMinutes <= 0) return;

      const elapsedMs = Date.now() - lastActivityRef.current;
      const timeoutMs = inactivityTimeoutMinutes * 60 * 1000;
      const remainingSecs = Math.max(0, Math.ceil((timeoutMs - elapsedMs) / 1000));

      setRemainingSecondsBeforeLock(remainingSecs);

      if (elapsedMs >= timeoutMs) {
        lockNow();
      }
    }, 1000);

    return () => {
      events.forEach(evt => window.removeEventListener(evt, handler));
      clearInterval(interval);
    };
  }, [user, inactivityTimeoutMinutes, lockNow, recordActivity]);

  const remainingUnlockAttempts = Math.max(0, MAX_FAILED_UNLOCK_ATTEMPTS - failedUnlockAttempts);

  return (
    <SessionSecurityContext.Provider value={{
      isLocked,
      lockNow,
      unlockSession,
      clearLockState,
      failedUnlockAttempts,
      maxFailedAttempts: MAX_FAILED_UNLOCK_ATTEMPTS,
      remainingUnlockAttempts,
      inactivityTimeoutMinutes,
      setInactivityTimeoutMinutes,
      lastActivityTimestamp: lastActivity,
      remainingSecondsBeforeLock
    }}>
      {children}
    </SessionSecurityContext.Provider>
  );
};

export const useSessionSecurity = () => {
  const context = useContext(SessionSecurityContext);
  if (!context) {
    throw new Error('useSessionSecurity must be used within a SessionSecurityProvider');
  }
  return context;
};
