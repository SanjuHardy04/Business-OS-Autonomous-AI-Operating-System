import { z } from 'zod';

// ─── Content Types ─────────────────────────────────────────────────
export const CONTENT_TYPES = ['image', 'audio', 'video', 'document'] as const;
export type ContentType = typeof CONTENT_TYPES[number];

// ─── ContentBlock Schema ──────────────────────────────────────────
export const ContentBlockSchema = z.object({
  type: z.enum(CONTENT_TYPES),
  data: z.string().min(1, 'Content data must be non-empty base64'),
  mimeType: z.string().min(1),
});
export type ContentBlock = z.infer<typeof ContentBlockSchema>;

// ─── Multi Modal Config ───────────────────────────────────────────
export const MultiModalConfigSchema = z.object({
  maxFileSize: z.number().int().positive().default(10 * 1024 * 1024),
  supportedTypes: z.array(z.enum(CONTENT_TYPES)).min(1).default([...CONTENT_TYPES]),
  enabled: z.boolean().default(true),
});
export type MultiModalConfig = z.infer<typeof MultiModalConfigSchema>;

export const DEFAULT_MULTIMODAL_CONFIG: MultiModalConfig = {
  maxFileSize: 10 * 1024 * 1024,
  supportedTypes: [...CONTENT_TYPES],
  enabled: true,
};

// ─── Supported MIME Types ─────────────────────────────────────────
export const SUPPORTED_MIME_TYPES: Record<ContentType, string[]> = {
  image: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml', 'image/avif'],
  audio: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/flac'],
  video: ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'],
  document: [
    'text/plain',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'text/csv',
    'application/json',
  ],
};

// ─── Process Request / Result ─────────────────────────────────────
export const ProcessRequestSchema = z.object({
  block: ContentBlockSchema,
  options: z
    .object({
      extractText: z.boolean().optional(),
    })
    .optional(),
});
export type ProcessRequest = z.infer<typeof ProcessRequestSchema>;

const ProcessResultSuccess = z.object({
  type: z.enum(CONTENT_TYPES),
  textContent: z.string().optional(),
  metadata: z.any().optional(),
  error: z.undefined().optional(),
});

const ProcessResultFailure = z.object({
  type: z.enum(CONTENT_TYPES),
  error: z.string(),
  textContent: z.undefined().optional(),
  metadata: z.undefined().optional(),
});

export const ProcessResultSchema = z.union([ProcessResultSuccess, ProcessResultFailure]);
export type ProcessResult = z.infer<typeof ProcessResultSchema>;

export const ProcessBatchRequestSchema = z.object({
  requests: z.array(ProcessRequestSchema).min(1),
});
export type ProcessBatchRequest = z.infer<typeof ProcessBatchRequestSchema>;

export const ProcessBatchResultSchema = z.object({
  results: z.array(ProcessResultSchema),
  stats: z.object({
    total: z.number().int().nonnegative(),
    succeeded: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
  }),
});
export type ProcessBatchResult = z.infer<typeof ProcessBatchResultSchema>;

// ─── Image Metadata ────────────────────────────────────────────────
export interface ImageMetadata {
  format: string;
  width: number;
  height: number;
  fileSize: number;
}

// ─── DocumentProcessor ────────────────────────────────────────────
export class DocumentProcessor {
  async extractText(base64Data: string, mimeType: string): Promise<string> {
    if (!base64Data) return '';

    let text: string;

    if (mimeType === 'text/plain' || mimeType === 'text/csv' || mimeType === 'application/json') {
      const buf = Buffer.from(base64Data, 'base64');
      text = buf.toString('utf-8');
    } else if (mimeType === 'application/pdf') {
      const { PDFParse } = await import('pdf-parse');
      const buf = Buffer.from(base64Data, 'base64');
      const parser = new PDFParse({ data: buf });
      const data = await parser.getText();
      await parser.destroy();
      text = data.text;
    } else if (
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      mimeType === 'application/msword'
    ) {
      const mammoth = await import('mammoth');
      const buf = Buffer.from(base64Data, 'base64');
      const result = await mammoth.extractRawText({ buffer: buf });
      text = result.value;
    } else {
      throw new Error(`Unsupported document MIME type: ${mimeType}`);
    }

    return text.trim();
  }
}

// ─── ImageAnalyzer ─────────────────────────────────────────────────
export class ImageAnalyzer {
  analyze(base64Data: string, mimeType: string): ImageMetadata {
    const buf = Buffer.from(base64Data, 'base64');
    const fileSize = buf.length;

    const format = mimeType.split('/')[1] || 'unknown';
    const dimensions = this.parseDimensions(base64Data, mimeType);

    return {
      format,
      width: dimensions.width,
      height: dimensions.height,
      fileSize,
    };
  }

  private parseDimensions(base64Data: string, mimeType: string): { width: number; height: number } {
    const buf = Buffer.from(base64Data, 'base64');

    if (mimeType === 'image/png') {
      return this.parsePngDimensions(buf);
    }

    if (mimeType === 'image/jpeg') {
      return this.parseJpegDimensions(buf);
    }

    if (mimeType === 'image/webp') {
      return this.parseWebpDimensions(buf);
    }

    if (mimeType === 'image/gif') {
      return this.parseGifDimensions(buf);
    }

    return { width: 0, height: 0 };
  }

