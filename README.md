# NextUp

NextUp turns course syllabi into structured coursework and deadlines. The repository combines a Next.js App Router frontend with the existing Python and Flask parser. Syllabus files and extracted text are processed for parsing but are not retained. After review, signed-in users can save parsed coursework to the private NextUp calendar; this does not create or change Google Calendar events.

## Architecture

```text
Browser
  └─ Next.js App Router (app/)
       └─ /api/* → Flask Python function (api/index.py)
                       ├─ PyMuPDF extracts syllabus text locally
                       └─ Purdue GenAI Studio extracts structured items
                          validated by api/syllabus_schema.py
```

Vercel serves the Next.js app and Flask function from one project. Supabase Auth handles sign-in, and the profile migration stores the Google refresh token needed for calendar access. Coursework persistence is not implemented yet.

Google sign-in uses Supabase Auth. The OAuth callback saves the Google refresh token in the server-only `profiles` table. The browser-facing Supabase roles cannot read that table; server code accesses it with `SUPABASE_SERVICE_ROLE_KEY`.

## Local setup

Requirements: Node.js 20.9 or newer, Python 3.9 or newer for local Flask development, and the Vercel CLI. Vercel uses Python 3.12, pinned in `.python-version`.

1. Install JavaScript dependencies:

   ```bash
   npm install
   ```

2. Install Python dependencies, preferably in a virtual environment:

   ```bash
   python -m venv .venv
   source .venv/bin/activate
   python -m pip install -r requirements.txt
   ```

3. Copy `.env.example` to `.env.local` and fill in the values. Keep local env files out of Git. The parser reads `GENAI_API_KEY` from `.env` or `.env.local` when run directly.

4. Start Flask in one terminal:

   ```bash
   python -m api.index
   ```

5. Start Next.js and Vercel in a second terminal:

   ```bash
   vercel dev
   ```

   Open the local URL printed by Vercel. In development, Next.js forwards `/api/*` to Flask on port 5328. Production requests go to the Vercel Python function. `GET /api/health` returns `{"status":"ok"}`.

## Deploy

The GitHub repository is connected to a Vercel Hobby project. Pushes to the production branch deploy automatically, and pull requests receive preview deployments. The current production deployment is [nextup-deeksha-s-vercel.vercel.app](https://nextup-deeksha-s-vercel.vercel.app). Configure `GENAI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `NEXT_PUBLIC_SITE_URL` in the Vercel project’s environment settings. `NEXT_PUBLIC_SITE_URL` should be the deployed origin, without a trailing slash. Never commit actual credentials. The Supabase service-role key and Google client secret must remain server-only.

In Google Cloud, enable the Google Calendar API, configure the OAuth consent screen as External and in Testing, and add teammate accounts as test users. Create a Web OAuth client and add the Supabase Auth callback URL shown in the Supabase Google provider settings as an authorized redirect URI. Then enable Google in Supabase Auth with that client ID and secret. Apply the Supabase migrations with `supabase db push` before testing sign-in or saving coursework. Add the deployed callback URL (`https://<your-domain>/auth/callback`) to Supabase Auth's redirect URL allowlist.

## Evaluation helpers

Evaluation scripts live in `eval/` and use labeled files under the local `syllabi/` directory. Syllabi and extracted outputs are private inputs and are excluded from Git.

```bash
python eval/check_ground_truth.py
python eval/compare_results.py
python eval/validate_output.py
```

Schema validation checks structure, not extraction accuracy. Accuracy requires comparison with labeled syllabus data. See [evaluation_notes.md](evaluation_notes.md) for current findings and limitations.

## Data handling

PDF text extraction runs locally. Parsing sends extracted syllabus text to Purdue GenAI Studio. Do not commit PDFs, extracted text, AI responses, or API keys.
