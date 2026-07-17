import { describe, test, expect } from 'bun:test';

// ─── Types & Config ────────────────────────────────────────────────

describe('ContentBlockSchema', () => {
  test('validates a valid image content block', async () => {
    const { ContentBlockSchema } = await import('../multimodal');
    const block = ContentBlockSchema.parse({
      type: 'image',
      data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      mimeType: 'image/png',
    });
    expect(block.type).toBe('image');
    expect(block.mimeType).toBe('image/png');
  });

  test('validates a document content block', async () => {
    const { ContentBlockSchema } = await import('../multimodal');
    const block = ContentBlockSchema.parse({
      type: 'document',
      data: 'JVBERi0xLjcNCjEgMCBvYmo...',
      mimeType: 'application/pdf',
    });
    expect(block.type).toBe('document');
  });

  test('rejects invalid type', async () => {
    const { ContentBlockSchema } = await import('../multimodal');
    expect(() =>
      ContentBlockSchema.parse({
        type: 'unknown',
        data: 'abc',
        mimeType: 'text/plain',
      })
    ).toThrow();
  });

  test('rejects missing data', async () => {
    const { ContentBlockSchema } = await import('../multimodal');
    expect(() =>
      ContentBlockSchema.parse({
        type: 'image',
        mimeType: 'image/png',
      })
    ).toThrow();
  });

  test('rejects empty data string', async () => {
    const { ContentBlockSchema } = await import('../multimodal');
    expect(() =>
      ContentBlockSchema.parse({
        type: 'image',
        data: '',
        mimeType: 'image/png',
      })
    ).toThrow();
  });

  test('accepts audio type', async () => {
    const { ContentBlockSchema } = await import('../multimodal');
    const block = ContentBlockSchema.parse({
      type: 'audio',
      data: 'dGVzdCBhdWRpbw==',
      mimeType: 'audio/mpeg',
    });
    expect(block.type).toBe('audio');
  });

  test('accepts video type', async () => {
    const { ContentBlockSchema } = await import('../multimodal');
    const block = ContentBlockSchema.parse({
      type: 'video',
      data: 'dGVzdCB2aWRlbw==',
      mimeType: 'video/mp4',
    });
    expect(block.type).toBe('video');
  });
});

describe('MultiModalConfigSchema', () => {
  test('uses defaults for empty input', async () => {
    const { MultiModalConfigSchema } = await import('../multimodal');
    const config = MultiModalConfigSchema.parse({});
    expect(config.maxFileSize).toBeGreaterThan(0);
    expect(config.enabled).toBe(true);
    expect(config.supportedTypes).toContain('image');
    expect(config.supportedTypes).toContain('document');
  });

  test('validates custom config', async () => {
    const { MultiModalConfigSchema } = await import('../multimodal');
    const config = MultiModalConfigSchema.parse({
      maxFileSize: 5 * 1024 * 1024,
      supportedTypes: ['image'],
      enabled: false,
    });
    expect(config.maxFileSize).toBe(5 * 1024 * 1024);
    expect(config.supportedTypes).toEqual(['image']);
    expect(config.enabled).toBe(false);
  });

  test('rejects negative maxFileSize', async () => {
    const { MultiModalConfigSchema } = await import('../multimodal');
    expect(() =>
      MultiModalConfigSchema.parse({ maxFileSize: -1 })
    ).toThrow();
  });

  test('rejects empty supportedTypes', async () => {
    const { MultiModalConfigSchema } = await import('../multimodal');
    expect(() =>
      MultiModalConfigSchema.parse({ supportedTypes: [] })
    ).toThrow();
  });
});

describe('ProcessRequestSchema', () => {
  test('validates a valid process request', async () => {
    const { ProcessRequestSchema } = await import('../multimodal');
    const req = ProcessRequestSchema.parse({
      block: {
        type: 'image',
        data: 'dGVzdA==',
        mimeType: 'image/png',
      },
      options: { extractText: true },
    });
    expect(req.block.type).toBe('image');
    expect(req.options?.extractText).toBe(true);
  });

  test('accepts request without options', async () => {
    const { ProcessRequestSchema } = await import('../multimodal');
    const req = ProcessRequestSchema.parse({
      block: { type: 'document', data: 'dGVzdA==', mimeType: 'text/plain' },
    });
    expect(req.block.type).toBe('document');
    expect(req.options).toBeUndefined();
  });
});

