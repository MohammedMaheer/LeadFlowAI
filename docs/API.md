# LeadFlow AI - API Reference

## Base URL

```
Development: http://localhost:3001/api
Production:  https://api.yourdomain.com/api
```

## Authentication

All endpoints (except auth) require a valid JWT token in the Authorization header:

```http
Authorization: Bearer <access_token>
```

### Token Refresh

Access tokens expire after 15 minutes. Use the refresh token to get a new access token:

```http
POST /auth/refresh
Content-Type: application/json

{
  "refreshToken": "your-refresh-token"
}
```

---

## Endpoints

### Authentication

#### Sign Up

```http
POST /auth/signup
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePassword123!",
  "name": "John Doe"
}
```

**Response:**
```json
{
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "fullName": "John Doe"
  }
}
```

#### Sign In

```http
POST /auth/signin
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePassword123!",
  "deviceInfo": {
    "userAgent": "Mozilla/5.0...",
    "platform": "web"
  }
}
```

**Response:**
```json
{
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "fullName": "John Doe"
  }
}
```

#### Sign Out

```http
POST /auth/signout
Authorization: Bearer <token>
Content-Type: application/json

{
  "refreshToken": "your-refresh-token"
}
```

#### Change Password

```http
PUT /auth/password
Authorization: Bearer <token>
Content-Type: application/json

{
  "oldPassword": "OldPassword123!",
  "newPassword": "NewPassword456!"
}
```

---

### Leads

#### List Leads

```http
GET /leads
Authorization: Bearer <token>
```

**Query Parameters:**
- `search` - Search by name, email, company
- `score` - Filter by score (hot, warm, cold)
- `source` - Filter by source
- `limit` - Results per page (default: 50)
- `offset` - Pagination offset

**Response:**
```json
[
  {
    "id": "uuid",
    "fullName": "Jane Smith",
    "email": "jane@company.com",
    "phone": "+1234567890",
    "company": "Acme Inc",
    "role": "CEO",
    "industry": "Technology",
    "location": "San Francisco, CA",
    "score": "hot",
    "scoreValue": 85,
    "source": "linkedin",
    "isStarred": true,
    "notes": "Very interested in our product",
    "createdAt": "2024-01-15T10:30:00Z"
  }
]
```

#### Create Lead

```http
POST /leads
Authorization: Bearer <token>
Content-Type: application/json

{
  "fullName": "Jane Smith",
  "email": "jane@company.com",
  "phone": "+1234567890",
  "company": "Acme Inc",
  "role": "CEO",
  "industry": "Technology",
  "location": "San Francisco, CA",
  "source": "manual",
  "notes": "Met at conference"
}
```

#### Get Lead

```http
GET /leads/:id
Authorization: Bearer <token>
```

#### Update Lead

```http
PUT /leads/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "score": "hot",
  "notes": "Ready to close"
}
```

#### Delete Lead

```http
DELETE /leads/:id
Authorization: Bearer <token>
```

#### Toggle Star

```http
PATCH /leads/:id/star
Authorization: Bearer <token>
Content-Type: application/json

{
  "isStarred": true
}
```

#### Bulk Import

```http
POST /leads/bulk
Authorization: Bearer <token>
Content-Type: application/json

{
  "leads": [
    {
      "fullName": "Lead 1",
      "email": "lead1@example.com"
    },
    {
      "fullName": "Lead 2",
      "email": "lead2@example.com"
    }
  ]
}
```

---

### Messages (Human-in-Loop)

#### Prepare Message

AI generates a personalized message and returns a deep link for the native app.

```http
POST /messages/prepare
Authorization: Bearer <token>
Content-Type: application/json

{
  "leadId": "lead-uuid",
  "channel": "whatsapp",
  "templateId": "template-uuid",
  "context": "Follow-up after demo"
}
```

**Response:**
```json
{
  "id": "message-uuid",
  "content": "Hi Jane! Following up on our demo yesterday...",
  "deepLink": "whatsapp://send?phone=1234567890&text=Hi%20Jane...",
  "channel": "whatsapp",
  "status": "prepared"
}
```

