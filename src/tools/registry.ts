import { analysisTools } from './defs/analysis';
import { audienceTools } from './defs/audience';
import { brandTools } from './defs/brand';
import { councilTools } from './defs/council';
import { decisionTools } from './defs/decisions';
import { financeTools } from './defs/finance';
import { grantTools } from './defs/grant';
import { learningTools } from './defs/learning';
import { organizationTools } from './defs/organization';
import { planningTools } from './defs/planning';
import { scheduleTools } from './defs/schedule';
import { socialTools } from './defs/social';
import type { Category, Tool } from './types';

export const TOOLS: Tool[] = [
  ...scheduleTools,
  ...organizationTools,
  ...financeTools,
  ...analysisTools,
  ...learningTools,
  ...planningTools,
  ...audienceTools,
  ...decisionTools,
  ...brandTools,
  ...councilTools,
  ...grantTools,
  ...socialTools,
];

export const CATEGORIES: { id: Category; title: string }[] = [
  { id: 'samorzad', title: 'Samorząd uczniowski' },
  { id: 'projekt', title: 'Planowanie i zarządzanie projektem' },
  { id: 'analiza', title: 'Analiza problemów i celów' },
  { id: 'rozwoj', title: 'Praca z zespołem i uczenie się' },
  { id: 'komunikacja', title: 'Komunikacja i media społecznościowe' },
];

export const findTool = (id: string): Tool | undefined => TOOLS.find((t) => t.id === id);
