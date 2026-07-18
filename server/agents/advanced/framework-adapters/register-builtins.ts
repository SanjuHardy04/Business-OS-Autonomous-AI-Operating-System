import { adapterRegistry } from './registry';
import { agnoAdapter } from './agno-adapter';
import { crewAiAdapter } from './crewai-adapter';
import { autogenAdapter } from './autogen-adapter';
import { langChainAdapter } from './langchain-adapter';

export function registerBuiltinAdapters(): void {
  if (!adapterRegistry.hasAdapter('agno')) adapterRegistry.register(agnoAdapter);
  if (!adapterRegistry.hasAdapter('crewai')) adapterRegistry.register(crewAiAdapter);
  if (!adapterRegistry.hasAdapter('autogen')) adapterRegistry.register(autogenAdapter);
  if (!adapterRegistry.hasAdapter('langchain')) adapterRegistry.register(langChainAdapter);
}
