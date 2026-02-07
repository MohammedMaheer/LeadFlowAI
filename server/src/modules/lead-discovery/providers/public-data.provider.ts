/**
 * Public Data Provider
 * 
 * Uses FREE public government and open data sources:
 * - SEC EDGAR (US public companies) - FREE
 * - OpenCorporates (company registry) - Limited free
 * - Data.gov business datasets - FREE
 * - GitHub user search (tech leads) - FREE
 * - Crunchbase (limited free)
 * 
 * All using USER'S internet connection - NO API COSTS
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';
import { DiscoveredLead } from '../lead-discovery.service';

interface PublicDataSearchParams {
  query: string;
  industry?: string;
  location?: string;
  companySize?: string;
}

@Injectable()
export class PublicDataProvider {
  private readonly logger = new Logger(PublicDataProvider.name);

  constructor(
    private config: ConfigService,
    private http: HttpService,
  ) {
    this.logger.log('Public data provider initialized (FREE sources)');
  }

  isAvailable(): boolean {
    return true; // Always available - all free sources
  }

  /**
   * Search all free public data sources
   */
  async searchPublicData(params: PublicDataSearchParams): Promise<Partial<DiscoveredLead>[]> {
    const leads: Partial<DiscoveredLead>[] = [];

    const [secResults, githubResults, openCorpResults] = await Promise.allSettled([
      this.searchSEC(params),
      this.searchGitHub(params),
      this.searchOpenCorporates(params),
    ]);

    if (secResults.status === 'fulfilled') leads.push(...secResults.value);
    if (githubResults.status === 'fulfilled') leads.push(...githubResults.value);
    if (openCorpResults.status === 'fulfilled') leads.push(...openCorpResults.value);

    this.logger.log(`Public data sources found ${leads.length} leads`);
    return leads;
  }

  /**
   * SEC EDGAR - FREE US public company data
   * https://www.sec.gov/cgi-bin/browse-edgar
   */
  private async searchSEC(params: PublicDataSearchParams): Promise<Partial<DiscoveredLead>[]> {
    const leads: Partial<DiscoveredLead>[] = [];

    try {
      // SEC full-text search API
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get('https://efts.sec.gov/LATEST/search-index', {
          params: {
            q: params.query,
            dateRange: 'custom',
            startdt: '2020-01-01',
            enddt: new Date().toISOString().split('T')[0],
            forms: '10-K,10-Q,8-K', // Annual, quarterly, current reports
          },
          timeout: 15000,
        })
      );

      const hits = response.data?.hits?.hits || [];

      for (const hit of hits.slice(0, 20)) {
        const source = hit._source;
        if (!source) continue;

        // Extract company info from SEC filing
        leads.push({
          company: source.display_names?.[0] || source.entity,
          companySize: '1000+', // Public companies are large
          industry: source.sic_description || params.industry,
          location: source.state_country || params.location,
          role: 'Executive',
          dataSource: ['sec_edgar'],
          confidence: 0.8, // High confidence - official data
          notes: `SEC CIK: ${source.cik}, Filing: ${source.form}`,
        });
      }

      this.logger.log(`SEC EDGAR found ${leads.length} companies`);
    } catch (error) {
      this.logger.warn(`SEC search failed: ${error.message}`);
    }

    return leads;
  }

  /**
   * GitHub API - FREE for tech leads
   * Find developers, CTOs, tech founders by their GitHub activity
   */
  private async searchGitHub(params: PublicDataSearchParams): Promise<Partial<DiscoveredLead>[]> {
    const leads: Partial<DiscoveredLead>[] = [];

    // Skip if not tech-related
    const techTerms = ['tech', 'software', 'developer', 'engineer', 'cto', 'founder'];
    const isTechy = techTerms.some(term => 
      params.query?.toLowerCase().includes(term) ||
      params.industry?.toLowerCase().includes(term)
    );

    if (!isTechy) return leads;

    try {
      // Search GitHub users
      const query = `${params.query} ${params.location || ''}`.trim();
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get('https://api.github.com/search/users', {
          params: {
            q: `${query} type:user`,
            per_page: 30,
            sort: 'followers',
          },
          headers: {
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'LeadFlowAI/1.0',
          },
          timeout: 10000,
        })
      );

      const users = response.data?.items || [];

      // Get details for top users (rate limited to 60/hour without auth)
      for (const user of users.slice(0, 10)) {
        try {
          const detailResponse: AxiosResponse<any> = await firstValueFrom(
            this.http.get(`https://api.github.com/users/${user.login}`, {
              headers: {
                'Accept': 'application/vnd.github.v3+json',
                'User-Agent': 'LeadFlowAI/1.0',
              },
            })
          );

          const details = detailResponse.data;
          
          if (details.name || details.company) {
            leads.push({
              fullName: details.name || user.login,
              company: details.company?.replace(/^@/, '') || 'Independent',
              role: details.bio?.match(/(CTO|CEO|Founder|Engineer|Developer|Lead)/i)?.[0] || 'Developer',
              email: details.email, // Public email if set
              companyWebsite: details.blog,
              location: details.location,
              linkedinUrl: undefined,
              dataSource: ['github'],
              confidence: details.email ? 0.8 : 0.5,
              notes: `GitHub: ${user.login}, Followers: ${details.followers}`,
            });
          }
        } catch (e) {
          // Rate limited or error, skip this user
        }
      }

      this.logger.log(`GitHub found ${leads.length} tech leads`);
    } catch (error) {
      this.logger.warn(`GitHub search failed: ${error.message}`);
    }

    return leads;
  }

  /**
   * OpenCorporates - FREE company registry data
   * Limited to 50 requests/day without API key
   */
  private async searchOpenCorporates(params: PublicDataSearchParams): Promise<Partial<DiscoveredLead>[]> {
    const leads: Partial<DiscoveredLead>[] = [];

    try {
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get('https://api.opencorporates.com/v0.4/companies/search', {
          params: {
            q: params.query,
            per_page: 30,
          },
          timeout: 10000,
        })
      );

      const companies = response.data?.results?.companies || [];

      for (const item of companies) {
        const company = item.company;
        if (!company) continue;

        leads.push({
          company: company.name,
          location: company.registered_address_in_full || company.jurisdiction_code,
          companyWebsite: company.registry_url,
          industry: company.industry_codes?.[0]?.description,
          role: 'Director/Officer',
          dataSource: ['opencorporates'],
          confidence: 0.7,
          notes: `Registered: ${company.incorporation_date}, Status: ${company.company_type}`,
        });
      }

      this.logger.log(`OpenCorporates found ${leads.length} companies`);
    } catch (error) {
      this.logger.warn(`OpenCorporates search failed: ${error.message}`);
    }

    return leads;
  }

  /**
   * Get company officers from SEC (for public US companies)
   */
  async getCompanyOfficers(cik: string): Promise<Partial<DiscoveredLead>[]> {
    const leads: Partial<DiscoveredLead>[] = [];

    try {
      // SEC company facts API
      const paddedCik = cik.padStart(10, '0');
      const response: AxiosResponse<any> = await firstValueFrom(
        this.http.get(`https://data.sec.gov/submissions/CIK${paddedCik}.json`, {
          headers: {
            'User-Agent': 'LeadFlowAI contact@leadflow.ai',
          },
          timeout: 10000,
        })
      );

      const data = response.data;
      if (!data) return leads;

      // Extract officer information from recent filings
      const officers = data.officers || [];
      
      for (const officer of officers) {
        leads.push({
          fullName: officer.name,
          company: data.name,
          role: officer.title,
          location: `${data.addresses?.business?.stateOrCountry || ''}`,
          industry: data.sicDescription,
          dataSource: ['sec_edgar'],
          confidence: 0.9,
        });
      }
    } catch (error) {
      this.logger.warn(`SEC officer lookup failed: ${error.message}`);
    }

    return leads;
  }
}
