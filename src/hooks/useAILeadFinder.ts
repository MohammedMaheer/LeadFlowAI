import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import api from "@/lib/api";

export interface AISearchParams {
  jobTitle?: string;
  industry?: string;
  location?: string;
  companySize?: string;
  keywords?: string;
  count?: number;
}

export interface AIGeneratedLead {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: string;
  company: string;
  industry: string;
  location: string;
  headline: string;
  companySize: string;
  score: number;
  scoreCategory: "hot" | "warm" | "cold";
  reasoning: string;
  source: string;
}

export interface AILeadFinderResult {
  leads: AIGeneratedLead[];
  total: number;
  searchParams: AISearchParams;
}

export function useAILeadFinder() {
  const [selectedLeads, setSelectedLeads] = useState<Set<string>>(new Set());

  const searchMutation = useMutation({
    mutationFn: async (params: AISearchParams): Promise<AILeadFinderResult> => {
      return api.findLeads(params);
    },
  });

  const toggleLead = (leadId: string) => {
    setSelectedLeads((prev) => {
      const next = new Set(prev);
      if (next.has(leadId)) {
        next.delete(leadId);
      } else {
        next.add(leadId);
      }
      return next;
    });
  };

  const selectAll = (leads: AIGeneratedLead[]) => {
    setSelectedLeads(new Set(leads.map((l) => l.id)));
  };

  const clearSelection = () => {
    setSelectedLeads(new Set());
  };

  return {
    search: searchMutation.mutateAsync,
    isSearching: searchMutation.isPending,
    results: searchMutation.data,
    error: searchMutation.error,
    selectedLeads,
    toggleLead,
    selectAll,
    clearSelection,
  };
}