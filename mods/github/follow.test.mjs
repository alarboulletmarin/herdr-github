// node mods/github/follow.test.mjs : follow() must resolve the focused terminal's repository,
// whether the space runs here or on a machine.
import { registerHooks } from "module";
import assert from "assert";

const calls = [];
let here = {};

const stub = `export const exec = async (cmd, args = [], opts = {}) => {
  globalThis.__calls.push([cmd, args, opts]);
  return cmd === "git" ? { code: 0, stdout: "git@github.com:me/proj.git\\n", stderr: "" } : { code: 0, stdout: "", stderr: "" };
};
export const focused = () => globalThis.__here.focused;
export const panes = () => [globalThis.__here.pane];
export const spaces = () => [globalThis.__here.space];
export const props = () => ({});
export const shared = () => null;
export const home = () => "/home/me", appHome = () => "/home/me", layout = () => null, theme = () => ({}), nextCommand = () => null;
export const agents = () => [], knownAgents = async () => [];
const none = () => null;
export { none as run, none as notify, none as openOverlay, none as closeOverlay, none as setShared, none as window };`;

const nodes = "const p = new Proxy(function p() {}, { get: (_t, k) => (k === 'then' || k === 'constructor') ? undefined : p, apply: () => p, construct: () => p });\n"
  + "export class View {}\n"
  + "export const div = p, image = p, svg = p, h_flex = p, v_flex = p;\n"
  + "export const Editor = p, EditorState = p, Input = p, InputState = p, TextView = p, Textarea = p, TextareaState = p;";

registerHooks({
  resolve: (spec, ctx, next) => spec === "herdr"
    ? { url: `data:text/javascript,${encodeURIComponent(stub)}`, shortCircuit: true }
    : spec === "gpui-kit" || spec === "gpui-base"
      ? { url: `data:text/javascript,${encodeURIComponent(nodes)}`, shortCircuit: true }
      : next(spec, ctx),
});

globalThis.__calls = calls;
globalThis.__here = here;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, key: () => null, removeItem: () => {}, length: 0 };

const { default: GitHub } = await import("./main.js");

const follow = async ({ cwd, on, space, id }) => {
  calls.length = 0;
  globalThis.__here = {
    focused: { pane: "p1", cwd, space: id },
    pane: { pane: "p1", terminal: "t1", cwd },
    space: { id, active: true, folder: cwd, machine: on },
  };
  const view = new GitHub();
  view.init({}, { spawn: () => {}, notify: () => {}, timer: { every: () => {} } });
  await view.follow();
  return { calls: [...calls], spaceRepos: view.spaceRepos };
};

// A space on a machine: the remote is read through that machine, not skipped.
const machine = await follow({ cwd: "/home/me/proj", on: "wsl", space: "s1", id: "s1" });
assert.deepEqual(machine.calls, [["git", ["remote", "get-url", "origin"], { cwd: "/home/me/proj", on: "wsl" }]],
  "a space on a machine is followed through that machine");
assert.equal(machine.spaceRepos.s1, "me/proj", "and the panel remembers the repository for that space");

// A space that runs here keeps resolving the same way, with no machine.
const local = await follow({ cwd: "/home/me/proj", on: null, space: "s2", id: "s2" });
assert.deepEqual(local.calls, [["git", ["remote", "get-url", "origin"], { cwd: "/home/me/proj", on: null }]],
  "a local space is followed as before");
assert.equal(local.spaceRepos.s2, "me/proj");

// No folder at all: nothing to read, and no git run.
const nowhere = await follow({ cwd: null, on: null, space: "s3", id: "s3" });
assert.deepEqual(nowhere.calls, [], "a terminal with no folder runs nothing");

console.log("follow ok");
