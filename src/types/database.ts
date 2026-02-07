/**
 * Database Types for LeadFlow AI
 * These types mirror the SQLite schema in the backend
 */

export interface User {
  id: string;
  email: string;
  fullName?: string;
  avatarUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Lead {
  id: string;
  userId: string;
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  role?: string;
  linkedinUrl?: string;
  industry?: string;
  location?: string;
  source?: string;
  status: 'new' | 'contacted' | 'qualified' | 'converted' | 'lost';
  aiScore?: number;
  aiScoreReason?: string;
  notes?: string;
  tags?: string[];
  isStarred: boolean;
  lastContactedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Campaign {
  id: string;
  userId: string;
  name: string;
  description?: string;
  status: 'draft' | 'active' | 'paused' | 'completed';
  channel: 'email' | 'whatsapp' | 'linkedin';
  startDate?: string;
  endDate?: string;
  createdAt: string;
  updatedAt: string;
  // Computed fields from joins
  leadsCount?: number;
  templatesCount?: number;
}

export interface CampaignTemplate {
  id: string;
  campaignId: string;
  name: string;
  subject?: string;
  body: string;
  stepOrder: number;
  delayDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignLead {
  id: string;
  campaignId: string;
  leadId: string;
  status: 'pending' | 'active' | 'completed' | 'opted_out';
  currentStep: number;
  lastContactedAt?: string;
  nextFollowupAt?: string;
  respondedAt?: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields
  lead?: Lead;
}

export interface EmailTemplate {
  id: string;
  userId: string;
  name: string;
  subject: string;
  body: string;
  category?: string;
  useCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUp {
  id: string;
  userId: string;
  leadId: string;
  title: string;
  description?: string;
  dueDate: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'completed' | 'cancelled';
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields
  lead?: Lead;
}

export interface Activity {
  id: string;
  userId: string;
  leadId?: string;
  type: string;
  title: string;
  description?: string;
  createdAt: string;
  // Joined fields
  lead?: Lead;
}

export interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  body?: string;
  isRead: boolean;
  link?: string;
  createdAt: string;
}

export interface MessageLog {
  id: string;
  userId: string;
  leadId?: string;
  campaignId?: string;
  channel: 'email' | 'whatsapp' | 'linkedin';
  recipient: string;
  subject?: string;
  body: string;
  status: 'pending' | 'sent' | 'delivered' | 'failed' | 'opened' | 'clicked';
  externalId?: string;
  trackingId?: string;
  opensCount: number;
  clicksCount: number;
  firstOpenedAt?: string;
  sentAt?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields
  lead?: Lead;
  campaign?: Campaign;
}

export interface EmailTrackingEvent {
  id: string;
  messageLogId: string;
  eventType: 'open' | 'click' | 'bounce' | 'unsubscribe';
  url?: string;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
}

// API Response types
export interface AuthResponse {
  user: User;
  session: {
    access_token: string;
    token_type: string;
    expires_in: number;
  };
}

export interface DashboardStats {
  totalLeads: number;
  activeLeads: number;
  totalCampaigns: number;
  activeCampaigns: number;
  emailsSent: number;
  messagesThisWeek: number;
  conversionRate: number;
  followUpsDue: number;
}

export interface AILeadFinderResult {
  leads: Lead[];
  total: number;
  searchParams: Record<string, any>;
}

export interface AIScoreResult {
  score: number;
  category: 'hot' | 'warm' | 'cold';
  reasoning: string;
}

export interface CampaignTrackingStats {
  campaignId: string;
  totalMessages: number;
  sent: number;
  delivered: number;
  failed: number;
  totalOpens: number;
  totalClicks: number;
  uniqueOpens: number;
  uniqueClicks: number;
  openRate: number;
  clickRate: number;
}
