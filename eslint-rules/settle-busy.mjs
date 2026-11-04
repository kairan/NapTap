// An async function that raises a busy flag (setBusy(true), setKeyBusy(true), setSigningOut(true))
// must lower it in a `finally` on every await before it lowers it: a try/finally around the await,
// or `await x.finally(...)`. Otherwise a rejected call leaves the button off.
// Read as written: the setter is a plain identifier called with the literal `true`, and the
// lowering is a direct `setX(false)` or a call to a local function whose body does it.
const SETTER = /^set\w*(Busy|Working|Pending|Loading|Sending|Saving|Submitting|SigningIn|SigningOut|Deleting|Restoring)$/;

const isFunction = (node) =>
  node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression";

function setterCall(node, value) {
  return (
    node.type === "CallExpression" &&
    node.callee.type === "Identifier" &&
    SETTER.test(node.callee.name) &&
    node.arguments.length === 1 &&
    node.arguments[0].type === "Literal" &&
    node.arguments[0].value === value
  );
}

const inside = (node, outer) => node.range[0] >= outer.range[0] && node.range[1] <= outer.range[1];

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
    const raises = [];
    const lowers = [];
    const awaits = [];
    const calls = [];
    // Local helpers: function name -> body node, so `finally { clear(); }` counts when clear lowers.
    const helpers = new Map();

    const nearestFunction = (node) => context.sourceCode.getAncestors(node).findLast(isFunction);

    return {
      FunctionDeclaration(node) {
        if (node.id) helpers.set(node.id.name, node.body);
      },
      VariableDeclarator(node) {
        if (node.id.type === "Identifier" && node.init && isFunction(node.init)) helpers.set(node.id.name, node.init.body);
      },
      AwaitExpression(node) {
        awaits.push({ node, fn: nearestFunction(node), ancestors: context.sourceCode.getAncestors(node) });
      },
      CallExpression(node) {
        const fn = nearestFunction(node);
        if (setterCall(node, true)) {
          if (fn?.async) raises.push({ node, fn });
        } else if (setterCall(node, false)) {
          lowers.push({ node, fn });
        } else if (node.callee.type === "Identifier") {
          calls.push({ node, fn });
        }
      },
      "Program:exit"() {
        // Does running `scope` (a finally block or a .finally callback) lower `name`? Only calls
        // that run in it count, not ones in a function it merely defines.
        const lowersIn = (scope, owner, name) => {
          const direct = lowers.some((l) => l.node.callee.name === name && l.fn === owner && inside(l.node, scope));
          if (direct) return true;
          return calls.some((c) => {
            if (c.fn !== owner || !inside(c.node, scope)) return false;
            return helperLowers(c.node.callee.name, name);
          });
        };
        const helperLowers = (helper, name) => {
          const body = helpers.get(helper);
          return body !== undefined && lowers.some((l) => l.node.callee.name === name && inside(l.node, body));
        };
        const finallyCallback = (call, name) => {
          const callback = call.arguments[0];
          if (!callback) return false;
          if (isFunction(callback)) return lowersIn(callback.body, callback, name);
          return callback.type === "Identifier" && helperLowers(callback.name, name);
        };
        const covered = (wait, name) =>
          wait.ancestors.some((ancestor, index) => {
            const child = wait.ancestors[index + 1] ?? wait.node;
            if (ancestor.type === "TryStatement" && ancestor.block === child && ancestor.finalizer) {
              return lowersIn(ancestor.finalizer, wait.fn, name);
            }
            return false;
          }) ||
          (wait.node.argument.type === "CallExpression" &&
            wait.node.argument.callee.type === "MemberExpression" &&
            wait.node.argument.callee.property.name === "finally" &&
            finallyCallback(wait.node.argument, name));

        for (const { node, fn } of raises) {
          const name = node.callee.name;
          // The window runs to the next lowering or the next raise of the same flag.
          const end = [...lowers, ...raises]
            .filter((c) => c.node !== node && c.node.callee.name === name && c.fn === fn && c.node.range[0] > node.range[1])
            .reduce((at, c) => Math.min(at, c.node.range[0]), fn.range[1]);
          const open = awaits.filter(
            (w) => w.fn === fn && w.node.range[0] > node.range[1] && w.node.range[0] < end && !covered(w, name),
          );
          if (open.length > 0) context.report({ node, messageId: "unsettled", data: { name } });
        }
      },
    };
  },
};

export default rule;
