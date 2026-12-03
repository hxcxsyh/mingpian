const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const PORT = 3456;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "文件");
const RENDERER_DIR = path.join(ROOT_DIR, "renderer");

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === "IPv4" && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips.sort((a, b) => (b.startsWith("192.168.") ? 1 : 0) - (a.startsWith("192.168.") ? 1 : 0));
}

function readJson(filePath, fallback = null) {
  try {
    if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (e) {}
  return fallback;
}

function writeJsonAtomic(filePath, data) {
  const tmp = filePath + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tmp, filePath);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch (e) { reject(e); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }

  const urlPath = req.url.split("?")[0];

  try {
    // 1. 局域网同步 API：读写同级“文件”文件夹
    if (urlPath === "/api/projects" && req.method === "GET") {
      const data = readJson(path.join(DATA_DIR, "projects_index.json"), null);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, data }));
      return;
    }

    if (urlPath === "/api/projects" && req.method === "POST") {
      const data = await readBody(req);
      writeJsonAtomic(path.join(DATA_DIR, "projects_index.json"), data);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (urlPath.startsWith("/api/project/")) {
      const pid = decodeURIComponent(urlPath.replace("/api/project/", "")).replace(/[^a-zA-Z0-9_-]/g, "");
      const filePath = path.join(DATA_DIR, `project_${pid}.json`);

      if (req.method === "GET") {
        const data = readJson(filePath, null);
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true, data }));
        return;
      }

      if (req.method === "POST") {
        const data = await readBody(req);
        writeJsonAtomic(filePath, data);
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (req.method === "DELETE") {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
    }

    // 2. 静态页面服务
    const targetFile = urlPath === "/" ? path.join(RENDERER_DIR, "index.html") : path.join(RENDERER_DIR, urlPath);
    if (fs.existsSync(targetFile) && fs.statSync(targetFile).isFile()) {
      const ext = path.extname(targetFile);
      const mime = ext === ".html" ? "text/html; charset=utf-8" : ext === ".json" ? "application/json" : "text/plain";
      res.writeHead(200, { "Content-Type": mime });
      fs.createReadStream(targetFile).pipe(res);
      return;
    }

    res.writeHead(404);
    res.end("Not Found");
  } catch (err) {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: err.message }));
  }
});

server.listen(PORT, "0.0.0.0", () => {
  const ips = getLocalIPs();
  console.log("==================================================");
  console.log("  小说人物卡与时间线 · iPhone 局域网同步服务已启动");
  console.log("==================================================");
  console.log("");
  console.log("  请确保 iPhone 和电脑连接同一个 Wi-Fi，");
  console.log("  然后在 iPhone 自带的 Safari 浏览器中输入以下网址：");
  console.log("");
  if (ips.length > 0) {
    ips.forEach(ip => console.log(`  👉  http://${ip}:${PORT}`));
  } else {
    console.log(`  👉  http://localhost:${PORT}`);
  }
  console.log("");
  console.log("  打开后点 Safari 底部【分享】->【添加到主屏幕】即可变身手机软件！");
  console.log("  （使用期间请不要关闭本窗口；不用时直接关掉即可）");
  console.log("==================================================");
});
