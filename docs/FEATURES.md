# LeadFlow AI - Features Documentation

## Overview

LeadFlow AI is a standalone AI-powered lead management and sales intelligence platform with a **human-in-the-loop** architecture. The platform uses AI to generate, research, and prepare everything—while humans maintain control over actual message delivery.

**Core Philosophy:**
- AI generates intelligent, personalized messages
- AI recommends optimal timing and channels  
- AI scores and prioritizes leads
- Humans review, adjust, and send every message manually
- Platform uses deep links to open native apps with pre-filled messages

## Architecture

### Tech Stack

| Component | Technology |
|-----------|------------|
| **Frontend** | React 18, TypeScript, Vite, TailwindCSS, shadcn/ui |
| **Backend** | NestJS 10, TypeScript |
| **Database** | PostgreSQL 14+ with Prisma ORM |
| **Queue** | BullMQ + Redis 6+ |
| **AI** | OpenAI API (GPT-4o-mini or GPT-4o) |
| **Mobile** | Capacitor 8 (iOS/Android) |
| **Auth** | JWT with access + refresh tokens |

### Project Structure

```
leadflow-ai/
├── src/                        # React frontend
│   ├── components/             # UI components
│   │   ├── messages/           # Human-in-loop messaging
│   │   ├── leads/              # Lead management
│   │   ├── campaigns/          # Campaign builder
│   │   ├── dashboard/          # Dashboard widgets
│   │   └── ui/                 # shadcn/ui components
│   ├── hooks/                  # Custom React hooks (API integrations)
│   ├── lib/                    # Utilities
│   │   ├── api.ts              # API client with token refresh
│   │   └── platform.ts         # Platform detection (web/native)
│   ├── pages/                  # Page components
│   └── integrations/           # External service integrations
├── server/                     # NestJS backend
│   ├── src/
│   │   ├── modules/            # Feature modules
│   │   │   ├── ai/             # AI services (6 specialized)
│   │   │   ├── auth/           # JWT authentication
│   │   │   ├── leads/          # Lead management
│   │   │   ├── messages/       # Deep link messaging
│   │   │   ├── campaigns/      # Campaign management
│   │   │   ├── follow-ups/     # Follow-up scheduling
│   │   │   ├── notifications/  # Alert system
│   │   │   ├── analytics/      # Reporting & insights
│   │   │   ├── templates/      # Message templates
│   │   │   ├── location/       # Geolocation features
│   │   │   ├── audit/          # Activity logging
│   │   │   ├── users/          # User management
│   │   │   └── workers/        # BullMQ background jobs
│   │   └── common/             # Shared guards, decorators, pipes
│   └── prisma/
│       └── schema.prisma       # Database schema (17 tables)
├── android/                    # Capacitor Android project
├── docs/                       # Documentation
└── docker-compose.yml          # Docker orchestration
```

---

## Features

### 1. Authentication

JWT-based authentication with secure password hashing.

**Endpoints:**
- `POST /api/auth/signup` - Register new user
- `POST /api/auth/signin` - Login and get JWT token
- `GET /api/auth/me` - Get current user profile
- `PUT /api/auth/profile` - Update user profile
- `PUT /api/auth/password` - Change password

**Implementation:**
- Passwords hashed with bcryptjs (10 rounds)
- JWT tokens expire in 7 days
- Auth middleware validates all protected routes

---

### 2. Dashboard

Real-time dashboard with key metrics and activity feed.

**Endpoints:**
- `GET /api/dashboard/stats` - Dashboard metrics
- `GET /api/dashboard/activity-summary` - Recent activity summary

**Metrics Displayed:**
- Total leads count
- Active campaigns
- Messages sent
- Follow-ups due
- Conversion rate trends

---

### 3. Lead Management

Complete CRUD operations with AI-powered features.

**Endpoints:**
- `GET /api/leads` - List leads with pagination/filtering
- `POST /api/leads` - Create new lead
- `GET /api/leads/:id` - Get lead details
- `PUT /api/leads/:id` - Update lead
- `DELETE /api/leads/:id` - Delete lead
- `PUT /api/leads/:id/star` - Toggle star status
- `POST /api/leads/bulk` - Bulk create leads

**Lead Properties:**
```typescript
interface Lead {
  id: string;
  user_id: string;
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  role?: string;
  industry?: string;
  location?: string;
  headline?: string;
  source?: string;
  score: 'hot' | 'warm' | 'cold';
  score_value: number;
  notes?: string;
  is_starred: boolean;
  created_at: string;
  updated_at: string;
}
```

---

### 4. AI Features (OpenAI Integration)

All AI features use OpenAI's GPT models.

