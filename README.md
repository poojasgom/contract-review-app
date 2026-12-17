# Contract Review App

A simple web app for asking questions about a contract. Upload a PDF, read it on the left, and chat about it on the right. Answers come from an n8n webhook and are based only on the uploaded contract.

Built with plain HTML, CSS and JavaScript. No frameworks, no npm, no build step.

## Features

- **Two-column layout:** contract preview on the left, chat on the right. Each panel scrolls on its own.
- **PDF upload:** click to browse or drag and drop. The PDF shows in your browser's built-in viewer, and you can replace it at any time.
- **Chat with the contract:** your question and the PDF are sent to an n8n webhook.
- **Cited answers:** each reply shows the answer, the supporting clauses (citations), and a short reasoning note.
- **Clear states:** typing indicator while waiting, plus messages for missing uploads, network errors and invalid replies.

## Run locally

1. Download or clone this repository.
2. Open `index.html` in a modern browser (Chrome, Edge, Firefox).

Optionally, serve the folder instead, which avoids some browser restrictions on local files:

```
python -m http.server 8765
```

Then open http://localhost:8765.

## Webhook setup

The app posts a `multipart/form-data` request with two fields:

| Field     | Content                    |
|-----------|----------------------------|
| `file`    | the uploaded PDF           |
| `message` | the user's chat question   |

The webhook must return JSON in this shape:

```json
{
  "response": "Final answer based only on the contract",
  "citation": ["Clause or page text that supports the answer"],
  "reasoning": "1-2 sentences on how the citations support the answer"
}
```

If the contract doesn't contain the answer, `response` is `"This information is not mentioned in the contract."`, `citation` is `[]` and `reasoning` is `""`.

To use your own webhook, change `WEBHOOK_URL` at the top of `app.js`. Make sure the n8n Webhook node allows this page's origin under its CORS option, and use the production URL (not `webhook-test`) once the workflow is active.

## Files

- `index.html` – page structure
- `styles.css` – navy and orange styling
- `app.js` – upload, preview and chat logic
