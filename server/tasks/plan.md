# #77 Multi-modal Agent Support — Implementation Plan

## Objective
Give agents the ability to process images, audio, video, and documents (PDF, DOCX, TXT). Build a `MultiModalProcessor` engine (singleton pattern) with content-type routing, file text extraction, and analysis.

## 4 Tasks

### Task 1: Types + Config + Deps
- Install `pdf-parse` (PDF text extraction) + `mammoth` (DOCX text extraction)
- Define Zod schemas:
  - `ContentBlock`: type discriminator (image/audio/video/document) + base64 data + MIME type + optional metadata
  - `MultiModalConfig`: maxFileSize, supportedTypes[], enabled
  - `ProcessRequest`: ContentBlock + optional options
  - `ProcessResult`: type, textContent (for documents), metadata (dimensions, format, duration), error
  - `ProcessBatchRequest`: array of ProcessRequest
  - `ProcessBatchResult`: array of ProcessResult + stats (total, succeeded, failed)
- Export types + `DEFAULT_MULTIMODAL_CONFIG` + `SUPPORTED_MIME_TYPES`

### Task 2: Document Processor + Image Handler
- `DocumentProcessor` class:
  - `extractText(content: string, mimeType: string): Promise<string>` — delegates to pdf-parse, mammoth, or raw text
- `ImageAnalyzer` class:
  - `analyze(base64: string, mimeType: string): ImageMetadata` — extracts format, dimensions from base64 header, file size
- Audio/Video stubs: return `{ supported: false, message: 'Audio/Video processing not available in MVP' }`

### Task 3: MultiModalEngine (Orchestrator)
- `MultiModalProcessor` class (singleton):
  - `process(block: ProcessRequest): Promise<ProcessResult>` — routes to correct handler
  - `processBatch(blocks: ProcessRequest[]): Promise<ProcessBatchResult>` — parallel with Promise.allSettled
  - Config CRUD, health, stats, export/import (same pattern as PersonalityEngine)

### Task 4: Routes + Wiring
- 8 Hono endpoints at `/api/multimodal`:
  - `POST /process` — single block processing
  - `POST /process/batch` — batch processing
  - `GET /config`, `PUT /config`
  - `GET /health`, `GET /stats`
  - `GET /export`, `POST /import`
- Barrel export in `server/agents/index.ts`
- Route mount in `server/index.ts`
- Update `AGENT_RUNTIME_BUILD_TODO.md` — mark [#77] as [x]
