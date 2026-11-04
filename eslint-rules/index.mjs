import settleBusy from "./settle-busy.mjs";

// NapTap's own lint rules. Each one came out of a review finding (see AGENTS.md).
const plugin = { rules: { "settle-busy": settleBusy } };

export default plugin;
