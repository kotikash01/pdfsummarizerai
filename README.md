# pdfsummarizerai

Privacy-first, in-browser AI PDF summarizer. Drop a PDF, get an executive
summary, key points, and a section-by-section breakdown — extraction runs
entirely in your browser; document text never touches a server we operate.

## Development

```bash
npm install
npm run dev       # local dev server
npm run lint      # oxlint
npm test          # vitest
npm run build     # type-check + production build
```

## Stack

- TypeScript + Vite + React (no backend)
- pdfjs-dist (pinned 6.x) for in-worker text extraction
- Vitest for unit tests
