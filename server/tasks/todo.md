# #77 Multi-modal Agent Support — Todo

## Task 1: Types + Config + Deps
- [x] Install pdf-parse + mammoth
- [x] Write failing tests for schemas
- [x] Implement ContentBlockSchema, MultiModalConfigSchema
- [x] Implement ProcessRequestSchema, ProcessResultSchema, ProcessBatchResultSchema
- [x] Define DEFAULT_MULTIMODAL_CONFIG, SUPPORTED_MIME_TYPES

## Task 2: Document Processor + Image Handler
- [x] Write failing tests for DocumentProcessor
- [x] Implement DocumentProcessor.extractText (pdf-parse + mammoth + raw text)
- [x] Write failing tests for ImageAnalyzer
- [x] Implement ImageAnalyzer.analyze (format, dimensions, size from base64)
- [x] Write audio/video stub handlers

## Task 3: MultiModalEngine (Orchestrator)
- [x] Write failing tests for MultiModalProcessor
- [x] Implement MultiModalProcessor.process
- [x] Implement MultiModalProcessor.processBatch
- [x] Implement config, health, stats, export, import

## Task 4: Routes + Wiring
- [x] Write failing tests for routes
- [x] Implement 8 Hono endpoints
- [x] Barrel export in server/agents/index.ts
- [x] Route mount in server/index.ts
- [x] Mark #77 as [x] in AGENT_RUNTIME_BUILD_TODO.md
