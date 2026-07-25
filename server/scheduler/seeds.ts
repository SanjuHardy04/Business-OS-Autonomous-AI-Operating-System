import type { CronTaskSpec } from './types';
import { loadCronTaskSpecs } from './schedules';

export const DEFAULT_SCHEDULES: CronTaskSpec[] = loadCronTaskSpecs();

export function getDefaultSchedules(): CronTaskSpec[] {
  return DEFAULT_SCHEDULES.map(s => ({ ...s }));
}
