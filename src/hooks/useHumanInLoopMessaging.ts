import { useState, useCallback } from 'react';
import api from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

export type MessageChannel = 'whatsapp' | 'email' | 'linkedin' | 'sms';
export type OutcomeStatus = 'no_response' | 'replied' | 'positive' | 'negative' | 'meeting_booked' | 'unsubscribed';

interface PreparedMessage {
  messageLogId: string;
  deepLinkUrl: string;
  instructions: string;
  message: string;
  subject?: string;
  lead: {
    id: string;
    name: string;
    company?: string;
    email?: string;
    phone?: string;
  };
}

interface UseHumanInLoopMessagingReturn {
  // State
  preparedMessage: PreparedMessage | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  prepareMessage: (params: {
    leadId: string;
    channel: MessageChannel;
    templateId?: string;
    customMessage?: string;
    campaignId?: string;
  }) => Promise<PreparedMessage | null>;

  openDeepLink: () => void;
  confirmSent: (actualMessage?: string) => Promise<void>;
  recordOutcome: (outcome: {
    status: OutcomeStatus;
    responseText?: string;
    notes?: string;
  }) => Promise<void>;

  reset: () => void;

  // Quick deep link generation (without message log)
  getQuickDeepLink: (params: {
    channel: MessageChannel;
    phone?: string;
    email?: string;
    linkedinUrl?: string;
    message: string;
    subject?: string;
  }) => Promise<{ url: string; instructions: string } | null>;
}

/**
 * Hook for human-in-the-loop messaging workflow
 * 
 * Flow:
 * 1. prepareMessage() - AI generates message, creates deep link
 * 2. openDeepLink() - Opens native app with pre-filled message
 * 3. confirmSent() - User confirms they sent the message
 * 4. recordOutcome() - User records the response/outcome
 */
export function useHumanInLoopMessaging(): UseHumanInLoopMessagingReturn {
  const { toast } = useToast();
  const [preparedMessage, setPreparedMessage] = useState<PreparedMessage | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const prepareMessage = useCallback(async (params: {
    leadId: string;
    channel: MessageChannel;
    templateId?: string;
    customMessage?: string;
    campaignId?: string;
  }): Promise<PreparedMessage | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const result = await api.prepareMessage(params);
      setPreparedMessage(result);
      
      toast({
        title: 'Message Ready',
        description: `Click the button to open ${params.channel} with your pre-filled message.`,
      });

      return result;
    } catch (err: any) {
      const message = err.message || 'Failed to prepare message';
      setError(message);
      toast({
        title: 'Error',
        description: message,
        variant: 'destructive',
      });
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  const openDeepLink = useCallback(() => {
    if (!preparedMessage) {
      toast({
        title: 'No message prepared',
        description: 'Please prepare a message first.',
        variant: 'destructive',
      });
      return;
    }

    // Mark the deep link as opened
    api.markDeepLinkOpened(preparedMessage.messageLogId).catch(console.error);

    // Open the deep link
    window.open(preparedMessage.deepLinkUrl, '_blank');

    toast({
      title: 'Opening App',
      description: preparedMessage.instructions,
    });
  }, [preparedMessage, toast]);

  const confirmSent = useCallback(async (actualMessage?: string) => {
    if (!preparedMessage) {
      throw new Error('No message prepared');
    }

    setIsLoading(true);
    try {
      await api.confirmMessageSent(preparedMessage.messageLogId, actualMessage);
      
      toast({
        title: 'Message Confirmed',
        description: 'Great! Remember to record the outcome when you get a response.',
      });
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err.message || 'Failed to confirm message',
        variant: 'destructive',
      });
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [preparedMessage, toast]);

  const recordOutcome = useCallback(async (outcome: {
    status: OutcomeStatus;
    responseText?: string;
    notes?: string;
  }) => {
    if (!preparedMessage) {
      throw new Error('No message prepared');
    }

    setIsLoading(true);
    try {
      await api.recordMessageOutcome(preparedMessage.messageLogId, outcome);
      
      const outcomeMessages: Record<OutcomeStatus, string> = {
        no_response: 'No response recorded. We\'ll suggest a follow-up.',
        replied: 'Response recorded! Keep the conversation going.',
        positive: 'Great news! This lead is moving forward.',
        negative: 'Noted. We\'ll adjust our approach.',
        meeting_booked: 'Excellent! Meeting booked - great work!',
        unsubscribed: 'Lead unsubscribed. They won\'t receive more messages.',
      };

      toast({
        title: 'Outcome Recorded',
        description: outcomeMessages[outcome.status],
      });

      // Reset after recording outcome
      setPreparedMessage(null);
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err.message || 'Failed to record outcome',
        variant: 'destructive',
      });
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [preparedMessage, toast]);

  const reset = useCallback(() => {
    setPreparedMessage(null);
    setError(null);
  }, []);

  const getQuickDeepLink = useCallback(async (params: {
    channel: MessageChannel;
    phone?: string;
    email?: string;
    linkedinUrl?: string;
    message: string;
    subject?: string;
  }): Promise<{ url: string; instructions: string } | null> => {
    try {
      return await api.getDeepLink(params);
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err.message || 'Failed to generate deep link',
        variant: 'destructive',
      });
      return null;
    }
  }, [toast]);

  return {
    preparedMessage,
    isLoading,
    error,
    prepareMessage,
    openDeepLink,
    confirmSent,
    recordOutcome,
    reset,
    getQuickDeepLink,
  };
}
