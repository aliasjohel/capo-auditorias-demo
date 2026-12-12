import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { makeAdminHandler } from "./handler.js";
Deno.serve(
  makeAdminHandler({ getEnv: (key) => Deno.env.get(key), createClient }),
);
