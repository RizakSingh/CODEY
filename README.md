# Codebase Chat

A full-stack MERN app that turns a public GitHub repository into a chat
partner: submit a repo URL, it gets fetched, chunked, and embedded, and you
can then ask natural-language questions about the code and get answers
grounded in the actual source, with file/line citations. A Retrieval-
Augmented Generation (RAG) pipeline over a codebase instead of documents.

**Every component in this stack is free** - no paid API keys, no paid
database tier, no paid hosting required to run and demo it.

## Architecture

```
┌─────────────┐        ┌──────────────────────────────────────┐
│   React     │        │           Express API                 │
│  Frontend   │◄──────►│                                        │
└─────────────┘  HTTP  │  1. POST /api/repos                    │
                        │     - fetch repo tree (GitHub API)     │
                        │     - filter to code files only        │
                        │       (skip node_modules, binaries,    │
                        │       images, lockfiles, etc.)         │
                        │     - chunk each file                  │
                        │     - embed each chunk (local model)   │
                        │     - store chunks + embeddings        │
                        │                                        │
                        │  2. POST /api/chat/:repoId              │
                        │     - embed the user's question        │
                        │     - cosine-similarity search over    │
                        │       this repo's stored chunks        │
                        │     - take top-k chunks                │
                        │     - send question + chunks to Groq   │
                        │     - return answer + cited chunks     │
                        └──────────┬─────────────────────────────┘
                                   │
                     ┌─────────────┼─────────────┐
                     ▼             ▼             ▼
              ┌────────────┐ ┌──────────┐ ┌─────────────┐
              │ MongoDB     │ │ GitHub    │ │ Groq API     │
              │ (chunks +   │ │ REST API  │ │ (answer      │
              │ embeddings) │ │           │ │ generation)  │
              └────────────┘ └──────────┘ └─────────────┘
```

## Tech stack (100% free)

| Layer | Technology | Why it's free |
|---|---|---|
| Frontend | React (Vite) | Static build |
| Backend | Node.js + Express | - |
| Database | MongoDB (local Docker or Atlas M0) | Atlas M0 is free forever, 512MB |
| Embeddings | `@xenova/transformers`, `all-MiniLM-L6-v2`, run locally in Node | CPU inference in-process, no API key, no rate limit |
| Vector search | Brute-force cosine similarity in Node | No paid vector DB needed at this scale |
| LLM answers | Groq (`llama-3.3-70b-versatile`), default | Generous free tier, no card required |
| GitHub fetching | Unauthenticated REST API (60 req/hr) or a free PAT (5000 req/hr) | Free either way |
| Auth | Self-issued JWT + bcrypt | No third-party auth service |

## Setup

### Option A: Docker Compose (one command)

```bash
cp backend/.env.example backend/.env   # fill in GROQ_API_KEY at minimum
docker compose --env-file backend/.env up --build
```

- Frontend: http://localhost:5173
- Backend: http://localhost:5000
- MongoDB: local container, no setup needed

### Option B: run locally

```bash
# MongoDB - either run it locally or use a free Atlas M0 cluster
# and set MONGODB_URI in backend/.env accordingly

cd backend
cp .env.example .env   # fill in GROQ_API_KEY at minimum
npm install
npm run dev

# in a second terminal
cd frontend
cp .env.example .env
npm install
npm run dev
```

Get a free Groq API key at https://console.groq.com (no card required).
A `GITHUB_TOKEN` (classic PAT, no scopes needed for public repos) is
optional but raises the GitHub rate limit from 60 to 5000 requests/hour.

### Tests

```bash
cd backend
npm test
```

The tests are pure-function tests with no MongoDB, GitHub, or Groq
dependency - they run instantly and need no credentials.

### Demo repo (optional locally)

```bash
cd backend
npm run build:demo   # downloads the model once, then indexes this repo
```

The Docker build does this by itself. Without it the app works the same, just
without the "Demo" repo on the dashboard.

## Why this design (for interview discussion)

