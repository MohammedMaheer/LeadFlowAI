# 🚀 LeadFlow AI — AI-Powered Sales Intelligence Platform

LeadFlow AI is a **human-in-the-loop** AI-powered sales intelligence and outreach platform. The AI handles all the thinking, research, and preparation — while you maintain control over every message sent.

## 🎯 Core Philosophy

> **AI does: Think, Research, Decide, Plan, Optimize, Learn**  
> **Human does: Send, Respond, Close**

This is NOT an automation tool that sends messages on your behalf. Instead, LeadFlow AI:
- 🤖 **Generates** intelligent, personalized messages
- 🎯 **Recommends** optimal timing and channels
- 📊 **Scores** and prioritizes your leads
- 🔗 **Creates deep links** that open your phone's native apps with pre-filled messages
- ✅ **You** review, adjust, and send every message manually

---

## ✨ Key Features

### AI Lead Intelligence
- **AI Lead Generation** — Generate qualified leads based on ICP (Ideal Customer Profile)
- **Location-Based Discovery** — Find leads near your current location using device GPS
- **Lead Scoring** — AI-powered scoring with detailed reasoning
- **Lead Enrichment** — Auto-enrich lead profiles with AI insights
- **Real Data Only** — No mock/demo data; requires configured providers (Google Places, Hunter.io, etc.)

### Human-in-Loop Messaging
- **Deep Link Messaging** — Opens WhatsApp, Email, LinkedIn, or SMS with pre-filled messages
- **AI Message Generation** — Personalized messages for each lead and channel
- **Outcome Tracking** — Record responses to help AI learn and improve
- **No Hidden Tracking** — All outcomes are human-confirmed, not pixel-based

### Adaptive Campaigns
- **AI Campaign Generation** — Multi-step sequences with intelligent timing
- **Channel Optimization** — AI recommends best channels based on lead data
- **Adaptive Sequencing** — Campaigns adjust based on actual outcomes
- **Decision Engine** — AI decides when to follow up, switch channels, or pause

### Smart Notifications
- **Send-Now Alerts** — Get notified at optimal times to reach out
- **High-Intent Signals** — Alerts when leads show buying signals
- **Follow-up Reminders** — Never let a lead go cold

---

## 🛠 Tech Stack

| Layer | Technologies |
|-------|-------------|
| **Frontend** | React 18, TypeScript, Vite, TailwindCSS, shadcn/ui |
| **Backend** | NestJS 10, TypeScript, PostgreSQL, Prisma ORM |
| **Queue** | BullMQ + Redis for background jobs |
| **AI** | OpenAI API (gpt-4o-mini or gpt-4o) |
| **Mobile** | Capacitor (iOS & Android) |
| **Auth** | JWT with refresh tokens, device-bound sessions |

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ (or Bun)
- PostgreSQL 14+
- Redis 6+
- OpenAI API key

### 1. Clone the Repository
```bash
git clone https://github.com/yourusername/leadflow-ai.git
cd leadflow-ai
```

### 2. Setup Backend
```bash
cd server

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your credentials:
# - DATABASE_URL (PostgreSQL connection string)
# - REDIS_HOST, REDIS_PORT
# - JWT_SECRET (generate a secure random string)
# - OPENAI_API_KEY

# Generate Prisma client
npm run db:generate

# Run database migrations
npm run db:migrate

# Start the server
npm run dev
```

### 3. Setup Frontend
```bash
# From root directory
npm install

# Copy environment file
cp .env.example .env

# Start the frontend
npm run dev
```

### 4. Access the App
- Frontend: http://localhost:8080
- Backend API: http://localhost:3001
- API Health Check: http://localhost:3001/health

---

## 📁 Project Structure

```
leadflow-ai/
├── src/                      # React Frontend
│   ├── components/           # UI Components
│   │   ├── messages/         # Human-in-loop messaging components
│   │   ├── leads/            # Lead management
│   │   ├── campaigns/        # Campaign builder
│   │   └── ui/               # shadcn/ui components
│   ├── hooks/                # React hooks
│   │   ├── useAuth.tsx       # Authentication
│   │   ├── useHumanInLoopMessaging.ts  # Message flow
│   │   └── ...
│   ├── lib/                  # Utilities
│   │   └── api.ts            # API client
│   └── pages/                # Route pages
│
├── server/                   # NestJS Backend
│   ├── src/
│   │   ├── modules/
│   │   │   ├── ai/           # AI services (6 specialized services)
│   │   │   ├── auth/         # JWT authentication
│   │   │   ├── leads/        # Lead management
│   │   │   ├── messages/     # Deep link messaging
│   │   │   ├── campaigns/    # Campaign management
│   │   │   ├── follow-ups/   # Follow-up scheduling
│   │   │   ├── notifications/# Alert system
│   │   │   ├── analytics/    # Reporting & AI insights
│   │   │   ├── templates/    # Message templates
│   │   │   ├── location/     # Geolocation features
│   │   │   ├── audit/        # Activity logging
│   │   │   └── workers/      # BullMQ background jobs
│   │   └── prisma/           # Database ORM
│   └── prisma/
│       └── schema.prisma     # Database schema (17 tables)
│
├── android/                  # Capacitor Android project
└── docs/                     # Documentation
```

