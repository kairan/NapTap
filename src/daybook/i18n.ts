import type { Locale, Side } from "./types.ts";

export type MessageKey =
  | "nav.home"
  | "nav.summary"
  | "nav.timeline"
  | "nav.history"
  | "nav.development"
  | "nav.account"
  | "account.language"
  | "nav.today"
  | "nav.label"
  | "timer.start"
  | "timer.stop"
  | "timer.resume"
  | "timer.save"
  | "timer.inProgress"
  | "timer.inProgressEllipsis"
  | "prediction.title"
  | "prediction.body"
  | "diaper.wet"
  | "diaper.dirty"
  | "diaper.both"
  | "notice.recovered"
  | "notice.saveFailed"
  | "notice.saveFailedRetry"
  | "notice.legacyHint"
  | "notice.legacyOpen"
  | "notice.legacyDismiss"
  | "action.fullForm"
  | "action.medicineOtherDose"
  | "action.medicineAgain"
  | "action.repeatNamed"
  | "action.otherEvent"
  | "panel.lastSleep"
  | "panel.lastFeed"
  | "age.label"
  | "age.weekAbbrev"
  | "age.setBirthDate"
  | "baby.name"
  | "baby.birthDate"
  | "baby.close"
  | "baby.futureDate"
  | "sleep.title"
  | "sleep.start"
  | "sleep.end"
  | "sleep.pastInvalid"
  | "breast.title"
  | "breast.idleLeft"
  | "breast.idleRight"
  | "breast.sideLeft"
  | "breast.sideRight"
  | "timeline.title"
  | "timeline.filterClear"
  | "locale.portuguese"
  | "locale.english"
  | "sky.theme"
  | "sky.theme.auto"
  | "sky.theme.autoHint"
  | "sky.theme.pinnedHint"
  | "cloud.title"
  | "cloud.hint"
  | "cloud.email"
  | "cloud.signIn"
  | "cloud.linkSent"
  | "cloud.signInFailed"
  | "cloud.invalidEmail"
  | "cloud.sendFailed"
  | "cloud.unreachable"
  | "cloud.signedInAs"
  | "cloud.copiedAt"
  | "cloud.waiting"
  | "cloud.nothingYet"
  | "cloud.failed"
  | "cloud.askCopy"
  | "cloud.copy"
  | "cloud.startEmpty"
  | "cloud.startEmptyConfirm"
  | "cloud.signOut"
  | "cloud.signOutWaiting"
  | "cloud.offerRestore"
  | "cloud.restore"
  | "cloud.choose"
  | "cloud.thisPhone"
  | "cloud.theCopy"
  | "cloud.sideSummary"
  | "cloud.noEntries"
  | "cloud.entries.one"
  | "cloud.entries.other"
  | "cloud.keepPhone"
  | "cloud.restoreCopy"
  | "cloud.keepPhoneConfirm"
  | "cloud.restoreConfirm"
  | "cloud.restoreFailed"
  | "cloud.deleteAccount"
  | "cloud.deleteConfirm"
  | "cloud.deleteFailed"
  | "assistant.title"
  | "assistant.hint"
  | "assistant.create"
  | "assistant.replace"
  | "assistant.replaceConfirm"
  | "assistant.keyShown"
  | "assistant.keyLabel"
  | "assistant.copyKey"
  | "assistant.keyCopied"
  | "assistant.keySaved"
  | "assistant.hasKey"
  | "assistant.revoke"
  | "assistant.revokeConfirm"
  | "assistant.failed"
  | "assistant.waiting.one"
  | "assistant.waiting.other"
  | "assistant.batch"
  | "assistant.batchAdd"
  | "assistant.batchDiscard"
  | "assistant.recent"
  | "assistant.outcome.applied"
  | "assistant.outcome.skipped"
  | "assistant.outcome.discarded"
  | "assistant.outcome.expired"
  | "assistant.reason.in-log"
  | "assistant.reason.overlap"
  | "assistant.reason.open-sleep"
  | "assistant.reason.open-breast"
  | "assistant.reason.open-timer"
  | "assistant.reason.unknown-type"
  | "assistant.reason.invalid"
  | "assistant.toast.many"
  | "assistant.toast.notAdded.one"
  | "assistant.toast.notAdded.other"
  | "assistant.toast.none"
  | "assistant.toast.noneMore"
  | "assistant.undo"
  | "sky.theme.dawn"
  | "sky.theme.day"
  | "sky.theme.dusk"
  | "sky.theme.night"
  | "sky.medicine.amount"
  | "account.devSample"
  | "account.devSampleConfirm"
  | "account.baby"
  | "unit.drops"
  | "unit.ml"
  | "card.duration"
  | "card.pause"
  | "pick.date"
  | "pick.time"
  | "pick.hour"
  | "pick.minute"
  | "pick.second"
  | "card.started"
  | "card.ended"
  | "card.group"
  | "card.groupPick"
  | "card.entryTitle"
  | "card.notes"
  | "card.attachments"
  | "card.time"
  | "card.amount"
  | "medicine.title"
  | "medicine.name"
  | "delete.title"
  | "delete.named"
  | "delete.what.feed"
  | "delete.what.sleep"
  | "delete.what.diaper"
  | "delete.what.medicine"
  | "delete.what.medicineNamed"
  | "delete.what.health"
  | "delete.what.healthNamed"
  | "delete.what.custom"
  | "delete.keep"
  | "delete.remove"
  | "diaper.title"
  | "health.title"
  | "form.nameHint"
  | "form.titleHint"
  | "form.medicineName"
  | "form.medicineAmount"
  | "form.healthTitle"
  | "form.diaper"
  | "discard.title"
  | "discard.discard"
  | "discard.save"
  | "date.today"
  | "date.yesterday"
  | "day.previous"
  | "day.next"
  | "day.goToday"
  | "day.strip"
  | "dia.view.day"
  | "dia.view.week"
  | "sky.newType"
  | "eventType.add"
  | "eventType.title"
  | "eventType.name"
  | "eventType.duplicate"
  | "eventType.limit"
  | "eventType.remove"
  | "eventType.removeConfirm"
  | "eventType.timer"
  | "eventType.iconLabel"
  | "eventType.existing"
  | "eventType.icon.bottle"
  | "eventType.icon.bath"
  | "eventType.icon.baby"
  | "eventType.icon.solids"
  | "eventType.icon.star"
  | "eventType.icon.spark"
  | "journal.nap"
  | "journal.night"
  | "summary.diapers"
  | "journal.awakeFor"
  | "journal.add"
  | "journal.sleepOne"
  | "journal.sleepMany"
  | "journal.feedOne"
  | "journal.feedMany"
  | "journal.feedNoun"
  | "journal.feedsNoun"
  | "hint.typical"
  | "hint.gaugeBefore"
  | "hint.gaugeInside"
  | "hint.gaugeAfter"
  | "orb.sleep"
  | "orb.breast"
  | "orb.diaper"
  | "orb.medicine"
  | "orb.health"
  | "day.seeAll"
  | "breast.next"
  | "state.awake"
  | "state.sleeping"
  | "state.feeding"
  | "state.since"
  | "state.neutral"
  | "state.lastFeed"
  | "action.sleep"
  | "action.woke"
  | "action.end"
  | "edit.back"
  | "edit.trash";

