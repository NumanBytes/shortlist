import type { JobStatus } from '../../lib/types';

// An application's stages, in order, as the user reads them.
export const STAGES: JobStatus[] = ['APPLIED', 'ASSESSMENT', 'INTERVIEWING', 'OFFER', 'REJECTED', 'WITHDRAWN'];
export const STAGE_LABEL: Partial<Record<JobStatus, string>> = {
  APPLIED: 'Applied',
  ASSESSMENT: 'Assessment',
  INTERVIEWING: 'Interviewing',
  OFFER: 'Offer',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};
