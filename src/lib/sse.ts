/**
 * Server-sent events for streaming agent progress to the browser. `work` gets a `send` function;
 * the stream closes when it finishes. Errors are sent as an "error" event with a generic message
 * (details stay in the server log).
 */
export function sseResponse(work: (send: (event: object) => void) => Promise<void>) {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: object) => {
        if (!open) return;
        try { controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`)); } catch { open = false; }
      };
      // Keep proxies from closing a quiet connection while a tool runs.
      const ping = setInterval(() => { if (open) try { controller.enqueue(enc.encode(": ping\n\n")); } catch { open = false; } }, 15000);
      try {
        await work(send);
      } catch (e) {
        const ref = Math.random().toString(16).slice(2, 10);
        console.error(`[sse] ${ref}`, e);
        send({ type: "error", message: `Something went wrong. Please try again. (ref ${ref})` });
      } finally {
        clearInterval(ping);
        open = false;
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}