**Endpoints:**
- `POST /api/ai/lead-summary` - Generate lead insights
- `POST /api/ai/score-lead` - AI-powered lead scoring
- `POST /api/ai/suggest-outreach` - Generate personalized messages
- `POST /api/ai/find-leads` - AI lead generation
- `POST /api/ai/generate-campaign` - Create campaign templates
- `POST /api/ai/generate-campaign-sequence` - Multi-step sequences
- `POST /api/ai/linkedin-search` - Simulated LinkedIn search

**Lead Summary:**
```typescript
// Request
{ lead: Lead }

// Response
{ content: string } // 2-3 sentence summary
```

**Lead Scoring:**
```typescript
// Request
{ lead: Lead }

// Response
{
  score: number,        // 0-100
  category: 'hot' | 'warm' | 'cold',
  reasoning: string
}
```

**Outreach Suggestions:**
```typescript
// Request
{ lead: Lead, channel: 'email' | 'whatsapp' | 'linkedin' }

// Response
{ content: string } // Personalized message
```

**AI Lead Finder (Legacy):**
```typescript
// Request
{
  jobTitle?: string,
  industry?: string,
  location?: string,
  companySize?: string,
  keywords?: string,
  count?: number  // max 25
}

// Response
{
  leads: AIGeneratedLead[],
  total: number,
  searchParams: object
}
```

> **Note:** The AI Lead Finder is now a fallback. Use the new **Lead Discovery** system instead.

---

### 4.5. Lead Discovery (In-House System)

**New in v2.0:** Real lead discovery using actual data sources—no mock or simulated data.

**Key Features:**
- Uses real business data from Google Places, LinkedIn, web search
- Device location-aware for geo-targeted discovery
- Email discovery and verification via Hunter.io
- Company enrichment via Clearbit
- Algorithmic scoring without AI dependency
- **No AI fallback**—system returns empty results if providers aren't configured
- Device-based web scraping extracts emails, phones, and LinkedIn URLs from public pages

**Data Sources:**

| Provider | Purpose | Setup |
|----------|---------|-------|
| Google Places API | Local business discovery | Get API key from Google Cloud Console |
| Hunter.io | Email finding/verification | Free tier: 25 searches/month |
| Clearbit | Company/person enrichment | Enterprise pricing |
| Serper.dev | Google search API | $50/month for 100k searches |
| SerpAPI | Alternative search API | Various pricing tiers |
| Brave Search | Privacy-focused search | Free tier available |
| Proxycurl | LinkedIn data API | Pay-per-request |
| RapidAPI | Various LinkedIn scrapers | Multiple providers |

**Frontend Hook:**
```typescript
import { useLeadDiscovery } from '@/hooks/useLeadDiscovery';

function MyComponent() {
  const {
    discoverLeads,
    leads,
    isLoading,
    deviceContext,
    getDeviceContext,
    requestLocationPermission,
    hasLocationPermission,
  } = useLeadDiscovery();

  const handleSearch = async () => {
    // Get device location first
    if (!hasLocationPermission) {
      await requestLocationPermission();
    }

    // Discover leads with device context
    const result = await discoverLeads({
      jobTitle: 'CEO',
      industry: 'Technology',
      useDeviceLocation: true,
      radius: 50, // km
      minScore: 60,
      requireEmail: true,
      limit: 25,
    });

    console.log(`Found ${result.total} leads`);
    console.log(`Sources used: ${result.sourcesUsed.join(', ')}`);
  };
}
```

**Device Context Collection:**
```typescript
// Automatically collected on mobile (Capacitor):
{
  latitude: 37.7749,
  longitude: -122.4194,
  accuracy: 10,  // meters
  networkType: 'wifi',  // or 'cellular', '4g', '5g'
  carrier: 'Verizon',
  platform: 'ios',  // or 'android', 'web'
  timezone: 'America/Los_Angeles'
}
```

**Lead Scoring Algorithm:**
```
Score = Weighted Average of:
  - Data Completeness (25%) - How much info we have
  - Role Match (25%) - Decision maker vs. other
  - Industry Match (15%) - Target industry alignment
  - Location Match (15%) - Geo-proximity
  - Company Size (10%) - Target company size fit
  - Contactability (10%) - Has email/phone/LinkedIn
```

**Score Categories:**
- **Hot (75-100):** High-quality lead, prioritize contact
- **Warm (50-74):** Good potential, worth following up
- **Cold (0-49):** Lower priority, nurture over time

**API Endpoints:**
- `POST /api/lead-discovery/discover` - Main discovery endpoint
- `GET /api/lead-discovery/search` - Quick search
- `POST /api/lead-discovery/enrich` - Enrich single lead
- `POST /api/lead-discovery/score` - Calculate lead score
- `POST /api/lead-discovery/geocode` - Geocode addresses
- `GET /api/lead-discovery/location-from-ip` - IP geolocation
- `GET /api/lead-discovery/nearby-areas` - Find nearby areas
- `GET /api/lead-discovery/status` - Provider status

---

