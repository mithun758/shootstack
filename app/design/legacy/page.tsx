import { notFound } from "next/navigation";
import { Gallery } from "./gallery";

export const metadata = { title: "Legacy components · ShootStack" };

/** The pre-redesign components, kept until each screen that uses them is rebuilt. Development only. */
export default function LegacyDesignPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <Gallery theme="dark" />
      <Gallery theme="light" />
    </>
  );
}
