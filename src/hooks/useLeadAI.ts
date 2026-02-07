import { useMutation } from "@tanstack/react-query";
import api from "@/lib/api";

interface LeadData {
  name: string;
  role?: string | null;
  company?: string | null;
  email?: string | null;
  notes?: string | null;
  score?: string;
  score_value?: number;
}

export function useGenerateLeadSummary() {
  return useMutation({
    mutationFn: async (lead: LeadData): Promise<string> => {
      const { content } = await api.generateLeadSummary(lead);
      return content || "";
    },
  });
}

export function useScoreLead() {
  return useMutation({
    mutationFn: async (lead: LeadData): Promise<{ score: number; category: "hot" | "warm" | "cold"; reasoning: string }> => {
      const result = await api.scoreLead(lead);
      return {
        score: result.score || 50,
        category: (result.category as "hot" | "warm" | "cold") || "warm",
        reasoning: result.reasoning || "",
      };
    },
  });
}

export function useSuggestOutreach() {
  return useMutation({
    mutationFn: async ({ lead, channel }: { lead: LeadData; channel?: string }): Promise<string> => {
      const { content } = await api.suggestOutreach(lead, channel);
      return content || "";
    },
  });
}
