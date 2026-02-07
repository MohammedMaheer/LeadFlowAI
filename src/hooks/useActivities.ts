import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api";
import { useAuth } from "./useAuth";

export type ActivityType = "email_open" | "link_click" | "reply" | "view" | "call" | "meeting" | "note" | "lead_created" | "email_sent" | "whatsapp_sent" | "followup_scheduled" | "followup_completed" | "bulk_import" | "campaign_created";

export interface Activity {
  id: string;
  user_id: string;
  lead_id: string | null;
  type: ActivityType;
  title: string;
  description: string | null;
  created_at: string;
  lead_name?: string;
  lead_company?: string;
}

export function useActivities(limit?: number) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["activities", user?.id, limit],
    queryFn: async () => {
      if (!user) return [];
      return api.getActivities(limit || 50) as Promise<Activity[]>;
    },
    enabled: !!user,
  });
}