### 5. Campaigns

Multi-step campaign builder with automation.

**Endpoints:**
- `GET /api/campaigns` - List campaigns
- `POST /api/campaigns` - Create campaign
- `GET /api/campaigns/:id` - Get campaign details
- `PUT /api/campaigns/:id` - Update campaign
- `DELETE /api/campaigns/:id` - Delete campaign
- `GET /api/campaigns/:id/details` - Full campaign data
- `POST /api/campaigns/:id/templates` - Add/update templates
- `POST /api/campaigns/:id/leads` - Assign leads
- `POST /api/campaigns/:id/publish` - Publish campaign
- `POST /api/campaigns/:id/execute-message` - Send campaign message
- `GET /api/campaigns/:id/tracking-stats` - Email tracking statistics

**Campaign Types:**
- `outreach` - Cold outreach sequences
- `nurture` - Lead nurturing
- `follow_up` - Follow-up sequences
- `re_engagement` - Re-engagement campaigns

**Channels:**
- `email` - Email campaigns
- `whatsapp` - WhatsApp campaigns
- `linkedin` - LinkedIn campaigns

---

### 6. Email System

Full email functionality with tracking.

**Endpoints:**
- `POST /api/email/send` - Send single email
- `POST /api/email/bulk-send` - Bulk email sending
- `GET /api/email/track/open/:id` - Track email opens (pixel)
- `GET /api/email/track/click/:id` - Track link clicks
- `GET /api/email/logs` - Email send logs
- `GET /api/email/tracking/:id/events` - Tracking events for email
- `GET /api/email/messages-with-tracking` - Emails with tracking data

**Email Tracking:**
- Invisible pixel tracking for opens
- Link wrapping for click tracking
- Events stored: sent, delivered, opened, clicked, bounced, failed

**Send Email Request:**
```typescript
{
  to: string,
  subject: string,
  body: string,
  leadId?: string,
  campaignId?: string,
  enableTracking?: boolean
}
```

---

### 7. WhatsApp Integration

WhatsApp messaging via Meta Business API.

**Endpoints:**
- `POST /api/whatsapp/send` - Send single message
- `POST /api/whatsapp/bulk-send` - Bulk messaging
- `GET /api/whatsapp/deep-link` - Generate wa.me deep links
- `GET /api/whatsapp/logs` - Message logs

**Deep Link Generation:**
```typescript
// Request
{ phone: string, message: string }

// Response
{ url: string } // wa.me/phone?text=...
```

---

### 8. Email Templates

Reusable email template library.

**Endpoints:**
- `GET /api/templates` - List templates
- `POST /api/templates` - Create template
- `GET /api/templates/:id` - Get template
- `PUT /api/templates/:id` - Update template
- `DELETE /api/templates/:id` - Delete template
- `POST /api/templates/:id/use` - Mark template as used

**Template Variables:**
- `{{name}}` - Lead name
- `{{firstName}}` - First name
- `{{company}}` - Company name
- `{{role}}` - Job role

---

### 9. Follow-ups

Follow-up scheduling and management.

**Endpoints:**
- `GET /api/follow-ups` - List follow-ups
- `POST /api/follow-ups` - Create follow-up
- `GET /api/follow-ups/:id` - Get follow-up
- `PUT /api/follow-ups/:id` - Update follow-up
- `DELETE /api/follow-ups/:id` - Delete follow-up
- `GET /api/follow-ups/upcoming` - Upcoming follow-ups
- `GET /api/follow-ups/overdue` - Overdue follow-ups
- `POST /api/follow-ups/:id/complete` - Mark complete

---

### 10. Activities & Notifications

Activity tracking and notification system.

**Activity Endpoints:**
- `GET /api/activities` - List activities
- `POST /api/activities` - Log activity

**Notification Endpoints:**
- `GET /api/notifications` - List notifications
- `GET /api/notifications/unread/count` - Unread count
- `POST /api/notifications/:id/read` - Mark read
- `POST /api/notifications/read-all` - Mark all read

---

### 11. Message Logs

Cross-channel message logging.

**Endpoints:**
- `GET /api/message-logs` - List message logs
- `POST /api/message-logs` - Create log entry
- `PUT /api/message-logs/:id/status` - Update delivery status

---

## Database Schema

### Tables

