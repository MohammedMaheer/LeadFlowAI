import { useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { toast } from "sonner";

interface SendWhatsAppParams {
  to: string;
  message: string;
  leadId?: string;
  leadName?: string;
}

interface WhatsAppResponse {
  success: boolean;
  message?: string;
  messageId?: string;
  recipient?: string;
  preview?: string;
  error?: string;
}

export function useWhatsApp() {
  const queryClient = useQueryClient();

  const sendMessage = useMutation({
    mutationFn: async (params: SendWhatsAppParams): Promise<WhatsAppResponse> => {
      const data = await api.sendWhatsApp({
        to: params.to,
        message: params.message,
        leadId: params.leadId,
      });
      return data as WhatsAppResponse;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["message-logs"] });
      toast.success("Message sent!", {
        description: `WhatsApp message delivered to ${data.recipient || 'recipient'}`,
      });
    },
    onError: (error) => {
      toast.error("Failed to send", {
        description: error instanceof Error ? error.message : "Unknown error",
      });
    },
  });

  return {
    sendMessage: sendMessage.mutateAsync,
    isSending: sendMessage.isPending,
  };
}
