/**
 * API Client for LeadFlow AI
 * Handles all communication with the backend server
 * Human-in-the-loop architecture - AI generates, human sends via deep links
 */

import { getApiBaseUrl } from './platform';

// Get the API URL based on platform (native vs web)
const API_URL = getApiBaseUrl();

interface RequestOptions extends RequestInit {
  body?: any;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

class ApiClient {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private isRefreshing = false;
  private refreshSubscribers: ((token: string) => void)[] = [];

  constructor() {
    // Try to restore tokens from localStorage
    const stored = localStorage.getItem('auth_tokens');
    if (stored) {
      try {
        const tokens = JSON.parse(stored);
        this.accessToken = tokens.accessToken;
        this.refreshToken = tokens.refreshToken;
      } catch {
        // Invalid stored data
      }
    }
  }

  setTokens(tokens: AuthTokens | null) {
    if (tokens) {
      this.accessToken = tokens.accessToken;
      this.refreshToken = tokens.refreshToken;
      localStorage.setItem('auth_tokens', JSON.stringify(tokens));
    } else {
      this.accessToken = null;
      this.refreshToken = null;
      localStorage.removeItem('auth_tokens');
    }
  }

  getAccessToken() {
    return this.accessToken;
  }

  isAuthenticated() {
    return !!this.accessToken;
  }