**Channels:**
- `whatsapp` - Opens WhatsApp with pre-filled message
- `email` - Opens default email client
- `sms` - Opens SMS app
- `linkedin` - Opens LinkedIn message (manual paste)

#### Mark Message Opened

Records when user clicks the deep link.

```http
PATCH /messages/:id/opened
Authorization: Bearer <token>
```

#### Confirm Message Sent

User confirms they actually sent the message.

```http
PATCH /messages/:id/confirm-sent
Authorization: Bearer <token>
```

#### Record Outcome

Records the response outcome for AI learning.

```http
PATCH /messages/:id/outcome
Authorization: Bearer <token>
Content-Type: application/json

{
  "outcome": "replied",
  "notes": "Scheduled a meeting for next week"
}
```

**Outcome Values:**
- `replied` - Received a response
- `positive` - Positive response
- `negative` - Negative response (not interested)
- `no_response` - No response after follow-up
- `bounced` - Email bounced
- `meeting_scheduled` - Meeting was scheduled

---

### Campaigns

#### List Campaigns

```http
GET /campaigns
Authorization: Bearer <token>
```

**Response:**
```json
[
  {
    "id": "uuid",
    "name": "Q1 Outreach",
    "description": "New product launch campaign",
    "status": "active",
    "type": "sequence",
    "leadsCount": 150,
    "messagesCount": 450,
    "responseRate": 32.5,
    "createdAt": "2024-01-10T08:00:00Z"
  }
]
```

#### Create Campaign

```http
POST /campaigns
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Q1 Outreach",
  "description": "New product launch campaign",
  "type": "sequence"
}
```

#### Get Campaign Details

```http
GET /campaigns/:id/details
Authorization: Bearer <token>
```

**Response:**
```json
{
  "campaign": {
    "id": "uuid",
    "name": "Q1 Outreach",
    "status": "active"
  },
  "leads": [
    {
      "lead": { "id": "...", "fullName": "..." },
      "status": "in_progress",
      "currentStep": 2
    }
  ],
  "templates": [
    {
      "id": "uuid",
      "stepNumber": 1,
      "channel": "email",
      "subject": "Quick question",
      "content": "Hi {{firstName}}..."
    }
  ],
  "stats": {
    "totalLeads": 150,
    "completed": 45,
    "inProgress": 80,
    "notStarted": 25
  }
}
```

#### Add Leads to Campaign

```http
POST /campaigns/:id/leads
Authorization: Bearer <token>
Content-Type: application/json

{
  "leadIds": ["lead-uuid-1", "lead-uuid-2"]
}
```

#### Add Campaign Template

```http
POST /campaigns/:id/templates
Authorization: Bearer <token>
Content-Type: application/json

{
  "stepNumber": 1,
  "channel": "email",
  "delayDays": 0,
  "subject": "Quick question about {{company}}",
  "content": "Hi {{firstName}},\n\nI noticed..."
}
```

#### Activate Campaign

```http
POST /campaigns/:id/activate
Authorization: Bearer <token>
```

---

### AI Services

#### Generate Message

```http
POST /ai/generate-message
Authorization: Bearer <token>
Content-Type: application/json

{
  "leadId": "lead-uuid",
  "channel": "email",
  "context": "Initial outreach",
  "tone": "professional"
}
```

**Response:**
```json
{
  "subject": "Partnership opportunity with Acme",
  "content": "Hi Jane,\n\nI came across Acme Inc and was impressed...",
  "suggestions": [
    "Mention their recent funding round",
    "Reference common connection: John Smith"
  ]
}
```

#### Score Lead

```http
POST /ai/score-lead
Authorization: Bearer <token>
Content-Type: application/json

{
  "lead": {
    "fullName": "Jane Smith",
    "company": "Acme Inc",
    "role": "CEO",
    "industry": "Technology"
  }
}
```

**Response:**
```json
{
  "score": 85,
  "category": "hot",
  "reasoning": "Decision maker at growing tech company. Role as CEO indicates buying authority. Industry matches target vertical.",
  "signals": [
    { "type": "positive", "signal": "C-level executive" },
    { "type": "positive", "signal": "Technology industry" },
    { "type": "neutral", "signal": "No previous engagement" }
  ]
}
```

#### Generate Leads (AI)

