import { fact } from '@/lib/facts';
import KitShowcase from '@/components/KitShowcase';

export const metadata = {
  title: 'UI Kit — Campus Helpdesk Assistant',
  robots: { index: false, follow: false },
};

export default function KitPage() {
  return (
    <KitShowcase
      projectName={fact('project.name')}
      institution={fact('project.institution')}
      agents={fact('project.agents')}
    />
  );
}
