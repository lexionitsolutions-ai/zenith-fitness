# PT food lookup

The built-in library and Admin Foods work without Google. Free Gemini lookup is optional. No OpenAI or paid fallback is configured in this path.

## Enable for adult PT members

Use a dedicated Google Cloud project with **no linked billing account**. Check its Free Tier status in [Google AI Studio](https://aistudio.google.com/projects). Never link billing to this project. If Google requires billing for the project, model or region, leave the integration disabled.

Enable the Generative Language API and Cloud Billing API (read-only billing check). Use a dedicated service account in this project with permissions to consume enabled services and read the project billing status (serviceusage.services.use and resourcemanager.projects.get, provided by Service Usage Consumer and Browser). Do not grant billing modification privileges. An AI Studio API key alone cannot run this check.

Set these server secrets in .env.local for development and in the hosting environment for deployment. Use the corresponding fields from the dedicated service account credentials. Never commit the values.

- PT_GEMINI_API_KEY from AI Studio. Use only a key belonging to this exact project. The billing check uses the configured project ID and cannot detect a mismatched key.
- PT_GEMINI_PROJECT_ID from project_id
- PT_GEMINI_CLIENT_EMAIL from client_email
- PT_GEMINI_PRIVATE_KEY from private_key (PEM with actual newlines or escaped newlines)

Restart the app after configuration. To disable, remove the four variables and restart.

## Behavior

Only members with a recorded date of birth showing age 18+ are eligible. Enter generic dish names only. Free-tier Google requests may be used to improve products. Never include personal, medical or confidential details. See [Google terms](https://ai.google.dev/gemini-api/terms).

On save, the server checks the catalog and admin overrides. It sends only unresolved food names, without quantities or account fields, once per unique name in a single batch of at most six. Estimates are marked in the meal breakdown. No search tools are enabled. The billing status check runs before each batch. Any failed check, attached billing account, incomplete response or quota error leaves the meal editable. Meals are saved before Gemini runs. Pending rows and retry times are stored in PtMeal.breakdown. Next.js after() starts the first lookup. An open member or trainer diet view resumes pending work for the displayed month, with backoff. Failed batches are retried one item at a time. A CRON_SECRET-protected daily Vercel job retries up to 20 eligible pending meals from the last seven days even when the app is closed.

Smoke test with an eligible test account. Log 1 glass watermelon juice (local) and 1 methi malai kofta (if absent from Admin Foods). Confirm only the second item has the Gemini estimate label. Remove the test meal afterward.