```http
POST /ai/generate-leads
Authorization: Bearer <token>
Content-Type: application/json

{
  "jobTitle": "CTO",
  "industry": "FinTech",
  "location": "New York",
  "companySize": "50-200",
  "count": 10
}
```

**Response:**
```json
{
  "leads": [
    {
      "fullName": "Michael Chen",
      "company": "PayFlow Inc",
      "role": "CTO",
      "industry": "FinTech",
      "location": "New York, NY",
      "confidence": 0.92
    }
  ],
  "total": 10,
  "searchParams": { ... }
}
```

#### Generate Campaign Sequence

```http
POST /ai/generate-campaign-sequence
Authorization: Bearer <token>
Content-Type: application/json

{
  "objective": "Schedule product demos",
  "targetAudience": "CTOs at mid-size tech companies",
  "channels": ["email", "linkedin"],
  "steps": 4
}
```

**Response:**
```json
{
  "sequence": [
    {
      "step": 1,
      "channel": "email",
      "delayDays": 0,
      "subject": "Quick question about your tech stack",
      "content": "Hi {{firstName}},...",
      "objective": "Initial introduction"
    },
    {
      "step": 2,
      "channel": "linkedin",
      "delayDays": 3,
      "content": "Hi {{firstName}}, I sent you an email...",
      "objective": "Second touch via different channel"
    }
  ]
}
```

#### Best Send Time

```http
POST /ai/best-send-time
Authorization: Bearer <token>
Content-Type: application/json

{
  "leadId": "lead-uuid",
  "channel": "email"
}
```

**Response:**
```json
{
  "recommendedTime": "2024-01-16T10:30:00Z",
  "timezone": "America/New_York",
  "reasoning": "Tuesday morning typically has highest open rates. Lead's timezone suggests 10:30 AM local.",
  "alternatives": [
    "2024-01-17T14:00:00Z",
    "2024-01-18T09:00:00Z"
  ]
}
```

---

### Templates

#### List Templates

```http
GET /templates
Authorization: Bearer <token>
```

**Query Parameters:**
- `channel` - Filter by channel (email, whatsapp, linkedin, sms)
- `category` - Filter by category

#### Create Template

```http
POST /templates
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Initial Outreach - Email",
  "channel": "email",
  "category": "outreach",
  "subject": "Quick question about {{company}}",
  "content": "Hi {{firstName}},\n\nI noticed {{company}} is doing great work in {{industry}}...",
  "variables": ["firstName", "company", "industry"]
}
```

**Available Variables:**
- `{{firstName}}` - Lead's first name
- `{{lastName}}` - Lead's last name
- `{{fullName}}` - Lead's full name
- `{{company}}` - Lead's company
- `{{role}}` - Lead's job title
- `{{industry}}` - Lead's industry
- `{{location}}` - Lead's location

---

### Follow-ups

#### List Follow-ups

```http
GET /follow-ups
Authorization: Bearer <token>
```

**Query Parameters:**
- `leadId` - Filter by lead
- `status` - Filter by status (pending, completed, cancelled)

#### Get Upcoming Follow-ups

```http
GET /follow-ups/upcoming
Authorization: Bearer <token>
```

#### Get Overdue Follow-ups

```http
GET /follow-ups/overdue
Authorization: Bearer <token>
```

#### Create Follow-up

```http
POST /follow-ups
Authorization: Bearer <token>
Content-Type: application/json

{
  "leadId": "lead-uuid",
  "dueDate": "2024-01-20T10:00:00Z",
  "type": "call",
  "notes": "Discuss pricing options"
}
```

#### Complete Follow-up

```http
PATCH /follow-ups/:id/complete
Authorization: Bearer <token>
Content-Type: application/json

{
  "outcome": "Meeting scheduled for next week"
}
```

---

### Analytics

#### Dashboard Stats

```http
GET /analytics/dashboard
Authorization: Bearer <token>
```

**Response:**
```json
{
  "totalLeads": 450,
  "newLeadsToday": 12,
  "activeCampaigns": 5,
  "messagesSent": 1250,
  "responseRate": 28.5,
  "followUpsDue": 8,
  "conversionRate": 15.2,
  "topPerformingCampaign": {
    "id": "uuid",
    "name": "Q1 Outreach",
    "responseRate": 42.3
  }
}
```

