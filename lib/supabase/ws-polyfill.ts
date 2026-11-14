/**
 * Ensures `globalThis.WebSocket` is defined on Node.js < 21 where native WebSocket
 * is behind an experimental flag, preventing @supabase/realtime-js constructor errors
 * during server-side rendering and CLI scripts.
 */
if (typeof globalThis.WebSocket === "undefined") {
  class NoopWebSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;
    readonly readyState = 3;
    close() {}
    send() {}
    addEventListener() {}
    removeEventListener() {}
  }
  // Safe assignment for Node 20 runtime compatibility
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = NoopWebSocket;
}

export {};