---

## 🔌 API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/logout` | Logout |
| POST | `/api/auth/refresh` | Refresh access token |

### Leads
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/leads` | List leads |
| POST | `/api/leads` | Create lead |
| GET | `/api/leads/:id` | Get lead details |
| PATCH | `/api/leads/:id` | Update lead |
| POST | `/api/leads/generate` | AI generate leads from ICP |

### Messages (Human-in-Loop)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/messages/prepare` | Prepare message with AI, get deep link |
| PATCH | `/api/messages/:id/opened` | Mark deep link opened |
| PATCH | `/api/messages/:id/confirm-sent` | Confirm message was sent |
| PATCH | `/api/messages/:id/outcome` | Record response outcome |

### Campaigns
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/campaigns` | List campaigns |
| POST | `/api/campaigns` | Create campaign |
| POST | `/api/campaigns/:id/generate-ai` | Generate campaign with AI |
| POST | `/api/campaigns/:id/activate` | Activate campaign |

### AI
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/ai/generate-message` | Generate personalized message |
| POST | `/api/ai/score-lead` | Score a lead |
| POST | `/api/ai/best-send-time` | Get optimal send time |
| POST | `/api/ai/should-follow-up` | Check if follow-up needed |

---

## 🔐 Environment Variables

### Backend (`server/.env`)
```env
# Database
DATABASE_URL="postgresql://user:pass@localhost:5432/leadflow_ai"

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Server
PORT=3001
NODE_ENV=development
FRONTEND_URL=http://localhost:8080

# Auth
JWT_SECRET=your-secret-key-min-32-chars
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_EXPIRATION=7d

# AI
OPENAI_API_KEY=sk-your-key
OPENAI_MODEL=gpt-4o-mini
```

### Frontend (`.env`)
```env
VITE_API_URL=http://localhost:3001/api
VITE_APP_NAME=LeadFlow AI
```

---

## 📱 Mobile Build (Capacitor)

### Android
```bash
# Build frontend
npm run build

# Sync with Capacitor
npx cap sync android

# Open in Android Studio
npx cap open android
```

### iOS
```bash
# Build frontend
npm run build

# Sync with Capacitor
npx cap sync ios

# Open in Xcode
npx cap open ios
```

---

## 🎯 Human-in-Loop Workflow

1. **Select a Lead** — Choose who to contact
2. **Pick a Channel** — WhatsApp, Email, LinkedIn, or SMS
3. **AI Prepares Message** — Personalized, context-aware content
4. **Review & Open** — Click to open native app with pre-filled message
5. **Send Manually** — You control the final send
6. **Confirm Sent** — Tell LeadFlow you sent it
7. **Record Outcome** — Log the response for AI learning

This workflow ensures:
- ✅ Full compliance with platform policies
- ✅ No API rate limits or bans
- ✅ You see every message before it's sent
- ✅ AI learns from actual outcomes

---

## 📊 AI Services

LeadFlow AI includes 6 specialized AI services:

1. **Lead Generator** — Creates qualified leads from ICP or location
2. **Lead Scoring** — Scores leads with detailed reasoning
3. **Campaign Generator** — Designs multi-step outreach sequences
4. **Message Generator** — Writes personalized messages
5. **Decision Engine** — Determines follow-up timing and channel
6. **Location Intelligence** — Analyzes geographic context

---

## 🔒 Security

- **JWT Authentication** with short-lived access tokens (15min)
- **Refresh Tokens** bound to specific devices
- **Rate Limiting** to prevent abuse
- **Audit Logging** for all actions
- **No hidden tracking** — All data collection is transparent

---

## 📄 License

MIT License — See [LICENSE](LICENSE) for details.

---

## 🤝 Contributing

Contributions welcome! Please read our contributing guidelines before submitting PRs.

---

Built with ❤️ for sales teams who want AI power without losing the human touch.
