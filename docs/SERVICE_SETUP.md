# AI and email authentication rollout

Status: OpenRouter adapter configured for publication; email authentication still awaits SMTP and email-template setup. Do not enable EMAIL_AUTH_READY before live delivery checks.

## Runtime configuration

Configure through Sites runtime environment management, never commit credential values:

- OPENROUTER_API_KEY: secret configured through Sites; never write it in source.
- OPENROUTER_MODEL: defaults to openrouter/free. This routes only to free models; no paid fallback is configured.
- SUPABASE_URL: chosen project's HTTPS URL.
- SUPABASE_ANON_KEY: project publishable/anon key, never a service-role key.
- EMAIL_AUTH_READY: set to true only after mail delivery and templates are configured.

## Supabase setup

Enable email/password authentication and require email confirmation. Configure the password policy to require at least 12 characters. Configure production SMTP so verification and recovery emails reach student addresses, not only project team addresses. Configure provider rate limits and OTP expiration.

The UI uses typed OTP codes, not callback-link sessions. Customize both signup confirmation and password recovery email templates to include `{{ .Token }}` visibly. Do not enable EMAIL_AUTH_READY while templates only contain links. Set the site URL to the deployed Campus origin. Verify signup, expired/wrong codes, resend and recovery with a controlled mailbox before publishing.

Sessions use Secure HttpOnly cookies. Refresh rotates provider tokens. A persistent email-mode cookie prevents a silently expired email session from falling back to an existing ChatGPT identity. Email user IDs are namespaced separately from legacy ChatGPT IDs. Existing ChatGPT accounts remain accessible with the previous sign-in option; no automatic merge based on matching email.

## AI

OpenRouter Chat Completions API is called only from the Worker. Requests include the student message, a bounded in-memory conversation and selected lesson text, not the student's profile or group roster. The interface discloses transmission to OpenRouter and its selected model provider. Provider secrets never enter browser code. Replies are rendered as text rather than HTML. There are four teaching modes; AI has no tools for changing scores or accounts.

Daily quota is 20 provider attempts per authenticated account, reset at UTC midnight, with conditional R2 writes and a short cooldown. Failed upstream requests still count toward the attempt quota to limit repeated spend. If switching to paid models, configure an OpenRouter key spending limit before rollout. Configure lifecycle cleanup for old `users/*/ai/quota/` records if needed.

## Validation

Run `npm run build` and `npm test`. Automated service tests stub provider responses and do not prove delivery, credentials, billing or hosted API access. Before completion verify an actual model response, real signup email/code, logout, login, refresh, reset password, invalid old credentials, and account data separation.

Keep the current public Sites audience. Once integrations are verified, push source and deploy the exact committed artifact using the Sites workflow.

References:
- https://supabase.com/docs/guides/auth/passwords
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://openrouter.ai/docs/api/reference/overview
- https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
