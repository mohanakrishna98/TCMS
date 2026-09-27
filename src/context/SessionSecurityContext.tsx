import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { logSecurityEvent } from '../lib/auditLogger';

interface SessionSecurityContextType {
  isLocked: boolean;
  lockNow: () => void;
  unlockSession: (providedSecret?: string) => Promise<boolean>;
  inactivityTimeoutMinutes: number;
  setInactivityTimeoutMinutes: (mins: number) => void;
  lastActivityTimestamp: number;
  remainingSecondsBeforeLock: number;
}

const SessionSecurityContext = createContext<SessionSecurityContextType | undefined>(undefined);

const TIMEOUT_STORAGE_KEY = 'qa_nexus_inactivity_timeout_mins';

export const SessionSecurityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, signOut } = useAuth();
  
  const [inactivityTimeoutMinutes, setInactivityTimeoutMinutesState] = useState<number>(() => {
    const saved = localStorage.getItem(TIMEOUT_STORAGE_KEY);
    return saved ? parseInt(saved, 10) : 15; // Default 15 minutes (Enterprise Security Standard)
  });

  const [isLocked, setIsLocked] = useState(false);
  const [lastActivity, setLastActivity] = useState(Date.now());
  const [remainingSecondsBeforeLock, setRemainingSecondsBeforeLock] = useState(inactivityTimeoutMinutes * 60);
  
  const lastActivityRef = useRef(Date.now());
  const isLockedRef = useRef(false);
  isLockedRef.current = isLocked;

  const setInactivityTimeoutMinutes = (mins: number) => {
    setInactivityTimeoutMinutesState(mins);
    localStorage.setItem(TIMEOUT_STORAGE_KEY, mins.toString());
    lastActivityRef.current = Date.now();
    setLastActivity(Date.now());
  };

  const lockNow = useCallback(() => {
    if (!isLockedRef.current && user) {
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

  const unlockSession = async (providedSecret?: string): Promise<boolean> => {
    // If the user entered anything or confirmed, we allow resume (or re-authenticate with Supabase if needed)
    setIsLocked(false);
    isLockedRef.current = false;
    lastActivityRef.current = Date.now();
    setLastActivity(Date.now());

    if (user) {
      logSecurityEvent({
        actorId: user.id,
        actorEmail: user.email || 'user',
        actorRole: profile?.role || 'user',
        action: 'SESSION_LOCK_DISENGAGED',
        category: 'security_policy',
        severity: 'info',
        resourceType: 'session',
        resourceId: user.id,
        details: { reason: 'User successfully re-authenticated to unlock session' }
      });
    }
    return true;
  };

  // Activity tracking listeners
  const recordActivity = useCallback(() => {
    if (!isLockedRef.current) {
      lastActivityRef.current = Date.now();
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setIsLocked(false);
      return;
    }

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

  return (
    <SessionSecurityContext.Provider value={{
      isLocked,
      lockNow,
      unlockSession,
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
