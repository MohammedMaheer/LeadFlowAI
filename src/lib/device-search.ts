/**
 * Device Search Service
 * 
 * Performs lead discovery using the USER'S device:
 * - Uses device's internet connection (no server API costs)
 * - Runs WebView scraping for public data
 * - Generates email patterns locally
 * - Verifies emails via SMTP (optional)
 * 
 * This is completely FREE - no API fees!
 */

import { Capacitor } from '@capacitor/core';

interface DeviceSearchRequest {
  type: string;
  url: string;
  query: string;
  parseInstructions: any[];
}

interface SearchResult {
  source: string;
  parsedLeads: any[];
}

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// Message channel for WebView communication
let messageResolvers: Map<string, (data: any) => void> = new Map();

/**
 * Execute search request using device's HTTP client
 * This fetches public web pages and parses them for contact information
 * Note: Some sites may block requests - in those cases, use manual search functions
 */
async function executeWebViewScraping(
  request: DeviceSearchRequest,
  parsingScript: string,
): Promise<SearchResult | null> {
  try {
    // Fetch the URL using device's HTTP client
    const response = await fetch(request.url, {
      method: 'GET',
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
    });
    
    if (!response.ok) {
      console.warn(`Failed to fetch ${request.url}: ${response.status}`);
      return executeSimpleFallback(request);
    }
    
    const html = await response.text();
    
    // Parse the HTML for contact information using a simple parser
    const leads = parseHtmlForLeads(html, request.parseInstructions);
    
    return {
      source: request.type,
      parsedLeads: leads,
    };
  } catch (error) {
    console.warn('HTTP fetch error:', error);
    // Fallback: Return empty result
    return executeSimpleFallback(request);
  }
}

/**
 * Parse HTML content for lead information based on instructions
 */
function parseHtmlForLeads(html: string, instructions: any[]): any[] {
  const leads: any[] = [];
  
  // Extract emails using regex
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const emails = [...new Set(html.match(emailRegex) || [])];
  
  // Extract phone numbers using regex
  const phoneRegex = /(?:\+?1[-.\s]?)?\(?[0-9]{3}\)?[-.\s]?[0-9]{3}[-.\s]?[0-9]{4}/g;
  const phones = [...new Set(html.match(phoneRegex) || [])];
  
  // Extract LinkedIn URLs
  const linkedinRegex = /https?:\/\/(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/g;
  const linkedinUrls = [...new Set(html.match(linkedinRegex) || [])];
  
  // Extract company names from common patterns
  const companyPatterns = [
    /<title>([^<]+)<\/title>/i,
    /class="company[^"]*"[^>]*>([^<]+)</gi,
    /itemprop="name"[^>]*>([^<]+)</gi,
  ];
  
  // Process each instruction
  for (const instruction of instructions) {
    if (instruction.type === 'extract_emails') {
      emails.forEach((email, index) => {
        if (!leads.find(l => l.email === email)) {
          leads.push({
            email,
            source: 'web_scrape',
          });
        }
      });
    }
    
    if (instruction.type === 'extract_phones') {
      phones.forEach((phone, index) => {
        const existingLead = leads[index] || {};
        if (existingLead.email) {
          existingLead.phone = phone;
        } else if (!leads.find(l => l.phone === phone)) {
          leads.push({
            phone,
            source: 'web_scrape',
          });
        }
      });
    }
    
    if (instruction.type === 'extract_linkedin') {
      linkedinUrls.forEach((url, index) => {
        const existingLead = leads[index] || {};
        existingLead.linkedinUrl = url;
        if (!leads.includes(existingLead)) {
          leads.push(existingLead);
        }
      });
    }
  }
  
  return leads.filter(lead => lead.email || lead.phone || lead.linkedinUrl);
}

/**
 * Simple fallback when InAppBrowser fails
 * Returns empty result but logs the URL for manual search
 */
async function executeSimpleFallback(request: DeviceSearchRequest): Promise<SearchResult | null> {
  console.log(`Fallback search URL: ${request.url}`);
  
  // On failure, return empty result
  // User can manually search using openGoogleSearch, openLinkedInSearch, etc.
  return {
    source: request.type,
    parsedLeads: [],
  };
}

/**
 * Get search instructions from server
 */