const PT: Record<MessageKey, string> = {
  "nav.home": "Início",
  "nav.summary": "Resumo",
  "nav.timeline": "Linha de tempo",
  "nav.history": "Histórico",
  "nav.development": "Desenvolvimento",
  "nav.account": "Conta",
  "account.language": "Idioma",
  "nav.today": "Hoje",
  "nav.label": "Navegação principal",
  "timer.start": "Iniciar",
  "timer.stop": "Parar",
  "timer.resume": "Retomar",
  "timer.save": "Guardar",
  "timer.inProgress": "Em curso",
  "timer.inProgressEllipsis": "Em curso...",
  "prediction.title": "Previsões de sono",
  "prediction.body": "A hora da soneca segue a idade do bebé.",
  "diaper.wet": "Molhada",
  "diaper.dirty": "Suja",
  "diaper.both": "Ambas",
  "notice.recovered":
    "O registo guardado não pôde ser lido e foi limpo neste telemóvel.",
  "notice.saveFailed": "Não foi possível guardar neste telemóvel.",
  "notice.saveFailedRetry":
    "Não foi possível guardar neste telemóvel. Tenta outra vez.",
  "notice.legacyHint":
    "Este telemóvel ainda tem o registo NapTap antigo. O Daybook guarda um registo separado.",
  "notice.legacyOpen": "Abrir NapTap antigo",
  "notice.legacyDismiss": "Fechar",
  "action.fullForm": "Mais detalhes",
  "action.medicineOtherDose": "Outra dose",
  "action.medicineAgain": "Registar de novo · {name}, {dose}",
  "action.repeatNamed": "Registar de novo · {name}",
  "action.otherEvent": "Outro evento",
  "panel.lastSleep": "Último sono",
  "panel.lastFeed": "Última amamentação",
  "age.label": "Idade",
  "age.weekAbbrev": "Sem.",
  "age.setBirthDate": "Definir nascimento",
  "baby.name": "Nome",
  "baby.birthDate": "Data de nascimento",
  "baby.close": "Fechar",
  "baby.futureDate": "A data não pode ser no futuro, por isso não foi alterada.",
  "sleep.title": "A dormir",
  "sleep.start": "Início",
  "sleep.end": "Fim",
  "sleep.pastInvalid":
    "Indica um início e um fim no passado. O fim não pode ser antes do início.",
  "breast.title": "Amamentação",
  "breast.idleLeft": "(E) Iniciar",
  "breast.idleRight": "(D) Iniciar",
  "breast.sideLeft": "Esquerdo",
  "breast.sideRight": "Direito",
  "timeline.title": "Linha de tempo",
  "timeline.filterClear": "Limpar filtro",
  "locale.portuguese": "Português",
  "locale.english": "English",
  "sky.theme": "Céu",
  "sky.theme.auto": "Pela hora do dia",
  "sky.theme.autoHint": "Muda com a hora do dia.",
  "sky.theme.pinnedHint": "O céu fica assim, a qualquer hora.",
  "cloud.title": "Cópia na nuvem",
  "cloud.hint": "O diário continua a viver neste telemóvel. A cópia só serve para o recuperar.",
  "cloud.email": "Email",
  "cloud.signIn": "Entrar",
  "cloud.linkSent": "Enviámos uma ligação para {email}. Abra-a neste telemóvel.",
  "cloud.signInFailed": "A ligação já não é válida. Peça outra.",
  "cloud.invalidEmail": "Escreva um email válido.",
  "cloud.sendFailed": "Não foi possível enviar a ligação. Tente outra vez.",
  "cloud.unreachable": "Sem ligação à cópia na nuvem. Tente mais tarde.",
  "cloud.signedInAs": "Sessão iniciada como {email}",
  "cloud.copiedAt": "Copiado às {time}",
  "cloud.waiting": "Alterações por copiar",
  "cloud.nothingYet": "Ainda sem nada para copiar",
  "cloud.failed": "Não foi possível copiar. Vamos tentar outra vez.",
  "cloud.askCopy": "Copiar o diário deste telemóvel para {email}?",
  "cloud.copy": "Copiar",
  "cloud.startEmpty": "Começar vazio",
  "cloud.startEmptyConfirm": "Isto remove o diário deste telemóvel. Continuar?",
  "cloud.signOut": "Sair",
  "cloud.signOutWaiting": "Há alterações que ainda não foram copiadas. Sair mesmo assim?",
  "cloud.offerRestore": "Esta conta já tem uma cópia: {summary}. Restaurar neste telemóvel?",
  "cloud.restore": "Restaurar",
  "cloud.choose": "Este telemóvel e a cópia na nuvem têm diários diferentes. Qual quer manter?",
  "cloud.thisPhone": "Neste telemóvel",
  "cloud.theCopy": "Na cópia na nuvem",
  "cloud.sideSummary": "{count} · o último a {when}",
  "cloud.noEntries": "Sem registos",
  "cloud.entries.one": "{n} registo",
  "cloud.entries.other": "{n} registos",
  "cloud.keepPhone": "Manter o diário deste telemóvel",
  "cloud.restoreCopy": "Restaurar a cópia",
  "cloud.keepPhoneConfirm": "A cópia na nuvem vai ser substituída pelo diário deste telemóvel. Continuar?",
  "cloud.restoreConfirm": "O diário deste telemóvel vai ser substituído pela cópia. Continuar?",
  "cloud.restoreFailed": "Não foi possível. Nada mudou.",
  "cloud.deleteAccount": "Apagar a conta",
  "cloud.deleteConfirm": "Isto apaga a conta e a cópia na nuvem. O diário deste telemóvel fica. Continuar?",
  "cloud.deleteFailed": "Não foi possível apagar a conta. Tente outra vez.",
  "assistant.title": "Assistente",
  "assistant.hint": "Um assistente pode propor entradas por si. Entram no diário quando este telemóvel abre.",
  "assistant.create": "Criar chave do assistente",
  "assistant.replace": "Criar nova chave",
  "assistant.replaceConfirm": "A chave atual deixa de funcionar. Criar uma nova?",
  "assistant.keyShown": "Dê esta chave ao seu assistente. Copie-a agora: não volta a aparecer.",
  "assistant.keyLabel": "Chave do assistente",
  "assistant.copyKey": "Copiar chave",
  "assistant.keyCopied": "Copiada",
  "assistant.keySaved": "Já guardei a chave",
  "assistant.hasKey": "O assistente tem uma chave, criada a {when}.",
  "assistant.revoke": "Revogar",
  "assistant.revokeConfirm": "O assistente deixa de poder enviar entradas. As que já estão à espera ficam. Revogar?",
  "assistant.failed": "Não foi possível. Tente outra vez.",
  "assistant.waiting.one": "{n} entrada do assistente à espera. Entra quando este telemóvel estiver ligado à cópia.",
  "assistant.waiting.other": "{n} entradas do assistente à espera. Entram quando este telemóvel estiver ligado à cópia.",
  "assistant.batch": "Adicionar {n} entradas do assistente?",
  "assistant.batchAdd": "Adicionar",
  "assistant.batchDiscard": "Descartar",
  "assistant.recent": "Entradas do assistente",
  "assistant.outcome.applied": "Adicionada",
  "assistant.outcome.skipped": "Não adicionada",
  "assistant.outcome.discarded": "Desfeita",
  "assistant.outcome.expired": "Expirou",
  "assistant.reason.in-log": "já estava no diário",
  "assistant.reason.overlap": "sobrepõe-se a outra entrada",
  "assistant.reason.open-sleep": "já há um sono a decorrer",
  "assistant.reason.open-breast": "já há uma amamentação a decorrer",
  "assistant.reason.open-timer": "já há um temporizador a decorrer",
  "assistant.reason.unknown-type": "o tipo de evento não existe neste telemóvel",
  "assistant.reason.invalid": "entrada inválida",
  "assistant.toast.many": "{n} entradas do assistente adicionadas",
  "assistant.toast.notAdded.one": "{n} não adicionada",
  "assistant.toast.notAdded.other": "{n} não adicionadas",
  "assistant.toast.none": "Nada foi adicionado: {reason}",
  "assistant.toast.noneMore": "Nada foi adicionado: {reason} (e mais {n})",
  "assistant.undo": "Desfazer",
  "sky.theme.dawn": "Amanhecer",
  "sky.theme.day": "Pleno dia",
  "sky.theme.dusk": "Entardecer",
  "sky.theme.night": "Noite",
  "sky.medicine.amount": "Dose",
  "account.devSample": "Carregar dia de exemplo (hoje e ontem)",
  "account.devSampleConfirm": "Isto substitui todos os dados locais do diário. Continuar?",
  "account.baby": "Bebé",
  "unit.drops": "gotas",
  "unit.ml": "ml",
  "card.duration": "Duração",
  "card.pause": "Pausa",
  "pick.date": "Data",
  "pick.time": "Hora",
  "pick.hour": "Hora",
  "pick.minute": "Minutos",
  "pick.second": "Segundos",
  "card.started": "Começou",
  "card.ended": "Terminou",
  "card.group": "Grupo",
  "card.groupPick": "Seleccionar grupo",
  "card.entryTitle": "Título",
  "card.notes": "Notas",
  "card.attachments": "Anexos",
  "card.time": "Hora",
  "card.amount": "Montante",
  "medicine.title": "Remédio",
  "medicine.name": "Nome",
  "delete.title": "Remover este registo?",
  "delete.named": "Remover {what} das {time}?",
  "delete.what.feed": "a amamentação",
  "delete.what.sleep": "o sono",
  "delete.what.diaper": "a fralda",
  "delete.what.medicine": "o remédio",
  "delete.what.medicineNamed": "a dose de {name}",
  "delete.what.health": "a nota de saúde",
  "delete.what.healthNamed": "{name}",
  "delete.what.custom": "{name}",
  "delete.keep": "Manter",
  "delete.remove": "Remover",
  "diaper.title": "Fralda",
  "health.title": "Saúde",
  "form.nameHint": "Vitamina D",
  "form.titleHint": "Febre",
  "form.medicineName": "Indica o nome.",
  "form.medicineAmount": "Indica a dose.",
  "form.healthTitle": "Indica um título.",
  "form.diaper": "Escolhe Molhada, Suja ou Ambas.",
  "discard.title": "Alterações por guardar",
  "discard.discard": "Descartar",
  "discard.save": "Guardar",
  "date.today": "Hoje",
  "date.yesterday": "Ontem",
  "day.previous": "Dia anterior",
  "day.next": "Dia seguinte",
  "day.goToday": "Ir para hoje",
  "day.strip": "Dia",
  "dia.view.day": "Diário",
  "dia.view.week": "Semana",
  "sky.newType": "Novo tipo",
  "eventType.add": "Novo",
  "eventType.title": "Novo tipo de evento",
  "eventType.name": "Nome",
  "eventType.duplicate": "Já existe um tipo com este nome.",
  "eventType.limit": "Já tem 12 tipos de evento.",
  "eventType.remove": "Remover",
  "eventType.removeConfirm": "Remover este tipo e os seus registos?",
  "eventType.timer": "Precisa de temporizador",
  "eventType.iconLabel": "Ícone",
  "eventType.existing": "Os seus tipos",
  "eventType.icon.bottle": "Biberão",
  "eventType.icon.bath": "Banho",
  "eventType.icon.baby": "Bebé",
  "eventType.icon.solids": "Sólidos",
  "eventType.icon.star": "Estrela",
  "eventType.icon.spark": "Brilho",
  "journal.nap": "Soneca",
  "journal.night": "Noite",
  "summary.diapers": "fraldas",
  "journal.awakeFor": "acordado há",
  "journal.add": "Registar",
  "journal.sleepOne": "1 sono",
  "journal.sleepMany": "{n} sonos",
  "journal.feedOne": "1 amamentação",
  "journal.feedMany": "{n} amamentações",
  "journal.feedNoun": "amamentação",
  "journal.feedsNoun": "amamentações",
  "hint.typical": "típico",
  "hint.gaugeBefore": "Acordado há {elapsed}, antes do típico ({min} – {max}).",
  "hint.gaugeInside": "Acordado há {elapsed}, dentro do típico ({min} – {max}).",
  "hint.gaugeAfter": "Acordado há {elapsed}, depois do típico ({min} – {max}).",
  "orb.sleep": "Sono",
  "orb.breast": "Amamentação",
  "orb.diaper": "Fralda",
  "orb.medicine": "Remédio",
  "orb.health": "Saúde",
  "day.seeAll": "Ver o dia todo",
  "breast.next": "próximo lado",
  "state.awake": "Acordado",
  "state.sleeping": "A dormir",
  "state.feeding": "A amamentar",
  "state.since": "desde as",
  "state.neutral": "Sem sono registado",
  "state.lastFeed": "última amamentação há {time}",
  "action.sleep": "Dormir agora",
  "action.woke": "Acordou",
  "action.end": "Terminar",
  "edit.back": "Voltar",
  "edit.trash": "Remover registo",
};

