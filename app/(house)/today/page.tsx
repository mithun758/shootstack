import { EmptyState } from "@/components/ui/data";
import { PageHeader } from "@/components/shell/house-shell";

export default function Today() {
  return (
    <>
      <PageHeader title="Today" subtitle="Pickups, returns and anything overdue." />
      <EmptyState title="Nothing moving today" body="New requests will appear in your inbox." />
    </>
  );
}