#### Campaign Analytics

```http
GET /analytics/campaigns/:id
Authorization: Bearer <token>
```

#### Message Analytics

```http
GET /analytics/messages
Authorization: Bearer <token>
```

**Query Parameters:**
- `startDate` - Start of date range
- `endDate` - End of date range
- `channel` - Filter by channel

---

### Notifications

#### List Notifications

```http
GET /notifications
Authorization: Bearer <token>
```

**Query Parameters:**
- `read` - Filter by read status (true/false)
- `type` - Filter by type

#### Mark as Read

```http
PATCH /notifications/:id/read
Authorization: Bearer <token>
```

#### Mark All as Read

```http
POST /notifications/mark-all-read
Authorization: Bearer <token>
```

---

## Error Responses

All endpoints return consistent error responses:

```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "error": "Bad Request"
}
```

**Common Status Codes:**
- `400` - Bad Request (validation error)
- `401` - Unauthorized (invalid/expired token)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found
- `409` - Conflict (duplicate entry)
- `429` - Too Many Requests (rate limited)
- `500` - Internal Server Error

---

## Rate Limiting

API requests are rate-limited to prevent abuse:

- **Standard endpoints:** 100 requests per minute
- **AI endpoints:** 20 requests per minute
- **Bulk operations:** 10 requests per minute

Rate limit headers are included in all responses:

```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1705394400
```

---

## Webhooks

LeadFlow AI can send webhooks for real-time notifications.

### Webhook Events

- `lead.created` - New lead added
- `lead.updated` - Lead details changed
- `message.sent` - Message confirmed sent
- `message.replied` - Response received
- `campaign.completed` - Campaign finished
- `follow_up.due` - Follow-up is due

### Webhook Payload

```json
{
  "event": "message.replied",
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    "messageId": "uuid",
    "leadId": "uuid",
    "outcome": "positive"
  }
}
```

### Webhook Verification

All webhooks include a signature header for verification:

```http
X-Webhook-Signature: sha256=<signature>
```

Verify by computing HMAC-SHA256 of the request body using your webhook secret.
---

## Lead Discovery (In-House System)

The Lead Discovery system uses **real data sources only** to find quality leads. No mock or simulated data is ever returned—if providers aren't configured, the system returns empty results.

### Data Sources

| Provider | Purpose | Required |
|----------|---------|----------|
| Google Places API | Local business discovery | Recommended |
| Hunter.io | Email discovery/verification | Recommended |
| Clearbit | Company/person enrichment | Optional |
| Serper.dev / SerpAPI / Brave | Web search | One required |
| Proxycurl / RapidAPI | LinkedIn data | Optional |

### Discover Leads

```http
POST /lead-discovery/discover
Authorization: Bearer <token>
Content-Type: application/json

{
  "criteria": {
    "jobTitle": "CEO",
    "industry": "technology",
    "companySize": "11-50",
    "keywords": ["software", "SaaS"],
    "location": "San Francisco, CA",
    "radius": 50,
    "useDeviceLocation": true,
    "minScore": 60,
    "requireEmail": true,
    "requirePhone": false,
    "limit": 25
  },
  "deviceContext": {
    "latitude": 37.7749,
    "longitude": -122.4194,
    "city": "San Francisco",
    "region": "California",
    "country": "USA",
    "networkType": "wifi",
    "platform": "ios",
    "timezone": "America/Los_Angeles"
  }
}
```

**Response:**
```json
{
  "leads": [
    {
      "id": "lead_abc123",
      "fullName": "John Smith",
      "email": "john@techcompany.com",
      "phone": "+1-415-555-0123",
      "company": "TechCompany Inc",
      "role": "Chief Executive Officer",
      "industry": "Technology",
      "companySize": "11-50",
      "companyWebsite": "techcompany.com",
      "linkedinUrl": "https://linkedin.com/in/johnsmith",
      "location": "San Francisco, CA",
      "city": "San Francisco",
      "distanceKm": 2.5,
      "score": 85,
      "confidence": 0.92,
      "scoreBreakdown": {
        "dataCompleteness": 95,
        "roleMatch": 100,
        "industryMatch": 90,
        "locationMatch": 100,
        "companySize": 80,
        "contactability": 90
      },
      "dataSource": ["google_places", "hunter", "clearbit"],
      "lastVerified": "2024-01-15T10:30:00Z"
    }
  ],
  "total": 42,
  "sourcesUsed": ["google_places", "web_search", "hunter", "clearbit"],
  "sourcesFailed": [],
  "searchLocation": {
    "latitude": 37.7749,
    "longitude": -122.4194,
    "city": "San Francisco",
    "region": "California"
  },
  "processingTime": 2340
}
```

