import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api";
import { useAuth } from "./useAuth";

export interface DashboardStats {
  totalLeads: number;
  hotLeads: number;
  warmLeads: number;
  coldLeads: number;
  activeCampaigns: number;
  unreadNotifications: number;
  messagesSent?: number;
  responseRate?: number;
}

export function useDashboardStats() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["dashboard-stats", user?.id],
    queryFn: async (): Promise<DashboardStats> => {
      if (!user) {
        return {
          totalLeads: 0,
          hotLeads: 0,
          warmLeads: 0,
          coldLeads: 0,
          activeCampaigns: 0,
          unreadNotifications: 0,
        };
      }

      return api.getDashboardStats();
    },
    enabled: !!user,
  });
}
