// node mods/github/open.test.mjs: which program openUrl's shell line (ui.js) hands a link to, with stand-ins on PATH.
import assert from "assert";
import { readFileSync, mkdtempSync, writeFileSync, symlinkSync, rmSync, existsSync } from "fs";
import { execFileSync } from "child_process";
import { tmpdir } from "os";
import { join } from "path";
// ui.js imports gpui-kit and herdr for drawing and exec; OPEN_URL needs neither.
const src = readFileSync(new URL("./ui.js", import.meta.url), "utf8").replace(/^import .*$/gm, "");
const { OPEN_URL } = await import(`data:text/javascript,${encodeURIComponent(src)}`);

const top = mkdtempSync(join(tmpdir(), "herdr-open-"));
const url = "https://github.com/o/r/issues?q=is%3Aopen&sort=updated";
// Runs the line with only the given programs on PATH (plus grep), on a WSL kernel or not; returns who got the link.
function opened(programs, wsl) {
  const bin = mkdtempSync(join(top, "bin-")), log = join(bin, "log");
  symlinkSync(execFileSync("sh", ["-c", "command -v grep"], { encoding: "utf8" }).trim(), join(bin, "grep"));
  for (const p of programs) writeFileSync(join(bin, p), `#!/bin/sh\nprintf '%s %s\\n' "${p}" "$*" >> "${log}"\n`, { mode: 0o755 });
  const osrelease = join(bin, "osrelease");
  writeFileSync(osrelease, wsl ? "6.6.87.2-microsoft-standard-WSL2\n" : "6.8.0-45-generic\n");
  execFileSync("/bin/sh", ["-c", OPEN_URL.replace("/proc/sys/kernel/osrelease", osrelease), "sh", url], { env: { PATH: bin } });
  for (let i = 0; i < 100 && !existsSync(log); i++) execFileSync("/bin/sleep", ["0.02"]);   // xdg-open runs in the background
  return existsSync(log) ? readFileSync(log, "utf8").trim() : null;
}
try {
  assert.equal(opened(["xdg-open"], false), `xdg-open ${url}`, "Linux: xdg-open");
  assert.equal(opened(["open"], false), `open ${url}`, "macOS (no xdg-open): open");
  assert.equal(opened(["wslview", "rundll32.exe", "xdg-open"], true), `wslview ${url}`, "WSL with wslu: wslview, not xdg-open");
  assert.equal(opened(["rundll32.exe", "xdg-open"], true), `rundll32.exe url.dll,FileProtocolHandler ${url}`, "WSL without wslu: rundll32, the URL whole (& included)");
} finally { rmSync(top, { recursive: true, force: true }); }
console.log("open.test ok");
