# Implementation Plan: #77 Multi-modal Agent Support

## Overview
Agents that can process images, audio, video, and documents. Vision analysis via AI providers, document text extraction, and a unified engine that feeds multimodal content into agent runtime.

## Architecture Decisions
- Install `pdf-parse` + `mammoth` for document text extraction (no heavy deps)
- Use existing AI providers (Claude vision, GPT-4o vision, Gemini) for image analysis — construct multimodal prompts with base64-encoded content
- Engine pattern: `MultiModalProcessor` singleton (same pattern as health-score, personality)
- No file upload infrastructure yet — files accepted as base64 + MIME type in request body
- Content blocks: typed structure (TextBlock, ImageBlock, DocumentBlock, AudioBlock)

## Task List

### Task 1: Install deps + Types + Config
- Install `pdf-parse`, `mammoth`
- Zod schemas: `MimeType`, `ContentBlock`, `MultiModalConfig`, `ProcessRequest`, `ProcessResult`
- Config with default model routing (image → claude-sonnet, document → claude-haiku)

### Task 2: Document Processor + Image Handler
- PDF text extraction via `pdf-parse`
- DOCX text via `mammoth`
- TXT verbatim
- Image validation + base64 verification + MIME detection

### Task 3: MultiModalEngine
- `MultiModalProcessor` class: process, analyze, transcribe, extract
- Build content blocks for provider consumption
- Stats/health/export/import
- Integration with existing AI providers (constructs prompts from content blocks)

### Task 4: Routes + Wiring
- 8 Hono endpoints at `/api/multimodal`
- Barrel export in `server/agents/index.ts`
- Route mount in `server/index.ts`

## Risks
- `pdf-parse` may have limited format support — fallback to basic text extraction
- No native audio/video processing in MVP — structure for future extension
- AI provider interface is string-only; multimodal engine will construct prompts directly

## Verification
- All tests pass (bun test)
- Token-level granularity per task
