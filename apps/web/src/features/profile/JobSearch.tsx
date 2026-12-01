import { SlidersHorizontal } from 'lucide-react';
import { Group, Row } from '../../components/ListGroup';
import { Sheet } from '../../components/ui';
import { useOpenSheet } from '../../lib/hooks/useOpenSheet';
import { usePreferences } from '../../lib/queries';
import { SearchSettingsForm } from './SearchSettingsForm';

// What the user is looking for — an onboarding step kept reachable after it as a setting
// (docs/discovery.md §9.13).
export function JobSearch() {
  const prefs = usePreferences();
  const [open, setOpen] = useOpenSheet('search');
  const p = prefs.data?.preferences;
  return (
    <Group label="Job search">
      <Row
        icon={<SlidersHorizontal className="size-[18px]" />}
        title="What I'm looking for"
        sub={p ? [p.titleInclude.slice(0, 4).join(', '), p.onsiteLocations[0]].filter(Boolean).join(' · ') : undefined}
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title="What I'm looking for">
        {open && p && <SearchSettingsForm initial={p} onDone={() => setOpen(false)} />}
      </Sheet>
    </Group>
  );
}
