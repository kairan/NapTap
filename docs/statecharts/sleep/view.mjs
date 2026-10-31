// Words the parent sees on NapTap (pt-PT). One label per situation that matters.

function sleepsOf(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  // A TLA+ sequence can also arrive as an object keyed from "1".
  return Object.keys(raw)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1)
    .sort((a, b) => a - b)
    .map((key) => raw[key]);
}

function effEnd(sleep, hour) {
  return sleep.end === -1 ? hour : sleep.end;
}

function overlaps(v) {
  const sleeps = sleepsOf(v.sleeps);
  for (let i = 0; i < sleeps.length; i++) {
    for (let j = i + 1; j < sleeps.length; j++) {
      const a = sleeps[i];
      const b = sleeps[j];
      if (a.start < effEnd(b, v.hour) && b.start < effEnd(a, v.hour)) return true;
    }
  }
  return false;
}

function openSleep(v) {
  return sleepsOf(v.sleeps).find((sleep) => sleep.end === -1) ?? null;
}

export const title = "Sono no NapTap";

export const colors = {
  Acordado: "yellow",
  "A dormir": "purple",
  Pausa: "teal",
  Mama: "pink",
  Ficha: "tan",
  Partido: "orange",
};

export function group(v) {
  if (overlaps(v)) return "Partido";
  // The remove confirm keeps the colour of the screen under it.
  if (v.place === "discard" || v.dirty !== "no") return "Ficha";
  const open = openSleep(v);
  if (v.feed) return "Mama";
  if (open?.pause > 0) return "Pausa";
  if (open) return "A dormir";
  return "Acordado";
}

// Nap and night share a label: the clock, not a different screen, decides which.
// The running form, the home row and the panel share a label too. The delete
// confirm sits on top of that screen, so it does not get a box of its own.
export function state(v) {
  if (overlaps(v)) return "Sonos sobrepostos";
  if (v.place === "discard") return "Alterações por guardar";
  if (v.dirty !== "no") return "Horário por guardar";
  const open = openSleep(v);
  if (open && v.feed) return "A mamar enquanto dorme";
  if (open && open.pause > 0) return "Sono com pausa";
  if (open) return "A dormir";
  if (v.feed) return "A mamar";
  if (v.place === "fresh" || v.place === "panel") return "Painel do sono";
  if (sleepsOf(v.sleeps).some((sleep) => sleep.end !== -1)) return "Sono guardado";
  return "Acordado";
}

const LABELS = {
  AbrePainel: "abres o sono",
  FechaPainel: "fechas",
  AbreNovo: "abres o sono",
  Iniciar: "tocas em Dormir agora",
  Acordou: "tocas em Acordou",
  Retomar: "tocas em Retomar",
  MudaInicio: "adiantas o início",
  Guardar: "tocas em Guardar",
  Descartar: "tocas em Descartar",
  ComecaAMamar: "começas a mamar",
  TerminaAMamar: "terminas a mama",
  PassaOTempo: "passa o tempo",
};

const QUIET = new Set(["PedirApagar", "Manter", "Remover", "MudaFim", "AbreFicha"]);

export function step(action, from, to) {
  // Mais detalhes is on the shortest bug path, so it keeps a label even as a loop.
  if (action === "MaisDetalhes") return "tocas em Mais detalhes";
  if (QUIET.has(action)) return null;
  const here = state(from);
  // A feed from a saved sleep repeats the arrow from Acordado and from A dormir.
  if (action === "ComecaAMamar" && here !== "Acordado" && here !== "A dormir" && here !== "Sono com pausa") {
    return null;
  }
  if ((action === "Voltar" || action === "FechaPainel") && here === state(to)) return null;
  if (action === "Voltar") {
    // Closing the remove confirm keeps the same box, so it is dropped above and never gets here.
    if (from.place === "discard") return "fechas a pergunta";
    if (from.dirty !== "no") return "tocas em Voltar";
    return "fechas";
  }
  return LABELS[action] ?? action;
}
