import { notFound } from "next/navigation";
import { Gallery } from "./gallery";

export const metadata = { title: "Design system · ShootStack" };

export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <Gallery theme="dark" />
      <Gallery theme="light" />
    </>
  );
}
