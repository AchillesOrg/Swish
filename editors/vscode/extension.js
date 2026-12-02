const vscode = require("vscode");
const cp = require("child_process");
const fs = require("fs");

let proc = null;
let nextId = 1;
const pending = new Map();
let recvBuf = Buffer.alloc(0);

function getSwishBin() {
  let swishBin = vscode.workspace.getConfiguration("swish").get("path") || "swish";
  if (swishBin === "swish" && fs.existsSync("/opt/homebrew/bin/swish")) {
    swishBin = "/opt/homebrew/bin/swish";
  }
  return swishBin;
}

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

function runSwishInTerminal(filePath, extraArgs = []) {
  const swishBin = getSwishBin();
  let term = vscode.window.terminals.find((t) => t.name === "Swish");
  if (!term) {
    term = vscode.window.createTerminal("Swish");
  }
  term.show(true);
  const argsStr = extraArgs.length ? " " + extraArgs.join(" ") : "";
  term.sendText(`"${swishBin}" run "${filePath}"${argsStr}`);
}

function activate(context) {
  const swishBin = getSwishBin();
  proc = cp.spawn(swishBin, ["lsp"], { stdio: ["pipe", "pipe", "pipe"] });
  proc.stdout.on("data", handleData);
  requestLsp("initialize", { processId: process.pid, rootUri: null, capabilities: {} });

  // Autocompletion via swish lsp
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

  // 1-click Play button in editor title bar
  const runCmd = vscode.commands.registerCommand("swish.runFile", async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;
    await editor.document.save();
    runSwishInTerminal(editor.document.uri.fsPath);
  });

  // F5 Run/Debug handler so VSCodium never asks for a marketplace debugger
  const debugProvider = vscode.debug.registerDebugConfigurationProvider("swish", {
    async resolveDebugConfiguration(_folder, config) {
      const editor = vscode.window.activeTextEditor;
      const target = (config && config.program && config.program !== "${file}")
        ? config.program
        : (editor ? editor.document.uri.fsPath : null);
      if (editor) await editor.document.save();
      if (target) {
        runSwishInTerminal(target, (config && config.args) || []);
      }
      return undefined; // Handled directly in Swish terminal
    },
  });

  context.subscriptions.push(provider, runCmd, debugProvider);
}

function deactivate() {
  if (proc) {
    sendLsp({ jsonrpc: "2.0", method: "exit" });
    proc.kill();
  }
}

module.exports = { activate, deactivate };
