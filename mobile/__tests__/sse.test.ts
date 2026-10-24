import { parseSSE } from "@/lib/sse";

it("parses complete events and keeps the unfinished tail", () => {
  const { events, rest } = parseSSE('event: delta\ndata: {"text":"Hi"}\n\nevent: tool\ndata: {"name":"log_meal"}\n\nevent: delta\ndata: {"te');
  expect(events).toEqual([
    { event: "delta", data: { text: "Hi" } },
    { event: "tool", data: { name: "log_meal" } },
  ]);
  expect(rest).toBe('event: delta\ndata: {"te');
});

it("handles chunks split across reads", () => {
  let buffer = 'event: delta\nda';
  expect(parseSSE(buffer).events).toEqual([]);
  buffer += 'ta: {"text":"a"}\n\n';
  expect(parseSSE(buffer)).toEqual({ events: [{ event: "delta", data: { text: "a" } }], rest: "" });
});

it("handles CRLF separators and skips malformed or data-less events", () => {
  const { events } = parseSSE('event: delta\r\ndata: {"text":"x"}\r\n\r\nevent: bad\ndata: {oops\n\n: comment\n\n');
  expect(events).toEqual([{ event: "delta", data: { text: "x" } }]);
});

it("defaults the event name to message", () => {
  expect(parseSSE('data: {"a":1}\n\n').events).toEqual([{ event: "message", data: { a: 1 } }]);
});
