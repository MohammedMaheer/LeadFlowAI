/**
 * useLeadDiscovery Hook
 * 
 * React hook for the in-house lead discovery system.
 * Automatically collects device context (location, network) and sends to backend.
 */

import { useState, useCallback, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Network } from '@capacitor/network';
import { useToast } from './use-toast';

// Types
export interface DeviceContext {
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  city?: string;
  region?: string;
  country?: string;
  networkType?: 'wifi' | 'cellular' | '4g' | '5g' | 'unknown';
  carrier?: string;
  ipAddress?: string;
  platform?: 'ios' | 'android' | 'web';
  timezone?: string;
}

export interface LeadSearchCriteria {
  jobTitle?: string;
  industry?: string;
  companySize?: string;
  keywords?: string[];
  location?: string;
  radius?: number;
  useDeviceLocation?: boolean;
  minScore?: number;
  requireEmail?: boolean;
  requirePhone?: boolean;
  limit?: number;
}

export interface DiscoveredLead {
  id: string;
  fullName: string;
  email?: string;
  phone?: string;
  company: string;
  role?: string;
  industry?: string;
  companySize?: string;
  companyWebsite?: string;
  linkedinUrl?: string;
  location?: string;
  city?: string;
  distanceKm?: number;
  score: number;
  confidence: number;
  scoreBreakdown: {
    dataCompleteness: number;
    roleMatch: number;
    industryMatch: number;
    locationMatch: number;
    companySize: number;
    contactability: number;
  };
  dataSource: string[];
  lastVerified?: string;
  notes?: string;
}

export interface DiscoveryResult {
  leads: DiscoveredLead[];
  total: number;
  sourcesUsed: string[];
  sourcesFailed: string[];
  searchLocation?: {
    latitude: number;
    longitude: number;
    city?: string;
    region?: string;
    country?: string;
  };
  aiGenerated: boolean;
  processingTime: number;
}

interface UseLeadDiscoveryReturn {
  // State
  isLoading: boolean;
  error: string | null;
  leads: DiscoveredLead[];
  result: DiscoveryResult | null;
  deviceContext: DeviceContext | null;
  
  // Actions
  discoverLeads: (criteria: LeadSearchCriteria) => Promise<DiscoveryResult | null>;
  quickSearch: (query: string, location?: string) => Promise<DiscoveryResult | null>;
  enrichLead: (lead: Partial<DiscoveredLead>) => Promise<DiscoveredLead | null>;
  getDeviceContext: () => Promise<DeviceContext>;
  clearResults: () => void;
  
  // Device capabilities
  hasLocationPermission: boolean;
  requestLocationPermission: () => Promise<boolean>;
}

