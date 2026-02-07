/**
 * Web Search Provider
 * 
 * Uses search APIs (Serper, SerpAPI, or Brave Search) to find companies
 * and contacts from web search results.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';
import { DiscoveredLead } from '../lead-discovery.service';

interface WebSearchParams {
  keywords: string[];
  jobTitle?: string;
  industry?: string;
  location?: string;
}

interface SearchResult {
  title: string;
  link: string;
  snippet: string;
  position: number;
}

@Injectable()
export class WebSearchProvider {
  private readonly logger = new Logger(WebSearchProvider.name);
  private readonly serperKey: string | undefined;
  private readonly serpApiKey: string | undefined;
  private readonly braveKey: string | undefined;

  constructor(
    private config: ConfigService,
    private http: HttpService,
  ) {
    this.serperKey = this.config.get<string>('SERPER_API_KEY');
    this.serpApiKey = this.config.get<string>('SERPAPI_KEY');
    this.braveKey = this.config.get<string>('BRAVE_SEARCH_API_KEY');

    if (!this.serperKey && !this.serpApiKey && !this.braveKey) {
      this.logger.warn('No web search API configured - web search disabled');
    }
  }

  isAvailable(): boolean {
    return !!(this.serperKey || this.serpApiKey || this.braveKey);
  }

  /**
   * Search for companies/contacts using web search
   */
  async searchCompanies(params: WebSearchParams): Promise<Partial<DiscoveredLead>[]> {
    if (!this.isAvailable()) {
      return [];
    }

    const leads: Partial<DiscoveredLead>[] = [];

    try {
      // Build search queries
      const queries = this.buildSearchQueries(params);

      for (const query of queries) {
        const results = await this.executeSearch(query);
        const extracted = this.extractLeadsFromResults(results, params);
        leads.push(...extracted);
      }

      // Deduplicate by company
      const unique = this.deduplicateByCompany(leads);
      
      this.logger.log(`Web search found ${unique.length} leads`);
      return unique;

    } catch (error) {
      this.logger.error('Web search failed', error);
      throw error;
    }
  }

  /**
   * Build optimized search queries
   */
  private buildSearchQueries(params: WebSearchParams): string[] {
    const queries: string[] = [];
    const base = params.keywords.join(' ');

    // Query for companies
    if (params.industry && params.location) {
      queries.push(`${base} ${params.industry} companies ${params.location}`);
    } else if (params.industry) {
      queries.push(`${base} ${params.industry} companies`);
    } else if (params.location) {
      queries.push(`${base} companies ${params.location}`);
    } else {
      queries.push(`${base} companies`);
    }

    // Query for decision makers
    if (params.jobTitle) {
      queries.push(`${params.jobTitle} ${params.industry || ''} ${params.location || ''} contact`);
    }

    // LinkedIn specific query
    queries.push(`site:linkedin.com/in ${params.jobTitle || 'CEO'} ${params.industry || ''} ${params.location || ''}`);

    return queries.slice(0, 3); // Limit queries
  }

  /**
   * Execute search using available API
   */
  private async executeSearch(query: string): Promise<SearchResult[]> {
    if (this.serperKey) {
      return this.serperSearch(query);
    }
    if (this.serpApiKey) {
      return this.serpApiSearch(query);
    }
    if (this.braveKey) {
      return this.braveSearch(query);
    }
    return [];
  }

  /**
   * Serper.dev Google Search API
   */
  private async serperSearch(query: string): Promise<SearchResult[]> {
    const response: AxiosResponse<any> = await firstValueFrom(
      this.http.post(
        'https://google.serper.dev/search',
        { q: query, num: 20 },
        {
          headers: {
            'X-API-KEY': this.serperKey!,
            'Content-Type': 'application/json',
          },
        }
      )
    );

    return (response.data.organic || []).map((r: any, i: number) => ({
      title: r.title,
      link: r.link,
      snippet: r.snippet,
      position: i + 1,
    }));
  }

  /**
   * SerpAPI Google Search
   */
  private async serpApiSearch(query: string): Promise<SearchResult[]> {
    const response: AxiosResponse<any> = await firstValueFrom(
      this.http.get('https://serpapi.com/search', {
        params: {
          q: query,
          api_key: this.serpApiKey,
          num: 20,
        },
      })
    );

    return (response.data.organic_results || []).map((r: any, i: number) => ({
      title: r.title,
      link: r.link,
      snippet: r.snippet,
      position: i + 1,
    }));
  }

  /**
   * Brave Search API
   */
  private async braveSearch(query: string): Promise<SearchResult[]> {
    const response: AxiosResponse<any> = await firstValueFrom(
      this.http.get('https://api.search.brave.com/res/v1/web/search', {
        params: { q: query, count: 20 },
        headers: {
          'X-Subscription-Token': this.braveKey!,
        },
      })
    );

    return (response.data.web?.results || []).map((r: any, i: number) => ({
      title: r.title,
      link: r.url,
      snippet: r.description,
      position: i + 1,
    }));
  }

  /**
   * Extract leads from search results
   */
  private extractLeadsFromResults(
    results: SearchResult[],
    params: WebSearchParams,
  ): Partial<DiscoveredLead>[] {
    const leads: Partial<DiscoveredLead>[] = [];

    for (const result of results) {
      // Try to extract LinkedIn profile
      if (result.link.includes('linkedin.com/in/')) {
        const lead = this.extractLinkedInLead(result);
        if (lead) leads.push(lead);
        continue;
      }

      // Try to extract company lead
      if (result.link.includes('linkedin.com/company/')) {
        const lead = this.extractCompanyLead(result);
        if (lead) leads.push(lead);
        continue;
      }

      // Try to extract from general result
      const lead = this.extractGeneralLead(result, params);
      if (lead) leads.push(lead);
    }

    return leads;
  }

  /**
   * Extract lead from LinkedIn profile result
   */
  private extractLinkedInLead(result: SearchResult): Partial<DiscoveredLead> | null {
    // Extract name from title (usually "Name - Title - Company | LinkedIn")
    const titleMatch = result.title.match(/^([^-|]+?)(?:\s*[-|]\s*(.+?))?(?:\s*[-|]\s*(.+?))?(?:\s*\|\s*LinkedIn)?$/);
    if (!titleMatch) return null;

    const name = titleMatch[1]?.trim();
    const roleOrCompany = titleMatch[2]?.trim();
    const company = titleMatch[3]?.trim() || roleOrCompany;

    if (!name) return null;

    const nameParts = name.split(' ');
    const firstName = nameParts[0];
    const lastName = nameParts.slice(1).join(' ');

    return {
      fullName: name,
      firstName,
      lastName,
      company: company || 'Unknown',
      role: titleMatch[3] ? roleOrCompany : undefined,
      linkedinUrl: result.link,
      dataSource: ['web_search'],
    };
  }

  /**
   * Extract lead from company page result
   */
  private extractCompanyLead(result: SearchResult): Partial<DiscoveredLead> | null {
    // Extract company name from title
    const companyMatch = result.title.match(/^(.+?)(?:\s*\|\s*LinkedIn)?$/);
    if (!companyMatch) return null;

    const company = companyMatch[1].trim();

    // Extract info from snippet
    const industryMatch = result.snippet.match(/Industry:\s*([^.]+)/i);
    const sizeMatch = result.snippet.match(/(\d+[-+]?\s*(?:to\s*\d+)?\s*employees)/i);
    const locationMatch = result.snippet.match(/(?:Based in|Located in|Headquarters:?)\s*([^.]+)/i);

    return {
      fullName: 'Business Owner',
      company,
      industry: industryMatch?.[1],
      companySize: sizeMatch?.[1],
      location: locationMatch?.[1],
      linkedinUrl: result.link,
      dataSource: ['web_search'],
    };
  }

  /**
   * Extract lead from general search result
   */
  private extractGeneralLead(
    result: SearchResult,
    params: WebSearchParams,
  ): Partial<DiscoveredLead> | null {
    // Look for company website
    const domain = this.extractDomain(result.link);
    if (!domain) return null;

    // Extract company name from domain or title
    const companyFromDomain = this.domainToCompany(domain);
    const companyFromTitle = result.title.split('|')[0]?.split('-')[0]?.trim();

    const company = companyFromTitle || companyFromDomain;
    if (!company || company.length < 2) return null;

    // Check if result is relevant
    const snippet = result.snippet.toLowerCase();
    const isRelevant = params.keywords.some(kw => snippet.includes(kw.toLowerCase())) ||
                       (params.industry && snippet.includes(params.industry.toLowerCase()));

    if (!isRelevant) return null;

    return {
      fullName: 'Business Contact',
      company,
      companyWebsite: `https://${domain}`,
      location: params.location,
      industry: params.industry,
      dataSource: ['web_search'],
    };
  }

  /**
   * Extract domain from URL
   */
  private extractDomain(url: string): string | null {
    try {
      const parsed = new URL(url);
      return parsed.hostname.replace(/^www\./, '');
    } catch {
      return null;
    }
  }

  /**
   * Convert domain to company name
   */
  private domainToCompany(domain: string): string {
    const name = domain.split('.')[0];
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  /**
   * Deduplicate leads by company
   */
  private deduplicateByCompany(leads: Partial<DiscoveredLead>[]): Partial<DiscoveredLead>[] {
    const seen = new Map<string, Partial<DiscoveredLead>>();

    for (const lead of leads) {
      const key = (lead.company || '').toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, lead);
      }
    }

    return Array.from(seen.values());
  }
}
