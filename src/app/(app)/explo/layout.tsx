import { exigirArea } from "@/lib/supabase/server";

export default async function ExploLayout({ children }: { children: React.ReactNode }) {
  await exigirArea("explo");
  return children;
}
