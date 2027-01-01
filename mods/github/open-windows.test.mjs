// node mods/github/open-windows.test.mjs: which program openUrl (ui.js) starts on each platform, with a stand-in for Herdr's exec.
import assert from "assert";
import { readFileSync } from "fs";
const src = readFileSync(new URL("./ui.js", import.meta.url), "utf8").replace(/^import .*$/gm, "");
const stubs = "const exec = (...a) => globalThis.herdr.exec(...a), window = () => globalThis.herdr.window;\n";
const { openUrl } = await import(`data:text/javascript,${encodeURIComponent(stubs + src)}`);

const url = "https://github.com/o/r/issues?q=is%3Aopen&sort=updated";
// Opens a link with only the given programs installed; returns every program tried, with the arguments' last one.
async function tried(platform, installed, link = url) {
  const calls = [];
  globalThis.herdr = {
    window: platform && { platform },
    exec: async (cmd, args) => { calls.push([cmd, args]); if (!installed.includes(cmd)) throw new Error(`${cmd}: not found`); return { code: 0 }; },
  };
  openUrl(link);
  await new Promise((r) => setTimeout(r, 5));
  return calls;
}
const names = (calls) => calls.map(([cmd]) => cmd);

assert.deepEqual(await tried("windows", ["rundll32.exe"]), [["rundll32.exe", ["url.dll,FileProtocolHandler", url]]], "Windows: rundll32, the URL whole (& included)");
assert.deepEqual(names(await tried("windows", ["rundll32.exe", "sh"])), ["rundll32.exe"], "Windows with Git's sh on PATH: still rundll32");
assert.deepEqual(names(await tried("windows", ["sh"])), ["rundll32.exe", "sh"], "rundll32 can't start: the shell line");
for (const link of ["file:///C:/a.txt", "C:\\a.txt", "docs/a.md", "", null, 'https://github.com/" x'])
  assert.deepEqual(await tried("windows", ["rundll32.exe", "sh"], link), [], `Windows: not a web link: ${link}`);
for (const platform of ["linux", "macos", null])
  assert.deepEqual(names(await tried(platform, ["sh"])), ["sh"], `${platform}: the shell line, as before`);
assert.deepEqual(names(await tried("macos", ["open"])), ["sh", "open"], "no sh: open, as before");
console.log("open-windows.test ok");