- **Local embeddings, not an embeddings API**: `@xenova/transformers` runs
  `all-MiniLM-L6-v2` on CPU inside the Node process. This is the single
  most important decision in the project - it's what makes indexing an
  unbounded number of repos and chunks cost literally nothing, with no
  rate limit and no API key, instead of metering against a paid embeddings
  quota (OpenAI, Cohere, Voyage). The trade-off is embedding quality: MiniLM
  is a much smaller model than e.g. `text-embedding-3-large`, so retrieval
  is good-enough for a demo, not state-of-the-art.

- **Brute-force cosine similarity, with a documented Atlas upgrade path**:
  for a repo capped at a few hundred files (a few thousand chunks), fetching
  every chunk for that repo and ranking in Node is fast and needs zero extra
  infrastructure - no Pinecone/Weaviate account, no vector index to manage.
  At real scale (many large repos, tens of thousands of chunks per repo),
  this would migrate to MongoDB Atlas `$vectorSearch`, which builds an
  approximate-nearest-neighbor index natively on the same cluster already
  storing the chunks - the schema (`Chunk.embedding` as a plain array) is
  already shaped to make that migration a query change, not a data
  migration. This is called out here as a deliberate, scale-aware choice
  rather than a limitation the developer wasn't aware of.

- **Two-stage indexing, so chat opens in seconds**: embedding is the slow
  part on a small CPU, and nobody should have to wait for it. `POST
  /api/repos` returns immediately, then a background job (1) fetches and
  chunks every file and marks the repo `ready`, and (2) embeds the chunks.
  Until stage 2 is done, questions are answered with BM25 keyword ranking,
  merged by reciprocal rank with the chunks that already have a vector.
  After that it is cosine similarity only. The frontend polls and shows
  files read and chunks embedded.

- **Jobs survive restarts**: progress lives in MongoDB. A free server sleeps
  and redeploys, so a sweep looks for repos whose job has gone quiet and
  continues them: chunks that already have a vector are not embedded again.

- **Embedding in a worker thread, on one core**: inference in
  `onnxruntime-node` is synchronous, so on the main thread it would freeze
  logins and chat while a repo is being indexed. It also starts one
  busy-waiting thread per visible core by default, which wastes most of a
  0.1-CPU container's quota. Pinning it to one thread made embedding about
  three times faster under that limit. Questions jump ahead of indexing work
  in the worker's queue.

- **Vectors are reused by content hash**: the same text is never embedded
  twice, whether it is a second account adding the same repo or a retry.

- **A demo repo built into the image**: `npm run build:demo` runs in the
  Docker build. It packs the embedding model and an index of this repo, so a
  new account can chat right after sign-up and a cold server downloads
  nothing.

- **Line-window chunking, not fixed-character chunking**: chunks are built
  from a sliding window of lines (40 lines, 5-line overlap) rather than a
  fixed character count. Code has structural meaning at line boundaries
  (functions, blocks) that character-count chunking would cut through
  arbitrarily; overlap means a boundary that does split something relevant
  is still likely to appear in full in an adjacent chunk. Every chunk keeps
  its `filePath`/`startLine`/`endLine`, which is what makes citations
  possible on the answer side.

- **Multi-provider LLM abstraction**: `AI_PROVIDER=groq` (default) or
  `AI_PROVIDER=anthropic` is a one-line env var change, not a code change -
  same pattern as swapping any other pluggable backend. Keeps the system
  fully usable on a free tier by default while staying upgradeable to a
  stronger model without touching `llmService.js`.

- **File filtering and hard caps before any embedding happens**:
  `node_modules`, `.git`, build output, lockfiles, binaries, and anything
  over 100KB are filtered out before a single file is fetched or embedded,
  and the whole repo is capped at 200 files / 5MB total. This keeps a demo
  fast, keeps CPU-bound local embedding time bounded, and keeps GitHub API
  usage well inside the free unauthenticated rate limit.

- **Rate limiting on the two outbound-call endpoints**: `POST /api/repos`
  and `POST /api/chat/:repoId` are the only endpoints that spend GitHub or
  Groq quota, so they're the only ones rate-limited - protecting the
  free-tier budget from accidental double-submits or abuse without
  throttling read-only endpoints that don't cost anything externally.
  
