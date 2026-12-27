import type { Locale, Side } from "@/naptap/domain/types.ts";

export type MessageKey =
  | "nav.account"
  | "account.language"
  | "nav.today"
  | "nav.label"
  | "nav.routine"
  | "routine.title"
  | "reminder.body.after"
  | "reminder.body.daily"
  | "reminder.problem.after"
  | "reminder.problem.times"
  | "reminder.title"
  | "reminder.thisPhone"
  | "reminder.checking"
  | "reminder.turnOn"
  | "reminder.turnOff"
  | "reminder.retry"
  | "reminder.stateOff"
  | "reminder.stateOffWithRules"
  | "reminder.stateOnEmpty"
  | "reminder.stateOn"
  | "reminder.stateDenied"
  | "reminder.stateUnknown"
  | "reminder.stateNeedsInstall"
  | "reminder.stateUnsupported"
  | "reminder.stateUnavailable"
  | "reminder.turnOnFailed"
  | "reminder.turnOffFailed"
  | "reminder.syncFailed"
  | "reminder.syncFull"
  | "reminder.syncBusy"
  | "reminder.types"
  | "reminder.none"
  | "reminder.summaryAfter"
  | "reminder.afterLast"
  | "reminder.interval"
  | "reminder.countsFromEnd"
  | "reminder.dailyTimes"
  | "reminder.addTime"
  | "reminder.removeTime"
  | "reminder.maxTimes"
  | "reminder.orbActive"
  | "reminder.orbDue"
  | "reminder.dismiss"
  | "routine.intro"
  | "routine.needsBirthDate"
  | "routine.disclaimer"
  | "routine.now"
  | "routine.allAges"
  | "routine.adjust"
  | "routine.adjusted"
  | "routine.field.wakeWindow"
  | "routine.field.napCount"
  | "routine.field.napTotal"
  | "routine.field.nightSleep"
  | "routine.field.totalSleep"
  | "routine.field.nightFeedGap"
  | "routine.min"
  | "routine.max"
  | "routine.count"
  | "routine.reference"
  | "routine.reset"
  | "routine.close"
  | "routine.problem.order"
  | "routine.problem.range"
  | "routine.notes"
  | "routine.note1"
  | "routine.note2"
  | "routine.note3"
  | "routine.note4"
  | "routine.note5"
  | "routine.note6"
  | "routine.note7"
  | "plan.title"
  | "plan.tried"
  | "plan.reset"
  | "plan.wake"
  | "plan.nap"
  | "plan.change"
  | "plan.until"
  | "plan.awake"
  | "plan.between"
  | "plan.later"
  | "plan.now"
  | "plan.done"
  | "plan.due"
  | "plan.dueNight"
  | "plan.naps"
  | "plan.day"
  | "plan.napLeft"
  | "plan.napOver"
  | "plan.reference"
  | "plan.start"
  | "plan.length"
  | "plan.noWake"
  | "plan.problem.before-wake"
  | "plan.problem.past"
  | "plan.problem.empty"
  | "plan.problem.past-midnight"
  | "routine.nextSleep"
  | "routine.nextSleepAround"
  | "routine.nextSleepPast"
  | "cloud.routine.one"
  | "cloud.routine.other"
  | "timer.start"
  | "timer.stop"
  | "timer.resume"
  | "timer.save"
  | "timer.inProgress"
  | "timer.inProgressEllipsis"
  | "diaper.wet"
  | "diaper.dirty"
  | "diaper.both"
  | "notice.recovered"
  | "notice.saveFailed"
  | "notice.saveFailedRetry"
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
  | "breast.title"
  | "breast.sideLeft"
  | "breast.firstSide"
  | "breast.sideRight"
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
  | "cloud.codeSent"
  | "cloud.code"
  | "cloud.codeBack"
  | "cloud.invalidCode"
  | "cloud.codeLocked"
  | "cloud.codeSpent"
  | "cloud.codeUnavailable"
  | "cloud.invalidEmail"
  | "cloud.sendFailed"
  | "cloud.tooManyRequests"
  | "cloud.consent"
  | "cloud.privacyLink"
  | "cloud.consentRequired"
  | "cloud.consentStale"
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
  | "cloud.signOutFailed"
  | "cloud.retry"
  | "cloud.offerRestore"
  | "cloud.restore"
  | "cloud.choose"
  | "cloud.thisPhone"
  | "cloud.theCopy"
  | "cloud.sideSummary"
  | "cloud.noEntries"
  | "cloud.entries.one"
  | "cloud.entries.other"
  | "cloud.copyMoved"
  | "cloud.keepPhone"
  | "cloud.restoreCopy"
  | "cloud.keepPhoneConfirm"
  | "cloud.restoreConfirm"
  | "cloud.restoreFailed"
  | "cloud.restored"
  | "cloud.deleteAccount"
  | "cloud.deleteConfirm"
  | "cloud.deleteCancel"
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
  | "medicine.amount"
  | "account.devSample"
  | "account.devSampleConfirm"
  | "account.baby"
  | "unit.drops"
  | "unit.ml"
  | "unit.g"
  | "unit.kg"
  | "unit.cm"
  | "unit.mg"
  | "unit.oz"
  | "unit.floz"
  | "unit.pieces"
  | "unit.tsp"
  | "unit.tbsp"
  | "eventType.amount"
  | "eventType.colorPick"
  | "eventType.iconPick"
  | "form.amount"
  | "card.pause"
  | "pick.date"
  | "pick.time"
  | "pick.hour"
  | "pick.minute"
  | "pick.second"
  | "card.started"
  | "sleep.kind"
  | "sleep.kind.nap"
  | "sleep.kind.night"
  | "card.ended"
  | "card.entryTitle"
  | "card.notes"
  | "card.time"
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
  | "form.timeFuture"
  | "form.endBeforeStart"
  | "form.sleepOverlap"
  | "form.breastStart"
  | "form.breastEmpty"
  | "form.breastEndFuture"
  | "form.breastEndEarly"
  | "form.entryGone"
  | "form.typeGone"
  | "form.goneTitle"
  | "form.sleepRunningElsewhere"
  | "form.feedRunningElsewhere"
  | "form.timerRunningElsewhere"
  | "form.sleepRunningNew"
  | "form.feedRunningNew"
  | "form.timerRunningNew"
  | "form.untouched"
  | "form.untouchedPast"
  | "form.pauseTooLong"
  | "log.otherRunning"
  | "log.entryGone"
  | "log.typeGone"
  | "log.invalid"
  | "panel.asleepSince"
  | "discard.title"
  | "discard.discard"
  | "discard.save"
  | "date.today"
  | "date.yesterday"
  | "day.strip"
  | "dia.view.day"
  | "dia.view.week"
  | "eventType.new"
  | "eventType.add"
  | "eventType.title"
  | "eventType.name"
  | "eventType.duplicate"
  | "eventType.limit"
  | "eventType.remove"
  | "eventType.removeConfirm"
  | "eventType.timer"
  | "eventType.iconLabel"
  | "eventType.colorLabel"
  | "eventType.color.white"
  | "eventType.color.raspberry"
  | "eventType.color.red"
  | "eventType.color.coral"
  | "eventType.color.orange"
  | "eventType.color.amber"
  | "eventType.color.yellow"
  | "eventType.color.lime"
  | "eventType.color.green"
  | "eventType.color.emerald"
  | "eventType.color.mint"
  | "eventType.color.turquoise"
  | "eventType.color.cyan"
  | "eventType.color.sky"
  | "eventType.color.blue"
  | "eventType.color.indigo"
  | "eventType.color.violet"
  | "eventType.color.purple"
  | "eventType.color.magenta"
  | "eventType.color.light"
  | "eventType.color.deep"
  | "eventType.color.pearl"
  | "eventType.color.sand"
  | "eventType.color.stone"
  | "eventType.color.silver"
  | "eventType.color.slate"
  | "eventType.existing"
  | "eventType.editTitle"
  | "eventType.edit"
  | "eventType.rewrite.one"
  | "eventType.rewrite.other"
  | "eventType.rewriteBack"
  | "eventType.timerRunning"
  | "eventType.icon.bottle"
  | "eventType.icon.bath"
  | "eventType.icon.baby"
  | "eventType.icon.solids"
  | "eventType.icon.star"
  | "eventType.icon.spark"
  | "eventType.icon.weight"
  | "eventType.icon.height"
  | "eventType.icon.vaccine"
  | "eventType.icon.doctor"
  | "eventType.icon.walk"
  | "eventType.icon.sun"
  | "eventType.icon.play"
  | "eventType.icon.book"
  | "eventType.icon.nails"
  | "eventType.icon.car"
  | "eventType.icon.clothes"
  | "eventType.icon.toy"
  | "eventType.icon.apple"
  | "eventType.icon.carrot"
  | "eventType.icon.water"
  | "eventType.icon.cake"
  | "eventType.icon.music"
  | "eventType.icon.camera"
  | "eventType.icon.park"
  | "eventType.icon.swim"
  | "eventType.icon.trophy"
  | "eventType.icon.art"
  | "eventType.icon.smile"
  | "eventType.icon.cry"
  | "eventType.icon.bandage"
  | "eventType.icon.hospital"
  | "eventType.icon.house"
  | "eventType.icon.visit"
  | "eventType.icon.plane"
  | "eventType.icon.toothbrush"
  | "journal.nap"
  | "journal.night"
  | "today.napTotal"
  | "today.napOne"
  | "today.napMany"
  | "today.napLeft"
  | "today.napUnder"
  | "today.napOver"
  | "today.bedtime"
  | "today.bedtimeAround"
  | "today.bedtimeForecast"
  | "today.bedtimeForecastWindow"
  | "today.bedtimeForecastPast"
  | "today.bedtimeStarted"
  | "today.bedtimeNoWake"
  | "today.bedtimeNone"
  | "sleep.tag.nap"
  | "sleep.tag.night"
  | "sleep.tag.active"
  | "summary.diapers"
  | "journal.awakeFor"
  | "journal.nextSleep"
  | "journal.add"
  | "summary.sleepDay"
  | "journal.nightSleepNoun"
  | "journal.nightSleepsNoun"
  | "journal.napNoun"
  | "journal.napsNoun"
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
  "nav.account": "Conta",
  "account.language": "Idioma",
  "nav.today": "Hoje",
  "nav.label": "Navegação principal",
  "nav.routine": "Rotina",
  "routine.title": "Rotina de sono",
  "reminder.body.after": "Passaram {duration} desde o último registo.",
  "reminder.body.daily": "Lembrete: {time}.",
  "reminder.problem.after": "Escolha entre 15 minutos e 48 horas.",
  "reminder.problem.times": "Até quatro horas diferentes por dia.",
  "reminder.title": "Lembretes",
  "reminder.thisPhone": "Só neste telemóvel",
  "reminder.checking": "A verificar…",
  "reminder.turnOn": "Ligar notificações",
  "reminder.turnOff": "Desligar notificações",
  "reminder.retry": "Tentar de novo",
  "reminder.stateOff": "Receba lembretes neste telemóvel. Podem chegar alguns minutos depois da hora.",
  "reminder.stateOffWithRules": "Os lembretes estão desligados. Nada chega enquanto não ligar as notificações.",
  "reminder.stateOnEmpty": "Notificações ligadas. Escolha um tipo abaixo para definir um lembrete.",
  "reminder.stateOn": "Notificações ligadas neste telemóvel. Podem chegar alguns minutos depois da hora.",
  "reminder.stateDenied": "As notificações estão bloqueadas para o NapTap. Permita-as nas definições do telemóvel.",
  "reminder.stateUnknown": "Não foi possível confirmar se as notificações estão ligadas neste telemóvel.",
  "reminder.stateNeedsInstall": "No iPhone, adicione o NapTap ao ecrã principal (Partilhar → Adicionar ao ecrã principal).",
  "reminder.stateUnsupported": "Este browser não envia notificações.",
  "reminder.stateUnavailable": "Os lembretes não estão disponíveis nesta versão.",
  "reminder.turnOnFailed": "Não foi possível ligar as notificações. Tente de novo.",
  "reminder.turnOffFailed": "Não foi possível desligar as notificações. Tente de novo.",
  "reminder.syncFailed": "Não foi possível enviar os lembretes.",
  "reminder.syncFull": "O NapTap não aceita mais telemóveis agora.",
  "reminder.syncBusy": "Demasiados telemóveis ligaram os lembretes nesta rede hoje. Tente amanhã.",
  "reminder.types": "Tipos",
  "reminder.none": "Sem lembretes",
  "reminder.summaryAfter": "Depois de {duration}",
  "reminder.afterLast": "Depois do último",
  "reminder.interval": "Intervalo",
  "reminder.countsFromEnd": "Conta a partir do fim do último.",
  "reminder.dailyTimes": "Horas do dia",
  "reminder.addTime": "Adicionar hora",
  "reminder.removeTime": "Remover {time}",
  "reminder.maxTimes": "Até quatro horas por dia.",
  "reminder.orbActive": "Lembrete ativo",
  "reminder.orbDue": "Lembrete pendente",
  "reminder.dismiss": "Dispensar lembrete de {name}",
  "routine.intro": "A referência para cada idade. Ajuste-a ao seu bebé: o Hoje usa estes valores para indicar o próximo sono.",
  "routine.needsBirthDate": "Defina a data de nascimento para ver a rotina da idade do bebé.",
  "routine.disclaimer": "Estes valores são uma orientação, não uma regra. Cada bebé é diferente: é normal dormir um pouco mais ou menos, ou ficar acordado mais ou menos tempo. Na dúvida, fale com o pediatra.",
  "routine.now": "Agora · {age}",
  "routine.allAges": "Todas as idades",
  "routine.adjust": "Ajustar",
  "routine.adjusted": "Ajustado",
  "routine.field.wakeWindow": "Tempo acordado",
  "routine.field.napCount": "Sonecas",
  "routine.field.napTotal": "Tempo de sonecas",
  "routine.field.nightSleep": "Sono noturno",
  "routine.field.totalSleep": "Sono total",
  "routine.field.nightFeedGap": "Jejum noturno",
  "routine.min": "Mín.",
  "routine.max": "Máx.",
  "routine.count": "Número",
  "routine.reference": "Referência: {value}",
  "routine.reset": "Repor referência",
  "routine.close": "Fechar",
  "routine.problem.order": "{field}: o mínimo não pode passar do máximo.",
  "routine.problem.range": "{field}: o máximo tem de ser maior que zero.",
  "routine.notes": "Notas",
  "routine.note1": "Adormecer leva, em média, 15 a 20 minutos.",
  "routine.note2": "O dia começa entre as 6h00 e as 8h00: acorde o bebé até às 8h00, no máximo.",
  "routine.note3": "Até aos 4 meses, deite o bebé para a noite entre as 18h30 e as 21h00. Com muitas sonecas de dia, fica acordado até mais tarde.",
  "routine.note4": "Até aos 2–3 meses, as sonecas podem ser com luz. Por volta dos 3 meses, o bebé quer olhar à volta e distrai-se.",
  "routine.note5": "Por volta das 4–6 semanas, o sono pode mudar de repente: o bebé fica mais desperto e precisa de ajuda para adormecer.",
  "routine.note6": "Mamadas de 2 em 2 horas (3 no máximo) até aos 3–4 meses, e de 3 em 3 horas a partir dos 4 meses.",
  "routine.note7": "À noite, até aos 3 meses o bebé precisa de mamar. Dos 3 aos 6 meses, não necessariamente: se acordar antes do jejum mínimo, acalme-o até voltar a adormecer, sem mamar.",
  "plan.title": "Plano de hoje",
  "plan.tried": "Simulação",
  "plan.reset": "Repor",
  "plan.wake": "Despertar",
  "plan.nap": "{n}.ª soneca",
  "plan.change": "mudar para simular",
  "plan.until": "até às {time}",
  "plan.awake": "{time} acordado",
  "plan.between": "entre {from} e {to}",
  "plan.later": "Ainda é cedo? Dentro desta janela, pode adiar {n} min de cada vez.",
  "plan.now": "Agora",
  "plan.done": "feita",
  "plan.due": "prevista",
  "plan.dueNight": "previsto",
  "plan.naps": "Sonecas",
  "plan.day": "Dia todo",
  "plan.napLeft": "sobra {time}",
  "plan.napOver": "{time} a mais",
  "plan.reference": "ref. {value}",
  "plan.start": "Início",
  "plan.length": "Duração",
  "plan.noWake": "O plano conta-se a partir da hora a que o bebé acorda. Registe o sono da noite para o ver.",
  "plan.problem.before-wake": "A soneca tem de começar depois das {time}, quando o bebé acorda.",
  "plan.problem.past": "A soneca ainda não aconteceu: escolha uma hora a partir de agora.",
  "plan.problem.empty": "A soneca tem de durar pelo menos 1 minuto.",
  "plan.problem.past-midnight": "A soneca tem de acabar antes da meia-noite.",
  "routine.nextSleep": "Próximo sono {time}",
  "routine.nextSleepAround": "Próximo sono por volta das {time}",
  "routine.nextSleepPast": "A janela de sono terminou às {time}",
  "cloud.routine.one": "rotina ajustada em {n} idade",
  "cloud.routine.other": "rotina ajustada em {n} idades",
  "timer.start": "Iniciar",
  "timer.stop": "Parar",
  "timer.resume": "Retomar",
  "timer.save": "Guardar",
  "timer.inProgress": "Em curso",
  "timer.inProgressEllipsis": "Em curso...",
  "diaper.wet": "Molhada",
  "diaper.dirty": "Suja",
  "diaper.both": "Ambas",
  "notice.recovered":
    "O registo guardado não pôde ser lido e foi limpo neste telemóvel.",
  "notice.saveFailed":
    "Não foi possível guardar neste telemóvel. Liberta espaço ou sai da navegação privada e tenta outra vez.",
  "notice.saveFailedRetry":
    "Não foi possível guardar neste telemóvel. Tenta outra vez.",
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
  "breast.title": "Amamentação",
  "breast.sideLeft": "Esquerdo",
  "breast.firstSide": "Primeiro lado",
  "breast.sideRight": "Direito",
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
  "cloud.codeSent": "Enviámos um código para {email}. Escreva-o aqui.",
  "cloud.code": "Código",
  "cloud.codeBack": "Voltar",
  "cloud.invalidCode": "O código não é válido ou expirou. Tente outra vez.",
  "cloud.codeLocked": "Demasiadas tentativas erradas. Aguarde {minutes} minutos e tente outra vez.",
  "cloud.codeSpent": "Não foi possível iniciar a sessão com este código. Peça um novo código.",
  "cloud.codeUnavailable": "Não foi possível entrar agora. Tente outra vez.",
  "cloud.invalidEmail": "Escreva um email válido.",
  "cloud.sendFailed": "Não foi possível enviar o código. Tente outra vez.",
  "cloud.tooManyRequests": "Há demasiados pedidos de código neste momento. Tente outra vez daqui a pouco.",
  "cloud.consent":
    "Tenho responsabilidade parental pela criança e aceito que o meu email e o diário do bebé, incluindo notas de saúde e medicamentos, sejam guardados na cópia na nuvem, como descrito na {note}.",
  "cloud.privacyLink": "nota de privacidade",
  "cloud.consentRequired": "Para entrar, aceite a nota de privacidade.",
  "cloud.consentStale": "A nota de privacidade mudou. Volte a abrir esta página e leia-a outra vez.",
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
  "cloud.signOutFailed": "Não foi possível sair. Tente outra vez.",
  "cloud.retry": "Tentar outra vez",
  "cloud.offerRestore": "Esta conta já tem uma cópia: {summary}. Restaurar neste telemóvel?",
  "cloud.restore": "Restaurar",
  "cloud.choose": "Este telemóvel e a cópia na nuvem têm diários diferentes. Qual quer manter?",
  "cloud.thisPhone": "Neste telemóvel",
  "cloud.theCopy": "Na cópia na nuvem",
  "cloud.sideSummary": "{count} · o último a {when}",
  "cloud.noEntries": "Sem registos",
  "cloud.entries.one": "{n} registo",
  "cloud.entries.other": "{n} registos",
  "cloud.copyMoved": "A cópia na nuvem mudou entretanto. Veja o que tem agora e escolha outra vez.",
  "cloud.keepPhone": "Manter o diário deste telemóvel",
  "cloud.restoreCopy": "Restaurar a cópia",
  "cloud.keepPhoneConfirm": "A cópia na nuvem vai ser substituída pelo diário deste telemóvel. Continuar?",
  "cloud.restoreConfirm": "O diário deste telemóvel vai ser substituído pela cópia. Continuar?",
  "cloud.restoreFailed": "Não foi possível. Nada mudou.",
  "cloud.restored": "Diário restaurado da cópia na nuvem.",
  "cloud.deleteAccount": "Apagar a conta",
  "cloud.deleteConfirm": "Apagar a conta e a cópia na nuvem? O diário deste telemóvel fica.",
  "cloud.deleteCancel": "Cancelar",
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
  "medicine.amount": "Dose",
  "account.devSample": "Carregar dia de exemplo (hoje e ontem)",
  "account.devSampleConfirm": "Isto substitui o registo deste telemóvel. Continuar?",
  "account.baby": "Bebé",
  "unit.drops": "gotas",
  "unit.ml": "ml",
  "unit.g": "g",
  "unit.kg": "kg",
  "unit.cm": "cm",
  "unit.mg": "mg",
  "unit.oz": "oz",
  "unit.floz": "fl oz",
  "unit.pieces": "pçs",
  "unit.tsp": "c. de chá",
  "unit.tbsp": "c. de sopa",
  "eventType.amount": "Montante",
  "eventType.colorPick": "Escolher cor",
  "eventType.iconPick": "Escolher ícone",
  "form.amount": "Indica um montante acima de 0 e até 10 000, com até duas casas decimais.",
  "card.pause": "Pausa",
  "pick.date": "Data",
  "pick.time": "Hora",
  "pick.hour": "Hora",
  "pick.minute": "Minutos",
  "pick.second": "Segundos",
  "card.started": "Começou",
  "sleep.kind": "Tipo",
  "sleep.kind.nap": "Soneca",
  "sleep.kind.night": "Sono noturno",
  "card.ended": "Terminou",
  "card.entryTitle": "Título",
  "card.notes": "Notas",
  "card.time": "Hora",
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
  "form.nameHint": "ex.: Vitamina D",
  "form.titleHint": "ex.: Febre",
  "form.medicineName": "Indica o nome.",
  "form.medicineAmount": "Indica a dose.",
  "form.healthTitle": "Indica um título.",
  "form.diaper": "Escolhe Molhada, Suja ou Ambas.",
  "form.timeFuture": "A hora não pode ser no futuro.",
  "form.endBeforeStart": "O fim tem de ser depois do início.",
  "form.sleepOverlap": "Sobrepõe-se a outro sono ({span}).",
  "form.breastStart": "O início não pode ser depois do fim do primeiro lado.",
  "form.breastEmpty": "Indica o tempo de pelo menos um lado.",
  "form.breastEndFuture": "Com estes tempos, a amamentação acabaria depois de agora.",
  "form.breastEndEarly": "O fim não pode ser antes de os lados acabarem.",
  "form.entryGone": "Este registo foi removido, noutro separador ou pelo assistente. Não há nada para guardar aqui.",
  "form.typeGone": "Este tipo foi removido noutro separador. Não há nada para guardar aqui.",
  "form.goneTitle": "Removido",
  "form.sleepRunningElsewhere": "Já há um sono a decorrer. Pode retomar este quando esse terminar.",
  "form.feedRunningElsewhere": "Já há uma amamentação a decorrer. Pode retomar esta quando essa terminar.",
  "form.timerRunningElsewhere": "Já há outro deste tipo a decorrer. Pode retomar este quando esse terminar.",
  "form.sleepRunningNew": "Há um sono a decorrer. Aqui fica outro que já terminou.",
  "form.feedRunningNew": "Há uma amamentação a decorrer. Aqui fica outra que já terminou.",
  "form.timerRunningNew": "Há um deste tipo a decorrer. Aqui fica outro que já terminou.",
  "form.untouched": "Muda uma hora para registar o que já passou, ou toca em Iniciar.",
  "form.untouchedPast": "Muda uma hora para registar o que já passou.",
  "form.pauseTooLong": "A pausa não pode ser mais longa do que o tempo todo.",
  "log.otherRunning": "Já há outro a decorrer. Pare-o primeiro.",
  "log.entryGone": "Este registo já não existe.",
  "log.typeGone": "Este tipo de evento já não existe ou mudou.",
  "log.invalid": "Não é possível guardar isto assim.",
  "panel.asleepSince": "A dormir desde {time}",
  "discard.title": "Alterações por guardar",
  "discard.discard": "Descartar",
  "discard.save": "Guardar",
  "date.today": "Hoje",
  "date.yesterday": "Ontem",
  "day.strip": "Dia",
  "dia.view.day": "Diário",
  "dia.view.week": "Semana",
  "eventType.new": "Novo tipo",
  "eventType.add": "Novo",
  "eventType.title": "Novo tipo de evento",
  "eventType.name": "Nome",
  "eventType.duplicate": "Já existe um tipo com este nome.",
  "eventType.limit": "Já tem 12 tipos de evento.",
  "eventType.remove": "Remover",
  "eventType.removeConfirm": "Remover este tipo e os seus registos?",
  "eventType.timer": "Precisa de temporizador",
  "eventType.iconLabel": "Ícone",
  "eventType.colorLabel": "Cor",
  "eventType.color.white": "Branco",
  "eventType.color.raspberry": "Framboesa",
  "eventType.color.red": "Vermelho",
  "eventType.color.coral": "Coral",
  "eventType.color.orange": "Laranja",
  "eventType.color.amber": "Âmbar",
  "eventType.color.yellow": "Amarelo",
  "eventType.color.lime": "Lima",
  "eventType.color.green": "Verde",
  "eventType.color.emerald": "Esmeralda",
  "eventType.color.mint": "Menta",
  "eventType.color.turquoise": "Turquesa",
  "eventType.color.cyan": "Ciano",
  "eventType.color.sky": "Céu",
  "eventType.color.blue": "Azul",
  "eventType.color.indigo": "Índigo",
  "eventType.color.violet": "Violeta",
  "eventType.color.purple": "Roxo",
  "eventType.color.magenta": "Magenta",
  "eventType.color.light": "{color} claro",
  "eventType.color.deep": "{color} forte",
  "eventType.color.pearl": "Pérola",
  "eventType.color.sand": "Areia",
  "eventType.color.stone": "Pedra",
  "eventType.color.silver": "Prata",
  "eventType.color.slate": "Ardósia",
  "eventType.existing": "Os seus tipos",
  "eventType.editTitle": "Editar tipo de evento",
  "eventType.edit": "Editar",
  "eventType.rewrite.one": "Guardar e apagar o montante de {n} registo deste tipo?",
  "eventType.rewrite.other": "Guardar e apagar o montante de {n} registos deste tipo?",
  "eventType.rewriteBack": "Voltar",
  "eventType.timerRunning": "Pare o temporizador deste tipo antes de o desligar.",
  "eventType.icon.bottle": "Biberão",
  "eventType.icon.bath": "Banho",
  "eventType.icon.baby": "Bebé",
  "eventType.icon.solids": "Sólidos",
  "eventType.icon.star": "Estrela",
  "eventType.icon.spark": "Brilho",
  "eventType.icon.weight": "Peso",
  "eventType.icon.height": "Altura",
  "eventType.icon.vaccine": "Vacina",
  "eventType.icon.doctor": "Médico",
  "eventType.icon.walk": "Passeio",
  "eventType.icon.sun": "Sol",
  "eventType.icon.play": "Brincar",
  "eventType.icon.book": "Leitura",
  "eventType.icon.nails": "Unhas",
  "eventType.icon.car": "Carro",
  "eventType.icon.clothes": "Roupa",
  "eventType.icon.toy": "Brinquedo",
  "eventType.icon.apple": "Fruta",
  "eventType.icon.carrot": "Legumes",
  "eventType.icon.water": "Água",
  "eventType.icon.cake": "Bolo",
  "eventType.icon.music": "Música",
  "eventType.icon.camera": "Fotografia",
  "eventType.icon.park": "Parque",
  "eventType.icon.swim": "Natação",
  "eventType.icon.trophy": "Conquista",
  "eventType.icon.art": "Pintura",
  "eventType.icon.smile": "Sorriso",
  "eventType.icon.cry": "Choro",
  "eventType.icon.bandage": "Penso",
  "eventType.icon.hospital": "Hospital",
  "eventType.icon.house": "Casa",
  "eventType.icon.visit": "Visita",
  "eventType.icon.plane": "Viagem",
  "eventType.icon.toothbrush": "Dentes",
  "journal.nap": "Soneca",
  "journal.night": "Noite",
  "today.napTotal": "Soneca total",
  "today.napOne": "1 soneca",
  "today.napMany": "{n} sonecas",
  "today.napLeft": "Sobra {time}",
  "today.napUnder": "Mín. {min} · sobra {time}",
  "today.napOver": "Acima do máximo de {max}",
  "today.bedtime": "Entrada sono noturno",
  "today.bedtimeAround": "por volta das {time}",
  "today.bedtimeForecast": "Previsão",
  "today.bedtimeForecastWindow": "Previsão · {from} – {to}",
  "today.bedtimeForecastPast": "Previsão · a janela terminou às {time}",
  "today.bedtimeStarted": "Já começou",
  "today.bedtimeNoWake": "Registe o sono da noite",
  "today.bedtimeNone": "—",
  "sleep.tag.nap": "Dia",
  "sleep.tag.night": "Noite",
  "sleep.tag.active": "Ativo",
  "summary.diapers": "fraldas",
  "journal.awakeFor": "acordado há",
  "journal.nextSleep": "Próximo sono",
  "journal.add": "Registar",
  "summary.sleepDay": "sono no dia todo",
  "journal.nightSleepNoun": "sono noturno",
  "journal.nightSleepsNoun": "sonos noturnos",
  "journal.napNoun": "soneca",
  "journal.napsNoun": "sonecas",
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
  "nav.account": "Account",
  "account.language": "Language",
  "nav.today": "Today",
  "nav.label": "Main navigation",
  "nav.routine": "Routine",
  "routine.title": "Sleep routine",
  "reminder.body.after": "{duration} since the last one.",
  "reminder.body.daily": "Your {time} reminder.",
  "reminder.problem.after": "Choose between 15 minutes and 48 hours.",
  "reminder.problem.times": "Up to four different times a day.",
  "reminder.title": "Reminders",
  "reminder.thisPhone": "This phone only",
  "reminder.checking": "Checking…",
  "reminder.turnOn": "Turn on notifications",
  "reminder.turnOff": "Turn off notifications",
  "reminder.retry": "Try again",
  "reminder.stateOff": "Get reminders on this phone. They can arrive a few minutes late.",
  "reminder.stateOffWithRules": "Reminders are off. Nothing arrives until you turn on notifications.",
  "reminder.stateOnEmpty": "Notifications are on. Pick a type below to set a reminder.",
  "reminder.stateOn": "Notifications are on for this phone. They can arrive a few minutes late.",
  "reminder.stateDenied": "Notifications are blocked for NapTap. Allow them in your phone's settings.",
  "reminder.stateUnknown": "Could not confirm whether notifications are on for this phone.",
  "reminder.stateNeedsInstall": "On iPhone, reminders need NapTap on the Home Screen (Share → Add to Home Screen).",
  "reminder.stateUnsupported": "This browser cannot send notifications.",
  "reminder.stateUnavailable": "Reminders are not available in this build.",
  "reminder.turnOnFailed": "Could not turn on notifications. Try again.",
  "reminder.turnOffFailed": "Could not turn off notifications. Try again.",
  "reminder.syncFailed": "Could not send reminders.",
  "reminder.syncFull": "NapTap cannot accept more phones right now.",
  "reminder.syncBusy": "Too many phones turned on reminders from this network today. Try tomorrow.",
  "reminder.types": "Types",
  "reminder.none": "No reminders",
  "reminder.summaryAfter": "After {duration}",
  "reminder.afterLast": "After the last one",
  "reminder.interval": "Interval",
  "reminder.countsFromEnd": "Counts from the end of the last one.",
  "reminder.dailyTimes": "Daily times",
  "reminder.addTime": "Add time",
  "reminder.removeTime": "Remove {time}",
  "reminder.maxTimes": "Up to four times a day.",
  "reminder.orbActive": "Reminder active",
  "reminder.orbDue": "Reminder due",
  "reminder.dismiss": "Dismiss {name} reminder",
  "routine.intro": "The reference for each age. Adjust it to your baby: Today uses these figures to show the next sleep.",
  "routine.needsBirthDate": "Set the birth date to see the routine for your baby's age.",
  "routine.disclaimer": "These figures are a guide, not a rule. Every baby is different: sleeping a little more or less, or staying awake a little longer or shorter, is normal. If in doubt, talk to your paediatrician.",
  "routine.now": "Now · {age}",
  "routine.allAges": "Every age",
  "routine.adjust": "Adjust",
  "routine.adjusted": "Adjusted",
  "routine.field.wakeWindow": "Time awake",
  "routine.field.napCount": "Naps",
  "routine.field.napTotal": "Nap time",
  "routine.field.nightSleep": "Night sleep",
  "routine.field.totalSleep": "Total sleep",
  "routine.field.nightFeedGap": "Night feeding gap",
  "routine.min": "Min",
  "routine.max": "Max",
  "routine.count": "Number",
  "routine.reference": "Reference: {value}",
  "routine.reset": "Reset to reference",
  "routine.close": "Close",
  "routine.problem.order": "{field}: the minimum cannot be above the maximum.",
  "routine.problem.range": "{field}: the maximum has to be above zero.",
  "routine.notes": "Notes",
  "routine.note1": "Falling asleep takes 15 to 20 minutes on average.",
  "routine.note2": "The day starts between 06:00 and 08:00: wake the baby by 08:00 at the latest.",
  "routine.note3": "Up to 4 months, put the baby down for the night between 18:30 and 21:00. After many daytime naps, they stay awake later.",
  "routine.note4": "Up to 2–3 months, naps can be in daylight. Around 3 months the baby wants to look around and gets distracted.",
  "routine.note5": "Around 4–6 weeks sleep can change suddenly: the baby is more alert and needs help to fall asleep.",
  "routine.note6": "Feeds every 2 hours (3 at most) up to 3–4 months, and every 3 hours from 4 months.",
  "routine.note7": "At night, up to 3 months the baby needs to feed. From 3 to 6 months not necessarily: if they wake before the minimum gap, comfort them back to sleep without a feed.",
  "plan.title": "Today's plan",
  "plan.tried": "Trying out",
  "plan.reset": "Reset",
  "plan.wake": "Wake-up",
  "plan.nap": "Nap {n}",
  "plan.change": "change it to try the day out",
  "plan.until": "until {time}",
  "plan.awake": "{time} awake",
  "plan.between": "between {from} and {to}",
  "plan.later": "Still early? Within this window, you can put it off {n} min at a time.",
  "plan.now": "Now",
  "plan.done": "done",
  "plan.due": "planned",
  "plan.dueNight": "planned",
  "plan.naps": "Naps",
  "plan.day": "Whole day",
  "plan.napLeft": "{time} left",
  "plan.napOver": "{time} over",
  "plan.reference": "ref. {value}",
  "plan.start": "Start",
  "plan.length": "Length",
  "plan.noWake": "The plan counts from when your baby wakes up. Log last night's sleep to see it.",
  "plan.problem.before-wake": "The nap has to start after {time}, when your baby wakes up.",
  "plan.problem.past": "This nap has not happened yet: pick a time from now on.",
  "plan.problem.empty": "The nap has to last at least 1 minute.",
  "plan.problem.past-midnight": "The nap has to end before midnight.",
  "routine.nextSleep": "Next sleep {time}",
  "routine.nextSleepAround": "Next sleep around {time}",
  "routine.nextSleepPast": "The sleep window ended at {time}",
  "cloud.routine.one": "routine adjusted for {n} age",
  "cloud.routine.other": "routine adjusted for {n} ages",
  "timer.start": "Start",
  "timer.stop": "Stop",
  "timer.resume": "Resume",
  "timer.save": "Save",
  "timer.inProgress": "In progress",
  "timer.inProgressEllipsis": "In progress...",
  "diaper.wet": "Wet",
  "diaper.dirty": "Dirty",
  "diaper.both": "Both",
  "notice.recovered":
    "The saved log could not be read, so it was cleared on this phone.",
  "notice.saveFailed": "Could not save on this phone. Free up space or leave private browsing, then try again.",
  "notice.saveFailedRetry": "Couldn't save on this phone. Try again.",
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
  "breast.title": "Breastfeeding",
  "breast.sideLeft": "Left",
  "breast.firstSide": "First side",
  "breast.sideRight": "Right",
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
  "cloud.codeSent": "We sent a code to {email}. Enter it here.",
  "cloud.code": "Code",
  "cloud.codeBack": "Back",
  "cloud.invalidCode": "That code isn't valid or has expired. Try again.",
  "cloud.codeLocked": "Too many wrong codes. Wait {minutes} minutes and try again.",
  "cloud.codeSpent": "Couldn't finish signing in with that code. Ask for a new code.",
  "cloud.codeUnavailable": "Couldn't sign in right now. Try again.",
  "cloud.invalidEmail": "Enter a valid email.",
  "cloud.sendFailed": "Couldn't send the code. Try again.",
  "cloud.tooManyRequests": "There are too many sign-in requests right now. Try again in a little while.",
  "cloud.consent":
    "I have parental responsibility for the child, and I agree that my email and the baby's log, including health notes and medicines, are stored in the cloud copy, as described in the {note}.",
  "cloud.privacyLink": "privacy note",
  "cloud.consentRequired": "To sign in, accept the privacy note.",
  "cloud.consentStale": "The privacy note has changed. Reopen this page and read it again.",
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
  "cloud.signOutFailed": "Couldn't sign out. Try again.",
  "cloud.retry": "Try again",
  "cloud.offerRestore": "This account already has a copy: {summary}. Restore it on this phone?",
  "cloud.restore": "Restore",
  "cloud.choose": "This phone and the cloud copy have different logs. Which do you want to keep?",
  "cloud.thisPhone": "On this phone",
  "cloud.theCopy": "In the cloud copy",
  "cloud.sideSummary": "{count} · newest {when}",
  "cloud.noEntries": "No entries",
  "cloud.entries.one": "{n} entry",
  "cloud.entries.other": "{n} entries",
  "cloud.copyMoved": "The cloud copy changed in the meantime. Have a look at what it holds now and choose again.",
  "cloud.keepPhone": "Keep this phone's log",
  "cloud.restoreCopy": "Restore the copy",
  "cloud.keepPhoneConfirm": "The cloud copy will be replaced by this phone's log. Continue?",
  "cloud.restoreConfirm": "This phone's log will be replaced by the copy. Continue?",
  "cloud.restoreFailed": "That didn't work. Nothing changed.",
  "cloud.restored": "Log restored from the cloud copy.",
  "cloud.deleteAccount": "Delete account",
  "cloud.deleteConfirm": "Delete the account and the cloud copy? The log on this phone stays.",
  "cloud.deleteCancel": "Cancel",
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
  "medicine.amount": "Dose",
  "account.devSample": "Load sample day (today and yesterday)",
  "account.devSampleConfirm": "This replaces the log on this phone. Continue?",
  "account.baby": "Baby",
  "unit.drops": "drops",
  "unit.ml": "ml",
  "unit.g": "g",
  "unit.kg": "kg",
  "unit.cm": "cm",
  "unit.mg": "mg",
  "unit.oz": "oz",
  "unit.floz": "fl oz",
  "unit.pieces": "pcs",
  "unit.tsp": "tsp",
  "unit.tbsp": "tbsp",
  "eventType.amount": "Amount",
  "eventType.colorPick": "Choose a colour",
  "eventType.iconPick": "Choose an icon",
  "form.amount": "Enter an amount above 0 and up to 10,000, with up to two decimals.",
  "card.pause": "Pause",
  "pick.date": "Date",
  "pick.time": "Time",
  "pick.hour": "Hour",
  "pick.minute": "Minutes",
  "pick.second": "Seconds",
  "card.started": "Started",
  "sleep.kind": "Kind",
  "sleep.kind.nap": "Nap",
  "sleep.kind.night": "Night sleep",
  "card.ended": "Ended",
  "card.entryTitle": "Title",
  "card.notes": "Notes",
  "card.time": "Time",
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
  "form.nameHint": "e.g. Vitamin D",
  "form.titleHint": "e.g. Fever",
  "form.medicineName": "Enter a name.",
  "form.medicineAmount": "Enter a dose.",
  "form.healthTitle": "Enter a title.",
  "form.diaper": "Choose Wet, Dirty, or Both.",
  "form.timeFuture": "The time can't be in the future.",
  "form.endBeforeStart": "The end must be after the start.",
  "form.sleepOverlap": "Overlaps another sleep ({span}).",
  "form.breastStart": "The start can't be after the end of the first side.",
  "form.breastEmpty": "Enter the time on at least one side.",
  "form.breastEndFuture": "With these times, the feed would end after now.",
  "form.breastEndEarly": "The end can't come before the sides are done.",
  "form.entryGone": "This entry was removed, in another tab or by the assistant. There is nothing to save here.",
  "form.typeGone": "This event type was removed in another tab. There is nothing to save here.",
  "form.goneTitle": "Removed",
  "form.sleepRunningElsewhere": "Another sleep is running. You can resume this one once it ends.",
  "form.feedRunningElsewhere": "Another feed is running. You can resume this one once it ends.",
  "form.timerRunningElsewhere": "Another one of this type is running. You can resume this one once it ends.",
  "form.sleepRunningNew": "A sleep is running. This logs another that has ended.",
  "form.feedRunningNew": "A feed is running. This logs another that has ended.",
  "form.timerRunningNew": "One of this type is running. This logs another that has ended.",
  "form.untouched": "Change a time to log one that already happened, or tap Start.",
  "form.untouchedPast": "Change a time to log one that already happened.",
  "form.pauseTooLong": "The pause can't be longer than the whole time.",
  "log.otherRunning": "Another one is already running. Stop it first.",
  "log.entryGone": "This entry no longer exists.",
  "log.typeGone": "This event type no longer exists or has changed.",
  "log.invalid": "This can't be saved like this.",
  "panel.asleepSince": "Asleep since {time}",
  "discard.title": "Unsaved changes",
  "discard.discard": "Discard",
  "discard.save": "Save",
  "date.today": "Today",
  "date.yesterday": "Yesterday",
  "day.strip": "Day",
  "dia.view.day": "Journal",
  "dia.view.week": "Week",
  "eventType.new": "New type",
  "eventType.add": "New",
  "eventType.title": "New event type",
  "eventType.name": "Name",
  "eventType.duplicate": "A type with this name already exists.",
  "eventType.limit": "You already have 12 event types.",
  "eventType.remove": "Remove",
  "eventType.removeConfirm": "Remove this type and its logged entries?",
  "eventType.timer": "Needs a timer",
  "eventType.iconLabel": "Icon",
  "eventType.colorLabel": "Colour",
  "eventType.color.white": "White",
  "eventType.color.raspberry": "Raspberry",
  "eventType.color.red": "Red",
  "eventType.color.coral": "Coral",
  "eventType.color.orange": "Orange",
  "eventType.color.amber": "Amber",
  "eventType.color.yellow": "Yellow",
  "eventType.color.lime": "Lime",
  "eventType.color.green": "Green",
  "eventType.color.emerald": "Emerald",
  "eventType.color.mint": "Mint",
  "eventType.color.turquoise": "Turquoise",
  "eventType.color.cyan": "Cyan",
  "eventType.color.sky": "Sky",
  "eventType.color.blue": "Blue",
  "eventType.color.indigo": "Indigo",
  "eventType.color.violet": "Violet",
  "eventType.color.purple": "Purple",
  "eventType.color.magenta": "Magenta",
  "eventType.color.light": "Light {color}",
  "eventType.color.deep": "Deep {color}",
  "eventType.color.pearl": "Pearl",
  "eventType.color.sand": "Sand",
  "eventType.color.stone": "Stone",
  "eventType.color.silver": "Silver",
  "eventType.color.slate": "Slate",
  "eventType.existing": "Your types",
  "eventType.editTitle": "Edit event type",
  "eventType.edit": "Edit",
  "eventType.rewrite.one": "Save, and delete the amount on {n} entry of this type?",
  "eventType.rewrite.other": "Save, and delete the amount on {n} entries of this type?",
  "eventType.rewriteBack": "Back",
  "eventType.timerRunning": "Stop this type's timer before turning the timer off.",
  "eventType.icon.bottle": "Bottle",
  "eventType.icon.bath": "Bath",
  "eventType.icon.baby": "Baby",
  "eventType.icon.solids": "Solids",
  "eventType.icon.star": "Star",
  "eventType.icon.spark": "Spark",
  "eventType.icon.weight": "Weight",
  "eventType.icon.height": "Height",
  "eventType.icon.vaccine": "Vaccine",
  "eventType.icon.doctor": "Doctor",
  "eventType.icon.walk": "Walk",
  "eventType.icon.sun": "Sun",
  "eventType.icon.play": "Play",
  "eventType.icon.book": "Reading",
  "eventType.icon.nails": "Nails",
  "eventType.icon.car": "Car",
  "eventType.icon.clothes": "Clothes",
  "eventType.icon.toy": "Toy",
  "eventType.icon.apple": "Fruit",
  "eventType.icon.carrot": "Vegetables",
  "eventType.icon.water": "Water",
  "eventType.icon.cake": "Cake",
  "eventType.icon.music": "Music",
  "eventType.icon.camera": "Photo",
  "eventType.icon.park": "Park",
  "eventType.icon.swim": "Swimming",
  "eventType.icon.trophy": "Milestone",
  "eventType.icon.art": "Painting",
  "eventType.icon.smile": "Smile",
  "eventType.icon.cry": "Crying",
  "eventType.icon.bandage": "Plaster",
  "eventType.icon.hospital": "Hospital",
  "eventType.icon.house": "Home",
  "eventType.icon.visit": "Visit",
  "eventType.icon.plane": "Trip",
  "eventType.icon.toothbrush": "Teeth",
  "journal.nap": "Nap",
  "journal.night": "Night",
  "today.napTotal": "Nap total",
  "today.napOne": "1 nap",
  "today.napMany": "{n} naps",
  "today.napLeft": "{time} left",
  "today.napUnder": "Min. {min} · {time} left",
  "today.napOver": "Over the {max} maximum",
  "today.bedtime": "Night sleep from",
  "today.bedtimeAround": "around {time}",
  "today.bedtimeForecast": "Forecast",
  "today.bedtimeForecastWindow": "Forecast · {from} – {to}",
  "today.bedtimeForecastPast": "Forecast · the window ended at {time}",
  "today.bedtimeStarted": "Started",
  "today.bedtimeNoWake": "Log last night's sleep",
  "today.bedtimeNone": "—",
  "sleep.tag.nap": "Day",
  "sleep.tag.night": "Night",
  "sleep.tag.active": "Active",
  "summary.diapers": "diapers",
  "journal.awakeFor": "awake for",
  "journal.nextSleep": "Next sleep",
  "journal.add": "Log",
  "summary.sleepDay": "sleep all day",
  "journal.nightSleepNoun": "night sleep",
  "journal.nightSleepsNoun": "night sleeps",
  "journal.napNoun": "nap",
  "journal.napsNoun": "naps",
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

const PLACEHOLDER = /\{(\w+)\}/g;

/**
 * Puts values into a message's `{name}` placeholders in one pass over the template. Text a
 * parent typed is never searched for placeholders (a medicine named "vitamina {time}" stays as
 * typed), and never read as a replacement pattern (`$&`). A placeholder with no value stays.
 */
export function fill(template: string, values: Readonly<Record<string, string>>): string {
  const byName = new Map(Object.entries(values));
  return template.replace(PLACEHOLDER, (placeholder, name: string) => byName.get(name) ?? placeholder);
}

export function sideLetter(side: Side, locale: Locale): string {
  if (locale === "pt") return side === "left" ? "E" : "D";
  return side === "left" ? "L" : "R";
}
