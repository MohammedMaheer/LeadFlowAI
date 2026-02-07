import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "./useAuth";
import type { Lead } from "./useLeads";

export interface CampaignTemplate {
  id: string;
  campaign_id: string;
  step_number: number;
  subject: string;
  body: string;
  delay_days: number;
  channel: string;
  is_ai_generated: boolean;
}

export interface CampaignLead {
  id: string;
  campaign_id: string;
  lead_id: string;
  status: string;
  current_step: number;
  lead?: Lead;
}

export interface CampaignDetails {
  id: string;
  user_id: string;
  name: string;
  type: string;
  status: string;
  leads_count: number;
  response_rate: number | null;
  steps: number;
  current_step: number;
  created_at: string;
  updated_at: string;
  templates: CampaignTemplate[];
  campaign_leads: CampaignLead[];
}

export function useCampaignDetails(campaignId: string | null) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["campaign-details", campaignId],
    queryFn: async () => {
      if (!campaignId || !user) return null;
      const data = await api.getCampaignDetails(campaignId);
      return data as CampaignDetails;
    },
    enabled: !!campaignId && !!user,
  });
}

export function useUpdateCampaignDetails() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      campaignId,
      name,
      type,
      status,
    }: {
      campaignId: string;
      name: string;
      type: string;
      status: string;
    }) => {
      const data = await api.updateCampaign(campaignId, { name, type, status });
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["campaign-details", data.id] });
    },
  });
}

export function useUpdateCampaignTemplate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      templateId,
      campaignId,
      subject,
      body,
      delay_days,
    }: {
      templateId: string;
      campaignId: string;
      subject: string;
      body: string;
      delay_days: number;
    }) => {
      const data = await api.updateCampaignTemplate(campaignId, templateId, { subject, body, delay_days });
      return { data, campaignId };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["campaign-details", result.campaignId] });
    },
  });
}

export function useRemoveLeadFromCampaign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      campaignLeadId,
      campaignId,
    }: {
      campaignLeadId: string;
      campaignId: string;
    }) => {
      await api.removeLeadFromCampaign(campaignId, campaignLeadId);
      return { campaignId };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["campaign-details", result.campaignId] });
    },
  });
}
