/**
 * LinkedIn Provider
 * 
 * Uses LinkedIn APIs or scraping services to find professional contacts.
 * Supports multiple data providers: Proxycurl, PhantomBuster, or direct API.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';
import { DiscoveredLead } from '../lead-discovery.service';

interface LinkedInSearchParams {
  jobTitle?: string;
  company?: string;
  location?: string;
  industry?: string;
  keywords?: string[];
}

interface LinkedInProfile {
  linkedinUrl: string;
  firstName: string;
  lastName: string;
  headline?: string;
  title?: string;
  company?: string;
  location?: string;
  industry?: string;
  connections?: number;
  profilePicture?: string;
}

@Injectable()
export class LinkedInProvider {
  private readonly logger = new Logger(LinkedInProvider.name);
  private readonly proxycurlKey: string | undefined;
  private readonly rapidApiKey: string | undefined;
  private readonly linkedInAccessToken: string | undefined;

  constructor(
    private config: ConfigService,
    private http: HttpService,
  ) {
    this.proxycurlKey = this.config.get<string>('PROXYCURL_API_KEY');
    this.rapidApiKey = this.config.get<string>('RAPIDAPI_KEY');
    this.linkedInAccessToken = this.config.get<string>('LINKEDIN_ACCESS_TOKEN');

    if (!this.proxycurlKey && !this.rapidApiKey && !this.linkedInAccessToken) {
      this.logger.warn('No LinkedIn API configured - LinkedIn search disabled');
    }
  }

  isAvailable(): boolean {
    return !!(this.proxycurlKey || this.rapidApiKey || this.linkedInAccessToken);
  }

  /**
   * Search for LinkedIn profiles
   */
  async searchProfiles(params: LinkedInSearchParams): Promise<Partial<DiscoveredLead>[]> {
    if (!this.isAvailable()) {
      return [];
    }

    try {
      if (this.proxycurlKey) {
        return this.proxycurlSearch(params);
      }
      if (this.rapidApiKey) {
        return this.rapidApiSearch(params);
      }
      return [];
    } catch (error) {
      this.logger.error('LinkedIn search failed', error);
      throw error;
    }
  }

  /**
   * Get detailed profile by LinkedIn URL
   */
  async getProfile(linkedinUrl: string): Promise<LinkedInProfile | null> {
    if (!this.proxycurlKey) {
      return null;
    }

    try {
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get<any>('https://nubela.co/proxycurl/api/v2/linkedin', {
          params: { url: linkedinUrl },
          headers: { Authorization: `Bearer ${this.proxycurlKey}` },
        })
      );

      const data = response.data;
      return {
        linkedinUrl,
        firstName: data.first_name,
        lastName: data.last_name,
        headline: data.headline,
        title: data.experiences?.[0]?.title,
        company: data.experiences?.[0]?.company,
        location: data.city ? `${data.city}, ${data.country_full_name}` : data.country_full_name,
        industry: data.industry,
        connections: data.connections,
        profilePicture: data.profile_pic_url,
      };
    } catch (error) {
      this.logger.error('LinkedIn profile fetch failed', error);
      return null;
    }
  }

  /**
   * Search using Proxycurl API
   */
  private async proxycurlSearch(params: LinkedInSearchParams): Promise<Partial<DiscoveredLead>[]> {
    const leads: Partial<DiscoveredLead>[] = [];

    // Proxycurl Person Search
    const searchParams: any = {
      country: 'US', // Default to US
      page_size: 20,
    };

    if (params.jobTitle) {
      searchParams.current_role_title = params.jobTitle;
    }
    if (params.company) {
      searchParams.current_company_name = params.company;
    }
    if (params.location) {
      // Parse location to country/region
      const locationParts = params.location.split(',').map(s => s.trim());
      if (locationParts.length > 0) {
        searchParams.region = locationParts[0];
      }
    }
    if (params.industry) {
      searchParams.industries = params.industry;
    }

    try {
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get<any>('https://nubela.co/proxycurl/api/search/person/', {
          params: searchParams,
          headers: { Authorization: `Bearer ${this.proxycurlKey}` },
        })
      );

      for (const result of response.data.results || []) {
        leads.push({
          fullName: `${result.first_name} ${result.last_name}`.trim(),
          firstName: result.first_name,
          lastName: result.last_name,
          company: result.current_company_name || params.company,
          role: result.current_role_title || params.jobTitle,
          location: result.location,
          industry: result.industry,
          linkedinUrl: result.linkedin_profile_url,
          dataSource: ['linkedin'],
        });
      }
    } catch (error: any) {
      if (error.response?.status !== 404) {
        throw error;
      }
    }

    this.logger.log(`Proxycurl found ${leads.length} profiles`);
    return leads;
  }

  /**
   * Search using RapidAPI LinkedIn provider
   */
  private async rapidApiSearch(params: LinkedInSearchParams): Promise<Partial<DiscoveredLead>[]> {
    const leads: Partial<DiscoveredLead>[] = [];

    try {
      // Using one of the LinkedIn scrapers on RapidAPI
      const query = [params.jobTitle, params.company, params.location]
        .filter(Boolean)
        .join(' ');

      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get<any>('https://linkedin-data-api.p.rapidapi.com/search-people', {
          params: { keywords: query },
          headers: {
            'X-RapidAPI-Key': this.rapidApiKey!,
            'X-RapidAPI-Host': 'linkedin-data-api.p.rapidapi.com',
          },
        })
      );

      for (const profile of response.data.items || []) {
        leads.push({
          fullName: profile.fullName,
          firstName: profile.firstName,
          lastName: profile.lastName,
          company: profile.company,
          role: profile.title || profile.headline,
          location: profile.location,
          linkedinUrl: profile.profileUrl || profile.url,
          dataSource: ['linkedin'],
        });
      }
    } catch (error: any) {
      if (error.response?.status !== 404) {
        throw error;
      }
    }

    this.logger.log(`RapidAPI found ${leads.length} profiles`);
    return leads;
  }

  /**
   * Search company employees
   */
  async searchCompanyEmployees(
    companyUrl: string,
    roleFilter?: string,
  ): Promise<Partial<DiscoveredLead>[]> {
    if (!this.proxycurlKey) {
      return [];
    }

    try {
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get<any>('https://nubela.co/proxycurl/api/linkedin/company/employees/', {
          params: {
            url: companyUrl,
            role_search: roleFilter,
            page_size: 20,
          },
          headers: { Authorization: `Bearer ${this.proxycurlKey}` },
        })
      );

      return (response.data.employees || []).map((emp: any) => ({
        fullName: `${emp.first_name} ${emp.last_name}`.trim(),
        firstName: emp.first_name,
        lastName: emp.last_name,
        role: emp.title,
        linkedinUrl: emp.profile_url,
        dataSource: ['linkedin'],
      }));
    } catch (error) {
      this.logger.error('Company employee search failed', error);
      return [];
    }
  }
}
