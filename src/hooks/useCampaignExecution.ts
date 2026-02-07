import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import type { Lead } from "./useLeads";
import { useAuth } from "./useAuth";

interface SendBulkParams {
  leads: Lead[];
  messageTemplate: string;
  channel: "whatsapp" | "email";
  subjectTemplate?: string;
}

interface SendResult {
  leadId: string;
  leadName: string;
  success: boolean;
  error?: string;
}

export function useCampaignExecution(campaignId?: string) {
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<SendResult[]>([]);
  const [isExecuting, setIsExecuting] = useState(false);
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const personalizeText = (template: string, lead: Lead) => {
    return template
      .replace(/\{\{name\}\}/g, lead.name.split(" ")[0])
      .replace(/\{\{company\}\}/g, lead.company || "your company")
      .replace(/\{\{role\}\}/g, lead.role || "");
  };

  const executeCampaign = useMutation({
    mutationFn: async ({ leads, messageTemplate, channel, subjectTemplate }: SendBulkParams) => {
      setIsExecuting(true);
      setProgress(0);
      setResults([]);

      const newResults: SendResult[] = [];
      const eligibleLeads = leads.filter((lead) => {
        if (channel === "whatsapp") return lead.phone && lead.phone.trim() !== "";
        if (channel === "email") return lead.email && lead.email.trim() !== "";
        return false;
      });

      if (eligibleLeads.length === 0) {
        throw new Error(`No leads with ${channel === "whatsapp" ? "phone numbers" : "email addresses"} found`);
      }

      for (let i = 0; i < eligibleLeads.length; i++) {
        const lead = eligibleLeads[i];
        const personalizedMessage = personalizeText(messageTemplate, lead);

        try {
          if (channel === "whatsapp") {
            const result = await api.sendWhatsApp({
              to: lead.phone!,
              message: personalizedMessage,
              leadId: lead.id,
            });

            newResults.push({
              leadId: lead.id,
              leadName: lead.name,
              success: result.success,
            });
          } else if (channel === "email") {
            const personalizedSubject = subjectTemplate 
              ? personalizeText(subjectTemplate, lead) 
              : `Message for ${lead.name.split(" ")[0]}`;

            const result = await api.sendEmail({
              to: lead.email!,
              subject: personalizedSubject,
              body: personalizedMessage,
              leadId: lead.id,
              campaignId,
            });

            newResults.push({
              leadId: lead.id,
              leadName: lead.name,
              success: result.success,
            });
          }
        } catch (error) {
          newResults.push({
            leadId: lead.id,
            leadName: lead.name,
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }

        setProgress(((i + 1) / eligibleLeads.length) * 100);
        setResults([...newResults]);

        // Rate limiting delay
        if (i < eligibleLeads.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }

      setIsExecuting(false);
      queryClient.invalidateQueries({ queryKey: ["message-logs"] });

      const successCount = newResults.filter((r) => r.success).length;

      if (successCount > 0) {
        toast.success(`${successCount}/${eligibleLeads.length} messages sent successfully`);
      }

      return {
        total: eligibleLeads.length,
        success: successCount,
        failed: eligibleLeads.length - successCount,
      };
    },
  });

  return {
    executeCampaign,
    progress,
    results,
    isExecuting,
    reset: () => {
      setProgress(0);
      setResults([]);
      setIsExecuting(false);
    },
  };
}
