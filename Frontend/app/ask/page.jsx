import { Suspense } from 'react';
import { fact } from '@/lib/facts';
import AskWorkspace from '@/components/AskWorkspace';

export const metadata = {
  title: 'Ask — Campus Helpdesk Assistant',
  description: 'Submit a student policy question and follow the multi-agent pipeline.',
};

export default function AskPage() {
  const examples = [fact('q.attendance'), fact('q.fees'), fact('q.nodata')];
  return (
    <Suspense fallback={<div className="container" style={{ padding: '48px 24px' }}>Loading form...</div>}>
      <AskWorkspace examples={examples} />
    </Suspense>
  );
}
