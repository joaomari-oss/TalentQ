## TalentQ Dashboard

TalentQ is a Next.js app for recruiting workflows with:
- strategic job briefing in 5 topics
- Boolean query generation with local Ollama
- candidate scouting (LinkedIn provider integration)
- candidate ranking and technical fit scoring

## Setup

1. Install dependencies

```bash
npm install
```

2. Copy env template

```bash
# Linux/macOS
cp .env.example .env.local

# Windows PowerShell
Copy-Item .env.example .env.local
```

3. Fill `.env.local`

Required blocks:
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `AI_PROVIDER=ollama`
- `OLLAMA_BASE_URL` and `OLLAMA_MODEL`

For Deep Scraping choose one:
- Generic mode: `SCRAPING_PROVIDER_URL` + `SCRAPING_PROVIDER_API_KEY`
- Proxycurl mode: `PROXYCURL_SEARCH_URL` + `PROXYCURL_API_KEY`

4. Start local Ollama

```bash
ollama run qwen2.5:3b
```

5. Run the app

```bash
npm run dev
```

Open `http://localhost:3000`.

## Deep Scraping Integration

The server action `app/actions/scouting.ts` already supports:
- generic provider payload: `query`, `limit`, `source`, `context_topics`
- Proxycurl search endpoint (GET or POST)
- optional profile enrichment via `PROXYCURL_PROFILE_URL`

Expected normalized candidate fields in UI/storage:
- `full_name`
- `current_job_title`
- `current_company`
- `linkedin_profile_url`
- `profile_summary`

## Quick Validation

```bash
npm run lint
npm run build
```

Then in UI:
1. create campaign from 5 topics
2. click `Executar Deep Scraping`
3. click `Analisar com Ollama` on returned candidate cards

## Security Note

Do not commit `.env.local` with real keys.
If any key was exposed in logs or chat history, rotate it in the provider dashboard.
