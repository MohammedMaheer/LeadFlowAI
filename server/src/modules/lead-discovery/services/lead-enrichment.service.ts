/**
 * Lead Enrichment Service
 * 
 * Orchestrates data enrichment from multiple sources to build comprehensive lead profiles.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HunterEmailProvider } from '../providers/hunter-email.provider';
import { ClearbitProvider } from '../providers/clearbit.provider';
import { LinkedInProvider } from '../providers/linkedin.provider';
import { DiscoveredLead } from '../lead-discovery.service';

export interface EnrichmentOptions {
  findEmail?: boolean;
  verifyEmail?: boolean;
  enrichCompany?: boolean;
  enrichPerson?: boolean;
  findLinkedIn?: boolean;
}

interface EnrichmentResult {
  lead: Partial<DiscoveredLead>;
  fieldsEnriched: string[];
  sourcesUsed: string[];
  errors: string[];
}

@Injectable()
export class LeadEnrichmentService {
  private readonly logger = new Logger(LeadEnrichmentService.name);

  constructor(
    private config: ConfigService,
    private hunterProvider: HunterEmailProvider,
    private clearbitProvider: ClearbitProvider,
    private linkedinProvider: LinkedInProvider,
  ) {}

  /**
   * Enrich a single lead with additional data
   */
  async enrichLead(
    lead: Partial<DiscoveredLead>,
    options: EnrichmentOptions = {},
  ): Promise<EnrichmentResult> {
    const fieldsEnriched: string[] = [];
    const sourcesUsed: string[] = [];
    const errors: string[] = [];
    const enrichedLead = { ...lead };

    const defaultOptions: EnrichmentOptions = {
      findEmail: !lead.email,
      verifyEmail: !!lead.email,
      enrichCompany: !!lead.company,
      enrichPerson: !!lead.fullName,
      findLinkedIn: !lead.linkedinUrl,
    };

    const mergedOptions = { ...defaultOptions, ...options };

    // Run enrichment tasks in parallel
    const tasks: Promise<void | number>[] = [];

    // Email discovery
    if (mergedOptions.findEmail && lead.fullName && lead.company) {
      tasks.push(
        this.findEmail(enrichedLead).then(result => {
          if (result) {
            fieldsEnriched.push('email');
            sourcesUsed.push('hunter');
          }
        }).catch(err => errors.push(`Email discovery: ${err.message}`))
      );
    }

    // Email verification
    if (mergedOptions.verifyEmail && lead.email) {
      tasks.push(
        this.verifyEmail(enrichedLead).then(result => {
          if (result) {
            fieldsEnriched.push('emailVerified');
            sourcesUsed.push('hunter');
          }
        }).catch(err => errors.push(`Email verification: ${err.message}`))
      );
    }

    // Company enrichment
    if (mergedOptions.enrichCompany && (lead.company || lead.companyWebsite)) {
      tasks.push(
        this.enrichCompanyData(enrichedLead).then(result => {
          if (result) {
            fieldsEnriched.push(...result);
            sourcesUsed.push('clearbit');
          }
        }).catch(err => errors.push(`Company enrichment: ${err.message}`))
      );
    }

    // Person enrichment
    if (mergedOptions.enrichPerson && lead.email) {
      tasks.push(
        this.enrichPersonData(enrichedLead).then(result => {
          if (result) {
            fieldsEnriched.push(...result);
            sourcesUsed.push('clearbit');
          }
        }).catch(err => errors.push(`Person enrichment: ${err.message}`))
      );
    }

    // LinkedIn discovery
    if (mergedOptions.findLinkedIn && lead.fullName && lead.company) {
      tasks.push(
        this.findLinkedIn(enrichedLead).then(result => {
          if (result) {
            fieldsEnriched.push('linkedinUrl');
            sourcesUsed.push('linkedin');
          }
        }).catch(err => errors.push(`LinkedIn discovery: ${err.message}`))
      );
    }

    // Wait for all tasks
    await Promise.allSettled(tasks);

    // Update data sources
    enrichedLead.dataSource = [
      ...new Set([...(lead.dataSource || []), ...sourcesUsed]),
    ];

    // Update verification timestamp
    if (fieldsEnriched.length > 0) {
      enrichedLead.lastVerified = new Date();
    }

    return {
      lead: enrichedLead,
      fieldsEnriched,
      sourcesUsed: [...new Set(sourcesUsed)],
      errors,
    };
  }

  /**
   * Batch enrich multiple leads
   */
  async enrichLeads(
    leads: Partial<DiscoveredLead>[],
    options: EnrichmentOptions = {},
  ): Promise<EnrichmentResult[]> {
    // Process leads in batches to respect API rate limits
    const batchSize = 10;
    const results: EnrichmentResult[] = [];
    const delayMs = 1000; // 1 second between batches

    for (let i = 0; i < leads.length; i += batchSize) {
      const batch = leads.slice(i, i + batchSize);
      
      const batchResults = await Promise.all(
        batch.map(lead => this.enrichLead(lead, options))
      );
      
      results.push(...batchResults);

      // Delay between batches
      if (i + batchSize < leads.length) {
        await this.delay(delayMs);
      }
    }

    return results;
  }

  /**
   * Find email for a lead using Hunter.io
   */
  private async findEmail(lead: Partial<DiscoveredLead>): Promise<boolean> {
    if (!lead.fullName || !lead.company) {
      return false;
    }

    // Extract domain from company website if available
    let domain: string | undefined;
    if (lead.companyWebsite) {
      try {
        const url = new URL(
          lead.companyWebsite.startsWith('http')
            ? lead.companyWebsite
            : `https://${lead.companyWebsite}`
        );
        domain = url.hostname.replace('www.', '');
      } catch {
        // Invalid URL, domain remains empty
      }
    }

    const [firstName, ...lastParts] = lead.fullName.split(' ');
    const lastName = lastParts.join(' ') || '';

    const result = await this.hunterProvider.findEmail({
      firstName,
      lastName,
      company: lead.company!,
      domain,
    });

    if (result?.email) {
      lead.email = result.email;
      if (result.score) {
        lead.confidence = Math.max(lead.confidence || 0, result.score / 100);
      }
      return true;
    }

    return false;
  }

  /**
   * Verify existing email
   */
  private async verifyEmail(lead: Partial<DiscoveredLead>): Promise<boolean> {
    if (!lead.email) {
      return false;
    }

    const result = await this.hunterProvider.verifyEmail(lead.email);
    
    if (result) {
      if (result.valid) {
        lead.lastVerified = new Date();
        lead.confidence = Math.max(lead.confidence || 0, 0.9);
        return true;
      } else {
        // Mark as unverified
        lead.confidence = Math.min(lead.confidence || 0.5, 0.3);
      }
    }

    return false;
  }

  /**
   * Enrich company data using Clearbit
   */
  private async enrichCompanyData(
    lead: Partial<DiscoveredLead>,
  ): Promise<string[]> {
    const fieldsEnriched: string[] = [];
    
    let domain = lead.companyWebsite;
    if (!domain && lead.company) {
      // Try to find domain from company name
      const companyContacts = await this.hunterProvider.findCompanyContacts(
        lead.company
      );
      if (companyContacts?.length > 0 && companyContacts[0].email) {
        // Extract domain from email
        const emailParts = companyContacts[0].email.split('@');
        if (emailParts.length === 2) {
          domain = emailParts[1];
          lead.companyWebsite = domain;
          fieldsEnriched.push('companyWebsite');
        }
      }
    }

    if (!domain) {
      return fieldsEnriched;
    }

    const companyData = await this.clearbitProvider.enrichCompany(domain);
    
    if (companyData) {
      if (companyData.industry && !lead.industry) {
        lead.industry = companyData.industry;
        fieldsEnriched.push('industry');
      }
      if (companyData.employeeCount && !lead.companySize) {
        lead.companySize = String(companyData.employeeCount);
        fieldsEnriched.push('companySize');
      }
      if (companyData.location) {
        if (!lead.location) {
          lead.location = companyData.location;
          fieldsEnriched.push('location');
        }
      }
      if (companyData.linkedin && !lead.linkedinUrl) {
        lead.linkedinUrl = companyData.linkedin;
        fieldsEnriched.push('linkedinUrl');
      }
      if (companyData.description) {
        lead.notes = companyData.description;
        fieldsEnriched.push('notes');
      }
    }

    return fieldsEnriched;
  }

  /**
   * Enrich person data using Clearbit
   */
  private async enrichPersonData(
    lead: Partial<DiscoveredLead>,
  ): Promise<string[]> {
    if (!lead.email) {
      return [];
    }

    const fieldsEnriched: string[] = [];
    const personData = await this.clearbitProvider.enrichPerson(lead.email);

    if (personData) {
      if (personData.fullName && !lead.fullName) {
        lead.fullName = personData.fullName;
        fieldsEnriched.push('fullName');
      }
      if (personData.role && !lead.role) {
        lead.role = personData.role;
        fieldsEnriched.push('role');
      }
      if (personData.company?.name && !lead.company) {
        lead.company = personData.company.name;
        fieldsEnriched.push('company');
      }
      if (personData.linkedin && !lead.linkedinUrl) {
        lead.linkedinUrl = personData.linkedin;
        fieldsEnriched.push('linkedinUrl');
      }
      if (personData.location && !lead.location) {
        lead.location = personData.location;
        fieldsEnriched.push('location');
      }
    }

    return fieldsEnriched;
  }

  /**
   * Find LinkedIn profile for a lead
   */
  private async findLinkedIn(lead: Partial<DiscoveredLead>): Promise<boolean> {
    if (!lead.fullName) {
      return false;
    }

    const profiles = await this.linkedinProvider.searchProfiles({
      keywords: lead.fullName ? [lead.fullName] : undefined,
      company: lead.company,
      jobTitle: lead.role,
    });

    if (profiles?.length) {
      // Find best match
      const bestMatch = profiles.find(
        p => p.company?.toLowerCase() === lead.company?.toLowerCase()
      ) || profiles[0];

      if (bestMatch.linkedinUrl) {
        lead.linkedinUrl = bestMatch.linkedinUrl;
        return true;
      }
    }

    return false;
  }

  /**
   * Quick enrich - minimal enrichment for speed
   */
  async quickEnrich(lead: Partial<DiscoveredLead>): Promise<Partial<DiscoveredLead>> {
    const result = await this.enrichLead(lead, {
      findEmail: true,
      verifyEmail: false,
      enrichCompany: false,
      enrichPerson: false,
      findLinkedIn: false,
    });
    return result.lead;
  }

  /**
   * Deep enrich - comprehensive enrichment
   */
  async deepEnrich(lead: Partial<DiscoveredLead>): Promise<Partial<DiscoveredLead>> {
    const result = await this.enrichLead(lead, {
      findEmail: true,
      verifyEmail: true,
      enrichCompany: true,
      enrichPerson: true,
      findLinkedIn: true,
    });
    return result.lead;
  }

  /**
   * Helper delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
