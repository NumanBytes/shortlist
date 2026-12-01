import { useToast } from '../../components/Toast';
import { inSentence } from '../format';
import { useHideCompany, useUnhideCompany } from '../queries';

// "Hide this company" from a job row or the job screen (docs/discovery.md §9.17), with Undo:
// hiding only filters the lists, so Undo brings every job straight back.
export function useHideCompanyAction() {
  const hide = useHideCompany();
  const unhide = useUnhideCompany();
  const toast = useToast();
  return (company: string) =>
    hide.mutate(company, {
      onSuccess: (row) =>
        toast({
          text: `Hid ${inSentence(company)}. New searches skip it too.`,
          action: { label: 'Undo', onClick: () => unhide.mutate(row.id) },
        }),
      onError: (err) => toast({ text: err.message, tone: 'error' }),
    });
}
