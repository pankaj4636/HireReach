import { authed } from "@/lib/api";
import { syncReplies } from "@/lib/outreach/engine";

export const POST = authed(async ({ user }) => syncReplies(user.id));
