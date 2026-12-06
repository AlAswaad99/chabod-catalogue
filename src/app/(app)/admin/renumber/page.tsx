import { createClient } from "@/lib/supabase/server";
import { RenumberTool } from "@/components/renumber-tool";

export default async function RenumberPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("songs").select("id, number, title").order("number");
  return <RenumberTool songs={data ?? []} />;
}
