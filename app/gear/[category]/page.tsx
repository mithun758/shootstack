import { notFound } from "next/navigation";
import { RackPage } from "@/components/gear/rack-page";
import { categoryBySlug } from "@/lib/gear-rack";

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }) {
  const c = categoryBySlug((await params).category);
  return { title: `${c?.label ?? "Gear"} · ShootStack` };
}

export default async function GearCategory({ params, searchParams }: { params: Promise<{ category: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { category } = await params;
  if (!categoryBySlug(category)) notFound();
  return <RackPage sp={await searchParams} category={category} />;
}
