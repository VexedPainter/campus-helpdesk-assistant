import { fact } from '@/lib/facts';
import KnowledgeLibrary from '@/components/KnowledgeLibrary';

export const metadata = {
  title: 'Policy Library — Campus Helpdesk Assistant',
  description: 'Live policy documents and supersession relationships.',
};

export default function KnowledgePage() {
  return <KnowledgeLibrary institution={fact('project.institution')} />;
}
