# SocialPilot AI — AI-Powered Social Media Content & Publishing Automation Platform

SocialPilot AI is a full-stack SaaS platform for generating brand-safe social media content using Google Gemini, managing editorial approval workflows, and automating publishing and scheduling for Facebook and Instagram through Redis and BullMQ.

## Key Features

- **AI Content Generation:** Generate captions, hashtags, CTAs, and suggested posting times using Google Gemini.
- **Brand-Safe Content:** Ground AI-generated content in user-provided business information and flag unsupported claims.
- **Content Editing:** Edit captions, hashtags, and CTAs, regenerate content, and maintain version history.
- **Approval Workflow:** Submit, approve, reject, and edit posts with a complete approval history.
- **Publishing Protection:** Unapproved posts cannot be scheduled or published.
- **Scheduled Publishing:** Schedule posts for future publishing.
- **Background Processing:** Redis and BullMQ handle publishing jobs asynchronously.
- **Retry Mechanism:** Automatic retries with exponential backoff and safe idempotency.
- **Dashboard:** Track total posts, scheduled posts, published posts, and failed jobs.
- **Analytics:** View platform breakdowns and publishing activity.
- **Social Channels:** Manage Facebook and Instagram channels.
- **Mock Publishing:** Safely simulate publishing without posting to real social media accounts.
- **Meta Integration:** Optional Meta Graph API adapter for real publishing with valid credentials.
- **Responsive UI:** Dashboard with light/dark mode and responsive layouts.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS |
| Backend | Next.js API Routes, Zod |
| Database | PostgreSQL, Prisma ORM |
| Queue | Redis, BullMQ |
| AI | Google Gemini API |
| Authentication | bcryptjs, jose, HttpOnly cookies |
| Testing | Vitest, Playwright |
| Deployment | Docker, Docker Compose |

## Architecture Overview

```text
Browser (Next.js + React)
          |
          v
     Next.js API Routes
          |
    +-----+------+
    |            |
    v            v
 Gemini AI   PostgreSQL
    |        (Prisma ORM)
    |
    v
 Content Generation
    |
    v
 Approval Workflow
    |
    v
 Redis + BullMQ
    |
    v
 Background Worker
    |
    v
 Mock Provider / Meta Provider
    |
    v
 Publishing Status & History
```

## Folder Structure

```text
social-media-automation-platform/
|
|-- prisma/
|   |-- schema.prisma
|   |-- seed.ts
|   |-- migrations/
|
|-- src/
|   |-- app/
|   |   |-- (auth)/
|   |   |-- (dashboard)/
|   |   |-- api/
|   |
|   |-- components/
|   |-- lib/
|   |-- worker/
|
|-- tests/
|   |-- unit/
|   |-- e2e/
|
|-- Dockerfile
|-- Dockerfile.worker
|-- docker-compose.yml
|-- .env.example
|-- package.json
|-- README.md
```

## Database Design

The application uses PostgreSQL with Prisma ORM.

Main database models include:

- **User:** User accounts and authentication details.
- **Business:** Business profiles and brand information.
- **SocialAccount:** Connected Facebook and Instagram channels.
- **Post:** Social media content and publishing status.
- **PostVersion:** Previous content versions.
- **Approval:** Approval and rejection records.
- **PublishingJob:** Background publishing job information.
- **PublishingAttempt:** Publishing attempts and error details.
- **ActivityLog:** User and system activity history.

## API Documentation

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Database and Redis health check |
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | User login |
| POST | `/api/auth/logout` | User logout |
| GET | `/api/auth/me` | Get current user |
| POST | `/api/ai/generate` | Generate AI content |
| GET/POST/PATCH | `/api/businesses` | Manage business profiles |
| GET/POST/PATCH | `/api/social-accounts` | Manage social accounts |
| GET/POST | `/api/posts` | List and create posts |
| GET/PATCH/DELETE | `/api/posts/[id]` | View, edit, and delete posts |
| POST | `/api/posts/[id]/submit` | Submit post for approval |
| POST | `/api/posts/[id]/approve` | Approve a post |
| POST | `/api/posts/[id]/reject` | Reject a post |
| POST | `/api/posts/[id]/publish` | Publish immediately |
| POST/DELETE | `/api/posts/[id]/schedule` | Schedule or cancel publishing |
| GET | `/api/jobs` | View publishing jobs |
| GET | `/api/jobs/[id]` | View job details |
| POST | `/api/jobs/[id]/retry` | Retry failed jobs |
| GET | `/api/analytics` | View analytics |
| GET/PATCH | `/api/profile` | Manage user profile |

## Environment Variables

Create a `.env` file using `.env.example` as a template.

