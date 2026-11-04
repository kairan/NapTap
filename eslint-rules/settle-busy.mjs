// An async function that raises a busy flag (setBusy(true), setKeyBusy(true), setSigningOut(true))
// must lower it in a `finally` on every await before it lowers it: a try/finally around the await,
// or `await x.finally(...)`. Otherwise a rejected call leaves the button off.
// Read as written: the setter is a plain identifier called with the literal `true`, and the
// lowering is a direct `setX(false)` or a call to a local function that makes it.
const SETTER = /^set\w*(Busy|Working|Pending|Loading|Sending|Saving|Submitting|SigningIn|SigningOut|Deleting|Restoring)$/;

const isFunction = (node) =>
  node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression";

function setterCall(node, value) {
  return (
    node.callee.type === "Identifier" &&
    SETTER.test(node.callee.name) &&
    node.arguments.length === 1 &&
    node.arguments[0].type === "Literal" &&
    node.arguments[0].value === value
  );
}

const inside = (node, outer) => node.range[0] >= outer.range[0] && node.range[1] <= outer.range[1];
const memberName = (callee) =>
  callee.type === "MemberExpression" && !callee.computed && callee.property.type === "Identifier" ? callee.property.name : null;

const rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      unsettled:
        "{{name}}(true) in an async function needs {{name}}(false) in a finally around every await before it is lowered (try/finally, or await x.finally(() => {{name}}(false))), or a rejected call leaves the busy state on.",
    },
  },
  create(context) {
    const { sourceCode } = context;
    const raises = [];
    const lowers = [];
    const waits = [];
    const calls = [];
    const finallyCalls = [];

    const nearestFunction = (node) => sourceCode.getAncestors(node).findLast(isFunction);

    // The function a name refers to here, if it is a local function (not a parameter or import).
    function resolveFunction(identifier) {
      for (let scope = sourceCode.getScope(identifier); scope; scope = scope.upper) {
        const variable = scope.set.get(identifier.name);
        if (!variable) continue;
        const def = variable.defs[0];
        if (def?.type === "FunctionName") return def.node;
        if (def?.type === "Variable" && def.node.init && isFunction(def.node.init)) return def.node.init;
        return null;
      }
      return null;
    }

    // Running `fn` lowers `name` before anything in it can reject: a direct call in its own body
    // (not in a function it only defines), and for an async fn no await before that call.
    function functionLowers(fn, name, seen = new Set()) {
      if (seen.has(fn)) return false;
      seen.add(fn);
      const own = lowers.filter((l) => l.name === name && l.fn === fn);
      const viaHelper = calls.filter((c) => c.fn === fn && c.lowers(name, seen));
      const first = Math.min(...[...own, ...viaHelper].map((c) => c.node.range[0]));
      if (first === Infinity) return false;
      return !fn.async || !waits.some((w) => w.fn === fn && w.node.range[0] < first);
    }

    function lowersIn(block, owner, name) {
      return (
        lowers.some((l) => l.name === name && l.fn === owner && inside(l.node, block)) ||
        calls.some((c) => c.fn === owner && inside(c.node, block) && c.lowers(name))
      );
    }

    function callbackLowers(call, name) {
      const callback = call.arguments[0];
      if (!callback) return false;
      if (isFunction(callback)) return functionLowers(callback, name);
      if (callback.type !== "Identifier") return false;
      const helper = resolveFunction(callback);
      return helper !== null && functionLowers(helper, name);
    }

    function covered(wait, name) {
      const chain = [...wait.ancestors, wait.node];
      const inTry = chain.some((ancestor, index) => {
        const child = chain[index + 1];
        if (ancestor.type !== "TryStatement" || !child || !ancestor.finalizer) return false;
        if (ancestor.block !== child && ancestor.handler !== child) return false;
        return lowersIn(ancestor.finalizer, wait.fn, name);
      });
      if (inTry || wait.node.type !== "AwaitExpression") return inTry;
      // await x.finally(lower), also behind ?. and a later .then/.catch.
      let expression = wait.node.argument;
      for (;;) {
        if (expression.type === "ChainExpression") expression = expression.expression;
        if (expression.type !== "CallExpression") return false;
        const method = memberName(expression.callee);
        if (method === "finally" && callbackLowers(expression, name)) return true;
        if (method !== "finally" && method !== "then" && method !== "catch") return false;
        expression = expression.callee.object;
      }
    }

    const wait = (node) => waits.push({ node, fn: nearestFunction(node), ancestors: sourceCode.getAncestors(node) });

    return {
      AwaitExpression: wait,
      "ForOfStatement[await=true]": wait,
      CallExpression(node) {
        const fn = nearestFunction(node);
        if (setterCall(node, true)) {
          if (fn?.async) raises.push({ node, fn, name: node.callee.name });
        } else if (setterCall(node, false)) {
          lowers.push({ node, fn, name: node.callee.name });
        } else if (node.callee.type === "Identifier") {
          const callee = node.callee;
          calls.push({
            node,
            fn,
            lowers(name, seen) {
              const helper = resolveFunction(callee);
              return helper !== null && helper !== fn && functionLowers(helper, name, seen);
            },
          });
        }
        if (memberName(node.callee) === "finally") finallyCalls.push({ node, fn });
      },
      "Program:exit"() {
        for (const { node, fn, name } of raises) {
          // The window runs to the first place the flag is lowered, or raised again.
          const after = (c) => c.fn === fn && c.node !== node && c.node.range[0] > node.range[1];
          const ends = [
            ...lowers.filter((l) => l.name === name && after(l)),
            ...raises.filter((r) => r.name === name && after(r)),
            ...calls.filter((c) => after(c) && c.lowers(name)),
            ...finallyCalls.filter((f) => after(f) && callbackLowers(f.node, name)),
          ];
          const end = ends.reduce((at, c) => Math.min(at, c.node.range[0]), fn.range[1]);
          const open = waits.filter(
            (w) => w.fn === fn && w.node.range[0] > node.range[1] && w.node.range[0] < end && !covered(w, name),
          );
          if (open.length > 0) context.report({ node, messageId: "unsettled", data: { name } });
        }
      },
    };
  },
};

export default rule;