  private parsePngDimensions(buf: Buffer): { width: number; height: number } {
    if (buf.length < 24) return { width: 0, height: 0 };
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return { width, height };
  }

  private parseJpegDimensions(buf: Buffer): { width: number; height: number } {
    let offset = 2;
    while (offset + 4 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        if (offset + 9 < buf.length) {
          const height = buf.readUInt16BE(offset + 5);
          const width = buf.readUInt16BE(offset + 7);
          return { width, height };
        }
        break;
      }
      if (offset + 4 > buf.length) break;
      const segLen = buf.readUInt16BE(offset + 2);
      offset += segLen + 2;
    }
    return { width: 0, height: 0 };
  }

  private parseWebpDimensions(buf: Buffer): { width: number; height: number } {
    if (buf.length < 30) return { width: 0, height: 0 };
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }

  private parseGifDimensions(buf: Buffer): { width: number; height: number } {
    if (buf.length < 10) return { width: 0, height: 0 };
    const width = buf.readUInt16LE(6);
    const height = buf.readUInt16LE(8);
    return { width, height };
  }
}

// ─── MultiModalProcessor ──────────────────────────────────────────
export class MultiModalProcessor {
  private config: MultiModalConfig;
  private documentProcessor: DocumentProcessor;
  private imageAnalyzer: ImageAnalyzer;
  private processedCount = 0;

  constructor(config?: Partial<MultiModalConfig>) {
    this.config = MultiModalConfigSchema.parse(config ?? {});
    this.documentProcessor = new DocumentProcessor();
    this.imageAnalyzer = new ImageAnalyzer();
  }

  // ─── Config ──────────────────────────────────────────────────
  getConfig(): MultiModalConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<MultiModalConfig>): MultiModalConfig {
    this.config = MultiModalConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  // ─── Process Single Block ─────────────────────────────────────
  async process(request: ProcessRequest): Promise<ProcessResult> {
    const { block, options } = request;

    if (!this.config.enabled) {
      return { type: block.type, error: 'Multi-modal processing is disabled' };
    }

    if (!this.config.supportedTypes.includes(block.type)) {
      return { type: block.type, error: `Content type not supported: ${block.type}` };
    }

    const decodedLength = Buffer.from(block.data, 'base64').length;
    if (decodedLength > this.config.maxFileSize) {
      return {
        type: block.type,
        error: `File exceeds max size (${decodedLength} > ${this.config.maxFileSize})`,
      };
    }

    try {
      const result = await this.routeToHandler(block, options);
      this.processedCount++;
      return result;
    } catch (e: any) {
      return { type: block.type, error: e.message || 'Processing failed' };
    }
  }

  private async routeToHandler(
    block: ContentBlock,
    options?: { extractText?: boolean }
  ): Promise<ProcessResult> {
    switch (block.type) {
      case 'document': {
        const textContent = await this.documentProcessor.extractText(block.data, block.mimeType);
        return {
          type: 'document',
          textContent,
          metadata: { mimeType: block.mimeType, charCount: textContent.length },
        };
      }
      case 'image': {
        const metadata = this.imageAnalyzer.analyze(block.data, block.mimeType);
        return {
          type: 'image',
          metadata: {
            format: metadata.format,
            width: metadata.width,
            height: metadata.height,
            fileSize: metadata.fileSize,
            mimeType: block.mimeType,
          },
        };
      }
      case 'audio':
        return {
          type: 'audio',
          error: 'Audio processing is not available in MVP',
        };
      case 'video':
        return {
          type: 'video',
          error: 'Video processing is not available in MVP',
        };
      default:
        return { type: block.type, error: `Unsupported content type: ${block.type}` };
    }
  }

  // ─── Process Batch ─────────────────────────────────────────────
  async processBatch(requests: ProcessRequest[]): Promise<ProcessBatchResult> {
    const results = await Promise.allSettled(
      requests.map((req) => this.process(req))
    );

    const processed: ProcessResult[] = results.map((r) =>
      r.status === 'fulfilled'
        ? r.value
        : { type: 'document', error: r.reason?.message || 'Unknown error' }
    );

    const succeeded = processed.filter((r) => !r.error).length;
    const failed = processed.filter((r) => r.error).length;

    return {
      results: processed,
      stats: { total: processed.length, succeeded, failed },
    };
  }

  // ─── Health & Stats ──────────────────────────────────────────
  getHealth(): { status: string; enabled: boolean; processedCount: number } {
    return {
      status: 'healthy',
      enabled: this.config.enabled,
      processedCount: this.processedCount,
    };
  }

  getStats(): { totalProcessed: number; supportedTypes: ContentType[]; enabled: boolean } {
    return {
      totalProcessed: this.processedCount,
      supportedTypes: [...this.config.supportedTypes],
      enabled: this.config.enabled,
    };
  }

  // ─── Data ────────────────────────────────────────────────────
  exportData(): { config: MultiModalConfig; stats: { totalProcessed: number } } {
    return {
      config: { ...this.config },
      stats: { totalProcessed: this.processedCount },
    };
  }

  importData(data: { config?: Partial<MultiModalConfig> }): void {
    if (data.config) {
      this.updateConfig(data.config);
    }
  }
}

export const agentMultiModalEngine = new MultiModalProcessor();
