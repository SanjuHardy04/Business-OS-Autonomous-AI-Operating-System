import { generate as _generate } from '../ai/router';
import { packContext as _packContext } from '../ai/context';
import { addLog as _addLog } from '../store';

export const deps = {
  generate: _generate,
  packContext: _packContext,
  addLog: _addLog,
};

export type Deps = typeof deps;