  private async refreshAccessToken(): Promise<string | null> {
    if (!this.refreshToken) return null;

    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: this.refreshToken }),
      });

      if (!response.ok) {
        this.setTokens(null);
        return null;
      }

      const data = await response.json();
      this.setTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken || this.refreshToken,
      });
      return data.accessToken;
    } catch {
      this.setTokens(null);
      return null;
    }
  }

  private subscribeTokenRefresh(cb: (token: string) => void) {
    this.refreshSubscribers.push(cb);
  }

  private onTokenRefreshed(token: string) {
    this.refreshSubscribers.forEach(cb => cb(token));
    this.refreshSubscribers = [];
  }

  private async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const url = `${API_URL}${endpoint}`;
    
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    }

    const config: RequestInit = {
      ...options,
      headers,
    };

    if (options.body && typeof options.body !== 'string') {
      config.body = JSON.stringify(options.body);
    }

    let response = await fetch(url, config);

    // Handle 401 unauthorized - try to refresh token
    if (response.status === 401 && this.refreshToken) {
      if (!this.isRefreshing) {
        this.isRefreshing = true;
        const newToken = await this.refreshAccessToken();
        this.isRefreshing = false;

        if (newToken) {
          this.onTokenRefreshed(newToken);
          headers['Authorization'] = `Bearer ${newToken}`;
          response = await fetch(url, { ...config, headers });
        } else {
          window.dispatchEvent(new CustomEvent('auth:logout'));
          throw new Error('Session expired. Please sign in again.');
        }
      } else {
        // Wait for token refresh
        const newToken = await new Promise<string>(resolve => {
          this.subscribeTokenRefresh(resolve);
        });
        headers['Authorization'] = `Bearer ${newToken}`;
        response = await fetch(url, { ...config, headers });
      }
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Request failed' }));
      throw new Error(error.error || error.message || 'Request failed');
    }

    // Handle empty responses
    const text = await response.text();
    if (!text) return {} as T;

    try {
      return JSON.parse(text);
    } catch {
      return text as unknown as T;
    }
  }

  // Auth endpoints
  async register(email: string, password: string, name: string) {
    const data = await this.request<any>('/auth/signup', {
      method: 'POST',
      body: { email, password, name },
    });
    this.setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    return data;
  }

  async login(email: string, password: string, deviceInfo?: any) {
    const data = await this.request<any>('/auth/signin', {
      method: 'POST',
      body: { email, password, deviceInfo },
    });
    this.setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    return data;
  }

  // Alias methods for signIn/signUp (used by Auth.tsx)
  async signIn(email: string, password: string, deviceInfo?: any) {
    return this.login(email, password, deviceInfo);
  }

  async signUp(email: string, password: string, name: string) {
    return this.register(email, password, name);
  }

  async logout() {
    try {
      if (this.refreshToken) {
        await this.request('/auth/signout', { 
          method: 'POST',
          body: { refreshToken: this.refreshToken },
        });
      }
    } catch {
      // Ignore errors on logout
    }
    this.setTokens(null);
  }

  async getCurrentUser() {
    return this.request<any>('/auth/me');
  }

  async updateProfile(data: { fullName?: string; phone?: string; timezone?: string }) {
    return this.request<any>('/auth/profile', {
      method: 'PUT',
      body: data,
    });
  }

  async changePassword(currentPassword: string, newPassword: string) {
    return this.request('/auth/password', {
      method: 'PUT',
      body: { oldPassword: currentPassword, newPassword },
    });
  }

  // Leads endpoints
  async getLeads() {
    return this.request<any[]>('/leads');
  }

  async getLead(id: string) {
    return this.request<any>(`/leads/${id}`);
  }

  async createLead(lead: any) {
    return this.request<any>('/leads', {
      method: 'POST',
      body: lead,
    });
  }

  async updateLead(id: string, updates: any) {
    return this.request<any>(`/leads/${id}`, {
      method: 'PUT',
      body: updates,
    });
  }

  async deleteLead(id: string) {
    return this.request(`/leads/${id}`, { method: 'DELETE' });
  }

  async toggleStarLead(id: string, isStarred: boolean) {
    return this.request<any>(`/leads/${id}/star`, {
      method: 'PATCH',
      body: { is_starred: isStarred },
    });
  }

  async bulkImportLeads(leads: any[]) {
    return this.request<{ count: number; ids: string[] }>('/leads/bulk', {
      method: 'POST',
      body: { leads },
    });
  }

  // Campaigns endpoints
  async getCampaigns() {
    return this.request<any[]>('/campaigns');
  }

  async getCampaign(id: string) {
    return this.request<any>(`/campaigns/${id}`);
  }

  async createCampaign(campaign: any) {
    return this.request<any>('/campaigns', {
      method: 'POST',
      body: campaign,
    });
  }

  async updateCampaign(id: string, updates: any) {
    return this.request<any>(`/campaigns/${id}`, {
      method: 'PUT',
      body: updates,
    });
  }

  async deleteCampaign(id: string) {
    return this.request(`/campaigns/${id}`, { method: 'DELETE' });
  }

  async getCampaignDetails(id: string) {
    return this.request<any>(`/campaigns/${id}/details`);
  }

  async addLeadsToCampaign(campaignId: string, leadIds: string[]) {
    return this.request(`/campaigns/${campaignId}/leads`, {
      method: 'POST',
      body: { leadIds },
    });
  }

  async removeLeadFromCampaign(campaignId: string, campaignLeadId: string) {
    return this.request(`/campaigns/${campaignId}/leads/${campaignLeadId}`, {
      method: 'DELETE',
    });
  }

  async addCampaignTemplate(campaignId: string, template: any) {
    return this.request<any>(`/campaigns/${campaignId}/templates`, {
      method: 'POST',
      body: template,
    });
  }

  async updateCampaignTemplate(campaignId: string, templateId: string, updates: any) {
    return this.request<any>(`/campaigns/${campaignId}/templates/${templateId}`, {
      method: 'PUT',
      body: updates,
    });
  }

  async getCampaignTemplates(campaignId: string) {
    return this.request<any[]>(`/campaigns/${campaignId}/templates`);
  }

  async generateCampaignSequence(params: any) {
    // Use the generate-campaign endpoint
    const result = await this.request<any>('/ai/generate-campaign', {
      method: 'POST',
      body: params,
    });
    return { sequence: result.steps || result.templates || [] };
  }

  async publishCampaign(campaignId: string) {
    // Backend uses activate instead of publish
    return this.request<any>(`/campaigns/${campaignId}/activate`, {
      method: 'POST',
    });
  }

  async executeCampaignMessage(params: { leadId: string; channel: string; message: string; subject?: string; campaignId?: string }) {
    return this.request<any>('/campaigns/execute-message', {
      method: 'POST',
      body: params,
    });
  }

  // Email Templates endpoints
  async getTemplates() {
    return this.request<any[]>('/templates');
  }

  async getTemplate(id: string) {
    return this.request<any>(`/templates/${id}`);
  }

  async createTemplate(template: any) {
    return this.request<any>('/templates', {
      method: 'POST',
      body: template,
    });
  }

  async updateTemplate(id: string, updates: any) {
    return this.request<any>(`/templates/${id}`, {
      method: 'PATCH',
      body: updates,
    });
  }

  async deleteTemplate(id: string) {
    return this.request(`/templates/${id}`, { method: 'DELETE' });
  }

  async incrementTemplateUseCount(id: string) {
    // Backend doesn't have a dedicated use count endpoint, update via PATCH
    return this.updateTemplate(id, {});
  }

  // Follow-ups endpoints
  async getFollowUps(leadId?: string) {
    const query = leadId ? `?leadId=${leadId}` : '';
    return this.request<any[]>(`/follow-ups${query}`);
  }

  async getUpcomingFollowUps() {
    return this.request<any[]>('/follow-ups/upcoming');
  }

  async getOverdueFollowUps() {
    return this.request<any[]>('/follow-ups/overdue');
  }

  async createFollowUp(followUp: any) {
    return this.request<any>('/follow-ups', {
      method: 'POST',
      body: followUp,
    });
  }

  async updateFollowUp(id: string, updates: any) {
    return this.request<any>(`/follow-ups/${id}`, {
      method: 'PUT',
      body: updates,
    });
  }

  async completeFollowUp(id: string) {
    return this.request(`/follow-ups/${id}/complete`, { method: 'PATCH' });
  }

  async deleteFollowUp(id: string) {
    return this.request(`/follow-ups/${id}`, { method: 'DELETE' });
  }

  // Activities endpoints (uses audit module)
  async getActivities(limit?: number) {
    const query = limit ? `?limit=${limit}` : '';
    const result = await this.request<{ items: any[]; total: number }>(`/audit${query}`);
    return result.items || [];
  }

  async createActivity(activity: any) {
    // Activities are created automatically via audit logging
    // This is a no-op for compatibility
    return activity;
  }

  // Notifications endpoints
  async getNotifications(limit?: number) {
    const query = limit ? `?limit=${limit}` : '';
    return this.request<any[]>(`/notifications${query}`);
  }

  async getUnreadNotificationCount() {
    return this.request<{ count: number }>('/notifications/unread/count');
  }

  async markNotificationRead(id: string) {
    return this.request(`/notifications/${id}/read`, { method: 'PATCH' });
  }

  async markAllNotificationsRead() {
    return this.request('/notifications/read-all', { method: 'PATCH' });
  }

  async deleteNotification(id: string) {
    return this.request(`/notifications/${id}`, { method: 'DELETE' });
  }

  async getActivitySummary() {
    return this.request<any>('/dashboard/activity-summary');
  }

  // AI endpoints
  async generateLeadSummary(lead: any) {
    // Use enrich-lead endpoint to get lead summary/enrichment
    return this.request<{ content: string }>('/ai/enrich-lead', {
      method: 'POST',
      body: { lead },
    });
  }

  async scoreLead(lead: any) {
    return this.request<{ score: number; category: string; reasoning: string }>('/ai/score-lead', {
      method: 'POST',
      body: { lead },
    });
  }

  async suggestOutreach(lead: any, channel?: string) {
    // Use generate-message endpoint
    return this.request<{ content: string }>('/ai/generate-message', {
      method: 'POST',
      body: { lead, channel: channel || 'email', purpose: 'initial_outreach' },
    });
  }

  async findLeads(params: any) {
    return this.request<{ leads: any[]; total: number }>('/ai/generate-leads', {
      method: 'POST',
      body: { criteria: params, count: params.count || 10 },
    });
  }

  async generateCampaign(params: any) {
    return this.request<any>('/ai/generate-campaign', {
      method: 'POST',
      body: params,
    });
  }

  // ================================
  // HUMAN-IN-THE-LOOP MESSAGING
  // AI generates messages, human sends via deep links
  // ================================

  /**
   * Prepare a message with AI-generated content
   * Returns a deep link URL for the human to open
   */
  async prepareMessage(params: { 
    leadId: string; 
    channel: 'whatsapp' | 'email' | 'linkedin' | 'sms';
    templateId?: string;
    customMessage?: string;
    campaignId?: string;
    stepId?: string;
  }) {
    return this.request<{
      messageLogId: string;
      deepLinkUrl: string;
      instructions: string;
      message: string;
      subject?: string;
      lead: any;
    }>('/messages/prepare', {
      method: 'POST',
      body: params,
    });
  }

  /**
   * Mark that the deep link was opened (user is about to send)
   */
  async markDeepLinkOpened(messageLogId: string) {
    return this.request(`/messages/${messageLogId}/opened`, {
      method: 'PATCH',
    });
  }

  /**
   * Confirm that the message was actually sent by the human
   */
  async confirmMessageSent(messageLogId: string, actualMessage?: string) {
    return this.request(`/messages/${messageLogId}/confirm-sent`, {
      method: 'PATCH',
      body: { actualMessage },
    });
  }

  /**
   * Record the outcome of a sent message (human confirms response)
   */
  async recordMessageOutcome(messageLogId: string, outcome: {
    status: 'no_response' | 'replied' | 'positive' | 'negative' | 'meeting_booked' | 'unsubscribed';
    responseText?: string;
    notes?: string;
  }) {
    return this.request(`/messages/${messageLogId}/outcome`, {
      method: 'PATCH',
      body: outcome,
    });
  }

  /**
   * Get deep link for a specific channel (without creating message log)
   */
  async getDeepLink(params: {
    channel: 'whatsapp' | 'email' | 'linkedin' | 'sms';
    phone?: string;
    email?: string;
    linkedinUrl?: string;
    message: string;
    subject?: string;
  }) {
    return this.request<{
      url: string;
      instructions: string;
    }>('/messages/deep-link', {
      method: 'POST',
      body: params,
    });
  }

  // Message logs endpoints
  async getMessageLogs(leadId?: string) {
    const query = leadId ? `?leadId=${leadId}` : '';
    return this.request<any[]>(`/messages/logs${query}`);
  }

  async createMessageLog(params: {
    leadId: string;
    channel: string;
    content: string;
    subject?: string;
    status?: string;
  }) {
    return this.request<any>('/messages', {
      method: 'POST',
      body: params,
    });
  }

  async updateMessageLogStatus(id: string, updates: {
    status?: string;
    sentAt?: string;
    deliveredAt?: string;
    openedAt?: string;
    repliedAt?: string;
  }) {
    return this.request<any>(`/messages/${id}/status`, {
      method: 'PATCH',
      body: updates,
    });
  }

  // ================================
  // MESSAGING (Legacy - for backwards compatibility)
  // ================================

  async sendWhatsApp(params: {
    leadId: string;
    message: string;
    phone?: string;
  }) {
    // Use the human-in-the-loop approach
    return this.prepareMessage({
      leadId: params.leadId,
      channel: 'whatsapp',
      customMessage: params.message,
    });
  }

  async sendEmail(params: {
    leadId: string;
    subject: string;
    body: string;
    email?: string;
  }) {
    // Use the human-in-the-loop approach
    return this.prepareMessage({
      leadId: params.leadId,
      channel: 'email',
      customMessage: params.body,
    });
  }

  // ================================
  // LINKEDIN SEARCH
  // ================================

  async searchLinkedIn(params: {
    query?: string;
    industry?: string;
    location?: string;
    title?: string;
    company?: string;
  }) {
    return this.request<{ results: any[]; total: number }>('/lead-discovery/linkedin-search', {
      method: 'POST',
      body: params,
    });
  }

  // ================================
  // EMAIL TRACKING
  // ================================

  async getTrackingEvents(messageLogId: string) {
    return this.request<any[]>(`/messages/${messageLogId}/tracking`);
  }

  async getMessagesWithTracking(campaignId?: string) {
    const query = campaignId ? `?campaignId=${campaignId}` : '';
    return this.request<any[]>(`/messages/tracking${query}`);
  }

  async getCampaignTrackingStats(campaignId: string) {
    return this.request<{
      sent: number;
      delivered: number;
      opened: number;
      clicked: number;
      replied: number;
      openRate: number;
      clickRate: number;
      replyRate: number;
    }>(`/campaigns/${campaignId}/tracking-stats`);
  }

  // ================================
  // ANALYTICS
  // ================================

  async getDashboardStats() {
    return this.request<any>('/analytics/dashboard');
  }

  async getLeadsByStatus() {
    return this.request<any[]>('/analytics/leads/by-status');
  }

  async getLeadsBySource() {
    return this.request<any[]>('/analytics/leads/by-source');
  }

  async getResponseRatesByChannel() {
    return this.request<any[]>('/analytics/messages/response-rates');
  }

  async getActivityTimeline(days?: number) {
    const query = days ? `?days=${days}` : '';
    return this.request<any[]>(`/analytics/activity${query}`);
  }

  async getCampaignPerformance() {
    return this.request<any[]>('/analytics/campaigns');
  }

  async getAIInsights() {
    return this.request<{ insights: any[] }>('/analytics/insights');
  }

  // ================================
  // LOCATION-BASED FEATURES
  // ================================

  async updateLocation(params: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    deviceId?: string;
  }) {
    return this.request<any>('/location/update', {
      method: 'POST',
      body: params,
    });
  }

  async getNearbyLeads(params: {
    latitude: number;
    longitude: number;
    radiusKm?: number;
  }) {
    return this.request<any[]>('/location/leads/nearby', {
      method: 'GET',
      ...params,
    });
  }

  async generateLocationLeads(params: {
    latitude: number;
    longitude: number;
    businessTypes?: string[];
    count?: number;
  }) {
    return this.request<any>('/location/leads/generate', {
      method: 'POST',
      body: params,
    });
  }

  async getHotZones() {
    return this.request<any[]>('/location/hot-zones');
  }

  // ================================
  // AUDIT
  // ================================

  async getAuditLogs(params?: {
    action?: string;
    entityType?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
  }) {
    const searchParams = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) searchParams.append(key, String(value));
      });
    }
    const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
    return this.request<{ items: any[]; total: number }>(`/audit${query}`);
  }
}

export const api = new ApiClient();
export default api;
