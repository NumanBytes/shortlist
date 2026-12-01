import { useSearchParams } from 'react-router';

// Which sheet is open lives in the URL (`?open=import`), so another screen can link straight to
// it (UI audit G12) — e.g. Experience's empty state to the resume import.
export function useOpenSheet(name: string) {
  const [params, setParams] = useSearchParams();
  const set = (on: boolean) =>
    setParams(
      (p) => {
        if (on) p.set('open', name);
        else p.delete('open');
        return p;
      },
      { replace: true },
    );
  return [params.get('open') === name, set] as const;
}
