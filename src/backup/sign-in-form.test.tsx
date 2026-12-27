import assert from "node:assert/strict";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, test, vi } from "vitest";
import type { Session } from "./client.ts";
import { PENDING_SIGN_IN_KEY } from "./pending-sign-in.ts";
import { SignInForm } from "./sign-in-form.tsx";
import type { SignInCodeResult, VerifySignInCodeResult } from "./actions.ts";
import { useSignIn } from "./use-sign-in.ts";
import { FlipTapScope } from "@/naptap/ui/flip-tap.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const actions = vi.hoisted(() => ({
  requestSignInCode: vi.fn<(email: string, consentVersion: string) => Promise<SignInCodeResult>>(),
  verifySignInCode: vi.fn<(email: string, code: string) => Promise<VerifySignInCodeResult>>(),
}));
const client = vi.hoisted(() => ({
  fetchSession: vi.fn<() => Promise<Session | null>>(),
}));
vi.mock("./actions.ts", () => ({
  requestSignInCode: actions.requestSignInCode,
  verifySignInCode: actions.verifySignInCode,
}));
vi.mock("./client.ts", () => ({
  fetchSession: client.fetchSession,
}));

let root: Root | null;
let container: HTMLDivElement;
let refreshCalls: number;
let refreshImpl: () => Promise<Session | null>;

function Host({ visible = true, signedIn = false }: { visible?: boolean; signedIn?: boolean }) {
  const signIn = useSignIn(async () => {
    refreshCalls += 1;
    return refreshImpl();
  }, signedIn);
  return visible ? (
    <FlipTapScope>
      <SignInForm signIn={signIn} locale="pt" />
    </FlipTapScope>
  ) : null;
}

beforeEach(() => {
  localStorage.clear();
  refreshCalls = 0;
  refreshImpl = async () => ({ signedIn: false });
  client.fetchSession.mockReset().mockResolvedValue({ signedIn: false });
  actions.requestSignInCode.mockReset().mockResolvedValue({ ok: true });
  actions.verifySignInCode.mockReset().mockResolvedValue({ ok: true });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  vi.useRealTimers();
  await act(async () => root?.unmount());
  container.remove();
});

async function renderHost(props: { visible?: boolean; signedIn?: boolean } = {}) {
  await act(async () => {
    root?.render(<Host {...props} />);
  });
}

function setInput(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === name) as HTMLButtonElement;

async function submitEmail(address = "mae@b.co") {
  const input = container.querySelector("#sky-cloud-email") as HTMLInputElement;
  const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
  await act(async () => {
    setInput(input, address);
    checkbox.click();
  });
  await act(async () => {
    button("Entrar").click();
  });
}

test("requesting a code moves focus once, does not re-focus on revisit, survives reload, and verifies", async () => {
  await renderHost();
  await submitEmail("mae@b.co");
  assert.ok(container.textContent?.includes("Enviámos um código para mae@b.co."));
  const codeInput = container.querySelector("#sky-cloud-code") as HTMLInputElement;
  assert.ok(codeInput !== null);
  assert.equal(document.activeElement, codeInput);

  // Leaving Conta and coming back must not steal focus back to the code input.
  await renderHost({ visible: false });
  assert.notEqual(document.activeElement, codeInput);
  await renderHost({ visible: true });
  const revisitedInput = container.querySelector("#sky-cloud-code") as HTMLInputElement;
  assert.notEqual(document.activeElement, revisitedInput);

  // Full unmount (reloading the app) keeps the code step open from localStorage.
  await act(async () => root?.unmount());
  root = createRoot(container);
  await renderHost();
  const remountedInput = container.querySelector("#sky-cloud-code") as HTMLInputElement;
  assert.ok(remountedInput !== null);
  assert.ok(container.textContent?.includes("Enviámos um código para mae@b.co."));

  await act(async () => setInput(remountedInput, "482 910"));
  await act(async () => button("Entrar").click());

  assert.deepEqual(actions.verifySignInCode.mock.calls, [["mae@b.co", "482 910"]]);
  assert.equal(refreshCalls, 1);
});

