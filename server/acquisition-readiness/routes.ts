import { Hono } from 'hono';
import { AcquisitionReadinessEngine } from './engine';
import { SectionNameEnum } from './types';

export default function createAcquisitionReadinessRoutes(engine: AcquisitionReadinessEngine): Hono {
  const app = new Hono();

  app.get('/health', async (c) => {
    const health = engine.getHealth();
    return c.json(health);
  });

  app.get('/sections', async (c) => {
    const health = engine.getHealth();
    return c.json({ sections: health.availableCollectors, total: 8 });
  });

  app.get('/package', async (c) => {
    const pkg = await engine.generateReadinessPackage();
    return c.json(pkg);
  });

  app.get('/sections/:name', async (c) => {
    const raw = c.req.param('name');
    const parsed = SectionNameEnum.safeParse(raw);
    if (!parsed.success) return c.json({ error: `Invalid section name. Valid: ${SectionNameEnum.options.join(', ')}` }, 400);
    const section = await engine.getSection(parsed.data);
    return c.json(section);
  });

  app.post('/export/markdown', async (c) => {
    const md = await engine.exportAsMarkdown();
    return c.json({ markdown: md, generatedAt: new Date().toISOString() });
  });

  return app;
}
