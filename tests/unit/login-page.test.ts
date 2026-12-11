import React from "react";
(globalThis as unknown as { React: typeof React }).React = React; // the page uses the automatic JSX runtime; this test runner does not

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => null }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`redirect:${to}`); } }));
vi.mock("@/lib/actions/auth", () => ({ requestCodeAction: async () => ({}), loginAction: async () => ({}), demoSignInAction: async () => undefined }));
vi.mock("@/components/shell/nav", () => ({ Nav: () => null }));
vi.mock("@/components/shell/meta-frame", () => ({ MetaFrame: () => null }));
vi.mock("@/components/auth/stack-poster", () => ({ StackPoster: () => null }));

afterEach(() => { vi.unstubAllEnvs(); });

/** The demo rows are in the page only on a deployment that has said it is a demo. */
async function asideOf(demo: string | undefined) {
  vi.stubEnv("DEMO_MODE", demo as string);
  const { default: Login } = await import("@/app/login/page");
  const tree = await Login({ searchParams: Promise.resolve({}) });
  return (tree as unknown as { props: { aside: unknown } }).props.aside;
}

describe("demo sign-in rows", () => {
  it("are absent when demo mode is off, unset, or anything but 1", async () => {
    for (const v of [undefined, "", "0", "true", "yes"]) expect(await asideOf(v), String(v)).toBeNull();
  });
  it("are present when DEMO_MODE=1", async () => { expect(await asideOf("1")).not.toBeNull(); });
});
