// What Conta shows on each phone, in the words of the glossary.
// TLA+ sequences arrive as objects keyed from "1": turn them into arrays before comparing.
function norm(x) {
  if (Array.isArray(x)) return x.map(norm);
  if (x && typeof x === "object") {
    const keys = Object.keys(x);
    if (keys.length && keys.every((k, i) => k === String(i + 1))) return keys.map((k) => norm(x[k]));
    return Object.fromEntries(keys.map((k) => [k, norm(x[k])]));
  }
  return x;
}
const same = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));
const NO_PENDING = [["none", 0], 0];

function phoneLabel(v, p) {
  if (v.phase[p] === "asking") return "Signed in, not linked";
  if (v.phase[p] === "choose") return v.ver === v.shown[p] ? "Choice screen" : "Choice screen, copy moved since";
  if (v.wire[p] !== "idle") return "Upload on its way";
  if (!same(v.pending[p], NO_PENDING)) return "Answer lost";
  if (!same(v.log[p], v.uh[p])) return "Changes waiting";
  return "Copied";
}

export const title = "Cloud copy: two phones, one account";

export function state(v) {
  return { "Phone A": phoneLabel(v, "A"), "Phone B": phoneLabel(v, "B") };
}

export function group(v) {
  return v.lost ? "Lost" : "Ok";
}
export const colors = { Ok: "teal", Lost: "orange" };

const WORDS = {
  Edit: "the parent logs",
  Plan: "the phone reads the cloud copy",
  Restore: "taps Restaurar",
  Keep: "taps Manter este telemóvel",
  Upload: "the upload starts",
  Answer: "the answer arrives",
  Lose: "the connection drops",
  Settle: "the next upload reads the cloud copy first",
  Done: null,
};

export function step(action, from, to) {
  if (action === "ServerTakes") return to.ver !== from.ver ? "the server stores it" : "the server answers";
  if (action === "Plan") {
    if (to.phase.B === "choose" || to.phase.A === "choose") return "the phone reads the cloud copy [phone has its own log]";
    if (same(from.log.B, ["none", 0]) || same(from.log.A, ["none", 0])) return "the phone reads the cloud copy [phone empty: restored]";
    return "the phone reads the cloud copy [same log: linked]";
  }
  if (action === "Answer") {
    const p = from.wire.A !== "idle" && to.wire.A === "idle" ? "A" : "B";
    return from.wire[p] === "conflict" ? "409: another phone uploaded" : "200: copied";
  }
  if (action === "Settle") {
    const p = !same(from.pending.A, to.pending.A) || from.phase.A !== to.phase.A ? "A" : "B";
    return to.phase[p] === "choose" ? "the cloud copy moved on: choice" : "the lost upload is settled";
  }
  if (action === "Keep" && from.phase.A === to.phase.A && from.phase.B === to.phase.B) return "taps Manter: asked again";
  return WORDS[action] ?? action;
}
