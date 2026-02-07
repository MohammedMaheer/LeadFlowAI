# Contributing to LeadFlow AI

Thank you for your interest in contributing to LeadFlow AI! This guide will help you get started.

## Table of Contents

1. [Code of Conduct](#code-of-conduct)
2. [Getting Started](#getting-started)
3. [Development Setup](#development-setup)
4. [Project Structure](#project-structure)
5. [Coding Standards](#coding-standards)
6. [Git Workflow](#git-workflow)
7. [Pull Request Process](#pull-request-process)
8. [Testing](#testing)
9. [Documentation](#documentation)

---

## Code of Conduct

We are committed to providing a welcoming and inclusive environment. Please be respectful, constructive, and professional in all interactions.

---

## Getting Started

### Prerequisites

- Node.js 18 or later
- PostgreSQL 14 or later
- Redis 6 or later
- Git

### Quick Start

```bash
# Clone the repository
git clone https://github.com/yourusername/leadflow-ai.git
cd leadflow-ai

# Install dependencies
npm install
cd server && npm install && cd ..

# Setup environment
cp .env.example .env
cp server/.env.example server/.env
# Edit .env files with your configuration

# Setup database
cd server
npm run db:generate
npm run db:migrate
cd ..

# Start development servers
# Terminal 1 - Backend
cd server && npm run dev

# Terminal 2 - Frontend
npm run dev
```

---

## Development Setup

### Environment Variables

See `.env.example` files for required variables. Key configurations:

- `DATABASE_URL` - PostgreSQL connection string
- `REDIS_HOST` / `REDIS_PORT` - Redis connection
- `JWT_SECRET` - Authentication secret
- `OPENAI_API_KEY` - Required for AI features

### IDE Setup

We recommend VS Code with these extensions:

- ESLint
- Prettier
- Prisma
- Tailwind CSS IntelliSense
- GitLens

### Recommended VS Code Settings

```json
{
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  }
}
```

---

## Project Structure

```
leadflow-ai/
├── src/                        # React frontend
│   ├── components/             # Reusable UI components
│   ├── hooks/                  # Custom React hooks
│   ├── lib/                    # Utilities and API client
│   └── pages/                  # Page components
├── server/                     # NestJS backend
│   ├── src/
│   │   ├── modules/            # Feature modules
│   │   │   ├── ai/             # AI services
│   │   │   ├── auth/           # Authentication
│   │   │   ├── leads/          # Lead management
│   │   │   └── ...
│   │   ├── common/             # Shared utilities
│   │   └── prisma/             # Database service
│   └── prisma/
│       └── schema.prisma       # Database schema
└── docs/                       # Documentation
```

---

## Coding Standards

### TypeScript

- Use strict TypeScript - no `any` types unless absolutely necessary
- Prefer `interface` over `type` for object shapes
- Use descriptive variable names
- Add JSDoc comments for public APIs

```typescript
// Good
interface Lead {
  id: string;
  fullName: string;
  email: string | null;
}

async function createLead(data: CreateLeadDto): Promise<Lead> {
  // Implementation
}

// Avoid
const processData = (data: any) => data;
```

### React

- Use functional components with hooks
- Keep components focused and small
- Use custom hooks for reusable logic
- Follow component naming conventions

```tsx
// Good - Descriptive component name
export function LeadDetailsCard({ lead }: { lead: Lead }) {
  const { updateLead } = useLeads();
  // ...
}

// Good - Custom hook for shared logic
export function useLeadScoring(leadId: string) {
  const { data, isLoading } = useQuery({
    queryKey: ['lead-score', leadId],
    queryFn: () => api.getLeadScore(leadId),
  });
  return { score: data, isLoading };
}
```

### NestJS Backend

- Follow NestJS module structure
- Use dependency injection
- Validate all inputs with DTOs
- Use proper exception handling

```typescript
// Good - Proper DTO with validation
export class CreateLeadDto {
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @IsEmail()
  @IsOptional()
  email?: string;
}

// Good - Service with proper logging
@Injectable()
export class LeadsService {
  private readonly logger = new Logger(LeadsService.name);

  async create(userId: string, dto: CreateLeadDto): Promise<Lead> {
    this.logger.log(`Creating lead for user ${userId}`);
    // Implementation
  }
}
```

### CSS / Tailwind

- Use Tailwind utility classes
- Create reusable component classes with `@apply` sparingly
- Follow mobile-first responsive design
- Use semantic color names from the design system

```tsx
// Good - Tailwind utilities
<button className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90">
  Save
</button>

// Avoid - Inline styles
<button style={{ padding: '8px 16px', backgroundColor: 'blue' }}>
  Save
</button>
```

---

## Git Workflow

### Branch Naming

- `feature/` - New features (e.g., `feature/ai-lead-scoring`)
- `fix/` - Bug fixes (e.g., `fix/auth-token-refresh`)
- `docs/` - Documentation (e.g., `docs/api-reference`)
- `refactor/` - Code refactoring (e.g., `refactor/lead-service`)

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
type(scope): description

[optional body]

[optional footer]
```

**Types:**
- `feat` - New feature
- `fix` - Bug fix
- `docs` - Documentation
- `style` - Code style (formatting)
- `refactor` - Code refactoring
- `test` - Adding tests
- `chore` - Maintenance tasks

**Examples:**
```
feat(leads): add AI-powered lead scoring

fix(auth): resolve token refresh race condition

docs(api): add endpoints for campaign management
```

---

## Pull Request Process

1. **Create a branch** from `main`
2. **Make your changes** following coding standards
3. **Write/update tests** for your changes
4. **Run linting and tests** locally
5. **Create a pull request** with a clear description
6. **Address review feedback** promptly
7. **Squash and merge** once approved

### PR Description Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
How was this tested?

## Checklist
- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Tests added/updated
- [ ] Documentation updated
```

---

## Testing

### Running Tests

```bash
# Frontend tests
npm test

# Backend tests
cd server
npm test

# With coverage
npm run test:cov
```

### Writing Tests

```typescript
// Frontend - React Testing Library
import { render, screen } from '@testing-library/react';
import { LeadCard } from './LeadCard';

describe('LeadCard', () => {
  it('renders lead name', () => {
    const lead = { id: '1', fullName: 'John Doe' };
    render(<LeadCard lead={lead} />);
    expect(screen.getByText('John Doe')).toBeInTheDocument();
  });
});

// Backend - NestJS Testing
describe('LeadsService', () => {
  let service: LeadsService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [LeadsService, PrismaService],
    }).compile();

    service = module.get<LeadsService>(LeadsService);
  });

  it('creates a lead', async () => {
    const result = await service.create('user-1', { fullName: 'John' });
    expect(result.fullName).toBe('John');
  });
});
```

---

## Documentation

- Update README.md for user-facing changes
- Update docs/API.md for API changes
- Add JSDoc comments for public functions
- Update .env.example for new environment variables

---

## Questions?

- Open a GitHub issue for bugs or feature requests
- Start a discussion for general questions
- Join our community Discord (if available)

Thank you for contributing to LeadFlow AI! 🚀
