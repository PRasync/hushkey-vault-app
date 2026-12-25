/**
 * Delete the account of the signed-in user, with all data and files.
 *
 * Files go first: Supabase does not delete a user who still owns files. When
 * a step fails, nothing after it is done, and the user can try again.
 */
// @ts-ignore: resolved by Supabase Edge Functions
import { createClient } from "npm:@supabase/supabase-js@2";

const BUCKET = "hushkey-vault";
const PAGE = 100;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const answer = (status: number, body: unknown) =>
  Response.json(body, { status, headers: corsHeaders });

/** All paths below a folder. The storage service lists one level at a time. */
async function listFiles(bucket: any, folder: string): Promise<string[]> {
  const paths: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucket.list(folder, {
      limit: PAGE,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw error;
    for (const entry of data) {
      const path = `${folder}/${entry.name}`;
      // Folders have no id
      if (entry.id) paths.push(path);
      else paths.push(...(await listFiles(bucket, path)));
    }
    if (data.length < PAGE) return paths;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization) return answer(401, { error: "Missing authorization" });

    const url = Deno.env.get("SUPABASE_URL")!;
    const visitor = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const { data: { user } } = await visitor.auth.getUser();
    if (!user) return answer(401, { error: "Unauthorized" });

    // Users can only delete their own account
    const { userId } = await req.json();
    if (user.id !== userId) return answer(403, { error: "Forbidden" });

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
    const bucket = admin.storage.from(BUCKET);
    const files = await listFiles(bucket, user.id);
    for (let i = 0; i < files.length; i += PAGE) {
      const { error } = await bucket.remove(files.slice(i, i + PAGE));
      if (error) throw error;
    }

    // The database removes everything that belongs to the user
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return answer(200, { success: true });
  } catch (error) {
    return answer(500, { error: (error as Error).message });
  }
});
