import { RackPage } from "@/components/gear/rack-page";

export const metadata = { title: "The rack · ShootStack", description: "Cameras, lenses, lighting, gimbals and audio you can rent by the day. Browse without a brief." };

export default async function GearIndex({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RackPage sp={await searchParams} category={null} />;
}
