import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "./useAuth";

interface TrackingEvent {
  id: string;
  message_log_id: string;
  event_type: "open" | "click";
  url: string | null;
  user_agent: string | null;
  ip_address: string | null;
  created_at: string;
}

interface MessageWithTracking {
  id: string;
  recipient: string;
  subject: string | null;
  status: string;
  sent_at: string;
  opens_count: number;
  clicks_count: number;
  first_opened_at: string | null;
  tracking_id: string | null;
}

interface CampaignTrackingStats {
  totalSent: number;
  totalOpens: number;
  totalClicks: number;
  uniqueOpens: number;
  uniqueClicks: number;
  openRate: number;
  clickRate: number;
  clickToOpenRate: number;
}

export function useMessageTrackingEvents(messageLogId: string | null) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["email-tracking-events", messageLogId],
    queryFn: async (): Promise<TrackingEvent[]> => {
      if (!messageLogId) return [];
      const data = await api.getTrackingEvents(messageLogId);
      return data as TrackingEvent[];
    },
    enabled: !!user && !!messageLogId,
  });
}

export function useMessagesWithTracking(campaignId?: string) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["messages-with-tracking", campaignId],
    queryFn: async (): Promise<MessageWithTracking[]> => {
      const data = await api.getMessagesWithTracking(campaignId);
      return (data || []) as MessageWithTracking[];
    },
    enabled: !!user,
  });
}

export function useCampaignTrackingStats(campaignId: string | null) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["campaign-tracking-stats", campaignId],
    queryFn: async (): Promise<CampaignTrackingStats> => {
      if (!campaignId) {
        return {
          totalSent: 0,
          totalOpens: 0,
          totalClicks: 0,
          uniqueOpens: 0,
          uniqueClicks: 0,
          openRate: 0,
          clickRate: 0,
          clickToOpenRate: 0,
        };
      }

      const data = await api.getCampaignTrackingStats(campaignId);
      return data as CampaignTrackingStats;
    },
    enabled: !!user && !!campaignId,
  });
}
