import { getSessionRunner, type SessionLogEvent, type SessionState } from "@/lib/linkedin/session-runner";

export const dynamic = "force-dynamic";

export async function GET() {
  const runner = getSessionRunner();
  const encoder = new TextEncoder();

  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          // stream closed
        }
      };

      send("state", runner.getState());

      const onLog = (log: SessionLogEvent) => send("log", log);
      const onState = (state: SessionState) => send("state", state);

      runner.on("log", onLog);
      runner.on("state", onState);

      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          clearInterval(keepAlive);
        }
      }, 15_000);

      cleanup = () => {
        clearInterval(keepAlive);
        runner.off("log", onLog);
        runner.off("state", onState);
      };
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
