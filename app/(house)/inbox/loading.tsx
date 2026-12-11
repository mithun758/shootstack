import { PageLoading } from "@/components/shell/page-loading";

export default function Loading() {
  return <PageLoading title="Inbox" subtitle="Booking requests waiting for you." rows={4} cols={1} />;
}
