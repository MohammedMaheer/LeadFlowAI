/**
 * Clearbit Provider
 * 
 * Uses Clearbit API for company and person enrichment.
 * Provides detailed company information including size, industry, and social profiles.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';

interface CompanyData {
  name: string;
  domain: string;
  industry: string;
  employeeRange: string;
  employeeCount?: number;
  description?: string;
  founded?: number;
  location?: string;
  linkedin?: string;
  twitter?: string;
  facebook?: string;
  logo?: string;
  tech?: string[];
  tags?: string[];
}

interface PersonData {
  email: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  title?: string;
  role?: string;
  seniority?: string;
  company?: CompanyData;
  linkedin?: string;
  twitter?: string;
  location?: string;
  bio?: string;
  avatar?: string;
}

@Injectable()
export class ClearbitProvider {
  private readonly logger = new Logger(ClearbitProvider.name);
  private readonly apiKey: string | undefined;
  private readonly baseUrl = 'https://company.clearbit.com/v2';
  private readonly personUrl = 'https://person.clearbit.com/v2';

  constructor(
    private config: ConfigService,
    private http: HttpService,
  ) {
    this.apiKey = this.config.get<string>('CLEARBIT_API_KEY');
    if (!this.apiKey) {
      this.logger.warn('Clearbit API key not configured - company enrichment disabled');
    }
  }

  isAvailable(): boolean {
    return !!this.apiKey;
  }

  /**
   * Enrich company data by name or domain
   */
  async enrichCompany(companyOrDomain: string): Promise<CompanyData | null> {
    if (!this.isAvailable()) {
      return null;
    }

    try {
      // Try domain lookup first
      const domain = this.extractDomain(companyOrDomain);
      if (domain) {
        return await this.lookupByDomain(domain);
      }

      // Fall back to name search
      return await this.searchCompany(companyOrDomain);
    } catch (error) {
      this.logger.error('Clearbit company enrichment failed', error);
      return null;
    }
  }

  /**
   * Enrich person data by email
   */
  async enrichPerson(email: string): Promise<PersonData | null> {
    if (!this.isAvailable()) {
      return null;
    }

    try {
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get(`${this.personUrl}/people/find`, {
          params: { email },
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
          },
        })
      );

      const data = response.data;
      return {
        email: data.email,
        fullName: data.name?.fullName,
        firstName: data.name?.givenName,
        lastName: data.name?.familyName,
        title: data.employment?.title,
        role: data.employment?.role,
        seniority: data.employment?.seniority,
        linkedin: data.linkedin?.handle ? `https://linkedin.com/in/${data.linkedin.handle}` : undefined,
        twitter: data.twitter?.handle ? `https://twitter.com/${data.twitter.handle}` : undefined,
        location: data.geo?.city ? `${data.geo.city}, ${data.geo.state}` : undefined,
        bio: data.bio,
        avatar: data.avatar,
      };
    } catch (error) {
      this.logger.debug('Person enrichment failed', error);
      return null;
    }
  }

  /**
   * Lookup company by domain
   */
  private async lookupByDomain(domain: string): Promise<CompanyData | null> {
    try {
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get(`${this.baseUrl}/companies/find`, {
          params: { domain },
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
          },
        })
      );

      return this.mapCompanyResponse(response.data);
    } catch (error: any) {
      if (error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Search company by name
   */
  private async searchCompany(name: string): Promise<CompanyData | null> {
    try {
      const response: AxiosResponse<any[]> = await firstValueFrom(
        this.http.get('https://autocomplete.clearbit.com/v1/companies/suggest', {
          params: { query: name },
        })
      );

      if (!response.data?.length) {
        return null;
      }

      // Get the first match's domain
      const domain = response.data[0].domain;
      if (domain) {
        return await this.lookupByDomain(domain);
      }

      return null;
    } catch (error) {
      this.logger.debug('Company search failed', error);
      return null;
    }
  }

  /**
   * Map Clearbit response to our format
   */
  private mapCompanyResponse(data: any): CompanyData {
    return {
      name: data.name,
      domain: data.domain,
      industry: data.category?.industry || data.category?.subIndustry,
      employeeRange: this.mapEmployeeRange(data.metrics?.employees),
      employeeCount: data.metrics?.employees,
      description: data.description,
      founded: data.foundedYear,
      location: data.geo ? `${data.geo.city || ''}, ${data.geo.state || ''}, ${data.geo.country || ''}`.replace(/^, |, $/g, '') : undefined,
      linkedin: data.linkedin?.handle ? `https://linkedin.com/company/${data.linkedin.handle}` : undefined,
      twitter: data.twitter?.handle ? `https://twitter.com/${data.twitter.handle}` : undefined,
      facebook: data.facebook?.handle ? `https://facebook.com/${data.facebook.handle}` : undefined,
      logo: data.logo,
      tech: data.tech,
      tags: data.tags,
    };
  }

  /**
   * Map employee count to range string
   */
  private mapEmployeeRange(count?: number): string {
    if (!count) return 'Unknown';
    if (count < 10) return '1-10';
    if (count < 50) return '11-50';
    if (count < 200) return '51-200';
    if (count < 500) return '201-500';
    if (count < 1000) return '501-1000';
    if (count < 5000) return '1001-5000';
    if (count < 10000) return '5001-10000';
    return '10000+';
  }

  /**
   * Extract domain from input (could be URL, domain, or company name)
   */
  private extractDomain(input: string): string | null {
    // Check if it looks like a domain
    const domainPattern = /^[a-zA-Z0-9][a-zA-Z0-9-]*\.[a-zA-Z]{2,}$/;
    if (domainPattern.test(input)) {
      return input.toLowerCase();
    }

    // Try to extract from URL
    const urlPattern = /https?:\/\/(?:www\.)?([a-zA-Z0-9][a-zA-Z0-9-]*\.[a-zA-Z]{2,})/;
    const match = input.match(urlPattern);
    if (match) {
      return match[1].toLowerCase();
    }

    return null;
  }
}