test("after a successful verify, the code step stays busy until refresh resolves (no email flash)", async () => {
  await renderHost();
  await submitEmail("mae@b.co");

  let finishRefresh: (session: Session | null) => void = () => undefined;
  refreshImpl = () => new Promise((resolve) => (finishRefresh = resolve));

  const input = container.querySelector("#sky-cloud-code") as HTMLInputElement;
  await act(async () => setInput(input, "482910"));
  await act(async () => button("Entrar").click());

  // Still on the code step (not flashing back to email) and disabled while refresh is in flight.
  assert.ok(container.querySelector("#sky-cloud-code") !== null);
  assert.equal(button("Entrar").disabled, true);

  await act(async () => {
    finishRefresh({ signedIn: true, accountId: "a1", email: "mae@b.co", assistantKey: null });
  });
});

test("signing in and signing out resets consent and clears the previous email address", async () => {
  await renderHost({ signedIn: false });
  await submitEmail("mae@b.co");
  await renderHost({ signedIn: true });
  await renderHost({ signedIn: false });

  const emailInput = container.querySelector("#sky-cloud-email") as HTMLInputElement;
  const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
  assert.equal(emailInput.value, "");
  assert.equal(checkbox.checked, false);
});

test("malformed codes fail on the client without hitting the server; server errors show and clear on retry", async () => {
  await renderHost();
  await submitEmail("mae@b.co");

  const enter = async (code: string) => {
    const input = container.querySelector("#sky-cloud-code") as HTMLInputElement;
    await act(async () => setInput(input, code));
    await act(async () => button("Entrar").click());
  };

  // Client format check refuses a 5-digit typo immediately without calling the server.
  await enter("12345");
  assert.equal(actions.verifySignInCode.mock.calls.length, 0);
  const codeInput = container.querySelector("#sky-cloud-code") as HTMLInputElement;
  assert.equal(codeInput.getAttribute("aria-invalid"), "true");
  assert.equal(codeInput.getAttribute("aria-describedby"), "sky-cloud-code-error");
  assert.ok(container.querySelector('[role="alert"]')?.textContent?.includes("não é válido"));

  actions.verifySignInCode.mockResolvedValueOnce({ ok: false, error: "invalid-code" });
  await enter("000000");
  assert.equal(actions.verifySignInCode.mock.calls.length, 1);
  assert.equal(refreshCalls, 0);
  assert.ok(container.querySelector('[role="alert"]')?.textContent?.includes("não é válido"));

  // Even when the stand-down /api/session probe fails offline, the invalid-code alert still shows
  // and refresh() is not called (so the form is not replaced with "Sem ligação").
  actions.verifySignInCode.mockResolvedValueOnce({ ok: false, error: "invalid-code" });
  client.fetchSession.mockResolvedValueOnce(null);
  await enter("000000");
  assert.equal(refreshCalls, 0);
  assert.ok(container.querySelector('[role="alert"]')?.textContent?.includes("não é válido"));

  actions.verifySignInCode.mockResolvedValueOnce({ ok: false, error: "locked" });
  await enter("000000");
  assert.ok(container.querySelector('[role="alert"]')?.textContent?.includes("5 minutos"));

  actions.verifySignInCode.mockRejectedValueOnce(new Error("offline"));
  await enter("000000");
  assert.ok(container.querySelector('[role="alert"]')?.textContent?.includes("Não foi possível entrar agora"));
  assert.equal(button("Entrar").disabled, false);

  // code-spent returns to the email step with an ask-for-a-new-code message.
  actions.verifySignInCode.mockResolvedValueOnce({ ok: false, error: "code-spent" });
  await enter("482910");
  assert.equal((container.querySelector("#sky-cloud-email") as HTMLInputElement).value, "mae@b.co");
  assert.ok(container.querySelector('[role="alert"]')?.textContent?.includes("Peça um novo código"));

  // Submitting with an empty email still clears the previous attempt's notice before returning.
  const emailInput = container.querySelector("#sky-cloud-email") as HTMLInputElement;
  await act(async () => setInput(emailInput, "   "));
  await act(async () => button("Entrar").click());
  assert.ok(container.querySelector('[role="alert"]') === null);
});