### Quick Search

```http
GET /lead-discovery/search?q=SaaS%20CEO&location=New%20York&industry=technology&limit=20
Authorization: Bearer <token>
```

### Enrich Lead

```http
POST /lead-discovery/enrich
Authorization: Bearer <token>
Content-Type: application/json

{
  "fullName": "Jane Doe",
  "company": "Example Corp",
  "companyWebsite": "example.com",
  "findEmail": true,
  "verifyEmail": true,
  "enrichCompany": true,
  "enrichPerson": true
}
```

**Response:**
```json
{
  "lead": {
    "fullName": "Jane Doe",
    "email": "jane.doe@example.com",
    "company": "Example Corp",
    "companyWebsite": "example.com",
    "industry": "Technology",
    "companySize": "51-200",
    "linkedinUrl": "https://linkedin.com/in/janedoe"
  },
  "fieldsEnriched": ["email", "industry", "companySize", "linkedinUrl"],
  "sourcesUsed": ["hunter", "clearbit"],
  "errors": []
}
```

### Calculate Lead Score

```http
POST /lead-discovery/score
Authorization: Bearer <token>
Content-Type: application/json

{
  "lead": {
    "fullName": "John Smith",
    "email": "john@company.com",
    "company": "Tech Corp",
    "role": "VP of Engineering",
    "industry": "Technology"
  },
  "criteria": {
    "jobTitle": "VP",
    "industry": "technology"
  }
}
```

**Response:**
```json
{
  "score": 78,
  "category": "hot",
  "confidence": 0.85,
  "breakdown": {
    "dataCompleteness": 85,
    "roleMatch": 90,
    "industryMatch": 100,
    "locationMatch": 70,
    "companySize": 50,
    "contactability": 80
  }
}
```

### Geocode Location

```http
POST /lead-discovery/geocode
Authorization: Bearer <token>
Content-Type: application/json

{
  "address": "123 Main St, San Francisco, CA"
}
```

Or reverse geocode:

```json
{
  "latitude": 37.7749,
  "longitude": -122.4194
}
```

### Get Location from IP

```http
GET /lead-discovery/location-from-ip?ip=8.8.8.8
Authorization: Bearer <token>
```

### Find Nearby Areas

```http
GET /lead-discovery/nearby-areas?lat=37.7749&lng=-122.4194&radius=50
Authorization: Bearer <token>
```

### Service Status

```http
GET /lead-discovery/status
Authorization: Bearer <token>
```

**Response:**
```json
{
  "service": "lead-discovery",
  "version": "2.1.0",
  "mode": "real-data-only",
  "providers": {
    "googlePlaces": true,
    "hunterEmail": true,
    "clearbit": false,
    "serper": true,
    "serpapi": false,
    "braveSearch": false,
    "proxycurl": true,
    "rapidapi": false
  },
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Device Context Fields

| Field | Type | Description |
|-------|------|-------------|
| `latitude` | number | GPS latitude (-90 to 90) |
| `longitude` | number | GPS longitude (-180 to 180) |
| `city` | string | City name from device |
| `region` | string | State/province |
| `country` | string | Country name |
| `networkType` | string | wifi, cellular, 4g, 5g, unknown |
| `carrier` | string | Mobile carrier name |
| `ipAddress` | string | Device IP address |
| `platform` | string | ios, android, web |
| `timezone` | string | IANA timezone |

### Score Categories

| Category | Score Range | Description |
|----------|-------------|-------------|
| `hot` | 75-100 | High-quality, prioritize contact |
| `warm` | 50-74 | Good potential, follow up |
| `cold` | 0-49 | Lower priority, nurture |