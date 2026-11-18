import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

const CONSENT_KEY_PREFIX = 'moneyguia_gemini_free_tier_consent:';

function consentKey(userId: string) {
  return `${CONSENT_KEY_PREFIX}${userId}`;
}

function hasConsent(userId: string) {
  return sessionStorage.getItem(consentKey(userId)) === 'accepted';
}

export function useGeminiFreeTierConsent(userId?: string) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const pendingAction = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!userId) return;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') {
        sessionStorage.removeItem(consentKey(userId));
        pendingAction.current = null;
        setIsDialogOpen(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [userId]);

  const requestConsent = useCallback((action: () => void) => {
    if (!userId) return;
    if (hasConsent(userId)) {
      action();
      return;
    }
    pendingAction.current = action;
    setIsDialogOpen(true);
  }, [userId]);

  const acceptConsent = useCallback(() => {
    if (!userId) return;
    sessionStorage.setItem(consentKey(userId), 'accepted');
    setIsDialogOpen(false);
    const action = pendingAction.current;
    pendingAction.current = null;
    action?.();
  }, [userId]);

  const cancelConsent = useCallback(() => {
    pendingAction.current = null;
    setIsDialogOpen(false);
  }, []);

  return {
    isDialogOpen,
    setIsDialogOpen,
    requestConsent,
    acceptConsent,
    cancelConsent,
  };
}