// API base URL
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export function useLeadDiscovery(): UseLeadDiscoveryReturn {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leads, setLeads] = useState<DiscoveredLead[]>([]);
  const [result, setResult] = useState<DiscoveryResult | null>(null);
  const [deviceContext, setDeviceContext] = useState<DeviceContext | null>(null);
  const [hasLocationPermission, setHasLocationPermission] = useState(false);

  // Get auth token
  const getAuthToken = (): string | null => {
    return localStorage.getItem('auth_token');
  };

  // Check location permission on mount
  useEffect(() => {
    checkLocationPermission();
  }, []);

  // Check if we have location permission
  const checkLocationPermission = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        const status = await Geolocation.checkPermissions();
        setHasLocationPermission(status.location === 'granted');
      } else {
        // Web: Check navigator.permissions if available
        if ('permissions' in navigator) {
          const result = await navigator.permissions.query({ name: 'geolocation' });
          setHasLocationPermission(result.state === 'granted');
        }
      }
    } catch (e) {
      console.warn('Could not check location permission:', e);
    }
  };

  // Request location permission
  const requestLocationPermission = useCallback(async (): Promise<boolean> => {
    try {
      if (Capacitor.isNativePlatform()) {
        const status = await Geolocation.requestPermissions();
        const granted = status.location === 'granted';
        setHasLocationPermission(granted);
        return granted;
      } else {
        // Web: Trigger permission prompt by getting position
        return new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            () => {
              setHasLocationPermission(true);
              resolve(true);
            },
            () => {
              setHasLocationPermission(false);
              resolve(false);
            }
          );
        });
      }
    } catch (e) {
      console.error('Failed to request location permission:', e);
      return false;
    }
  }, []);

  // Collect device context
  const getDeviceContext = useCallback(async (): Promise<DeviceContext> => {
    const context: DeviceContext = {
      platform: Capacitor.isNativePlatform()
        ? (Capacitor.getPlatform() as 'ios' | 'android')
        : 'web',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };

    // Get location
    try {
      if (Capacitor.isNativePlatform()) {
        const position = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 10000,
        });
        context.latitude = position.coords.latitude;
        context.longitude = position.coords.longitude;
        context.accuracy = position.coords.accuracy;
      } else {
        // Web geolocation
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
          });
        });
        context.latitude = position.coords.latitude;
        context.longitude = position.coords.longitude;
        context.accuracy = position.coords.accuracy;
      }
    } catch (e) {
      console.warn('Could not get location:', e);
    }

    // Get network info
    try {
      if (Capacitor.isNativePlatform()) {
        const networkStatus = await Network.getStatus();
        context.networkType = networkStatus.connectionType as any;
      } else {
        // Web: Use Network Information API if available
        const nav = navigator as any;
        if (nav.connection) {
          context.networkType = nav.connection.effectiveType || 'unknown';
        }
      }
    } catch (e) {
      console.warn('Could not get network info:', e);
    }

    setDeviceContext(context);
    return context;
  }, []);

  // Main discovery function
  const discoverLeads = useCallback(async (
    criteria: LeadSearchCriteria
  ): Promise<DiscoveryResult | null> => {
    setIsLoading(true);
    setError(null);

    try {
      // Get device context if using device location
      let context: DeviceContext | undefined;
      if (criteria.useDeviceLocation) {
        context = await getDeviceContext();
      }

      const token = getAuthToken();
      if (!token) {
        throw new Error('Not authenticated');
      }

      const response = await fetch(`${API_BASE}/api/lead-discovery/discover`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          criteria,
          deviceContext: context,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to discover leads');
      }

      const data: DiscoveryResult = await response.json();
      
      setLeads(data.leads);
      setResult(data);

      // Show toast with results
      const sourceText = data.aiGenerated
        ? 'AI-generated (fallback)'
        : data.sourcesUsed.join(', ');

      toast({
        title: `Found ${data.total} leads`,
        description: `Sources: ${sourceText}. Processing time: ${data.processingTime}ms`,
      });

      return data;
    } catch (e: any) {
      const message = e.message || 'Failed to discover leads';
      setError(message);
      toast({
        title: 'Discovery failed',
        description: message,
        variant: 'destructive',
      });
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [getDeviceContext, toast]);

  // Quick search function
  const quickSearch = useCallback(async (
    query: string,
    location?: string
  ): Promise<DiscoveryResult | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const token = getAuthToken();
      if (!token) {
        throw new Error('Not authenticated');
      }

      const params = new URLSearchParams({ q: query });
      if (location) params.append('location', location);

      const response = await fetch(
        `${API_BASE}/api/lead-discovery/search?${params}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error('Search failed');
      }

      const data: DiscoveryResult = await response.json();
      setLeads(data.leads);
      setResult(data);
      return data;
    } catch (e: any) {
      setError(e.message);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Enrich a single lead
  const enrichLead = useCallback(async (
    lead: Partial<DiscoveredLead>
  ): Promise<DiscoveredLead | null> => {
    try {
      const token = getAuthToken();
      if (!token) {
        throw new Error('Not authenticated');
      }

      const response = await fetch(`${API_BASE}/api/lead-discovery/enrich`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          fullName: lead.fullName,
          email: lead.email,
          company: lead.company,
          companyWebsite: lead.companyWebsite,
          role: lead.role,
          linkedinUrl: lead.linkedinUrl,
        }),
      });

      if (!response.ok) {
        throw new Error('Enrichment failed');
      }

      const data = await response.json();
      return data.lead;
    } catch (e: any) {
      toast({
        title: 'Enrichment failed',
        description: e.message,
        variant: 'destructive',
      });
      return null;
    }
  }, [toast]);

  // Clear results
  const clearResults = useCallback(() => {
    setLeads([]);
    setResult(null);
    setError(null);
  }, []);

  return {
    isLoading,
    error,
    leads,
    result,
    deviceContext,
    discoverLeads,
    quickSearch,
    enrichLead,
    getDeviceContext,
    clearResults,
    hasLocationPermission,
    requestLocationPermission,
  };
}

export default useLeadDiscovery;
