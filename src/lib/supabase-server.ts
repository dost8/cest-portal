import "server-only";
import { createClient } from "@supabase/supabase-js";
import { logger } from "@/lib/logger";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Server-side admin client.
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

export async function broadcastMessage(
  channelName: string,
  event: string,
  payload: any,
) {
  try {
    const channel = supabaseAdmin.channel(channelName);

    // Prefer direct HTTP send when the client exposes it.
    if (typeof (channel as any).httpSend === "function") {
      const result = await (channel as any).httpSend(event, payload);
      await supabaseAdmin.removeChannel(channel);
      return result;
    }

    await new Promise<void>((resolve, reject) => {
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          resolve();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          reject(new Error(`Failed to subscribe to channel: ${status}`));
        }
      });

      setTimeout(() => reject(new Error("Subscription timeout")), 5000);
    });

    await channel.send({
      type: "broadcast",
      event,
      payload,
    });

    await supabaseAdmin.removeChannel(channel);
    return { success: true };
  } catch (error) {
    logger.error(`Error broadcasting event ${event} to ${channelName}:`, error);
    return { success: false, error };
  }
}
