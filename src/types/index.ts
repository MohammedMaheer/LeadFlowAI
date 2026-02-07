/**
 * Type exports for LeadFlow AI
 * Centralized type definitions
 */

export * from './database';

// Re-export common utility types
export type { 
  Lead, 
  Campaign, 
  CampaignTemplate,
  CampaignLead,
  EmailTemplate, 
  FollowUp, 
  Activity, 
  Notification,
  MessageLog,
  User,
  DashboardStats,
  AIScoreResult,
  CampaignTrackingStats,
} from './database';
