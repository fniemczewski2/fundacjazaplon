import { analysisSlices } from './defs/analysis';
import { audienceSlices } from './defs/audience';
import { brandSlices } from './defs/brand';
import { councilSlices } from './defs/council';
import { grantSlices } from './defs/grant';
import { decisionSlices } from './defs/decisions';
import { contributionSlices, financeSlices } from './defs/finance';
import { learningSlices } from './defs/learning';
import { organizationSlices } from './defs/organization';
import { planningSlices } from './defs/planning';
import { scheduleSlices } from './defs/schedule';
import { socialSlices } from './defs/social';
import type { Slice } from './types';

export const SLICES: Record<string, Slice> = {
  /** Wspólny nagłówek wszystkich eksportów. */
  meta: {
    title: 'Nagłówek',
    fields: [{ type: 'text', key: 'project', label: 'Nazwa projektu (nagłówek eksportu)' }],
    example: { project: 'Aktywny samorząd (przykład)' },
  },
  ...scheduleSlices,
  ...financeSlices,
  ...organizationSlices,
  ...analysisSlices,
  ...learningSlices,
  ...contributionSlices,
  ...planningSlices,
  ...audienceSlices,
  ...decisionSlices,
  ...brandSlices,
  ...councilSlices,
  ...grantSlices,
  ...socialSlices,
};
