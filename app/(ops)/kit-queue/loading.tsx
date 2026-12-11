import { PageLoading } from "@/components/shell/page-loading";

export default function Loading() {
  return <PageLoading title="Kit queue" subtitle="Briefs waiting for a kit. Start from the template, adjust, and send." rows={3} cols={1} />;
}
