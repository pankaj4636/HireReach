import { authed } from "@/lib/api";
import { launchCampaign } from "@/lib/outreach/engine";

export const POST = authed<{ id: string }>(async ({ user, params }) => ({ scheduled: await launchCampaign(user.id, params.id) }));