const EN: Record<MessageKey, string> = {
  "nav.home": "Home",
  "nav.summary": "Summary",
  "nav.timeline": "Timeline",
  "nav.history": "History",
  "nav.development": "Development",
  "nav.account": "Account",
  "account.language": "Language",
  "nav.today": "Today",
  "nav.label": "Main navigation",
  "timer.start": "Start",
  "timer.stop": "Stop",
  "timer.resume": "Resume",
  "timer.save": "Save",
  "timer.inProgress": "In progress",
  "timer.inProgressEllipsis": "In progress...",
  "prediction.title": "Sleep predictions",
  "prediction.body": "Nap time follows the baby's age.",
  "diaper.wet": "Wet",
  "diaper.dirty": "Dirty",
  "diaper.both": "Both",
  "notice.recovered":
    "The saved log could not be read, so it was cleared on this phone.",
  "notice.saveFailed": "Could not save on this phone.",
  "notice.saveFailedRetry": "Couldn't save on this phone. Try again.",
  "notice.legacyHint":
    "This phone still has your previous NapTap log. Daybook keeps a separate log.",
  "notice.legacyOpen": "Open legacy NapTap",
  "notice.legacyDismiss": "Dismiss",
  "action.fullForm": "More details",
  "action.medicineOtherDose": "Different dose",
  "action.medicineAgain": "Log again · {name}, {dose}",
  "action.repeatNamed": "Log again · {name}",
  "action.otherEvent": "Different event",
  "panel.lastSleep": "Last sleep",
  "panel.lastFeed": "Last feed",
  "age.label": "Age",
  "age.weekAbbrev": "Wk.",
  "age.setBirthDate": "Set birth date",
  "baby.name": "Name",
  "baby.birthDate": "Birth date",
  "baby.close": "Close",
  "baby.futureDate": "The date can't be in the future, so it wasn't changed.",
  "sleep.title": "Sleep",
  "sleep.start": "Start",
  "sleep.end": "End",
  "sleep.pastInvalid":
    "Enter a start and an end in the past. The end cannot be before the start.",
  "breast.title": "Breastfeeding",
  "breast.idleLeft": "(L) Start",
  "breast.idleRight": "(R) Start",
  "breast.sideLeft": "Left",
  "breast.sideRight": "Right",
  "timeline.title": "Timeline",
  "timeline.filterClear": "Clear filter",
  "locale.portuguese": "Português",
  "locale.english": "English",
  "sky.theme": "Sky",
  "sky.theme.auto": "By time of day",
  "sky.theme.autoHint": "Changes with the hour of the day.",
  "sky.theme.pinnedHint": "The sky stays like this at any hour.",
  "cloud.title": "Cloud copy",
  "cloud.hint": "The log stays on this phone. The copy is only there to bring it back.",
  "cloud.email": "Email",
  "cloud.signIn": "Sign in",
  "cloud.linkSent": "We sent a link to {email}. Open it on this phone.",
  "cloud.signInFailed": "That link is no longer valid. Ask for a new one.",
  "cloud.invalidEmail": "Enter a valid email.",
  "cloud.sendFailed": "Couldn't send the link. Try again.",
  "cloud.unreachable": "Can't reach the cloud copy. Try again later.",
  "cloud.signedInAs": "Signed in as {email}",
  "cloud.copiedAt": "Copied at {time}",
  "cloud.waiting": "Changes waiting",
  "cloud.nothingYet": "Nothing to copy yet",
  "cloud.failed": "Couldn't copy. We'll try again.",
  "cloud.askCopy": "Copy this phone's log to {email}?",
  "cloud.copy": "Copy",
  "cloud.startEmpty": "Start empty",
  "cloud.startEmptyConfirm": "This removes the log from this phone. Continue?",
  "cloud.signOut": "Sign out",
  "cloud.signOutWaiting": "Some changes aren't copied yet. Sign out anyway?",
  "cloud.offerRestore": "This account already has a copy: {summary}. Restore it on this phone?",
  "cloud.restore": "Restore",
  "cloud.choose": "This phone and the cloud copy have different logs. Which do you want to keep?",
  "cloud.thisPhone": "On this phone",
  "cloud.theCopy": "In the cloud copy",
  "cloud.sideSummary": "{count} · newest {when}",
  "cloud.noEntries": "No entries",
  "cloud.entries.one": "{n} entry",
  "cloud.entries.other": "{n} entries",
  "cloud.keepPhone": "Keep this phone's log",
  "cloud.restoreCopy": "Restore the copy",
  "cloud.keepPhoneConfirm": "The cloud copy will be replaced by this phone's log. Continue?",
  "cloud.restoreConfirm": "This phone's log will be replaced by the copy. Continue?",
  "cloud.restoreFailed": "That didn't work. Nothing changed.",
  "cloud.deleteAccount": "Delete account",
  "cloud.deleteConfirm": "This deletes the account and the cloud copy. The log on this phone stays. Continue?",
  "cloud.deleteFailed": "Couldn't delete the account. Try again.",
  "assistant.title": "Assistant",
  "assistant.hint": "An assistant can propose entries for you. They go into the log when this phone opens.",
  "assistant.create": "Create assistant key",
  "assistant.replace": "Create a new key",
  "assistant.replaceConfirm": "The current key stops working. Create a new one?",
  "assistant.keyShown": "Give this key to your assistant. Copy it now: it won't be shown again.",
  "assistant.keyLabel": "Assistant key",
  "assistant.copyKey": "Copy key",
  "assistant.keyCopied": "Copied",
  "assistant.keySaved": "I've saved the key",
  "assistant.hasKey": "The assistant has a key, made {when}.",
  "assistant.revoke": "Revoke",
  "assistant.revokeConfirm": "The assistant can no longer send entries. Ones already waiting stay. Revoke?",
  "assistant.failed": "Couldn't do that. Try again.",
  "assistant.waiting.one": "{n} entry from the assistant is waiting. It goes in once this phone is linked to the copy.",
  "assistant.waiting.other": "{n} entries from the assistant are waiting. They go in once this phone is linked to the copy.",
  "assistant.batch": "Add {n} entries from the assistant?",
  "assistant.batchAdd": "Add",
  "assistant.batchDiscard": "Discard",
  "assistant.recent": "Entries from the assistant",
  "assistant.outcome.applied": "Added",
  "assistant.outcome.skipped": "Not added",
  "assistant.outcome.discarded": "Undone",
  "assistant.outcome.expired": "Expired",
  "assistant.reason.in-log": "already in the log",
  "assistant.reason.overlap": "overlaps another entry",
  "assistant.reason.open-sleep": "a sleep is already running",
  "assistant.reason.open-breast": "a feed is already running",
  "assistant.reason.open-timer": "a timer is already running",
  "assistant.reason.unknown-type": "this phone doesn't have that event type",
  "assistant.reason.invalid": "not a valid entry",
  "assistant.toast.many": "{n} entries from the assistant added",
  "assistant.toast.notAdded.one": "{n} not added",
  "assistant.toast.notAdded.other": "{n} not added",
  "assistant.toast.none": "Nothing was added: {reason}",
  "assistant.toast.noneMore": "Nothing was added: {reason} (and {n} more)",
  "assistant.undo": "Undo",
  "sky.theme.dawn": "Dawn",
  "sky.theme.day": "Daytime",
  "sky.theme.dusk": "Dusk",
  "sky.theme.night": "Night",
  "sky.medicine.amount": "Dose",
  "account.devSample": "Load sample day (today and yesterday)",
  "account.devSampleConfirm": "This replaces all local daybook data. Continue?",
  "account.baby": "Baby",
  "unit.drops": "drops",
  "unit.ml": "ml",
  "card.duration": "Duration",
  "card.pause": "Pause",
  "pick.date": "Date",
  "pick.time": "Time",
  "pick.hour": "Hour",
  "pick.minute": "Minutes",
  "pick.second": "Seconds",
  "card.started": "Started",
  "card.ended": "Ended",
  "card.group": "Group",
  "card.groupPick": "Select group",
  "card.entryTitle": "Title",
  "card.notes": "Notes",
  "card.attachments": "Attachments",
  "card.time": "Time",
  "card.amount": "Amount",
  "medicine.title": "Medicine",
  "medicine.name": "Name",
  "delete.title": "Remove this from the log?",
  "delete.named": "Remove the {time} {what}?",
  "delete.what.feed": "feed",
  "delete.what.sleep": "sleep",
  "delete.what.diaper": "diaper",
  "delete.what.medicine": "medicine",
  "delete.what.medicineNamed": "{name} dose",
  "delete.what.health": "health note",
  "delete.what.healthNamed": "{name}",
  "delete.what.custom": "{name}",
  "delete.keep": "Keep",
  "delete.remove": "Remove",
  "diaper.title": "Diaper",
  "health.title": "Health",
  "form.nameHint": "Vitamin D",
  "form.titleHint": "Fever",
  "form.medicineName": "Enter a name.",
  "form.medicineAmount": "Enter a dose.",
  "form.healthTitle": "Enter a title.",
  "form.diaper": "Choose Wet, Dirty, or Both.",
  "discard.title": "Unsaved changes",
  "discard.discard": "Discard",
  "discard.save": "Save",
  "date.today": "Today",
  "date.yesterday": "Yesterday",
  "day.previous": "Previous day",
  "day.next": "Next day",
  "day.goToday": "Go to today",
  "day.strip": "Day",
  "dia.view.day": "Journal",
  "dia.view.week": "Week",
  "sky.newType": "New type",
  "eventType.add": "New",
  "eventType.title": "New event type",
  "eventType.name": "Name",
  "eventType.duplicate": "A type with this name already exists.",
  "eventType.limit": "You already have 12 event types.",
  "eventType.remove": "Remove",
  "eventType.removeConfirm": "Remove this type and its logged entries?",
  "eventType.timer": "Needs a timer",
  "eventType.iconLabel": "Icon",
  "eventType.existing": "Your types",
  "eventType.icon.bottle": "Bottle",
  "eventType.icon.bath": "Bath",
  "eventType.icon.baby": "Baby",
  "eventType.icon.solids": "Solids",
  "eventType.icon.star": "Star",
  "eventType.icon.spark": "Spark",
  "journal.nap": "Nap",
  "journal.night": "Night",
  "summary.diapers": "diapers",
  "journal.awakeFor": "awake for",
  "journal.add": "Log",
  "journal.sleepOne": "1 sleep",
  "journal.sleepMany": "{n} sleeps",
  "journal.feedOne": "1 feed",
  "journal.feedMany": "{n} feeds",
  "journal.feedNoun": "feed",
  "journal.feedsNoun": "feeds",
  "hint.typical": "typical",
  "hint.gaugeBefore": "Awake for {elapsed}, before the typical {min} – {max}.",
  "hint.gaugeInside": "Awake for {elapsed}, within the typical {min} – {max}.",
  "hint.gaugeAfter": "Awake for {elapsed}, past the typical {min} – {max}.",
  "orb.sleep": "Sleep",
  "orb.breast": "Feed",
  "orb.diaper": "Diaper",
  "orb.medicine": "Medicine",
  "orb.health": "Health",
  "day.seeAll": "See the whole day",
  "breast.next": "next side",
  "state.awake": "Awake",
  "state.sleeping": "Asleep",
  "state.feeding": "Feeding",
  "state.since": "since",
  "state.neutral": "No sleep logged",
  "state.lastFeed": "last feed {time} ago",
  "action.sleep": "Start sleep",
  "action.woke": "Woke up",
  "action.end": "End",
  "edit.back": "Back",
  "edit.trash": "Remove entry",
};

const MESSAGES: Record<Locale, Record<MessageKey, string>> = {
  pt: PT,
  en: EN,
};

export function t(locale: Locale, key: MessageKey): string {
  return MESSAGES[locale][key];
}

export function sideLetter(side: Side, locale: Locale): string {
  if (locale === "pt") return side === "left" ? "E" : "D";
  return side === "left" ? "L" : "R";
}