describe('ProcessResultSchema', () => {
  test('validates a successful result', async () => {
    const { ProcessResultSchema } = await import('../multimodal');
    const result = ProcessResultSchema.parse({
      type: 'document',
      textContent: 'Extracted text',
      metadata: { format: 'pdf', pageCount: 5 },
    });
    expect(result.type).toBe('document');
    expect(result.textContent).toBe('Extracted text');
    expect(result.metadata?.format).toBe('pdf');
    expect(result.error).toBeUndefined();
  });

  test('validates a failed result', async () => {
    const { ProcessResultSchema } = await import('../multimodal');
    const result = ProcessResultSchema.parse({
      type: 'image',
      error: 'Unsupported format',
    });
    expect(result.error).toBe('Unsupported format');
  });
});

describe('ProcessBatchResultSchema', () => {
  test('validates batch result with stats', async () => {
    const { ProcessBatchResultSchema } = await import('../multimodal');
    const batch = ProcessBatchResultSchema.parse({
      results: [
        { type: 'document', textContent: 'Doc text' },
        { type: 'image', error: 'Failed' },
      ],
      stats: { total: 2, succeeded: 1, failed: 1 },
    });
    expect(batch.results.length).toBe(2);
    expect(batch.stats.succeeded).toBe(1);
    expect(batch.stats.failed).toBe(1);
  });
});

describe('SUPPORTED_MIME_TYPES', () => {
  test('includes common image types', async () => {
    const { SUPPORTED_MIME_TYPES } = await import('../multimodal');
    expect(SUPPORTED_MIME_TYPES.image).toContain('image/png');
    expect(SUPPORTED_MIME_TYPES.image).toContain('image/jpeg');
    expect(SUPPORTED_MIME_TYPES.image).toContain('image/webp');
  });

  test('includes common document types', async () => {
    const { SUPPORTED_MIME_TYPES } = await import('../multimodal');
    expect(SUPPORTED_MIME_TYPES.document).toContain('application/pdf');
    expect(SUPPORTED_MIME_TYPES.document).toContain('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  });
});

describe('DEFAULT_MULTIMODAL_CONFIG', () => {
  test('has sane defaults', async () => {
    const { DEFAULT_MULTIMODAL_CONFIG } = await import('../multimodal');
    expect(DEFAULT_MULTIMODAL_CONFIG.enabled).toBe(true);
    expect(DEFAULT_MULTIMODAL_CONFIG.maxFileSize).toBe(10 * 1024 * 1024);
  });
});

// ─── DocumentProcessor ─────────────────────────────────────────────

describe('DocumentProcessor', () => {
  test('extracts text from plain text', async () => {
    const { DocumentProcessor } = await import('../multimodal');
    const processor = new DocumentProcessor();
    const text = await processor.extractText('SGVsbG8gV29ybGQ=', 'text/plain');
    expect(text).toBe('Hello World');
  });

  test('returns empty string for empty base64', async () => {
    const { DocumentProcessor } = await import('../multimodal');
    const processor = new DocumentProcessor();
    const text = await processor.extractText('', 'text/plain');
    expect(text).toBe('');
  });

  test('throws for unsupported document MIME type', async () => {
    const { DocumentProcessor } = await import('../multimodal');
    const processor = new DocumentProcessor();
    await expect(
      processor.extractText('dGVzdA==', 'application/unsupported')
    ).rejects.toThrow(/unsupported/i);
  });

  test('rejects non-base64 input gracefully', async () => {
    const { DocumentProcessor } = await import('../multimodal');
    const processor = new DocumentProcessor();
    const text = await processor.extractText('not-valid-base64!!!', 'text/plain');
    expect(typeof text).toBe('string');
  });
});

// ─── ImageAnalyzer ──────────────────────────────────────────────────

describe('ImageAnalyzer', () => {
  test('detects PNG format from base64 header', async () => {
    const { ImageAnalyzer } = await import('../multimodal');
    const analyzer = new ImageAnalyzer();
    const meta = analyzer.analyze(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'image/png'
    );
    expect(meta.format).toBe('png');
    expect(meta.fileSize).toBeGreaterThan(0);
  });

  test('detects JPEG from MIME type', async () => {
    const { ImageAnalyzer } = await import('../multimodal');
    const analyzer = new ImageAnalyzer();
    const meta = analyzer.analyze('/9j/4AAQSkZJRgABAQAAAQABAAD//2Q=', 'image/jpeg');
    expect(meta.format).toBe('jpeg');
  });

  test('returns dimensions from PNG header', async () => {
    const { ImageAnalyzer } = await import('../multimodal');
    const analyzer = new ImageAnalyzer();
    const meta = analyzer.analyze(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'image/png'
    );
    expect(meta.width).toBeGreaterThanOrEqual(0);
    expect(meta.height).toBeGreaterThanOrEqual(0);
  });

  test('returns file size in bytes', async () => {
    const { ImageAnalyzer } = await import('../multimodal');
    const analyzer = new ImageAnalyzer();
    const meta = analyzer.analyze('dGVzdA==', 'image/png');
    expect(meta.fileSize).toBe(4);
  });
});

// ─── MultiModalProcessor ────────────────────────────────────────────

describe('MultiModalProcessor', () => {
  test('processes a single document block', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    const result = await proc.process({
      block: { type: 'document', data: 'SGVsbG8gV29ybGQ=', mimeType: 'text/plain' },
    });
    expect(result.type).toBe('document');
    expect(result.textContent).toBe('Hello World');
    expect(result.error).toBeUndefined();
  });

  test('processes a single image block', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    const result = await proc.process({
      block: {
        type: 'image',
        data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        mimeType: 'image/png',
      },
    });
    expect(result.type).toBe('image');
    expect(result.metadata).toBeDefined();
    expect(result.metadata!.format).toBe('png');
  });

  test('returns error for unsupported type', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    const result = await proc.process({
      block: { type: 'audio', data: 'dGVzdA==', mimeType: 'audio/mpeg' },
    });
    expect(result.error).toBeDefined();
  });

  test('processBatch handles multiple blocks', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    const batch = await proc.processBatch([
      { block: { type: 'document', data: 'SGVsbG8=', mimeType: 'text/plain' } },
      { block: { type: 'document', data: 'V29ybGQ=', mimeType: 'text/plain' } },
    ]);
    expect(batch.results.length).toBe(2);
    expect(batch.stats.total).toBe(2);
    expect(batch.stats.succeeded).toBe(2);
  });

  test('processBatch reports partial failures', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    const batch = await proc.processBatch([
      { block: { type: 'document', data: 'SGVsbG8=', mimeType: 'text/plain' } },
      { block: { type: 'audio', data: 'dGVzdA==', mimeType: 'audio/mpeg' } },
    ]);
    expect(batch.results.length).toBe(2);
    expect(batch.stats.succeeded).toBe(1);
    expect(batch.stats.failed).toBe(1);
  });

  test('getConfig returns config', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    const config = proc.getConfig();
    expect(config.enabled).toBe(true);
    expect(config.maxFileSize).toBeGreaterThan(0);
  });

  test('updateConfig modifies config', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    proc.updateConfig({ enabled: false });
    expect(proc.getConfig().enabled).toBe(false);
  });

  test('getHealth returns status', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    const health = proc.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.enabled).toBe(true);
  });

  test('getStats returns counts', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    await proc.process({
      block: { type: 'document', data: 'SGVsbG8=', mimeType: 'text/plain' },
    });
    const stats = proc.getStats();
    expect(stats.totalProcessed).toBeGreaterThanOrEqual(1);
  });

  test('exportData returns serializable state', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    const data = proc.exportData();
    expect(data.config).toBeDefined();
    expect(data.stats).toBeDefined();
  });

  test('importData restores config', async () => {
    const { MultiModalProcessor } = await import('../multimodal');
    const proc = new MultiModalProcessor();
    proc.importData({ config: { enabled: false, maxFileSize: 5000000 } });
    expect(proc.getConfig().enabled).toBe(false);
    expect(proc.getConfig().maxFileSize).toBe(5000000);
  });
});

