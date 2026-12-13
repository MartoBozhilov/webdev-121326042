// The MCP protocol loop: JSON-RPC 2.0, one message per line on stdin, one reply per line on stdout.
// Nothing but protocol goes to stdout; logs go to stderr.
//   initialize   -> server info and capabilities
//   notifications/* -> no reply (a notification has no id)
//   tools/list   -> every tool's name, description and input schema
//   tools/call   -> run one tool; a tool that fails returns isError, an unknown tool is -32602
//   anything else -> -32601 method not found
import { createInterface } from 'node:readline';

const PROTOCOL_VERSION = '2025-11-25';

/** Handles one parsed message and sends at most one reply. Separate from stdio so tests can call it. */
export function makeHandler({ name, version, tools, send }) {
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  const reply = (id, result) => send({ jsonrpc: '2.0', id, result });
  const fail = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });

  async function handle(message) {
    const { id, method, params } = message;
    if (id === undefined || id === null) return; // a notification: never answered

    if (method === 'initialize') {
      return reply(id, {
        protocolVersion: params?.protocolVersion ?? PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name, version },
      });
    }
    if (method === 'ping') return reply(id, {});
    if (method === 'tools/list') {
      return reply(id, { tools: tools.map(({ name: n, description, inputSchema }) => ({ name: n, description, inputSchema })) });
    }
    if (method === 'tools/call') {
      const tool = byName.get(params?.name);
      if (!tool) return fail(id, -32602, `Unknown tool: ${params?.name}`);
      try {
        const text = await tool.run(params.arguments ?? {});
        return reply(id, { content: [{ type: 'text', text }] });
      } catch (error) {
        // A tool that ran and failed is a result the model can read, not a protocol error.
        return reply(id, { content: [{ type: 'text', text: error.message }], isError: true });
      }
    }
    return fail(id, -32601, `Method not found: ${method}`);
  }

  return { handle, fail };
}

export function startServer({ name, version, tools }) {
  const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
  const { handle, fail } = makeHandler({ name, version, tools, send });
  const lines = createInterface({ input: process.stdin });
  lines.on('line', (line) => {
    if (!line.trim()) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      fail(null, -32700, 'Parse error: that line is not JSON');
      return;
    }
    handle(message).catch((error) => {
      process.stderr.write(`mcp: ${error.stack}\n`);
      fail(message.id ?? null, -32603, 'Internal error');
    });
  });
  // The client closed stdin: we are done (the database pool would otherwise keep us alive).
  lines.on('close', () => setTimeout(() => process.exit(0), 200));
}
