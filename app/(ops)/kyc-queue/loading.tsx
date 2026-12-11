import { PageLoading } from "@/components/shell/page-loading";

export default function Loading() {
  return <PageLoading title="KYC queue" subtitle="Creators waiting to be activated. Check the ID, then decide." rows={3} cols={1} />;
}
