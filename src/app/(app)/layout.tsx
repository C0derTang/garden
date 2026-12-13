import type { ReactNode } from "react";
import { Nav } from "@/components/nav";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireUser();
  return <div className="app">{children}<Nav /></div>;
}