For local development with the current Docker port configuration:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/socialpilot_ai?schema=public"
REDIS_URL="redis://localhost:6379"
SESSION_SECRET="replace-with-a-secure-random-32-plus-character-secret-key"
APP_URL="http://localhost:3001"
ALLOWED_ORIGINS="http://localhost:3001"
GEMINI_API_KEY="your-google-gemini-api-key"
GEMINI_MODEL="gemini-3.5-flash-lite"
PUBLISHING_PROVIDER="mock"
MOCK_FAILURE_RATE="0"
WORKER_CONCURRENCY="5"
```

**Important:**
- Never commit `.env` or expose API keys and session secrets.
- Use a strong random `SESSION_SECRET`.
- The database port `5433` is for host access. Inside Docker, PostgreSQL uses `postgres:5432`.
- Keep your Gemini API key on the server side.

## Local Installation & Running

### Prerequisites

- Node.js
- npm
- Docker Desktop
- Google Gemini API key

### Run with Docker Compose

1. Clone the repository:

```bash
git clone https://github.com/upendra80026/social-media-automation-platform.git
cd social-media-automation-platform
```

2. Create your environment file:

```bash
cp .env.example .env
```

3. Add your Gemini API key and secure session secret to `.env`.

4. Build and start all services:

```bash
docker compose up --build -d
```

5. Check running containers:

```bash
docker compose ps
```

6. Open the application:

```text
http://localhost:3001
```

Docker Compose starts PostgreSQL, Redis, database migrations, the Next.js application, and the background worker.

### Run Without Docker

1. Install dependencies:

```bash
npm install
```

2. Configure PostgreSQL and Redis.

3. Configure `.env` with the appropriate connection URLs.

4. Generate Prisma client:

```bash
npx prisma generate
```

5. Apply database migrations:

```bash
npx prisma migrate deploy
```

6. Seed demo data:

```bash
npm run db:seed
```

7. Start the web application:

```bash
npm run dev
```

8. Start the worker in another terminal:

```bash
npm run worker
```

## Running Automated Tests

### TypeScript Check

```bash
npm run typecheck
```

### Unit and Integration Tests

```bash
npm run test
```

### Production Build

```bash
npm run build
```

### End-to-End Tests

With the application running:

```bash
npx playwright install chromium
npm run test:e2e
```

## Mock Publishing Provider

The application uses the Mock Publishing Provider by default.

```env
PUBLISHING_PROVIDER="mock"
MOCK_FAILURE_RATE="0"
```

Mock publishing simulates the complete publishing workflow without posting content to actual Facebook or Instagram accounts.

- Publishing jobs are processed by the background worker.
- Simulated publishing results are stored in the database.
- The UI clearly displays the Mock Provider (Simulated) status.
- Retry behavior can be tested using simulated transient failures.

## Meta Graph API Integration

The application includes an optional Meta publishing adapter.

To enable real publishing, configure valid Meta Graph API credentials:

```env
PUBLISHING_PROVIDER="meta"
META_PAGE_ACCESS_TOKEN="your-meta-page-access-token"
META_FACEBOOK_PAGE_ID="your-facebook-page-id"
META_INSTAGRAM_ACCOUNT_ID="your-instagram-account-id"
```

Real publishing requires valid Meta permissions, account configuration, and supported API access. Real Meta publishing is optional; mock publishing is the default.

## Demo Login Credentials

After running the database seed:

- **Email:** `demo@socialpilot.ai`
- **Password:** `DemoPass123!`

These credentials are intended for local demonstration. Change or disable demo credentials before public production deployment.

## Health Check

The application provides a health endpoint:

```text
http://localhost:3001/api/health
```

It can be used to verify database and Redis connectivity.

## Production Deployment

For production deployment:

1. Provision PostgreSQL and Redis instances.
2. Deploy the Next.js web service using the `Dockerfile`.
3. Deploy the background worker using `Dockerfile.worker`.
4. Configure the same `DATABASE_URL` and `REDIS_URL` for both services.
5. Set `NODE_ENV=production`.
6. Configure a strong `SESSION_SECRET`, `APP_URL`, `ALLOWED_ORIGINS`, and `GEMINI_API_KEY`.
7. Run database migrations:

```bash
npx prisma migrate deploy
```

8. Verify the application health endpoint:

```text
/api/health
```

Both the database and Redis queue should be connected.

## Security Considerations

- Passwords are hashed using bcryptjs.
- Authentication uses signed HttpOnly session cookies.
- API inputs are validated using Zod.
- User ownership checks protect application resources.
- API origin protection is configured.
- Sensitive credentials are stored in environment variables.
- Publishing requires explicit approval.

## Project Status

The application has been tested locally with:

- AI content generation using Google Gemini.
- Content editing and version history.
- Approval and rejection workflows.
- Scheduled publishing.
- Background job processing.
- Publishing retries.
- Dashboard and analytics.
- TypeScript checks, automated tests, and production build.

**Publishing provider:** Mock (Simulated) by default. Real Meta publishing requires separate credentials and configuration.

