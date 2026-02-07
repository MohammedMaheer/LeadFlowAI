import { useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { toast } from "sonner";

interface SendEmailParams {
  to: string;
  subject: string;
  body: string;
  leadId?: string;
  leadName?: string;
}

interface EmailResponse {
  success: boolean;
  message?: string;
  messageId?: string;
  recipient?: string;
  error?: string;
}

export function useEmail() {
  const queryClient = useQueryClient();

  const sendEmail = useMutation({
    mutationFn: async (params: SendEmailParams): Promise<EmailResponse> => {
      const data = await api.sendEmail({
        to: params.to,
        subject: params.subject,
        body: params.body,
        leadId: params.leadId,
      });
      return data as EmailResponse;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["message-logs"] });
      toast.success("Email sent!", {
        description: `Email delivered to ${data.recipient || 'recipient'}`,
      });
    },
    onError: (error) => {
      toast.error("Failed to send email", {
        description: error instanceof Error ? error.message : "Unknown error",
      });
    },
  });

  return {
    sendEmail: sendEmail.mutateAsync,
    isSending: sendEmail.isPending,
  };
}