// ─── MultiModal Route Tests ────────────────────────────────────────

describe('MultiModal Routes', () => {
  test('POST /process single block returns 200', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        block: { type: 'document', data: 'SGVsbG8gV29ybGQ=', mimeType: 'text/plain' },
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.type).toBe('document');
    expect(body.textContent).toBe('Hello World');
  });

  test('POST /process empty body returns 400', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/process', { method: 'POST' });
    expect(res.status).toBe(400);
  });

  test('POST /process/batch returns 200', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/process/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [
          { block: { type: 'document', data: 'SGVsbG8=', mimeType: 'text/plain' } },
        ],
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results).toBeDefined();
    expect(body.stats).toBeDefined();
  });

  test('POST /process/batch empty body returns 400', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/process/batch', { method: 'POST' });
    expect(res.status).toBe(400);
  });

  test('GET /config returns 200', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/config');
    expect(res.status).toBe(200);
  });

  test('PUT /config updates config', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: false }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.enabled).toBe(false);
    // Reset
    await app.request('/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });
  });

  test('GET /health returns 200', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
  });

  test('GET /stats returns 200', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/stats');
    expect(res.status).toBe(200);
  });

  test('GET /export returns 200', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/export');
    expect(res.status).toBe(200);
  });

  test('POST /import with valid data returns 200', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: { enabled: true } }),
    });
    expect(res.status).toBe(200);
  });

  test('POST /import empty body returns 400', async () => {
    const app = (await import('../../../routes/multimodal')).default;
    const res = await app.request('/import', { method: 'POST' });
    expect(res.status).toBe(400);
  });
});