```sql
-- Users
users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT,
  created_at DATETIME,
  updated_at DATETIME
)

-- Leads
leads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  company TEXT,
  role TEXT,
  industry TEXT,
  location TEXT,
  headline TEXT,
  source TEXT,
  score TEXT DEFAULT 'warm',
  score_value INTEGER DEFAULT 50,
  notes TEXT,
  is_starred INTEGER DEFAULT 0,
  created_at DATETIME,
  updated_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id)
)

-- Campaigns
campaigns (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  type TEXT DEFAULT 'outreach',
  channel TEXT DEFAULT 'email',
  status TEXT DEFAULT 'draft',
  created_at DATETIME,
  updated_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id)
)

-- Campaign Templates
campaign_templates (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  step INTEGER NOT NULL,
  subject TEXT,
  body TEXT,
  delay_days INTEGER DEFAULT 0,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
)

-- Campaign Leads
campaign_leads (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  lead_id TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  current_step INTEGER DEFAULT 0,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
  FOREIGN KEY (lead_id) REFERENCES leads(id)
)

-- Email Templates
email_templates (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  subject TEXT,
  body TEXT NOT NULL,
  category TEXT,
  variables TEXT,
  tags TEXT,
  is_favorite INTEGER DEFAULT 0,
  use_count INTEGER DEFAULT 0,
  created_at DATETIME,
  updated_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id)
)

-- Follow-ups
follow_ups (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  lead_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  due_date DATETIME NOT NULL,
  completed INTEGER DEFAULT 0,
  completed_at DATETIME,
  priority TEXT DEFAULT 'medium',
  created_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (lead_id) REFERENCES leads(id)
)

-- Activities
activities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  lead_id TEXT,
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  metadata TEXT,
  created_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (lead_id) REFERENCES leads(id)
)

-- Notifications
notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT DEFAULT 'info',
  read INTEGER DEFAULT 0,
  created_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id)
)

-- Message Logs
message_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  lead_id TEXT,
  campaign_id TEXT,
  channel TEXT NOT NULL,
  recipient TEXT NOT NULL,
  subject TEXT,
  body TEXT,
  status TEXT DEFAULT 'pending',
  tracking_id TEXT,
  sent_at DATETIME,
  delivered_at DATETIME,
  opened_at DATETIME,
  clicked_at DATETIME,
  created_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id)
)

-- Email Tracking Events
email_tracking_events (
  id TEXT PRIMARY KEY,
  message_log_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_data TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at DATETIME,
  FOREIGN KEY (message_log_id) REFERENCES message_logs(id)
)
```

---

## Environment Configuration

### Backend (.env)

```env
# Server
PORT=3001
NODE_ENV=development
FRONTEND_URL=http://localhost:8080
API_URL=http://localhost:3001

# Authentication
JWT_SECRET=your-super-secret-jwt-key-change-in-production

# OpenAI (Required for AI features)
OPENAI_API_KEY=sk-your-openai-api-key

# Optional: Custom AI endpoint (OpenAI-compatible)
# AI_API_KEY=your-api-key
# AI_BASE_URL=https://api.custom-provider.com/v1
# AI_MODEL=gpt-4o-mini

# Email (SMTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
EMAIL_FROM=noreply@leadflow.ai

# WhatsApp (Meta Business API)
WHATSAPP_ACCESS_TOKEN=your-access-token
WHATSAPP_PHONE_NUMBER_ID=your-phone-id
```

### Frontend (.env)

```env
# API URL (used only in production builds)
VITE_API_URL=http://localhost:3001
```

---

## Running the Application

### Development

```bash
# Install dependencies
cd server && npm install
cd .. && npm install

# Start backend (port 3001)
cd server && npm run dev

# Start frontend (port 8080)
npm run dev
```

### Production Build

```bash
# Build frontend
npm run build

# Build backend
cd server && npm run build

# Start production
cd server && npm start
```

### Mobile (Capacitor)

```bash
# Install Capacitor plugins
npm install @capacitor/core @capacitor/cli @capacitor/android

# Add Android platform
npx cap add android

# Sync web assets
npx cap sync

# Open in Android Studio
npx cap open android
```

---

## API Authentication

All API endpoints (except auth) require a valid JWT token.

**Header Format:**
```
Authorization: Bearer <jwt_token>
```

**Error Responses:**
- `401` - Missing or invalid token
- `403` - Token expired or unauthorized

---

## Mobile Features

The app uses Capacitor for native mobile functionality:

- **Platform Detection** - `src/lib/platform.ts`
- **Haptic Feedback** - Vibration on user actions
- **Network Detection** - Online/offline status
- **Deep Linking** - WhatsApp and external URLs
- **Native Device Info** - Device identification

---

## Changelog

### v2.1.0 (Real Data Only)
- **Removed all demo/mock functionality**—system only returns real data from configured providers
- Removed AI fallback that generated fake leads
- Removed demo mode flags from WhatsApp, Email, and Campaign hooks
- Device-based web scraping now uses HTTP fetch with regex parsing for emails/phones/LinkedIn
- Cleaner error handling when providers aren't configured

### v1.0.0 (Standalone Release)
- Converted from cloud (Supabase) to standalone architecture
- Node.js/Express backend with SQLite
- OpenAI integration for all AI features
- JWT-based authentication
- Capacitor mobile support
- Full email tracking system
- WhatsApp deep link integration
