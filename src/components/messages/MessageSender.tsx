import { useState } from 'react';
import { MessageCircle, Mail, Linkedin, MessageSquare, ExternalLink, Check, X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { useHumanInLoopMessaging, MessageChannel, OutcomeStatus } from '@/hooks/useHumanInLoopMessaging';

interface Lead {
  id: string;
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  linkedin_url?: string;
}

interface MessageSenderProps {
  lead: Lead;
  campaignId?: string;
  onMessageSent?: () => void;
}

const channelConfig: Record<MessageChannel, { icon: React.ElementType; label: string; color: string }> = {
  whatsapp: { icon: MessageCircle, label: 'WhatsApp', color: 'bg-green-500 hover:bg-green-600' },
  email: { icon: Mail, label: 'Email', color: 'bg-blue-500 hover:bg-blue-600' },
  linkedin: { icon: Linkedin, label: 'LinkedIn', color: 'bg-blue-700 hover:bg-blue-800' },
  sms: { icon: MessageSquare, label: 'SMS', color: 'bg-purple-500 hover:bg-purple-600' },
};

const outcomeOptions: { value: OutcomeStatus; label: string; description: string }[] = [
  { value: 'no_response', label: 'No Response', description: 'Haven\'t heard back yet' },
  { value: 'replied', label: 'Replied', description: 'Got a response (neutral)' },
  { value: 'positive', label: 'Positive', description: 'Interested, wants to learn more' },
  { value: 'negative', label: 'Not Interested', description: 'Declined or not a fit' },
  { value: 'meeting_booked', label: 'Meeting Booked', description: 'Scheduled a call or meeting' },
  { value: 'unsubscribed', label: 'Unsubscribed', description: 'Asked not to be contacted' },
];

export function MessageSender({ lead, campaignId, onMessageSent }: MessageSenderProps) {
  const {
    preparedMessage,
    isLoading,
    prepareMessage,
    openDeepLink,
    confirmSent,
    recordOutcome,
    reset,
  } = useHumanInLoopMessaging();

  const [selectedChannel, setSelectedChannel] = useState<MessageChannel | null>(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [showOutcomeDialog, setShowOutcomeDialog] = useState(false);
  const [selectedOutcome, setSelectedOutcome] = useState<OutcomeStatus>('no_response');
  const [outcomeNotes, setOutcomeNotes] = useState('');

  const availableChannels: MessageChannel[] = [];
  if (lead.phone) availableChannels.push('whatsapp', 'sms');
  if (lead.email) availableChannels.push('email');
  if (lead.linkedin_url) availableChannels.push('linkedin');

  const handleChannelSelect = async (channel: MessageChannel) => {
    setSelectedChannel(channel);
    await prepareMessage({
      leadId: lead.id,
      channel,
      campaignId,
    });
  };

  const handleOpenDeepLink = () => {
    openDeepLink();
    // Show confirm dialog after a short delay
    setTimeout(() => setShowConfirmDialog(true), 1000);
  };

  const handleConfirmSent = async () => {
    await confirmSent();
    setShowConfirmDialog(false);
    setShowOutcomeDialog(true);
  };

  const handleConfirmNotSent = () => {
    setShowConfirmDialog(false);
    reset();
    setSelectedChannel(null);
  };

  const handleRecordOutcome = async () => {
    await recordOutcome({
      status: selectedOutcome,
      notes: outcomeNotes || undefined,
    });
    setShowOutcomeDialog(false);
    setSelectedChannel(null);
    setSelectedOutcome('no_response');
    setOutcomeNotes('');
    onMessageSent?.();
  };

  const handleSkipOutcome = () => {
    setShowOutcomeDialog(false);
    setSelectedChannel(null);
    reset();
    onMessageSent?.();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Message {lead.name}</CardTitle>
        <CardDescription>
          AI will prepare your message. You send it manually via your preferred app.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Channel Selection */}
        {!preparedMessage && (
          <div className="flex flex-wrap gap-2">
            {availableChannels.map((channel) => {
              const config = channelConfig[channel];
              const Icon = config.icon;
              return (
                <Button
                  key={channel}
                  variant="outline"
                  className={selectedChannel === channel ? config.color + ' text-white' : ''}
                  onClick={() => handleChannelSelect(channel)}
                  disabled={isLoading}
                >
                  {isLoading && selectedChannel === channel ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Icon className="h-4 w-4 mr-2" />
                  )}
                  {config.label}
                </Button>
              );
            })}
          </div>
        )}

        {/* Prepared Message Preview */}
        {preparedMessage && (
          <div className="space-y-4">
            <div className="p-4 bg-muted rounded-lg">
              {preparedMessage.subject && (
                <p className="font-medium mb-2">Subject: {preparedMessage.subject}</p>
              )}
              <p className="whitespace-pre-wrap text-sm">{preparedMessage.message}</p>
            </div>

            <div className="flex gap-2">
              <Button 
                onClick={handleOpenDeepLink}
                className={channelConfig[selectedChannel!].color + ' text-white flex-1'}
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                Open {channelConfig[selectedChannel!].label}
              </Button>
              <Button variant="outline" onClick={() => { reset(); setSelectedChannel(null); }}>
                Cancel
              </Button>
            </div>

            <p className="text-xs text-muted-foreground text-center">
              {preparedMessage.instructions}
            </p>
          </div>
        )}

        {availableChannels.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No contact methods available. Add phone, email, or LinkedIn URL to enable messaging.
          </p>
        )}
      </CardContent>

      {/* Confirm Sent Dialog */}
      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Did you send the message?</DialogTitle>
            <DialogDescription>
              Confirm whether you sent the message to {lead.name}.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={handleConfirmNotSent}>
              <X className="h-4 w-4 mr-2" />
              No, I didn't
            </Button>
            <Button onClick={handleConfirmSent}>
              <Check className="h-4 w-4 mr-2" />
              Yes, I sent it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Record Outcome Dialog */}
      <Dialog open={showOutcomeDialog} onOpenChange={setShowOutcomeDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Outcome</DialogTitle>
            <DialogDescription>
              How did {lead.name} respond? This helps AI improve future suggestions.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <RadioGroup value={selectedOutcome} onValueChange={(v) => setSelectedOutcome(v as OutcomeStatus)}>
              {outcomeOptions.map((option) => (
                <div key={option.value} className="flex items-start space-x-3 p-2 rounded hover:bg-muted">
                  <RadioGroupItem value={option.value} id={option.value} />
                  <Label htmlFor={option.value} className="flex-1 cursor-pointer">
                    <span className="font-medium">{option.label}</span>
                    <p className="text-xs text-muted-foreground">{option.description}</p>
                  </Label>
                </div>
              ))}
            </RadioGroup>

            <div>
              <Label htmlFor="notes">Notes (optional)</Label>
              <Textarea
                id="notes"
                placeholder="Any additional context about the response..."
                value={outcomeNotes}
                onChange={(e) => setOutcomeNotes(e.target.value)}
                rows={2}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleSkipOutcome}>
              Record Later
            </Button>
            <Button onClick={handleRecordOutcome} disabled={isLoading}>
              {isLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Save Outcome
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
