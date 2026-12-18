// Copy this file to config.js and fill in your own values.
window.APP_CONFIG = {
  SUPABASE_URL: 'YOUR_SUPABASE_URL',
  SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_KEY', // anon or publishable key only, never service_role
  INGEST_URL: 'YOUR_INGEST_WEBHOOK_URL', // n8n webhook that indexes the uploaded PDF
  CHAT_URL: 'YOUR_CHAT_WEBHOOK_URL' // n8n webhook that answers each question
};
