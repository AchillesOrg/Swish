const vscode = require("vscode");
const cp = require("child_process");
const fs = require("fs");

let proc = null;
let nextId = 1;
const pending = new Map();
let recvBuf = Buffer.alloc(0);

function sendLsp(msg) {
  if (!proc || !proc.stdin.writable) return;
  const body = Buffer.from(JSON.stringify(msg), "utf8");
  const header = Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "utf8");
  proc.stdin.write(Buffer.concat([header, body]));
}

function requestLsp(method, params) {
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    sendLsp({ jsonrpc: "2.0", id, method, params });
  });
}

function handleData(chunk) {
  recvBuf = Buffer.concat([recvBuf, chunk]);
  while (true) {
    const sep = recvBuf.indexOf("\r\n\r\n");
    if (sep < 0) return;
    const header = recvBuf.slice(0, sep).toString("utf8");
    const m = /Content-Length:\s*(\d+)/i.exec(header);
    if (!m) return;
    const len = parseInt(m[1], 10);
    const total = sep + 4 + len;
    if (recvBuf.length < total) return;
    const body = recvBuf.slice(sep + 4, total).toString("utf8");
    recvBuf = recvBuf.slice(total);
    try {
      const msg = JSON.parse(body);
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg.result);
        pending.delete(msg.id);
      }
    } catch (_) {}
  }
}

function activate(context) {
  let swishBin = vscode.workspace.getConfiguration("swish").get("path") || "swish";
  if (swishBin === "swish" && fs.existsSync("/opt/homebrew/bin/swish")) {
    swishBin = "/opt/homebrew/bin/swish";
  }
  proc = cp.spawn(swishBin, ["lsp"], { stdio: ["pipe", "pipe", "pipe"] });
  proc.stdout.on("data", handleData);
  requestLsp("initialize", { processId: process.pid, rootUri: null, capabilities: {} });

  const provider = vscode.languages.registerCompletionItemProvider(
    "swish",
    {
      async provideCompletionItems(doc, pos, _tok, ctx) {
        const res = await requestLsp("textDocument/completion", {
          textDocument: { uri: doc.uri.toString() },
          position: { line: pos.line, character: pos.character },
          context: { triggerCharacter: ctx.triggerCharacter || "" },
        });
        if (!Array.isArray(res)) return [];
        return res.map((item) => {
          const ci = new vscode.CompletionItem(item.label, item.kind);
          ci.detail = item.detail;
          if (item.documentation) ci.documentation = item.documentation;
          if (item.insertText) {
            ci.insertText =
              item.insertTextFormat === 2
                ? new vscode.SnippetString(item.insertText)
                : item.insertText;
          }
          return ci;
        });
      },
    },
    ".",
    "-"
  );

  context.subscriptions.push(provider);
}

function deactivate() {
  if (proc) {
    sendLsp({ jsonrpc: "2.0", method: "exit" });
    proc.kill();
  }
}

module.exports = { activate, deactivate };
