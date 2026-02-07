/**
 * Hunter.io Email Provider
 * 
 * Uses Hunter.io API to find and verify professional email addresses
 * based on name and company domain.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';

interface EmailSearchParams {
  firstName?: string;
  lastName?: string;
  company: string;
  domain?: string;
}

interface EmailResult {
  email: string;
  score: number;
  verified: boolean;
  firstName?: string;
  lastName?: string;
  position?: string;
  linkedin?: string;
  twitter?: string;
  phone?: string;
}

interface DomainSearchResult {
  domain: string;
  organization: string;
  emails: EmailResult[];
  pattern?: string;
}

@Injectable()
export class HunterEmailProvider {
  private readonly logger = new Logger(HunterEmailProvider.name);
  private readonly apiKey: string | undefined;
  private readonly baseUrl = 'https://api.hunter.io/v2';

  constructor(
    private config: ConfigService,
    private http: HttpService,
  ) {
    this.apiKey = this.config.get<string>('HUNTER_API_KEY');
    if (!this.apiKey) {
      this.logger.warn('Hunter.io API key not configured - email discovery disabled');
    }
  }

  isAvailable(): boolean {
    return !!this.apiKey;
  }

  /**
   * Find email for a specific person at a company
   */
  async findEmail(params: EmailSearchParams): Promise<EmailResult | null> {
    if (!this.isAvailable()) {
      return null;
    }

    try {
      // First try email finder if we have name
      if (params.firstName && params.lastName) {
        const found = await this.emailFinder(params);
        if (found) return found;
      }

      // Fall back to domain search
      const domain = params.domain || await this.findDomain(params.company);
      if (domain) {
        const results = await this.domainSearch(domain);
        
        // Try to match by name
        if (params.firstName && params.lastName) {
          const match = results.emails.find(e =>
            e.firstName?.toLowerCase() === params.firstName?.toLowerCase() &&
            e.lastName?.toLowerCase() === params.lastName?.toLowerCase()
          );
          if (match) return match;
        }

        // Return highest scored email
        if (results.emails.length > 0) {
          return results.emails.sort((a, b) => b.score - a.score)[0];
        }
      }

      return null;
    } catch (error) {
      this.logger.error('Hunter email search failed', error);
      throw error;
    }
  }

  /**
   * Find multiple contacts at a company
   */
  async findCompanyContacts(company: string, domain?: string): Promise<EmailResult[]> {
    if (!this.isAvailable()) {
      return [];
    }

    try {
      const targetDomain = domain || await this.findDomain(company);
      if (!targetDomain) return [];

      const results = await this.domainSearch(targetDomain);
      return results.emails;
    } catch (error) {
      this.logger.error('Hunter company contacts search failed', error);
      return [];
    }
  }

  /**
   * Use Hunter's Email Finder API
   */
  private async emailFinder(params: EmailSearchParams): Promise<EmailResult | null> {
    const domain = params.domain || await this.findDomain(params.company);
    if (!domain) return null;

    const url = `${this.baseUrl}/email-finder`;
    const requestParams = {
      domain,
      first_name: params.firstName,
      last_name: params.lastName,
      api_key: this.apiKey,
    };

    const response: AxiosResponse<{ data: any }> = await firstValueFrom(
      this.http.get<{ data: any }>(url, { params: requestParams })
    );

    const data = response.data.data;
    if (!data?.email) return null;

    return {
      email: data.email,
      score: data.score || 50,
      verified: data.verification?.status === 'valid',
      firstName: data.first_name,
      lastName: data.last_name,
      position: data.position,
      linkedin: data.linkedin,
      twitter: data.twitter,
      phone: data.phone_number,
    };
  }

  /**
   * Search all emails at a domain
   */
  private async domainSearch(domain: string): Promise<DomainSearchResult> {
    const url = `${this.baseUrl}/domain-search`;
    const params = {
      domain,
      api_key: this.apiKey,
      limit: 20,
    };

    const response: AxiosResponse<{ data: any }> = await firstValueFrom(
      this.http.get<{ data: any }>(url, { params })
    );

    const data = response.data.data;
    return {
      domain: data.domain,
      organization: data.organization,
      pattern: data.pattern,
      emails: (data.emails || []).map((e: any) => ({
        email: e.value,
        score: e.confidence || 50,
        verified: e.verification?.status === 'valid',
        firstName: e.first_name,
        lastName: e.last_name,
        position: e.position,
        linkedin: e.linkedin,
        twitter: e.twitter,
        phone: e.phone_number,
      })),
    };
  }

  /**
   * Find company domain from company name
   */
  private async findDomain(company: string): Promise<string | null> {
    // Try common patterns
    const cleanName = company
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .replace(/inc|llc|ltd|corp|company|co$/g, '');

    // Common domain patterns
    const patterns = [
      `${cleanName}.com`,
      `${cleanName}.io`,
      `${cleanName}.co`,
      `get${cleanName}.com`,
      `${cleanName}hq.com`,
    ];

    // Try each pattern (in production, would use a domain verification API)
    // For now, return the first pattern
    return patterns[0];
  }

  /**
   * Verify an email address
   */
  async verifyEmail(email: string): Promise<{ valid: boolean; score: number }> {
    if (!this.isAvailable()) {
      return { valid: false, score: 0 };
    }

    try {
      const url = `${this.baseUrl}/email-verifier`;
      const params = {
        email,
        api_key: this.apiKey,
      };

      const response: AxiosResponse<{ data: any }> = await firstValueFrom(
        this.http.get<{ data: any }>(url, { params })
      );

      return {
        valid: response.data.data.result === 'deliverable',
        score: response.data.data.score || 0,
      };
    } catch (error) {
      this.logger.error('Email verification failed', error);
      return { valid: false, score: 0 };
    }
  }
}
