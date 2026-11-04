// An async function that raises a busy flag (setBusy(true), setKeyBusy(true), setWorking(true))
// must lower it in a `finally` (a try/finally, or `.finally(() => setBusy(false))`), so a
// rejected call never leaves the button off. Only calls named set*Busy/Working/Pending/Loading/
// Sending with the literal true are read; the lowering must name the same setter.
const SETTER = /^set\w*(Busy|Working|Pending|Loading|Sending)$/;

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

const rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      unsettled:
        "{{name}}(true) in an async function needs {{name}}(false) in a finally (try/finally, or .finally(() => {{name}}(false))), or a rejected call leaves the busy state on.",
    },
  },
  create(context) {
    const raised = [];
    const lowered = [];
    return {
      CallExpression(node) {
        const ancestors = context.sourceCode.getAncestors(node);
        if (setterCall(node, true)) {
          const fn = ancestors.findLast(isFunction);
          if (fn?.async) raised.push({ node, fn });
          return;
        }
        if (!setterCall(node, false)) return;
        const chain = [...ancestors, node];
        const settled = chain.some((ancestor, index) => {
          const child = chain[index + 1];
          if (!child) return false;
          if (ancestor.type === "TryStatement" && ancestor.finalizer === child) return true;
          return (
            isFunction(child) &&
            ancestor.type === "CallExpression" &&
            ancestor.callee.type === "MemberExpression" &&
            ancestor.callee.property.name === "finally" &&
            ancestor.arguments.includes(child)
          );
        });
        if (settled) lowered.push(node);
      },
      "Program:exit"() {
        for (const { node, fn } of raised) {
          const name = node.callee.name;
          const settled = lowered.some(
            (call) => call.callee.name === name && call.range[0] >= fn.range[0] && call.range[1] <= fn.range[1],
          );
          if (!settled) context.report({ node, messageId: "unsettled", data: { name } });
        }
      },
    };
  },
};

export default rule;