test("requesting a code while locked shows the lockout notice on the email step", async () => {
  actions.requestSignInCode.mockResolvedValueOnce({ ok: false, error: "locked" });
  await renderHost();
  await submitEmail("mae@b.co");
  assert.ok(container.querySelector("#sky-cloud-email") !== null);
  assert.ok(container.querySelector("#sky-cloud-code") === null);
  assert.ok(container.querySelector('[role="alert"]')?.textContent?.includes("5 minutos"));
});

test("leaving Conta mid-verify keeps busy disabled on return and delivers only one call", async () => {
  await renderHost();
  await submitEmail("mae@b.co");

  let finish: (result: VerifySignInCodeResult) => void = () => undefined;
  actions.verifySignInCode.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));

  const input = container.querySelector("#sky-cloud-code") as HTMLInputElement;
  await act(async () => setInput(input, "482910"));
  await act(async () => button("Entrar").click());
  assert.equal(button("Entrar").disabled, true);
  assert.equal(button("Voltar").disabled, true);

  // Leave Conta while verify is still in flight, then come back.
  await renderHost({ visible: false });
  await renderHost({ visible: true });
  assert.equal(button("Entrar").disabled, true);
  assert.equal(button("Voltar").disabled, true);

  // A second tap while in flight sends nothing.
  await act(async () => button("Entrar").click());
  assert.equal(actions.verifySignInCode.mock.calls.length, 1);

  await act(async () => finish({ ok: true }));
  assert.equal(refreshCalls, 1);
});

test("a second tab that already signed in stands down instead of showing a false invalid-code alert", async () => {
  await renderHost();
  await submitEmail("mae@b.co");

  // Simulate Tab A spending the code right before Tab B submits it: verify returns invalid-code,
  // and probing /api/session reveals this browser is now signed in.
  actions.verifySignInCode.mockResolvedValueOnce({ ok: false, error: "invalid-code" });
  const signedInSession: Session = { signedIn: true, accountId: "a1", email: "mae@b.co", assistantKey: null };
  client.fetchSession.mockResolvedValueOnce(signedInSession);
  refreshImpl = async () => signedInSession;

  const input = container.querySelector("#sky-cloud-code") as HTMLInputElement;
  await act(async () => setInput(input, "482910"));
  await act(async () => button("Entrar").click());

  assert.equal(refreshCalls, 1);
  assert.ok(container.querySelector('[role="alert"]') === null);
});

test("clearing PENDING_SIGN_IN_KEY from another tab drops the code step and refreshes the session", async () => {
  await renderHost();
  await submitEmail("mae@b.co");
  assert.ok(container.querySelector("#sky-cloud-code") !== null);

  await act(async () => {
    window.dispatchEvent(new StorageEvent("storage", { key: PENDING_SIGN_IN_KEY, newValue: null }));
  });
  assert.ok(container.querySelector("#sky-cloud-email") !== null);
  assert.equal(refreshCalls, 1);
});

test("an in-flight email request that finishes after signing in elsewhere leaves no stale pending code", async () => {
  let finishRequest: (result: SignInCodeResult) => void = () => undefined;
  actions.requestSignInCode.mockImplementationOnce(() => new Promise((resolve) => (finishRequest = resolve)));

  await renderHost({ signedIn: false });
  const input = container.querySelector("#sky-cloud-email") as HTMLInputElement;
  const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
  await act(async () => {
    setInput(input, "mae@b.co");
    checkbox.click();
  });
  await act(async () => button("Entrar").click());

  // Another tab signs in before requestSignInCode resolves.
  await renderHost({ signedIn: true });
  await act(async () => finishRequest({ ok: true }));
  assert.ok(localStorage.getItem(PENDING_SIGN_IN_KEY) === null);
});

