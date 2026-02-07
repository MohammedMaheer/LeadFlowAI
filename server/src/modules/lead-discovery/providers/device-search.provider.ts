/**
 * Device-Side Search Provider
 * 
 * Performs web scraping and searches using the USER'S device internet connection.
 * This shifts processing to the client (mobile app) to avoid server API costs.
 * 
 * The server generates search URLs/queries, and the MOBILE APP executes them
 * using the device's internet, then sends back parsed results.
 * 
 * FREE - Uses user's internet connection, no API fees
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DiscoveredLead } from '../lead-discovery.service';

export interface DeviceSearchRequest {
  type: 'google' | 'bing' | 'duckduckgo' | 'yellowpages' | 'linkedin';
  url: string;
  parseInstructions: ParseInstruction[];
  query: string;
}

interface ParseInstruction {
  selector: string;
  field: string;
  attribute?: string;
  transform?: 'text' | 'href' | 'src';
}

interface DeviceSearchParams {
  query: string;
  location?: string;
  industry?: string;
  jobTitle?: string;
  latitude?: number;
  longitude?: number;
}

interface DeviceSearchResult {
  source: string;
  rawHtml?: string;
  parsedLeads: Partial<DiscoveredLead>[];
}

@Injectable()
export class DeviceSearchProvider {
  private readonly logger = new Logger(DeviceSearchProvider.name);

  constructor(private config: ConfigService) {}

  isAvailable(): boolean {
    // Always available - uses client device
    return true;
  }

  /**
   * Generate search requests for the mobile app to execute
   * The app uses its own internet to fetch these URLs
   */
  generateSearchRequests(params: DeviceSearchParams): DeviceSearchRequest[] {
    const requests: DeviceSearchRequest[] = [];
    const query = this.buildSearchQuery(params);
    const encodedQuery = encodeURIComponent(query);

    // Google Search (user's browser/WebView)
    requests.push({
      type: 'google',
      url: `https://www.google.com/search?q=${encodedQuery}`,
      query,
      parseInstructions: [
        { selector: 'h3', field: 'title', transform: 'text' },
        { selector: 'a[href]', field: 'url', attribute: 'href' },
        { selector: '.VwiC3b', field: 'snippet', transform: 'text' },
      ],
    });

    // DuckDuckGo (privacy-friendly, no tracking)
    requests.push({
      type: 'duckduckgo',
      url: `https://html.duckduckgo.com/html/?q=${encodedQuery}`,
      query,
      parseInstructions: [
        { selector: '.result__title', field: 'title', transform: 'text' },
        { selector: '.result__url', field: 'url', transform: 'text' },
        { selector: '.result__snippet', field: 'snippet', transform: 'text' },
      ],
    });

    // Yellow Pages (business directory)
    if (params.location) {
      const ypLocation = encodeURIComponent(params.location);
      const ypQuery = encodeURIComponent(params.industry || params.query);
      requests.push({
        type: 'yellowpages',
        url: `https://www.yellowpages.com/search?search_terms=${ypQuery}&geo_location_terms=${ypLocation}`,
        query,
        parseInstructions: [
          { selector: '.business-name', field: 'company', transform: 'text' },
          { selector: '.phones', field: 'phone', transform: 'text' },
          { selector: '.street-address', field: 'address', transform: 'text' },
          { selector: '.locality', field: 'city', transform: 'text' },
        ],
      });
    }

    // LinkedIn public search (limited but free)
    if (params.jobTitle || params.industry) {
      const linkedinQuery = encodeURIComponent(
        `${params.jobTitle || ''} ${params.industry || ''} ${params.location || ''}`.trim()
      );
      requests.push({
        type: 'linkedin',
        url: `https://www.linkedin.com/pub/dir?keywords=${linkedinQuery}`,
        query,
        parseInstructions: [
          { selector: '.base-search-card__title', field: 'fullName', transform: 'text' },
          { selector: '.base-search-card__subtitle', field: 'role', transform: 'text' },
          { selector: '.base-search-card__link', field: 'linkedinUrl', attribute: 'href' },
        ],
      });
    }

    return requests;
  }

  /**
   * Parse results returned from device
   * The mobile app sends back HTML/JSON and we parse it server-side
   */
  parseDeviceResults(results: DeviceSearchResult[]): Partial<DiscoveredLead>[] {
    const leads: Partial<DiscoveredLead>[] = [];

    for (const result of results) {
      if (result.parsedLeads?.length) {
        // App already parsed - just add source
        for (const lead of result.parsedLeads) {
          leads.push({
            ...lead,
            dataSource: [result.source],
            confidence: 0.5, // Lower confidence for scraped data
          });
        }
      }
    }

    return leads;
  }

  /**
   * Build search query string
   */
  private buildSearchQuery(params: DeviceSearchParams): string {
    const parts: string[] = [];

    if (params.jobTitle) {
      parts.push(`"${params.jobTitle}"`);
    }
    if (params.industry) {
      parts.push(params.industry);
    }
    if (params.query) {
      parts.push(params.query);
    }
    if (params.location) {
      parts.push(`"${params.location}"`);
    }

    // Add business-related terms
    parts.push('contact OR email OR phone');

    return parts.join(' ');
  }

  /**
   * Generate instructions for client-side JavaScript parsing
   * Mobile app can run this in a WebView to extract data
   */
  getClientSideParsingScript(): string {
    return `
      // This runs on the user's device in a WebView
      function extractBusinessData() {
        const results = [];
        
        // Google Search results
        document.querySelectorAll('.g').forEach(el => {
          const title = el.querySelector('h3')?.textContent;
          const link = el.querySelector('a')?.href;
          const snippet = el.querySelector('.VwiC3b')?.textContent;
          
          if (title && link) {
            results.push({
              title,
              url: link,
              snippet,
              source: 'google'
            });
          }
        });
        
        // Yellow Pages results
        document.querySelectorAll('.result').forEach(el => {
          const company = el.querySelector('.business-name')?.textContent;
          const phone = el.querySelector('.phones')?.textContent;
          const address = el.querySelector('.street-address')?.textContent;
          const city = el.querySelector('.locality')?.textContent;
          
          if (company) {
            results.push({
              company,
              phone,
              address,
              city,
              source: 'yellowpages'
            });
          }
        });
        
        return results;
      }
      
      // Send results back to app
      window.ReactNativeWebView?.postMessage(JSON.stringify(extractBusinessData()));
    `;
  }

  /**
   * Generate email finder patterns for domain
   * User can try these on their device without API
   */
  generateEmailPatterns(firstName: string, lastName: string, domain: string): string[] {
    const first = firstName.toLowerCase();
    const last = lastName.toLowerCase();
    const firstInitial = first[0];
    const lastInitial = last[0];

    return [
      `${first}@${domain}`,
      `${first}.${last}@${domain}`,
      `${first}${last}@${domain}`,
      `${firstInitial}${last}@${domain}`,
      `${first}${lastInitial}@${domain}`,
      `${first}_${last}@${domain}`,
      `${first}-${last}@${domain}`,
      `${last}@${domain}`,
      `${last}.${first}@${domain}`,
      `contact@${domain}`,
      `info@${domain}`,
      `sales@${domain}`,
    ];
  }

  /**
   * Instructions for device to verify email exists
   * Uses SMTP check without sending (free)
   */
  getEmailVerificationInstructions(): object {
    return {
      method: 'smtp_check',
      description: 'Verify email by checking SMTP server',
      steps: [
        '1. Extract domain from email',
        '2. Look up MX records for domain',
        '3. Connect to mail server on port 25',
        '4. Send HELO command',
        '5. Send MAIL FROM:<test@test.com>',
        '6. Send RCPT TO:<email-to-verify>',
        '7. If 250 OK - email likely exists',
        '8. If 550 - email does not exist',
      ],
      note: 'This can be done from the mobile app without server costs',
    };
  }
}
