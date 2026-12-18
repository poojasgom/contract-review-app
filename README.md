# Contract Review App

A simple web app for asking questions about a contract. Upload a PDF, read it on the left, and chat about it on the right. Answers come from n8n workflows and are based only on the uploaded contract.

Built with plain HTML, CSS and JavaScript. No frameworks, no npm, no build step.

## Features

- **Two-column layout:** contract preview on the left, chat on the right. Each panel scrolls on its own.
- **PDF upload:** click to browse or drag and drop. The PDF shows in your browser's built-in viewer, and you can replace it at any time.
- **Indexing on upload:** the PDF is sent once to an ingestion webhook. Chat stays locked until indexing succeeds.
- **Chat with the contract:** each question is sent on its own to a chat webhook.
- **Cited answers:** each reply shows the answer, the supporting clauses (citations), and a short reasoning note.
- **Clear states:** typing indicator while waiting, plus messages for indexing failures, network errors and invalid replies.

## Run locally

1. Download or clone this repository.
2. Open `index.html` in a modern browser (Chrome, Edge, Firefox).

Optionally, serve the folder instead, which avoids some browser restrictions on local files:

```
python -m http.server 8765
```

Then open http://localhost:8765.

## Supabase setup

Feedback and chat history are stored in Supabase.

1. Copy `config.example.js` to `config.js`.
2. Fill in your Supabase URL, anon (publishable) key and both webhook URLs. Git ignores `config.js`.

Never use a `service_role` or secret key: `config.js` is served to the browser.

The database needs the tables `feedback` and `chat_messages` and the view `chat_history`, with row level security: anyone can insert into both tables and read chat messages; nobody can read feedback or update or delete rows. There is no login, so **saved chats are visible to anyone who can open the app**.

## Webhook setup

The app uses two n8n webhooks. Both receive a `POST` with `multipart/form-data`.

| Webhook   | When it is called          | Field     | Content                  | Setting in `config.js` |
|-----------|----------------------------|-----------|--------------------------|--------------------------|
| Ingestion | once, right after upload   | `data`    | the PDF (binary)         | `INGEST_URL`             |
| Chat      | on every message           | `message` | the user's chat question | `CHAT_URL`               |

Any successful (2xx) reply from the ingestion webhook unlocks the chat, so set it to respond after the last node finishes.

The vector store behind the workflows is a single shared in-memory store that is cleared on every upload. Only one contract is loaded at a time, and there is no session or document ID.

The chat webhook must return JSON in this shape:

```json
{
  "response": "Final answer based only on the contract",
  "citation": ["Clause or page text that supports the answer"],
  "reasoning": "1-2 sentences on how the citations support the answer"
}
```

If the contract doesn't contain the answer, `response` is `"This information is not mentioned in the contract."`, `citation` is `[]` and `reasoning` is `""`.

To use your own webhooks, set `INGEST_URL` and `CHAT_URL` in `config.js`. Make sure both n8n Webhook nodes allow this page's origin under its CORS option, and use the production URL (not `webhook-test`) once the workflows are active.

## Files

- `index.html` – page structure
- `styles.css` – design system styling
- `supabase.js` – database reads and writes
- `history.js` – chat history view
- `feedback.js` – feedback form
- `config.example.js` – template for your local `config.js`
- `app.js` – upload, indexing, preview and chat logic