export async function getDeviceSearchInstructions(params: {
  query: string;
  location?: string;
  industry?: string;
  jobTitle?: string;
}): Promise<{ requests: DeviceSearchRequest[]; parsingScript: string }> {
  const token = localStorage.getItem('auth_token');
  
  const response = await fetch(`${API_BASE}/api/lead-discovery/device-search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  
  return response.json();
}

/**
 * Execute search on device using WebView (for React Native/Capacitor)
 * This uses the user's internet - completely FREE
 */
export async function executeDeviceSearch(
  requests: DeviceSearchRequest[],
  parsingScript: string,
): Promise<SearchResult[]> {
  const results: SearchResult[] = [];
  
  // On web, we can't do cross-origin requests
  // On native (Capacitor), we can use InAppBrowser or WebView
  if (!Capacitor.isNativePlatform()) {
    console.warn('Device search works best on mobile - using fallback');
    return results;
  }
  
  // For each search request, open in WebView and extract data
  for (const request of requests) {
    try {
      const result = await executeWebViewScraping(request, parsingScript);
      if (result) {
        results.push(result);
      }
    } catch (error) {
      console.warn(`Device search failed for ${request.type}:`, error);
    }
  }
  
  return results;
}

/**
 * Submit device search results to server
 */
export async function submitDeviceSearchResults(results: SearchResult[]): Promise<{
  leadsFound: number;
  leads: any[];
}> {
  const token = localStorage.getItem('auth_token');
  
  const response = await fetch(`${API_BASE}/api/lead-discovery/device-search/results`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ results }),
  });
  
  return response.json();
}

/**
 * Generate email patterns locally (FREE - no API)
 */
export function generateEmailPatterns(
  firstName: string,
  lastName: string,
  domain: string,
): string[] {
  const first = firstName.toLowerCase().trim();
  const last = lastName.toLowerCase().trim();
  const firstInitial = first[0] || '';
  const lastInitial = last[0] || '';
  
  return [
    `${first}@${domain}`,
    `${first}.${last}@${domain}`,
    `${first}${last}@${domain}`,
    `${firstInitial}${last}@${domain}`,
    `${first}${lastInitial}@${domain}`,
    `${firstInitial}.${last}@${domain}`,
    `${first}_${last}@${domain}`,
    `${first}-${last}@${domain}`,
    `${last}@${domain}`,
    `${last}.${first}@${domain}`,
    `${last}${first}@${domain}`,
    `contact@${domain}`,
    `info@${domain}`,
    `sales@${domain}`,
    `hello@${domain}`,
  ];
}

/**
 * Get email patterns from server (with verification instructions)
 */
export async function getEmailPatternsFromServer(
  firstName: string,
  lastName: string,
  domain: string,
): Promise<{ patterns: string[]; verification: any }> {
  const token = localStorage.getItem('auth_token');
  
  const params = new URLSearchParams({
    firstName,
    lastName,
    domain,
  });
  
  const response = await fetch(
    `${API_BASE}/api/lead-discovery/email-patterns?${params}`,
    {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    }
  );
  
  return response.json();
}

/**
 * Extract company domain from website or email
 */
export function extractDomain(input: string): string | null {
  try {
    // If it's an email
    if (input.includes('@')) {
      return input.split('@')[1];
    }
    
    // If it's a URL
    const url = input.startsWith('http') ? input : `https://${input}`;
    const parsed = new URL(url);
    return parsed.hostname.replace('www.', '');
  } catch {
    // If it looks like a domain
    if (input.includes('.') && !input.includes(' ')) {
      return input.replace('www.', '');
    }
    return null;
  }
}

/**
 * Search Google directly using user's browser (FREE)
 * Opens search results in new tab/window
 */
export function openGoogleSearch(query: string, location?: string): void {
  const searchQuery = location 
    ? `${query} ${location} contact email`
    : `${query} contact email`;
    
  const url = `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`;
  window.open(url, '_blank');
}

/**
 * Search LinkedIn directly (FREE - opens LinkedIn)
 */
export function openLinkedInSearch(params: {
  name?: string;
  company?: string;
  title?: string;
  location?: string;
}): void {
  const parts = [];
  if (params.name) parts.push(params.name);
  if (params.title) parts.push(params.title);
  if (params.company) parts.push(params.company);
  if (params.location) parts.push(params.location);
  
  const query = parts.join(' ');
  const url = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(query)}`;
  window.open(url, '_blank');
}

/**
 * Search Yellow Pages directly (FREE)
 */
export function openYellowPagesSearch(query: string, location: string): void {
  const url = `https://www.yellowpages.com/search?search_terms=${encodeURIComponent(query)}&geo_location_terms=${encodeURIComponent(location)}`;
  window.open(url, '_blank');
}

/**
 * Check if device has internet connection
 */
export async function checkInternetConnection(): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { Network } = await import('@capacitor/network');
      const status = await Network.getStatus();
      return status.connected;
    }
    return navigator.onLine;
  } catch {
    return navigator.onLine;
  }
}

export default {
  getDeviceSearchInstructions,
  executeDeviceSearch,
  submitDeviceSearchResults,
  generateEmailPatterns,
  getEmailPatternsFromServer,
  extractDomain,
  openGoogleSearch,
  openLinkedInSearch,
  openYellowPagesSearch,
  checkInternetConnection,
};