test("if verify succeeds but the browser drops the session cookie, the form settles with code-spent", async () => {
  await renderHost();
  await submitEmail("mae@b.co");
  refreshImpl = async () => ({ signedIn: false });

  const input = container.querySelector("#sky-cloud-code") as HTMLInputElement;
  await act(async () => setInput(input, "482910"));
  await act(async () => button("Entrar").click());

  assert.ok(container.querySelector("#sky-cloud-email") !== null);
  assert.ok(container.querySelector('[role="alert"]')?.textContent?.includes("Peça um novo código"));
});

// Only Date is faked: Entrar and Voltar take each other's place, so the other tap inside a short
// window is the bounce of a double tap. A test moves the clock past it, or stays inside it.
function fakeClock(): (ms: number) => void {
  vi.useFakeTimers({ toFake: ["Date"] });
  return (ms) => vi.setSystemTime(Date.now() + ms);
}

test("Voltar never becomes the email step's Entrar, and hands its focus to it", async () => {
  const wait = fakeClock();
  await renderHost();
  await submitEmail("mae@b.co");
  wait(1000);

  const back = button("Voltar");
  back.focus();
  await act(async () => back.click());

  // A browser submits the form of the button that was tapped as that button is after the tap was
  // handled: were it reused, it would now be a submit button and send the email form.
  assert.equal(back.isConnected, false);
  assert.equal(back.type, "button");
  assert.equal((container.querySelector("#sky-cloud-email") as HTMLInputElement).value, "mae@b.co");
  assert.equal(document.activeElement === button("Entrar"), true);
  assert.ok(localStorage.getItem(PENDING_SIGN_IN_KEY) === null);
  assert.equal(actions.requestSignInCode.mock.calls.length, 1);
});

test("Enter held down on Voltar does not go on to press Entrar; a new press does", async () => {
  const wait = fakeClock();
  await renderHost();
  await submitEmail("mae@b.co");
  wait(1000);
  await act(async () => button("Voltar").click());

  // A browser presses the focused button for each keydown nobody cancelled.
  const press = (key: string, repeat: boolean) =>
    button("Entrar").dispatchEvent(new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true }));
  assert.equal(press("Enter", true), false);
  assert.equal(press("Enter", false), true);
  // Tab held down still moves on through the page.
  assert.equal(press("Tab", true), true);
});

test("a code step another tab closes moves no focus, even after an earlier Voltar", async () => {
  const wait = fakeClock();
  await renderHost();
  await submitEmail("mae@b.co");
  wait(1000);
  await act(async () => button("Voltar").click());
  wait(1000);
  await act(async () => button("Entrar").click());
  assert.ok(container.querySelector("#sky-cloud-code") !== null);

  const elsewhere = document.createElement("button");
  document.body.appendChild(elsewhere);
  elsewhere.focus();
  await act(async () => {
    window.dispatchEvent(new StorageEvent("storage", { key: PENDING_SIGN_IN_KEY, newValue: null }));
  });
  assert.ok(container.querySelector("#sky-cloud-email") !== null);
  assert.equal(document.activeElement === elsewhere, true);
  elsewhere.remove();
});

test("a double tap on Voltar goes back once and asks for no new code; a later Entrar does", async () => {
  const wait = fakeClock();
  await renderHost();
  await submitEmail("mae@b.co");
  wait(1000);

  await act(async () => button("Voltar").click());
  wait(150);
  await act(async () => button("Entrar").click());
  assert.ok(container.querySelector("#sky-cloud-email") !== null);
  assert.equal(actions.requestSignInCode.mock.calls.length, 1);

  wait(1000);
  await act(async () => button("Entrar").click());
  assert.ok(container.querySelector("#sky-cloud-code") !== null);
  assert.equal(actions.requestSignInCode.mock.calls.length, 2);
});

test("a double tap on Entrar stays on the code step when the answer comes between the taps", async () => {
  const wait = fakeClock();
  await renderHost();
  await submitEmail("mae@b.co");
  wait(150);
  await act(async () => button("Voltar").click());
  assert.ok(container.querySelector("#sky-cloud-code") !== null);

  wait(1000);
  await act(async () => button("Voltar").click());
  assert.ok(container.querySelector("#sky-cloud-email") !== null);
});
