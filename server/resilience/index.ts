import { resilienceManifests } from './manifests';
import { createResilienceToolRegistry } from './tools';
import { runDoctor, runFullDiagnosis } from './doctor/agent';
import { runHealer } from './healer/agent';
import { runPredictor, runFullPrediction } from './predictor/agent';
import { runCommander } from './commander/agent';
import { runAutopsy } from './autopsy/agent';
import { runChaosExperiment } from './chaos/agent';
import type { SystemSnapshot, Incident, Prediction, AutopsyResult, ChaosExperiment } from './types';
import { logger } from '../observability/logger';

const TAG = 'RSH';

export function bootstrapResilienceDepartment(): void {
  logger.info(TAG, 'Resilience & Self-Healing Department initializing');
  const registry = createResilienceToolRegistry();
  logger.info(TAG, `Resilience tool registry initialized`);
  logger.info(TAG, `${resilienceManifests.length} agent manifests loaded`);
  logger.info(TAG, 'Resilience & Self-Healing Department ready');
}

export {
  resilienceManifests,
  createResilienceToolRegistry,
  runDoctor,
  runFullDiagnosis,
  runHealer,
  runPredictor,
  runFullPrediction,
  runCommander,
  runAutopsy,
  runChaosExperiment,
};

export type {
  SystemSnapshot,
  Incident,
  Prediction,
  AutopsyResult,
  ChaosExperiment,
};
