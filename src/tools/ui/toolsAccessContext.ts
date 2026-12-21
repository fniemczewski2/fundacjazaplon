import { createContext, useContext, useMemo } from 'react';
import { findTool, TOOLS } from '../registry';
import type { Tool } from '../types';
import { WORKFLOWS, type Workflow } from '../workflows';

export type ToolsAccessValue = { disabled: ReadonlySet<string> };

export const ToolsAccessContext = createContext<ToolsAccessValue | null>(null);

/** Narzędzia i ścieżki dostępne po uwzględnieniu przełączników z ustawień. Działa wyłącznie wewnątrz `ToolsGate`. */
export function useAvailableTools(): {
  tools: Tool[];
  workflows: Workflow[];
  isEnabled: (id: string) => boolean;
  workflow: (path: Workflow | undefined) => Workflow | undefined;
} {
  const value = useContext(ToolsAccessContext);
  if (!value) throw new Error('useAvailableTools wymaga ToolsGate.');
  const { disabled } = value;

  return useMemo(() => {
    const isEnabled = (id: string) => !disabled.has(id) && findTool(id) !== undefined;
    const narrow = (path: Workflow): Workflow => ({
      ...path,
      steps: path.steps.filter((step) => isEnabled(step.tool)),
    });
    return {
      tools: TOOLS.filter((tool) => isEnabled(tool.id)),
      workflows: WORKFLOWS.map(narrow).filter((path) => path.steps.length > 0),
      isEnabled,
      workflow: (path) => {
        const narrowed = path && narrow(path);
        return narrowed && narrowed.steps.length > 0 ? narrowed : undefined;
      },
    };
  }, [disabled]);
}
