import TrackWorkspace from '@/components/TrackWorkspace';

export const metadata = {
  title: 'Track Ticket — Campus Helpdesk Assistant',
  description: 'Track the status of a student enquiry.',
};

export default async function TrackTicketPage({ params }) {
  const { ticket } = await params;
  return <TrackWorkspace initialTicket={decodeURIComponent(ticket)} />;
}
