import StaffReview from '@/components/StaffReview';

export const metadata = {
  title: 'Review Ticket — Staff Console',
};

export default async function StaffReviewPage({ params }) {
  const { id } = await params;
  return <StaffReview ticketId={decodeURIComponent(id)} />;
}
