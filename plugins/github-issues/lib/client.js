// src/client.tsx
import { createElement, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as ui from "@timon/ui";

// src/messages.json
var messages_default = {
  en: {
    "widget.title": "Issues",
    "widget.description": "The open issues of the project's GitHub repository that carry its label, each imported as a TO DO idea on a click.",
    chooseProject: "Choose a project",
    chooseProjectOption: "Choose a project",
    selectProject: "Project of the Git stack",
    loading: "Reading the issues…",
    empty: "No open issue labelled {label}",
    importByNumber: "Import an issue by its number…",
    refresh: "Refresh",
    more: "More",
    import: "Import as TO DO",
    importing: "Importing…",
    openTodo: "Open the TO DO",
    readText: "Read the text",
    openOnGitHub: "Open on GitHub",
    openPullRequest: "Open pull request #{number}",
    copyLink: "Copy the link",
    dismiss: "Do not suggest again",
    "chip.todo": "TO DO",
    "chip.pr": "PR #{number}",
    "notice.imported": "Imported as TO DO #{id}",
    "notice.known": "Already TO DO #{id}",
    "notice.copied": "Link copied",
    "notice.copyFailed": "The link could not be copied",
    "notice.dismissed": "#{number} will not be suggested again",
    deletedAuthor: "deleted account",
    "dialog.lookupTitle": "Import an issue",
    "dialog.lookupLabel": "Issue number or link",
    "dialog.lookupPlaceholder": "212, #212 or a GitHub link",
    "dialog.read": "Read",
    "dialog.reading": "Reading…",
    "dialog.text": "Text of the issue · external data",
    "dialog.noText": "No text",
    "dialog.cut": "Cut at 65,536 characters: the TO DO keeps this part and says to read the rest on GitHub",
    "dialog.importSection": "Import",
    "dialog.project": "Project",
    "dialog.link": "Link kept",
    "dialog.state": "State",
    "dialog.stateClosed": "closed",
    "dialog.close": "Close",
    "dialog.closedHint": "A closed issue is not imported",
    "problem.empty": "Type a number or a link",
    "problem.invalid": "Not an issue number or link",
    "problem.otherRepo": "This issue belongs to another repository than {repo}",
    "settings.title": "GitHub issues",
    "settings.status": "Label {label} · {count, plural, =0 {nothing to import} one {# to import} other {# to import}}",
    "settings.statusNoCount": "Label {label}",
    "settings.configure": "Configure",
    "settings.useDefault": "Use the default label",
    "settings.dialogTitle": "GitHub issues of {project}",
    "settings.label": "Label of the issues to list",
    "settings.save": "Save",
    "settings.saving": "Saving…",
    "settings.cancel": "Cancel",
    "labelProblem.empty": "Type a label",
    "labelProblem.tooLong": "50 characters at most",
    "labelProblem.comma": "One label, without a comma",
    "error.notConfigured": "This project does not open pull requests on GitHub",
    "error.forbidden": "Your account cannot manage this project",
    "error.signIn": "Sign in to read the issues",
    "error.unavailable": "GitHub did not answer",
    "error.busy": "Too many requests at once, try again",
    "error.notFound": "No such issue in this repository",
    "error.closed": "This issue is closed",
    "error.invalidLabel": "This label cannot be used",
    "error.generic": "Something went wrong",
    importAndPlan: "Import and plan…",
    planHint: "Opens the TO DO: send it to the orchestrator from there to plan it",
    "notice.disabled": "Issues are off for this project",
    off: "Issues are off for this project",
    switchOn: "Switch on",
    hiddenCount: "{count, plural, one {# hidden issue} other {# hidden issues}}",
    reviewHidden: "Review",
    "hidden.title": "Hidden issues of {project}",
    "hidden.description": "Issues you asked not to suggest again. Show one again to see it in the list.",
    "hidden.empty": "No hidden issue",
    "hidden.untitled": "Issue #{number}",
    "hidden.show": "Show again",
    "hidden.shown": "#{number} is suggested again",
    "settings.statusOff": "Off · label {label}",
    "settings.switchOff": "Switch off for this project",
    "settings.switchOn": "Switch on for this project",
    "settings.reviewHidden": "Review hidden issues ({count})",
    "error.disabled": "Issues are off for this project"
  },
  fr: {
    "widget.title": "Issues",
    "widget.description": "Les issues ouvertes du dépôt GitHub du projet qui portent son label, chacune importée en idée TO DO d'un clic.",
    chooseProject: "Choisis un projet",
    chooseProjectOption: "Choisir un projet",
    selectProject: "Projet de la pile Git",
    loading: "Lecture des issues…",
    empty: "Aucune issue ouverte au label {label}",
    importByNumber: "Importer une issue par son numéro…",
    refresh: "Rafraîchir",
    more: "Plus",
    import: "Importer en TODO",
    importing: "Import…",
    openTodo: "Ouvrir la TODO",
    readText: "Lire le texte",
    openOnGitHub: "Ouvrir sur GitHub",
    openPullRequest: "Ouvrir la PR #{number}",
    copyLink: "Copier le lien",
    dismiss: "Ne plus proposer",
    "chip.todo": "TODO",
    "chip.pr": "PR #{number}",
    "notice.imported": "Importée en TODO #{id}",
    "notice.known": "Déjà la TODO #{id}",
    "notice.copied": "Lien copié",
    "notice.copyFailed": "Le lien n'a pas pu être copié",
    "notice.dismissed": "#{number} ne sera plus proposée",
    deletedAuthor: "compte supprimé",
    "dialog.lookupTitle": "Importer une issue",
    "dialog.lookupLabel": "Numéro ou lien de l'issue",
    "dialog.lookupPlaceholder": "212, #212 ou un lien GitHub",
    "dialog.read": "Lire",
    "dialog.reading": "Lecture…",
    "dialog.text": "Texte de l'issue · donnée externe",
    "dialog.noText": "Aucun texte",
    "dialog.cut": "Coupé à 65 536 caractères : la TODO garde cette partie et dit de lire la suite sur GitHub",
    "dialog.importSection": "Import",
    "dialog.project": "Projet",
    "dialog.link": "Lien gardé",
    "dialog.state": "État",
    "dialog.stateClosed": "fermée",
    "dialog.close": "Fermer",
    "dialog.closedHint": "Une issue fermée ne s'importe pas",
    "problem.empty": "Tape un numéro ou un lien",
    "problem.invalid": "Ce n'est ni un numéro ni un lien d'issue",
    "problem.otherRepo": "Cette issue appartient à un autre dépôt que {repo}",
    "settings.title": "Issues GitHub",
    "settings.status": "Label {label} · {count, plural, =0 {rien à importer} one {# à importer} other {# à importer}}",
    "settings.statusNoCount": "Label {label}",
    "settings.configure": "Configurer",
    "settings.useDefault": "Revenir au label par défaut",
    "settings.dialogTitle": "Issues GitHub de {project}",
    "settings.label": "Label des issues à lister",
    "settings.save": "Enregistrer",
    "settings.saving": "Enregistrement…",
    "settings.cancel": "Annuler",
    "labelProblem.empty": "Tape un label",
    "labelProblem.tooLong": "50 caractères au plus",
    "labelProblem.comma": "Un seul label, sans virgule",
    "error.notConfigured": "Ce projet n'ouvre pas de pull requests sur GitHub",
    "error.forbidden": "Ton compte ne peut pas gérer ce projet",
    "error.signIn": "Connecte-toi pour lire les issues",
    "error.unavailable": "GitHub n'a pas répondu",
    "error.busy": "Trop de requêtes à la fois, réessaie",
    "error.notFound": "Aucune issue de ce numéro dans ce dépôt",
    "error.closed": "Cette issue est fermée",
    "error.invalidLabel": "Ce label n'est pas utilisable",
    "error.generic": "Quelque chose n'a pas marché",
    importAndPlan: "Importer et planifier…",
    planHint: "Ouvre la TO DO : envoyez-la à l'orchestrateur depuis là pour la planifier",
    "notice.disabled": "Les issues sont désactivées pour ce projet",
    off: "Les issues sont désactivées pour ce projet",
    switchOn: "Activer",
    hiddenCount: "{count, plural, one {# issue masquée} other {# issues masquées}}",
    reviewHidden: "Revoir",
    "hidden.title": "Issues masquées de {project}",
    "hidden.description": "Les issues que vous avez demandé de ne plus suggérer. Réaffichez-en une pour la revoir dans la liste.",
    "hidden.empty": "Aucune issue masquée",
    "hidden.untitled": "Issue #{number}",
    "hidden.show": "Réafficher",
    "hidden.shown": "#{number} est de nouveau suggérée",
    "settings.statusOff": "Désactivé · label {label}",
    "settings.switchOff": "Désactiver pour ce projet",
    "settings.switchOn": "Activer pour ce projet",
    "settings.reviewHidden": "Revoir les issues masquées ({count})",
    "error.disabled": "Les issues sont désactivées pour ce projet"
  },
  de: {
    "widget.title": "Issues",
    "widget.description": "Die offenen Issues des GitHub-Repositorys des Projekts mit seinem Label, jedes per Klick als TO-DO-Idee importierbar.",
    chooseProject: "Projekt wählen",
    chooseProjectOption: "Projekt wählen",
    selectProject: "Projekt des Git-Stapels",
    loading: "Issues werden gelesen…",
    empty: "Kein offenes Issue mit dem Label {label}",
    importByNumber: "Issue über seine Nummer importieren…",
    refresh: "Aktualisieren",
    more: "Mehr",
    import: "Als TO DO importieren",
    importing: "Wird importiert…",
    openTodo: "TO DO öffnen",
    readText: "Text lesen",
    openOnGitHub: "Auf GitHub öffnen",
    openPullRequest: "Pull Request #{number} öffnen",
    copyLink: "Link kopieren",
    dismiss: "Nicht mehr vorschlagen",
    "chip.todo": "TO DO",
    "chip.pr": "PR #{number}",
    "notice.imported": "Als TO DO #{id} importiert",
    "notice.known": "Bereits TO DO #{id}",
    "notice.copied": "Link kopiert",
    "notice.copyFailed": "Der Link konnte nicht kopiert werden",
    "notice.dismissed": "#{number} wird nicht mehr vorgeschlagen",
    deletedAuthor: "gelöschtes Konto",
    "dialog.lookupTitle": "Issue importieren",
    "dialog.lookupLabel": "Nummer oder Link des Issues",
    "dialog.lookupPlaceholder": "212, #212 oder ein GitHub-Link",
    "dialog.read": "Lesen",
    "dialog.reading": "Wird gelesen…",
    "dialog.text": "Text des Issues · externe Daten",
    "dialog.noText": "Kein Text",
    "dialog.cut": "Bei 65.536 Zeichen gekürzt: Das TO DO behält diesen Teil und verweist für den Rest auf GitHub",
    "dialog.importSection": "Import",
    "dialog.project": "Projekt",
    "dialog.link": "Link bleibt erhalten",
    "dialog.state": "Status",
    "dialog.stateClosed": "geschlossen",
    "dialog.close": "Schließen",
    "dialog.closedHint": "Ein geschlossenes Issue wird nicht importiert",
    "problem.empty": "Gib eine Nummer oder einen Link ein",
    "problem.invalid": "Keine Issue-Nummer und kein Issue-Link",
    "problem.otherRepo": "Dieses Issue gehört zu einem anderen Repository als {repo}",
    "settings.title": "GitHub-Issues",
    "settings.status": "Label {label} · {count, plural, =0 {nichts zu importieren} one {# zu importieren} other {# zu importieren}}",
    "settings.statusNoCount": "Label {label}",
    "settings.configure": "Konfigurieren",
    "settings.useDefault": "Standard-Label verwenden",
    "settings.dialogTitle": "GitHub-Issues von {project}",
    "settings.label": "Label der aufzulistenden Issues",
    "settings.save": "Speichern",
    "settings.saving": "Wird gespeichert…",
    "settings.cancel": "Abbrechen",
    "labelProblem.empty": "Gib ein Label ein",
    "labelProblem.tooLong": "Höchstens 50 Zeichen",
    "labelProblem.comma": "Ein einzelnes Label, ohne Komma",
    "error.notConfigured": "Dieses Projekt öffnet keine Pull Requests auf GitHub",
    "error.forbidden": "Dein Konto kann dieses Projekt nicht verwalten",
    "error.signIn": "Melde dich an, um die Issues zu lesen",
    "error.unavailable": "GitHub hat nicht geantwortet",
    "error.busy": "Zu viele Anfragen auf einmal, versuche es erneut",
    "error.notFound": "Kein solches Issue in diesem Repository",
    "error.closed": "Dieses Issue ist geschlossen",
    "error.invalidLabel": "Dieses Label kann nicht verwendet werden",
    "error.generic": "Etwas ist schiefgelaufen",
    importAndPlan: "Importieren und planen…",
    planHint: "Öffnet das TO DO: Sende es von dort an den Orchestrator, um es zu planen",
    "notice.disabled": "Issues sind für dieses Projekt ausgeschaltet",
    off: "Issues sind für dieses Projekt ausgeschaltet",
    switchOn: "Einschalten",
    hiddenCount: "{count, plural, one {# ausgeblendetes Issue} other {# ausgeblendete Issues}}",
    reviewHidden: "Durchsehen",
    "hidden.title": "Ausgeblendete Issues von {project}",
    "hidden.description": "Issues, die nicht mehr vorgeschlagen werden sollen. Blende eines wieder ein, um es in der Liste zu sehen.",
    "hidden.empty": "Kein ausgeblendetes Issue",
    "hidden.untitled": "Issue #{number}",
    "hidden.show": "Wieder einblenden",
    "hidden.shown": "#{number} wird wieder vorgeschlagen",
    "settings.statusOff": "Aus · Label {label}",
    "settings.switchOff": "Für dieses Projekt ausschalten",
    "settings.switchOn": "Für dieses Projekt einschalten",
    "settings.reviewHidden": "Ausgeblendete Issues durchsehen ({count})",
    "error.disabled": "Issues sind für dieses Projekt ausgeschaltet"
  },
  es: {
    "widget.title": "Incidencias",
    "widget.description": "Las incidencias abiertas del repositorio de GitHub del proyecto que llevan su etiqueta; cada una se importa como idea TO DO con un clic.",
    chooseProject: "Elige un proyecto",
    chooseProjectOption: "Elige un proyecto",
    selectProject: "Proyecto de la pila Git",
    loading: "Leyendo las incidencias…",
    empty: "Ninguna incidencia abierta con la etiqueta {label}",
    importByNumber: "Importar una incidencia por su número…",
    refresh: "Actualizar",
    more: "Más",
    import: "Importar como TO DO",
    importing: "Importando…",
    openTodo: "Abrir el TO DO",
    readText: "Leer el texto",
    openOnGitHub: "Abrir en GitHub",
    openPullRequest: "Abrir la pull request #{number}",
    copyLink: "Copiar el enlace",
    dismiss: "No volver a sugerir",
    "chip.todo": "TO DO",
    "chip.pr": "PR #{number}",
    "notice.imported": "Importada como TO DO #{id}",
    "notice.known": "Ya es el TO DO #{id}",
    "notice.copied": "Enlace copiado",
    "notice.copyFailed": "No se pudo copiar el enlace",
    "notice.dismissed": "No se volverá a sugerir la #{number}",
    deletedAuthor: "cuenta eliminada",
    "dialog.lookupTitle": "Importar una incidencia",
    "dialog.lookupLabel": "Número o enlace de la incidencia",
    "dialog.lookupPlaceholder": "212, #212 o un enlace de GitHub",
    "dialog.read": "Leer",
    "dialog.reading": "Leyendo…",
    "dialog.text": "Texto de la incidencia · datos externos",
    "dialog.noText": "Sin texto",
    "dialog.cut": "Cortado a los 65 536 caracteres: el TO DO conserva esta parte e indica leer el resto en GitHub",
    "dialog.importSection": "Importación",
    "dialog.project": "Proyecto",
    "dialog.link": "Enlace conservado",
    "dialog.state": "Estado",
    "dialog.stateClosed": "cerrada",
    "dialog.close": "Cerrar",
    "dialog.closedHint": "Una incidencia cerrada no se importa",
    "problem.empty": "Escribe un número o un enlace",
    "problem.invalid": "No es un número ni un enlace de incidencia",
    "problem.otherRepo": "Esta incidencia pertenece a otro repositorio distinto de {repo}",
    "settings.title": "Incidencias de GitHub",
    "settings.status": "Etiqueta {label} · {count, plural, =0 {nada que importar} one {# por importar} other {# por importar}}",
    "settings.statusNoCount": "Etiqueta {label}",
    "settings.configure": "Configurar",
    "settings.useDefault": "Usar la etiqueta predeterminada",
    "settings.dialogTitle": "Incidencias de GitHub de {project}",
    "settings.label": "Etiqueta de las incidencias que se listan",
    "settings.save": "Guardar",
    "settings.saving": "Guardando…",
    "settings.cancel": "Cancelar",
    "labelProblem.empty": "Escribe una etiqueta",
    "labelProblem.tooLong": "50 caracteres como máximo",
    "labelProblem.comma": "Una sola etiqueta, sin coma",
    "error.notConfigured": "Este proyecto no abre pull requests en GitHub",
    "error.forbidden": "Tu cuenta no puede gestionar este proyecto",
    "error.signIn": "Inicia sesión para leer las incidencias",
    "error.unavailable": "GitHub no respondió",
    "error.busy": "Demasiadas solicitudes a la vez, inténtalo de nuevo",
    "error.notFound": "No existe esa incidencia en este repositorio",
    "error.closed": "Esta incidencia está cerrada",
    "error.invalidLabel": "Esta etiqueta no se puede usar",
    "error.generic": "Algo salió mal",
    importAndPlan: "Importar y planificar…",
    planHint: "Abre el TO DO: envíalo desde ahí al orquestador para planificarlo",
    "notice.disabled": "Las incidencias están desactivadas en este proyecto",
    off: "Las incidencias están desactivadas en este proyecto",
    switchOn: "Activar",
    hiddenCount: "{count, plural, one {# incidencia oculta} other {# incidencias ocultas}}",
    reviewHidden: "Revisar",
    "hidden.title": "Incidencias ocultas de {project}",
    "hidden.description": "Incidencias que pediste no volver a sugerir. Vuelve a mostrar una para verla en la lista.",
    "hidden.empty": "Ninguna incidencia oculta",
    "hidden.untitled": "Incidencia #{number}",
    "hidden.show": "Volver a mostrar",
    "hidden.shown": "La #{number} se vuelve a sugerir",
    "settings.statusOff": "Desactivado · etiqueta {label}",
    "settings.switchOff": "Desactivar en este proyecto",
    "settings.switchOn": "Activar en este proyecto",
    "settings.reviewHidden": "Revisar las incidencias ocultas ({count})",
    "error.disabled": "Las incidencias están desactivadas en este proyecto"
  },
  it: {
    "widget.title": "Issue",
    "widget.description": "Le issue aperte del repository GitHub del progetto che hanno la sua etichetta, ognuna importabile come idea TO DO con un clic.",
    chooseProject: "Scegli un progetto",
    chooseProjectOption: "Scegli un progetto",
    selectProject: "Progetto dello stack Git",
    loading: "Lettura delle issue…",
    empty: "Nessuna issue aperta con l’etichetta {label}",
    importByNumber: "Importa una issue dal suo numero…",
    refresh: "Aggiorna",
    more: "Altro",
    import: "Importa come TO DO",
    importing: "Importazione…",
    openTodo: "Apri il TO DO",
    readText: "Leggi il testo",
    openOnGitHub: "Apri su GitHub",
    openPullRequest: "Apri la pull request #{number}",
    copyLink: "Copia il link",
    dismiss: "Non suggerire più",
    "chip.todo": "TO DO",
    "chip.pr": "PR #{number}",
    "notice.imported": "Importata come TO DO #{id}",
    "notice.known": "Già TO DO #{id}",
    "notice.copied": "Link copiato",
    "notice.copyFailed": "Impossibile copiare il link",
    "notice.dismissed": "La #{number} non verrà più suggerita",
    deletedAuthor: "account eliminato",
    "dialog.lookupTitle": "Importa una issue",
    "dialog.lookupLabel": "Numero o link della issue",
    "dialog.lookupPlaceholder": "212, #212 o un link GitHub",
    "dialog.read": "Leggi",
    "dialog.reading": "Lettura…",
    "dialog.text": "Testo della issue · dati esterni",
    "dialog.noText": "Nessun testo",
    "dialog.cut": "Tagliato a 65.536 caratteri: il TO DO conserva questa parte e dice di leggere il resto su GitHub",
    "dialog.importSection": "Importazione",
    "dialog.project": "Progetto",
    "dialog.link": "Link conservato",
    "dialog.state": "Stato",
    "dialog.stateClosed": "chiusa",
    "dialog.close": "Chiudi",
    "dialog.closedHint": "Una issue chiusa non viene importata",
    "problem.empty": "Scrivi un numero o un link",
    "problem.invalid": "Non è un numero né un link di issue",
    "problem.otherRepo": "Questa issue appartiene a un repository diverso da {repo}",
    "settings.title": "Issue GitHub",
    "settings.status": "Etichetta {label} · {count, plural, =0 {niente da importare} one {# da importare} other {# da importare}}",
    "settings.statusNoCount": "Etichetta {label}",
    "settings.configure": "Configura",
    "settings.useDefault": "Usa l’etichetta predefinita",
    "settings.dialogTitle": "Issue GitHub di {project}",
    "settings.label": "Etichetta delle issue da elencare",
    "settings.save": "Salva",
    "settings.saving": "Salvataggio…",
    "settings.cancel": "Annulla",
    "labelProblem.empty": "Scrivi un’etichetta",
    "labelProblem.tooLong": "Al massimo 50 caratteri",
    "labelProblem.comma": "Una sola etichetta, senza virgola",
    "error.notConfigured": "Questo progetto non apre pull request su GitHub",
    "error.forbidden": "Il tuo account non può gestire questo progetto",
    "error.signIn": "Accedi per leggere le issue",
    "error.unavailable": "GitHub non ha risposto",
    "error.busy": "Troppe richieste contemporanee, riprova",
    "error.notFound": "Questa issue non esiste in questo repository",
    "error.closed": "Questa issue è chiusa",
    "error.invalidLabel": "Questa etichetta non può essere usata",
    "error.generic": "Qualcosa è andato storto",
    importAndPlan: "Importa e pianifica…",
    planHint: "Apre il TO DO: da lì invialo all’orchestratore per pianificarlo",
    "notice.disabled": "Le issue sono disattivate per questo progetto",
    off: "Le issue sono disattivate per questo progetto",
    switchOn: "Attiva",
    hiddenCount: "{count, plural, one {# issue nascosta} other {# issue nascoste}}",
    reviewHidden: "Rivedi",
    "hidden.title": "Issue nascoste di {project}",
    "hidden.description": "Issue che hai chiesto di non suggerire più. Mostrane di nuovo una per vederla nell’elenco.",
    "hidden.empty": "Nessuna issue nascosta",
    "hidden.untitled": "Issue #{number}",
    "hidden.show": "Mostra di nuovo",
    "hidden.shown": "La #{number} viene di nuovo suggerita",
    "settings.statusOff": "Disattivato · etichetta {label}",
    "settings.switchOff": "Disattiva per questo progetto",
    "settings.switchOn": "Attiva per questo progetto",
    "settings.reviewHidden": "Rivedi le issue nascoste ({count})",
    "error.disabled": "Le issue sono disattivate per questo progetto"
  },
  ja: {
    "widget.title": "Issue",
    "widget.description": "プロジェクトのGitHubリポジトリで、指定のラベルが付いた未解決のIssue。クリックするとTO DOのアイデアとして取り込めます。",
    chooseProject: "プロジェクトを選択",
    chooseProjectOption: "プロジェクトを選択",
    selectProject: "Gitスタックのプロジェクト",
    loading: "Issueを読み込み中…",
    empty: "ラベル{label}の付いた未解決のIssueはありません",
    importByNumber: "番号を指定してIssueを取り込む…",
    refresh: "更新",
    more: "その他",
    import: "TO DOとして取り込む",
    importing: "取り込み中…",
    openTodo: "TO DOを開く",
    readText: "本文を読む",
    openOnGitHub: "GitHubで開く",
    openPullRequest: "プルリクエスト#{number}を開く",
    copyLink: "リンクをコピー",
    dismiss: "今後は提案しない",
    "chip.todo": "TO DO",
    "chip.pr": "PR #{number}",
    "notice.imported": "TO DO #{id}として取り込みました",
    "notice.known": "すでにTO DO #{id}です",
    "notice.copied": "リンクをコピーしました",
    "notice.copyFailed": "リンクをコピーできませんでした",
    "notice.dismissed": "#{number}は今後提案されません",
    deletedAuthor: "削除されたアカウント",
    "dialog.lookupTitle": "Issueを取り込む",
    "dialog.lookupLabel": "Issueの番号またはリンク",
    "dialog.lookupPlaceholder": "212、#212、またはGitHubのリンク",
    "dialog.read": "読み込む",
    "dialog.reading": "読み込み中…",
    "dialog.text": "Issueの本文 · 外部データ",
    "dialog.noText": "本文なし",
    "dialog.cut": "65,536文字で切り詰めました。TO DOにはこの部分を残し、続きはGitHubで読むよう記載します",
    "dialog.importSection": "取り込み",
    "dialog.project": "プロジェクト",
    "dialog.link": "保持するリンク",
    "dialog.state": "状態",
    "dialog.stateClosed": "クローズ済み",
    "dialog.close": "閉じる",
    "dialog.closedHint": "クローズ済みのIssueは取り込みません",
    "problem.empty": "番号またはリンクを入力してください",
    "problem.invalid": "Issueの番号でもリンクでもありません",
    "problem.otherRepo": "このIssueは{repo}とは別のリポジトリのものです",
    "settings.title": "GitHubのIssue",
    "settings.status": "ラベル {label} · {count, plural, =0 {取り込むものなし} other {取り込み対象 #件}}",
    "settings.statusNoCount": "ラベル {label}",
    "settings.configure": "設定",
    "settings.useDefault": "既定のラベルを使う",
    "settings.dialogTitle": "{project}のGitHub Issue",
    "settings.label": "一覧に表示するIssueのラベル",
    "settings.save": "保存",
    "settings.saving": "保存中…",
    "settings.cancel": "キャンセル",
    "labelProblem.empty": "ラベルを入力してください",
    "labelProblem.tooLong": "50文字以内にしてください",
    "labelProblem.comma": "ラベルは1つだけ、カンマなしで入力してください",
    "error.notConfigured": "このプロジェクトはGitHubでプルリクエストを作成しません",
    "error.forbidden": "あなたのアカウントではこのプロジェクトを管理できません",
    "error.signIn": "Issueを読むにはサインインしてください",
    "error.unavailable": "GitHubから応答がありませんでした",
    "error.busy": "リクエストが多すぎます。もう一度お試しください",
    "error.notFound": "このリポジトリにそのIssueはありません",
    "error.closed": "このIssueはクローズ済みです",
    "error.invalidLabel": "このラベルは使えません",
    "error.generic": "問題が発生しました",
    importAndPlan: "取り込んで計画…",
    planHint: "TO DOを開きます。そこからオーケストレーターに送って計画します",
    "notice.disabled": "このプロジェクトではIssueがオフです",
    off: "このプロジェクトではIssueがオフです",
    switchOn: "オンにする",
    hiddenCount: "{count, plural, other {非表示のIssue #件}}",
    reviewHidden: "確認",
    "hidden.title": "{project}の非表示のIssue",
    "hidden.description": "今後提案しないように設定したIssueです。再表示すると一覧に戻ります。",
    "hidden.empty": "非表示のIssueはありません",
    "hidden.untitled": "Issue #{number}",
    "hidden.show": "再表示",
    "hidden.shown": "#{number}が再び提案されます",
    "settings.statusOff": "オフ · ラベル {label}",
    "settings.switchOff": "このプロジェクトでオフにする",
    "settings.switchOn": "このプロジェクトでオンにする",
    "settings.reviewHidden": "非表示のIssueを確認({count})",
    "error.disabled": "このプロジェクトではIssueがオフです"
  },
  ko: {
    "widget.title": "이슈",
    "widget.description": "프로젝트의 GitHub 저장소에서 지정된 라벨이 붙은 열린 이슈입니다. 클릭하면 TO DO 아이디어로 가져옵니다.",
    chooseProject: "프로젝트 선택",
    chooseProjectOption: "프로젝트 선택",
    selectProject: "Git 스택의 프로젝트",
    loading: "이슈를 읽는 중…",
    empty: "라벨 {label}이(가) 붙은 열린 이슈가 없습니다",
    importByNumber: "번호로 이슈 가져오기…",
    refresh: "새로 고침",
    more: "더 보기",
    import: "TO DO로 가져오기",
    importing: "가져오는 중…",
    openTodo: "TO DO 열기",
    readText: "본문 읽기",
    openOnGitHub: "GitHub에서 열기",
    openPullRequest: "풀 리퀘스트 #{number} 열기",
    copyLink: "링크 복사",
    dismiss: "다시 제안하지 않기",
    "chip.todo": "TO DO",
    "chip.pr": "PR #{number}",
    "notice.imported": "TO DO #{id}(으)로 가져왔습니다",
    "notice.known": "이미 TO DO #{id}입니다",
    "notice.copied": "링크를 복사했습니다",
    "notice.copyFailed": "링크를 복사할 수 없습니다",
    "notice.dismissed": "#{number}은(는) 다시 제안되지 않습니다",
    deletedAuthor: "삭제된 계정",
    "dialog.lookupTitle": "이슈 가져오기",
    "dialog.lookupLabel": "이슈 번호 또는 링크",
    "dialog.lookupPlaceholder": "212, #212 또는 GitHub 링크",
    "dialog.read": "읽기",
    "dialog.reading": "읽는 중…",
    "dialog.text": "이슈 본문 · 외부 데이터",
    "dialog.noText": "본문 없음",
    "dialog.cut": "65,536자에서 잘렸습니다. TO DO에는 이 부분만 남고 나머지는 GitHub에서 읽도록 안내합니다",
    "dialog.importSection": "가져오기",
    "dialog.project": "프로젝트",
    "dialog.link": "유지되는 링크",
    "dialog.state": "상태",
    "dialog.stateClosed": "닫힘",
    "dialog.close": "닫기",
    "dialog.closedHint": "닫힌 이슈는 가져오지 않습니다",
    "problem.empty": "번호나 링크를 입력하세요",
    "problem.invalid": "이슈 번호나 링크가 아닙니다",
    "problem.otherRepo": "이 이슈는 {repo}이(가) 아닌 다른 저장소에 속합니다",
    "settings.title": "GitHub 이슈",
    "settings.status": "라벨 {label} · {count, plural, =0 {가져올 이슈 없음} other {가져올 이슈 #개}}",
    "settings.statusNoCount": "라벨 {label}",
    "settings.configure": "설정",
    "settings.useDefault": "기본 라벨 사용",
    "settings.dialogTitle": "{project}의 GitHub 이슈",
    "settings.label": "목록에 표시할 이슈의 라벨",
    "settings.save": "저장",
    "settings.saving": "저장 중…",
    "settings.cancel": "취소",
    "labelProblem.empty": "라벨을 입력하세요",
    "labelProblem.tooLong": "최대 50자입니다",
    "labelProblem.comma": "쉼표 없이 라벨 하나만 입력하세요",
    "error.notConfigured": "이 프로젝트는 GitHub에서 풀 리퀘스트를 열지 않습니다",
    "error.forbidden": "내 계정으로는 이 프로젝트를 관리할 수 없습니다",
    "error.signIn": "이슈를 읽으려면 로그인하세요",
    "error.unavailable": "GitHub에서 응답이 없습니다",
    "error.busy": "요청이 한꺼번에 너무 많습니다. 다시 시도하세요",
    "error.notFound": "이 저장소에 해당 이슈가 없습니다",
    "error.closed": "이 이슈는 닫혔습니다",
    "error.invalidLabel": "이 라벨은 사용할 수 없습니다",
    "error.generic": "문제가 발생했습니다",
    importAndPlan: "가져와서 계획하기…",
    planHint: "TO DO를 엽니다. 거기서 오케스트레이터에 보내 계획하세요",
    "notice.disabled": "이 프로젝트에서는 이슈가 꺼져 있습니다",
    off: "이 프로젝트에서는 이슈가 꺼져 있습니다",
    switchOn: "켜기",
    hiddenCount: "{count, plural, other {숨긴 이슈 #개}}",
    reviewHidden: "검토",
    "hidden.title": "{project}의 숨긴 이슈",
    "hidden.description": "다시 제안하지 않도록 한 이슈입니다. 다시 표시하면 목록에 나타납니다.",
    "hidden.empty": "숨긴 이슈 없음",
    "hidden.untitled": "이슈 #{number}",
    "hidden.show": "다시 표시",
    "hidden.shown": "#{number}이(가) 다시 제안됩니다",
    "settings.statusOff": "꺼짐 · 라벨 {label}",
    "settings.switchOff": "이 프로젝트에서 끄기",
    "settings.switchOn": "이 프로젝트에서 켜기",
    "settings.reviewHidden": "숨긴 이슈 검토({count})",
    "error.disabled": "이 프로젝트에서는 이슈가 꺼져 있습니다"
  },
  nl: {
    "widget.title": "Issues",
    "widget.description": "De open issues van de GitHub-repository van het project met het bijbehorende label, elk met één klik te importeren als TO DO-idee.",
    chooseProject: "Kies een project",
    chooseProjectOption: "Kies een project",
    selectProject: "Project van de Git-stapel",
    loading: "Issues worden gelezen…",
    empty: "Geen open issue met het label {label}",
    importByNumber: "Een issue importeren op nummer…",
    refresh: "Vernieuwen",
    more: "Meer",
    import: "Importeren als TO DO",
    importing: "Importeren…",
    openTodo: "TO DO openen",
    readText: "Tekst lezen",
    openOnGitHub: "Openen op GitHub",
    openPullRequest: "Pull request #{number} openen",
    copyLink: "Link kopiëren",
    dismiss: "Niet meer voorstellen",
    "chip.todo": "TO DO",
    "chip.pr": "PR #{number}",
    "notice.imported": "Geïmporteerd als TO DO #{id}",
    "notice.known": "Al TO DO #{id}",
    "notice.copied": "Link gekopieerd",
    "notice.copyFailed": "De link kon niet worden gekopieerd",
    "notice.dismissed": "#{number} wordt niet meer voorgesteld",
    deletedAuthor: "verwijderd account",
    "dialog.lookupTitle": "Een issue importeren",
    "dialog.lookupLabel": "Nummer of link van het issue",
    "dialog.lookupPlaceholder": "212, #212 of een GitHub-link",
    "dialog.read": "Lezen",
    "dialog.reading": "Lezen…",
    "dialog.text": "Tekst van het issue · externe gegevens",
    "dialog.noText": "Geen tekst",
    "dialog.cut": "Afgekapt op 65.536 tekens: de TO DO bewaart dit deel en verwijst voor de rest naar GitHub",
    "dialog.importSection": "Import",
    "dialog.project": "Project",
    "dialog.link": "Link bewaard",
    "dialog.state": "Status",
    "dialog.stateClosed": "gesloten",
    "dialog.close": "Sluiten",
    "dialog.closedHint": "Een gesloten issue wordt niet geïmporteerd",
    "problem.empty": "Typ een nummer of een link",
    "problem.invalid": "Geen nummer of link van een issue",
    "problem.otherRepo": "Dit issue hoort bij een andere repository dan {repo}",
    "settings.title": "GitHub-issues",
    "settings.status": "Label {label} · {count, plural, =0 {niets te importeren} one {# te importeren} other {# te importeren}}",
    "settings.statusNoCount": "Label {label}",
    "settings.configure": "Instellen",
    "settings.useDefault": "Het standaardlabel gebruiken",
    "settings.dialogTitle": "GitHub-issues van {project}",
    "settings.label": "Label van de te tonen issues",
    "settings.save": "Opslaan",
    "settings.saving": "Opslaan…",
    "settings.cancel": "Annuleren",
    "labelProblem.empty": "Typ een label",
    "labelProblem.tooLong": "Maximaal 50 tekens",
    "labelProblem.comma": "Eén label, zonder komma",
    "error.notConfigured": "Dit project opent geen pull requests op GitHub",
    "error.forbidden": "Je account kan dit project niet beheren",
    "error.signIn": "Meld je aan om de issues te lezen",
    "error.unavailable": "GitHub heeft niet geantwoord",
    "error.busy": "Te veel verzoeken tegelijk, probeer het opnieuw",
    "error.notFound": "Dit issue bestaat niet in deze repository",
    "error.closed": "Dit issue is gesloten",
    "error.invalidLabel": "Dit label kan niet worden gebruikt",
    "error.generic": "Er is iets misgegaan",
    importAndPlan: "Importeren en plannen…",
    planHint: "Opent de TO DO: stuur die van daaruit naar de orchestrator om hem te plannen",
    "notice.disabled": "Issues staan uit voor dit project",
    off: "Issues staan uit voor dit project",
    switchOn: "Inschakelen",
    hiddenCount: "{count, plural, one {# verborgen issue} other {# verborgen issues}}",
    reviewHidden: "Bekijken",
    "hidden.title": "Verborgen issues van {project}",
    "hidden.description": "Issues die je niet meer voorgesteld wilde krijgen. Toon er een opnieuw om die in de lijst te zien.",
    "hidden.empty": "Geen verborgen issue",
    "hidden.untitled": "Issue #{number}",
    "hidden.show": "Opnieuw tonen",
    "hidden.shown": "#{number} wordt weer voorgesteld",
    "settings.statusOff": "Uit · label {label}",
    "settings.switchOff": "Uitschakelen voor dit project",
    "settings.switchOn": "Inschakelen voor dit project",
    "settings.reviewHidden": "Verborgen issues bekijken ({count})",
    "error.disabled": "Issues staan uit voor dit project"
  },
  pl: {
    "widget.title": "Zgłoszenia",
    "widget.description": "Otwarte zgłoszenia repozytorium GitHub projektu z jego etykietą, każde importowane jednym kliknięciem jako pomysł TO DO.",
    chooseProject: "Wybierz projekt",
    chooseProjectOption: "Wybierz projekt",
    selectProject: "Projekt stosu Git",
    loading: "Wczytywanie zgłoszeń…",
    empty: "Brak otwartych zgłoszeń z etykietą {label}",
    importByNumber: "Importuj zgłoszenie po numerze…",
    refresh: "Odśwież",
    more: "Więcej",
    import: "Importuj jako TO DO",
    importing: "Importowanie…",
    openTodo: "Otwórz TO DO",
    readText: "Przeczytaj treść",
    openOnGitHub: "Otwórz na GitHubie",
    openPullRequest: "Otwórz pull request #{number}",
    copyLink: "Kopiuj link",
    dismiss: "Nie proponuj więcej",
    "chip.todo": "TO DO",
    "chip.pr": "PR #{number}",
    "notice.imported": "Zaimportowano jako TO DO #{id}",
    "notice.known": "To już TO DO #{id}",
    "notice.copied": "Skopiowano link",
    "notice.copyFailed": "Nie udało się skopiować linku",
    "notice.dismissed": "#{number} nie będzie już proponowane",
    deletedAuthor: "usunięte konto",
    "dialog.lookupTitle": "Importuj zgłoszenie",
    "dialog.lookupLabel": "Numer lub link zgłoszenia",
    "dialog.lookupPlaceholder": "212, #212 lub link GitHub",
    "dialog.read": "Wczytaj",
    "dialog.reading": "Wczytywanie…",
    "dialog.text": "Treść zgłoszenia · dane zewnętrzne",
    "dialog.noText": "Brak treści",
    "dialog.cut": "Ucięto na 65 536 znakach: TO DO zachowuje tę część i odsyła po resztę na GitHub",
    "dialog.importSection": "Import",
    "dialog.project": "Projekt",
    "dialog.link": "Zachowany link",
    "dialog.state": "Stan",
    "dialog.stateClosed": "zamknięte",
    "dialog.close": "Zamknij",
    "dialog.closedHint": "Zamknięte zgłoszenie nie jest importowane",
    "problem.empty": "Wpisz numer lub link",
    "problem.invalid": "To nie jest numer ani link zgłoszenia",
    "problem.otherRepo": "To zgłoszenie należy do innego repozytorium niż {repo}",
    "settings.title": "Zgłoszenia GitHub",
    "settings.status": "Etykieta {label} · {count, plural, =0 {nic do zaimportowania} one {# do zaimportowania} few {# do zaimportowania} many {# do zaimportowania} other {# do zaimportowania}}",
    "settings.statusNoCount": "Etykieta {label}",
    "settings.configure": "Skonfiguruj",
    "settings.useDefault": "Użyj domyślnej etykiety",
    "settings.dialogTitle": "Zgłoszenia GitHub projektu {project}",
    "settings.label": "Etykieta wyświetlanych zgłoszeń",
    "settings.save": "Zapisz",
    "settings.saving": "Zapisywanie…",
    "settings.cancel": "Anuluj",
    "labelProblem.empty": "Wpisz etykietę",
    "labelProblem.tooLong": "Najwyżej 50 znaków",
    "labelProblem.comma": "Jedna etykieta, bez przecinka",
    "error.notConfigured": "Ten projekt nie otwiera pull requestów na GitHubie",
    "error.forbidden": "Twoje konto nie może zarządzać tym projektem",
    "error.signIn": "Zaloguj się, aby przeczytać zgłoszenia",
    "error.unavailable": "GitHub nie odpowiedział",
    "error.busy": "Zbyt wiele żądań naraz, spróbuj ponownie",
    "error.notFound": "Nie ma takiego zgłoszenia w tym repozytorium",
    "error.closed": "To zgłoszenie jest zamknięte",
    "error.invalidLabel": "Nie można użyć tej etykiety",
    "error.generic": "Coś poszło nie tak",
    importAndPlan: "Importuj i zaplanuj…",
    planHint: "Otwiera TO DO: wyślij je stamtąd do orkiestratora, aby je zaplanować",
    "notice.disabled": "Zgłoszenia są wyłączone w tym projekcie",
    off: "Zgłoszenia są wyłączone w tym projekcie",
    switchOn: "Włącz",
    hiddenCount: "{count, plural, one {# ukryte zgłoszenie} few {# ukryte zgłoszenia} many {# ukrytych zgłoszeń} other {# ukrytego zgłoszenia}}",
    reviewHidden: "Przejrzyj",
    "hidden.title": "Ukryte zgłoszenia projektu {project}",
    "hidden.description": "Zgłoszenia, których nie chcesz już widzieć w propozycjach. Pokaż któreś ponownie, aby zobaczyć je na liście.",
    "hidden.empty": "Brak ukrytych zgłoszeń",
    "hidden.untitled": "Zgłoszenie #{number}",
    "hidden.show": "Pokaż ponownie",
    "hidden.shown": "#{number} jest znów proponowane",
    "settings.statusOff": "Wyłączone · etykieta {label}",
    "settings.switchOff": "Wyłącz w tym projekcie",
    "settings.switchOn": "Włącz w tym projekcie",
    "settings.reviewHidden": "Przejrzyj ukryte zgłoszenia ({count})",
    "error.disabled": "Zgłoszenia są wyłączone w tym projekcie"
  },
  "pt-BR": {
    "widget.title": "Issues",
    "widget.description": "As issues abertas do repositório GitHub do projeto que têm a etiqueta dele, cada uma importada como ideia de TO DO com um clique.",
    chooseProject: "Escolha um projeto",
    chooseProjectOption: "Escolha um projeto",
    selectProject: "Projeto da pilha Git",
    loading: "Lendo as issues…",
    empty: "Nenhuma issue aberta com a etiqueta {label}",
    importByNumber: "Importar uma issue pelo número…",
    refresh: "Atualizar",
    more: "Mais",
    import: "Importar como TO DO",
    importing: "Importando…",
    openTodo: "Abrir o TO DO",
    readText: "Ler o texto",
    openOnGitHub: "Abrir no GitHub",
    openPullRequest: "Abrir a pull request #{number}",
    copyLink: "Copiar o link",
    dismiss: "Não sugerir mais",
    "chip.todo": "TO DO",
    "chip.pr": "PR #{number}",
    "notice.imported": "Importada como TO DO #{id}",
    "notice.known": "Já é o TO DO #{id}",
    "notice.copied": "Link copiado",
    "notice.copyFailed": "Não foi possível copiar o link",
    "notice.dismissed": "A #{number} não será mais sugerida",
    deletedAuthor: "conta excluída",
    "dialog.lookupTitle": "Importar uma issue",
    "dialog.lookupLabel": "Número ou link da issue",
    "dialog.lookupPlaceholder": "212, #212 ou um link do GitHub",
    "dialog.read": "Ler",
    "dialog.reading": "Lendo…",
    "dialog.text": "Texto da issue · dados externos",
    "dialog.noText": "Sem texto",
    "dialog.cut": "Cortado em 65.536 caracteres: o TO DO guarda esta parte e indica ler o resto no GitHub",
    "dialog.importSection": "Importação",
    "dialog.project": "Projeto",
    "dialog.link": "Link mantido",
    "dialog.state": "Estado",
    "dialog.stateClosed": "fechada",
    "dialog.close": "Fechar",
    "dialog.closedHint": "Uma issue fechada não é importada",
    "problem.empty": "Digite um número ou um link",
    "problem.invalid": "Não é um número nem um link de issue",
    "problem.otherRepo": "Esta issue pertence a outro repositório, diferente de {repo}",
    "settings.title": "Issues do GitHub",
    "settings.status": "Etiqueta {label} · {count, plural, =0 {nada a importar} one {# a importar} other {# a importar}}",
    "settings.statusNoCount": "Etiqueta {label}",
    "settings.configure": "Configurar",
    "settings.useDefault": "Usar a etiqueta padrão",
    "settings.dialogTitle": "Issues do GitHub de {project}",
    "settings.label": "Etiqueta das issues a listar",
    "settings.save": "Salvar",
    "settings.saving": "Salvando…",
    "settings.cancel": "Cancelar",
    "labelProblem.empty": "Digite uma etiqueta",
    "labelProblem.tooLong": "No máximo 50 caracteres",
    "labelProblem.comma": "Uma única etiqueta, sem vírgula",
    "error.notConfigured": "Este projeto não abre pull requests no GitHub",
    "error.forbidden": "Sua conta não pode gerenciar este projeto",
    "error.signIn": "Entre para ler as issues",
    "error.unavailable": "O GitHub não respondeu",
    "error.busy": "Muitas solicitações ao mesmo tempo, tente novamente",
    "error.notFound": "Essa issue não existe neste repositório",
    "error.closed": "Esta issue está fechada",
    "error.invalidLabel": "Esta etiqueta não pode ser usada",
    "error.generic": "Algo deu errado",
    importAndPlan: "Importar e planejar…",
    planHint: "Abre o TO DO: de lá, envie-o ao orquestrador para planejá-lo",
    "notice.disabled": "As issues estão desativadas para este projeto",
    off: "As issues estão desativadas para este projeto",
    switchOn: "Ativar",
    hiddenCount: "{count, plural, one {# issue oculta} other {# issues ocultas}}",
    reviewHidden: "Revisar",
    "hidden.title": "Issues ocultas de {project}",
    "hidden.description": "Issues que você pediu para não sugerir mais. Mostre uma novamente para vê-la na lista.",
    "hidden.empty": "Nenhuma issue oculta",
    "hidden.untitled": "Issue #{number}",
    "hidden.show": "Mostrar novamente",
    "hidden.shown": "A #{number} voltou a ser sugerida",
    "settings.statusOff": "Desativado · etiqueta {label}",
    "settings.switchOff": "Desativar para este projeto",
    "settings.switchOn": "Ativar para este projeto",
    "settings.reviewHidden": "Revisar as issues ocultas ({count})",
    "error.disabled": "As issues estão desativadas para este projeto"
  },
  "zh-CN": {
    "widget.title": "Issue",
    "widget.description": "项目 GitHub 仓库中带有指定标签的未关闭 issue，点击即可导入为 TO DO 想法。",
    chooseProject: "选择项目",
    chooseProjectOption: "选择项目",
    selectProject: "Git 堆栈的项目",
    loading: "正在读取 issue…",
    empty: "没有带 {label} 标签的未关闭 issue",
    importByNumber: "按编号导入 issue…",
    refresh: "刷新",
    more: "更多",
    import: "导入为 TO DO",
    importing: "正在导入…",
    openTodo: "打开 TO DO",
    readText: "阅读正文",
    openOnGitHub: "在 GitHub 上打开",
    openPullRequest: "打开拉取请求 #{number}",
    copyLink: "复制链接",
    dismiss: "不再建议",
    "chip.todo": "TO DO",
    "chip.pr": "PR #{number}",
    "notice.imported": "已导入为 TO DO #{id}",
    "notice.known": "已是 TO DO #{id}",
    "notice.copied": "链接已复制",
    "notice.copyFailed": "无法复制链接",
    "notice.dismissed": "不会再建议 #{number}",
    deletedAuthor: "已删除的账户",
    "dialog.lookupTitle": "导入 issue",
    "dialog.lookupLabel": "Issue 编号或链接",
    "dialog.lookupPlaceholder": "212、#212 或 GitHub 链接",
    "dialog.read": "读取",
    "dialog.reading": "正在读取…",
    "dialog.text": "Issue 正文 · 外部数据",
    "dialog.noText": "无正文",
    "dialog.cut": "已在 65,536 个字符处截断：TO DO 保留此部分，并提示到 GitHub 阅读其余内容",
    "dialog.importSection": "导入",
    "dialog.project": "项目",
    "dialog.link": "保留的链接",
    "dialog.state": "状态",
    "dialog.stateClosed": "已关闭",
    "dialog.close": "关闭",
    "dialog.closedHint": "已关闭的 issue 不会导入",
    "problem.empty": "请输入编号或链接",
    "problem.invalid": "不是 issue 编号或链接",
    "problem.otherRepo": "此 issue 属于 {repo} 以外的仓库",
    "settings.title": "GitHub issue",
    "settings.status": "标签 {label} · {count, plural, =0 {没有可导入的} other {# 个待导入}}",
    "settings.statusNoCount": "标签 {label}",
    "settings.configure": "配置",
    "settings.useDefault": "使用默认标签",
    "settings.dialogTitle": "{project} 的 GitHub issue",
    "settings.label": "要列出的 issue 的标签",
    "settings.save": "保存",
    "settings.saving": "正在保存…",
    "settings.cancel": "取消",
    "labelProblem.empty": "请输入标签",
    "labelProblem.tooLong": "最多 50 个字符",
    "labelProblem.comma": "只能填一个标签，不含逗号",
    "error.notConfigured": "此项目不在 GitHub 上创建拉取请求",
    "error.forbidden": "你的账户无法管理此项目",
    "error.signIn": "登录后即可阅读 issue",
    "error.unavailable": "GitHub 没有响应",
    "error.busy": "同时请求过多，请重试",
    "error.notFound": "此仓库中没有该 issue",
    "error.closed": "此 issue 已关闭",
    "error.invalidLabel": "无法使用此标签",
    "error.generic": "出了点问题",
    importAndPlan: "导入并规划…",
    planHint: "打开 TO DO：从那里发送给协调器进行规划",
    "notice.disabled": "此项目已关闭 issue 功能",
    off: "此项目已关闭 issue 功能",
    switchOn: "开启",
    hiddenCount: "{count, plural, other {# 个已隐藏的 issue}}",
    reviewHidden: "查看",
    "hidden.title": "{project} 的已隐藏 issue",
    "hidden.description": "你要求不再建议的 issue。重新显示后，它会出现在列表中。",
    "hidden.empty": "没有已隐藏的 issue",
    "hidden.untitled": "Issue #{number}",
    "hidden.show": "重新显示",
    "hidden.shown": "将再次建议 #{number}",
    "settings.statusOff": "已关闭 · 标签 {label}",
    "settings.switchOff": "为此项目关闭",
    "settings.switchOn": "为此项目开启",
    "settings.reviewHidden": "查看已隐藏的 issue（{count}）",
    "error.disabled": "此项目已关闭 issue 功能"
  }
};

// src/issues-model.ts
function issuesSignal(payload) {
  if (typeof payload !== "object" || payload === null) return null;
  const { project, todo } = payload;
  return typeof project === "string" && typeof todo === "number" ? { project, todo } : null;
}
function isEnabled(value) {
  return value?.enabled !== false;
}
var MAX_NUMBER = 1e9;
var LABEL_LIMIT = 50;
function parseIssueInput(text, repo) {
  const value = text.trim();
  if (!value) return { problem: "empty" };
  let named = null;
  let digits;
  const url = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/(?:issues|pull)\/(\d+)\/?(?:[?#].*)?$/i.exec(value);
  const ref = /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)#(\d+)$/.exec(value);
  const bare = /^#?(\d+)$/.exec(value);
  if (url) {
    named = url[1];
    digits = url[2];
  } else if (ref) {
    named = ref[1];
    digits = ref[2];
  } else if (bare) digits = bare[1];
  if (digits === void 0) return { problem: "invalid" };
  const number = Number(digits);
  if (!Number.isSafeInteger(number) || number <= 0 || number > MAX_NUMBER) return { problem: "invalid" };
  if (named && repo && named.toLowerCase() !== repo.toLowerCase()) return { problem: "otherRepo" };
  return { number };
}
function sortCandidates(issues) {
  return [...issues.filter((i) => !i.todo), ...issues.filter((i) => i.todo)];
}
function toImport(issues) {
  return issues.filter((i) => !i.todo).length;
}
function labelProblem(label) {
  const value = label.trim();
  if (!value) return "empty";
  if (value.length > LABEL_LIMIT) return "tooLong";
  if (value.includes(",")) return "comma";
  return null;
}
function errorKey(code) {
  switch (code) {
    case "not_configured":
      return "error.notConfigured";
    case "forbidden":
      return "error.forbidden";
    case "sign_in_required":
      return "error.signIn";
    case "unavailable":
      return "error.unavailable";
    case "busy":
      return "error.busy";
    case "issue_not_found":
      return "error.notFound";
    case "issue_closed":
      return "error.closed";
    case "invalid_label":
      return "error.invalidLabel";
    case "disabled":
      return "error.disabled";
    default:
      return "error.generic";
  }
}
function safeHref(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url) ? url : null;
}
var HIDDEN_LIST_FRESH_MS = 6e4;
function shouldRead(front, readAt, now, refusal = null) {
  if (front) return true;
  if (refusal !== null && SETTLED_REFUSALS.has(refusal)) return false;
  return readAt === null || now - readAt >= HIDDEN_LIST_FRESH_MS;
}
var SETTLED_REFUSALS = /* @__PURE__ */ new Set(["not_configured", "disabled"]);
var HIDDEN_LIST_CHECK_MS = HIDDEN_LIST_FRESH_MS / 4;

// src/client.tsx
var t = ui.createTranslator(messages_default);
var Tile2 = ui.Tile;
var Button2 = ui.Button;
var Input2 = ui.Input;
var Label2 = ui.Label;
var Dialog2 = ui.Dialog;
var DialogContent2 = ui.DialogContent;
var DialogTitle2 = ui.DialogTitle;
var DialogDescription2 = ui.DialogDescription;
var DropdownMenu2 = ui.DropdownMenu;
var DropdownMenuTrigger2 = ui.DropdownMenuTrigger;
var DropdownMenuContent2 = ui.DropdownMenuContent;
var DropdownMenuItem2 = ui.DropdownMenuItem;
var NativeViewCover2 = ui.NativeViewCover;
var GitStackProjectPicker2 = ui.GitStackProjectPicker;
var cn2 = ui.cn;
async function call(api, path, init) {
  try {
    const response = await api(path, init ? { method: init.method, headers: { "content-type": "application/json" }, body: JSON.stringify(init.body) } : { cache: "no-store" });
    const json = await response.json().catch(() => null);
    if (!response.ok || !json) return { ok: false, code: json?.error ?? null };
    return { ok: true, value: json };
  } catch {
    return { ok: false, code: null };
  }
}
var query = (project, extra = {}) => new URLSearchParams({ project, ...extra }).toString();
var ICON_BUTTON = "inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1 rounded-md text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 text-muted-foreground hover:bg-muted hover:text-foreground";
var PRIMARY_ICON_BUTTON = "inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1 rounded-md text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 bg-foreground/[0.06] text-foreground hover:bg-foreground/[0.1]";
var CHIP = "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium";
var LABEL_TONE = "bg-sky-500/15 text-sky-700 dark:text-sky-300";
var TODO_TONE = "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
var PR_TONE = "bg-amber-500/15 text-amber-700 dark:text-amber-300";
var MENU_ITEM = "flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 outline-none";
var MENU = "z-50 min-w-44 rounded-lg border border-border bg-popover p-1 text-xs text-popover-foreground shadow-elev-2";
var ISLAND = "rounded-lg bg-foreground/[0.035]";
function Icon({ d, className = "size-3.5" }) {
  return /* @__PURE__ */ createElement("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", className, "aria-hidden": "true" }, /* @__PURE__ */ createElement("path", { d }));
}
var ICONS = {
  import: "M12 4v11M7 10l5 5 5-5M5 20h14",
  todo: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  plus: "M12 5v14M5 12h14",
  refresh: "M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  copy: "M9 9h10v10H9zM5 15V5h10",
  hide: "M6 6l12 12M18 6L6 18",
  read: "M4 5h7a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-7a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h7z",
  issue: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v.01",
  pull: "M6 4v16M18 10v10M6 4a2 2 0 1 0 0 .01M18 10a2 2 0 1 0 0 .01M14 6h2a2 2 0 0 1 2 2v2",
  plan: "M8 3v4M16 3v4M4 8h16M5 5h14v15H5zM9 14l2 2 4-4",
  show: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  power: "M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0"
};
var ISSUES_PICTO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.5"/></svg>';
function LabelChips({ labels }) {
  return /* @__PURE__ */ createElement(Fragment, null, labels.slice(0, 2).map((label) => /* @__PURE__ */ createElement("span", { key: label.name, "data-issue-label": label.name, className: cn2(CHIP, LABEL_TONE, "max-w-[8rem] truncate"), title: label.name }, label.name)));
}
function TodoChips({ todo }) {
  if (!todo) return null;
  return /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement("span", { "data-issue-todo": String(todo.id), className: cn2(CHIP, TODO_TONE), title: `#${todo.id}` }, t("chip.todo")), todo.pr && /* @__PURE__ */ createElement("span", { "data-issue-pr": String(todo.pr.number), className: cn2(CHIP, PR_TONE) }, t("chip.pr", { number: todo.pr.number })));
}
var meta = (number, author) => `#${number} · ${author ?? t("deletedAuthor")}`;
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
function IssueRow({ issue, busy, onImport, onImportAndPlan, onOpenTodo, onRead, onCopy, onDismiss }) {
  const imported = issue.todo !== null;
  const href = safeHref(issue.url);
  const pr = safeHref(issue.todo?.pr?.url);
  const action = imported ? t("openTodo") : busy ? t("importing") : t("import");
  return /* @__PURE__ */ createElement("li", { "data-issue-row": String(issue.number), className: "flex items-center gap-1 rounded-lg bg-muted/30 py-2 pl-2.5 pr-1 transition-colors hover:bg-muted/50" }, /* @__PURE__ */ createElement("div", { className: "min-w-0 flex-1" }, /* @__PURE__ */ createElement("div", { className: cn2("line-clamp-2 break-words text-[12.5px] font-medium leading-snug", imported ? "text-muted-foreground" : "text-foreground"), title: issue.title }, issue.title), /* @__PURE__ */ createElement("div", { className: "mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground" }, /* @__PURE__ */ createElement("span", { className: "truncate tabular-nums" }, meta(issue.number, issue.author)), imported ? /* @__PURE__ */ createElement(TodoChips, { todo: issue.todo }) : /* @__PURE__ */ createElement(LabelChips, { labels: issue.labels }))), /* @__PURE__ */ createElement(
    "button",
    {
      type: "button",
      "data-issue-action": imported ? "open" : "import",
      onClick: imported ? () => onOpenTodo(issue.todo.id) : onImport,
      disabled: busy,
      title: action,
      "aria-label": action,
      className: imported ? ICON_BUTTON : PRIMARY_ICON_BUTTON
    },
    /* @__PURE__ */ createElement(Icon, { d: imported ? ICONS.todo : ICONS.import })
  ), /* @__PURE__ */ createElement(DropdownMenu2, { modal: false }, /* @__PURE__ */ createElement(DropdownMenuTrigger2, { asChild: true }, /* @__PURE__ */ createElement("button", { type: "button", "data-issue-more": "", title: t("more"), "aria-label": t("more"), className: ICON_BUTTON }, /* @__PURE__ */ createElement(Icon, { d: ICONS.more }))), /* @__PURE__ */ createElement(DropdownMenuContent2, { sideOffset: 6, align: "end", className: MENU }, /* @__PURE__ */ createElement(NativeViewCover2, null), !imported && /* @__PURE__ */ createElement(DropdownMenuItem2, { "data-menu-plan": "", onSelect: onImportAndPlan, className: MENU_ITEM }, /* @__PURE__ */ createElement(Icon, { d: ICONS.plan }), t("importAndPlan")), /* @__PURE__ */ createElement(DropdownMenuItem2, { "data-menu-read": "", onSelect: onRead, className: MENU_ITEM }, /* @__PURE__ */ createElement(Icon, { d: ICONS.read }), t("readText")), href && /* @__PURE__ */ createElement(DropdownMenuItem2, { onSelect: () => {
    window.open(href, "_blank", "noopener,noreferrer");
  }, className: MENU_ITEM }, /* @__PURE__ */ createElement(Icon, { d: ICONS.external }), t("openOnGitHub")), pr && issue.todo?.pr && /* @__PURE__ */ createElement(DropdownMenuItem2, { onSelect: () => {
    window.open(pr, "_blank", "noopener,noreferrer");
  }, className: MENU_ITEM }, /* @__PURE__ */ createElement(Icon, { d: ICONS.pull }), t("openPullRequest", { number: issue.todo.pr.number })), /* @__PURE__ */ createElement(DropdownMenuItem2, { "data-menu-copy": "", onSelect: onCopy, className: MENU_ITEM }, /* @__PURE__ */ createElement(Icon, { d: ICONS.copy }), t("copyLink")), !imported && /* @__PURE__ */ createElement(DropdownMenuItem2, { "data-menu-dismiss": "", onSelect: onDismiss, className: MENU_ITEM }, /* @__PURE__ */ createElement(Icon, { d: ICONS.hide }), t("dismiss")))));
}
function Empty({ text }) {
  return /* @__PURE__ */ createElement("div", { className: "flex flex-col items-center justify-center gap-2 py-6" }, /* @__PURE__ */ createElement(Icon, { d: ICONS.issue, className: "size-4 text-muted-foreground/60" }), /* @__PURE__ */ createElement("span", { "data-issues-empty": "", className: "text-center text-[12.5px] text-muted-foreground" }, text));
}
var lastRead = /* @__PURE__ */ new Map();
var lastTry = /* @__PURE__ */ new Map();
var signalListeners = /* @__PURE__ */ new Set();
function useIssuesSignal(project, onChange) {
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    if (!project) return void 0;
    const listen = (signal) => {
      if (signal.project === project) latest.current();
    };
    signalListeners.add(listen);
    return () => {
      signalListeners.delete(listen);
    };
  }, [project]);
}
async function setEnabled(api, project, enabled) {
  const out = await call(api, "project", { method: "PUT", body: { project, enabled } });
  if (out.ok) lastTry.delete(project);
  return out.ok ? null : errorKey(out.code);
}
function IssuesWidget({ api, handle, className }) {
  const { project } = ui.useGitStackProject();
  const { openTodo, todoModal } = ui.useTodoOpener();
  const [load, setLoad] = useState({ kind: "idle" });
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const [opened, setOpened] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const front = ui.useWidgetInFront();
  const frontNow = useRef(front);
  frontNow.current = front;
  const reload = useCallback(async (quiet = false) => {
    if (!project) {
      setLoad({ kind: "idle" });
      return;
    }
    if (!quiet) setLoad({ kind: "loading" });
    const out = await call(api, `candidates?${query(project)}`);
    const at = Date.now();
    if (out.ok) lastRead.set(project, { list: out.value, at });
    lastTry.set(project, { at, code: out.ok ? null : out.code });
    setLoad(out.ok ? { kind: "ready", list: out.value } : { kind: "error", code: out.code });
  }, [api, project]);
  useEffect(() => {
    setNotice(null);
    const known = project ? lastRead.get(project) : void 0;
    const tried = project ? lastTry.get(project) : void 0;
    if (known) setLoad({ kind: "ready", list: known.list });
    else if (tried?.code !== void 0 && tried.code !== null) setLoad({ kind: "error", code: tried.code });
    if (shouldRead(frontNow.current, tried?.at ?? null, Date.now(), tried?.code ?? null)) void reload(!!known);
  }, [reload, project]);
  const wasFront = useRef(front);
  useEffect(() => {
    if (front && !wasFront.current) void reload(true);
    wasFront.current = front;
  }, [front, reload]);
  useEffect(() => {
    if (front || !project) return;
    const timer = setInterval(() => {
      const tried = lastTry.get(project);
      if (shouldRead(false, tried?.at ?? null, Date.now(), tried?.code ?? null)) void reload(true);
    }, HIDDEN_LIST_CHECK_MS);
    return () => clearInterval(timer);
  }, [front, project, reload]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4e3);
    return () => clearTimeout(timer);
  }, [notice]);
  useIssuesSignal(project, () => {
    void reload(true);
  });
  const importIssue = useCallback(async (number) => {
    if (!project) return { code: null };
    setBusy(number);
    const out = await call(api, "import", { method: "POST", body: { project, issue: number } });
    setBusy(null);
    if (!out.ok) {
      setNotice({ text: t(errorKey(out.code)), tone: "error" });
      return { code: out.code };
    }
    setNotice({ text: t(out.value.created ? "notice.imported" : "notice.known", { id: out.value.todo.id }), tone: "info" });
    void reload(true);
    return { id: out.value.todo.id, status: "open", progress: null, pr: null };
  }, [api, project, reload]);
  const importAndPlan = useCallback(async (number) => {
    const out = await importIssue(number);
    if ("id" in out) openTodo(out.id);
  }, [importIssue, openTodo]);
  const switchOn = async () => {
    if (!project) return;
    const refused = await setEnabled(api, project, true);
    if (refused) setNotice({ text: t(refused), tone: "error" });
    else void reload();
  };
  const dismiss = async (number, title) => {
    if (!project) return;
    const out = await call(api, "dismiss", { method: "POST", body: { project, issue: number, title } });
    setNotice(out.ok ? { text: t("notice.dismissed", { number }), tone: "info" } : { text: t(errorKey(out.code)), tone: "error" });
    if (out.ok) void reload(true);
  };
  const copyLink = async (url) => {
    setNotice(await copy(url) ? { text: t("notice.copied"), tone: "info" } : { text: t("notice.copyFailed"), tone: "error" });
  };
  const issues = useMemo(() => load.kind === "ready" ? sortCandidates(load.list.issues) : [], [load]);
  const enabled = load.kind !== "ready" || isEnabled(load.list);
  const hidden = load.kind === "ready" ? load.list.hidden : 0;
  const left = load.kind === "ready" && enabled ? toImport(load.list.issues) : null;
  const countOnTab = ui.useWidgetCount(left);
  const subtitle = left !== null && !countOnTab ? String(left) : void 0;
  const refreshInMenu = ui.useWidgetMenu(useMemo(() => project ? [{
    key: "refresh",
    label: t("refresh"),
    icon: /* @__PURE__ */ createElement(Icon, { d: ICONS.refresh }),
    onSelect: () => {
      void reload();
    }
  }] : [], [project, reload]));
  const actions = /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement(GitStackProjectPicker2, { none: t("chooseProjectOption"), label: t("selectProject"), className: "max-w-[8rem]" }), project && enabled && /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement("button", { type: "button", "data-issues-add": "", onClick: () => setOpened({ lookup: true }), title: t("importByNumber"), "aria-label": t("importByNumber"), className: ICON_BUTTON }, /* @__PURE__ */ createElement(Icon, { d: ICONS.plus })), !refreshInMenu && /* @__PURE__ */ createElement("button", { type: "button", "data-issues-refresh": "", onClick: () => void reload(), disabled: load.kind === "loading", title: t("refresh"), "aria-label": t("refresh"), className: ICON_BUTTON }, /* @__PURE__ */ createElement(Icon, { d: ICONS.refresh }))), handle);
  return /* @__PURE__ */ createElement(
    Tile2,
    {
      title: t("widget.title"),
      subtitle,
      className: cn2(ui.HUD_SURFACE, className),
      bodyClassName: "px-1.5 pb-3 pt-1",
      actions
    },
    notice && /* @__PURE__ */ createElement("p", { "data-issues-notice": notice.tone, role: "status", className: cn2("px-1 pb-1 text-[11px]", notice.tone === "error" ? "text-red-600 dark:text-red-400" : "text-muted-foreground") }, notice.text),
    !project ? /* @__PURE__ */ createElement(Empty, { text: t("chooseProject") }) : load.kind === "loading" || load.kind === "idle" ? /* @__PURE__ */ createElement(Empty, { text: t("loading") }) : load.kind === "error" ? /* @__PURE__ */ createElement(Empty, { text: t(errorKey(load.code)) }) : !enabled ? /* @__PURE__ */ createElement("div", { "data-issues-off": "", className: "flex flex-col items-center justify-center gap-2 py-6" }, /* @__PURE__ */ createElement(Icon, { d: ICONS.power, className: "size-4 text-muted-foreground/60" }), /* @__PURE__ */ createElement("span", { className: "text-center text-[12.5px] text-muted-foreground" }, t("off")), /* @__PURE__ */ createElement(Button2, { type: "button", variant: "outline", size: "sm", onClick: () => {
      void switchOn();
    } }, /* @__PURE__ */ createElement("span", { "data-issues-switch-on": "" }, t("switchOn")))) : issues.length === 0 ? /* @__PURE__ */ createElement(Empty, { text: t("empty", { label: load.kind === "ready" ? load.list.label : "" }) }) : /* @__PURE__ */ createElement("ul", { "data-issues-list": "", className: "flex flex-col gap-1" }, issues.map((issue) => /* @__PURE__ */ createElement(
      IssueRow,
      {
        key: issue.number,
        issue,
        busy: busy === issue.number,
        onImport: () => {
          void importIssue(issue.number);
        },
        onImportAndPlan: () => {
          void importAndPlan(issue.number);
        },
        onOpenTodo: openTodo,
        onRead: () => setOpened({ number: issue.number }),
        onCopy: () => {
          void copyLink(issue.url);
        },
        onDismiss: () => {
          void dismiss(issue.number, issue.title);
        }
      }
    ))),
    project && enabled && hidden > 0 && /* @__PURE__ */ createElement("div", { "data-issues-hidden": "", className: "flex items-center justify-between gap-2 px-1 pt-2 text-[11px] text-muted-foreground" }, /* @__PURE__ */ createElement("span", { className: "tabular-nums" }, t("hiddenCount", { count: hidden })), /* @__PURE__ */ createElement("button", { type: "button", "data-issues-review": "", onClick: () => setReviewing(true), className: "rounded-md px-1.5 py-0.5 font-medium text-foreground/80 outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" }, t("reviewHidden"))),
    reviewing && project && /* @__PURE__ */ createElement(HiddenDialog, { api, project, onClose: () => setReviewing(false), onChanged: () => {
      void reload(true);
    } }),
    opened && project && /* @__PURE__ */ createElement(
      IssueDialog,
      {
        api,
        project,
        repo: load.kind === "ready" ? load.list.repo : null,
        opened,
        onImport: importIssue,
        onImportAndPlan: async (number) => {
          const out = await importIssue(number);
          if ("id" in out) {
            setOpened(null);
            openTodo(out.id);
          }
          return out;
        },
        onOpenTodo: (id) => {
          setOpened(null);
          openTodo(id);
        },
        onClose: () => setOpened(null)
      }
    ),
    todoModal
  );
}
function Row({ label, children }) {
  return /* @__PURE__ */ createElement("div", { className: "flex min-w-0 items-baseline justify-between gap-3 rounded-md bg-background/60 px-3 py-2 text-xs" }, /* @__PURE__ */ createElement("dt", { className: "shrink-0 text-muted-foreground" }, label), /* @__PURE__ */ createElement("dd", { className: "min-w-0 truncate text-right" }, children));
}
function IssueDialog({ api, project, repo, opened, onImport, onImportAndPlan, onOpenTodo, onClose }) {
  const lookup = "lookup" in opened;
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState(null);
  const [read, setRead] = useState({ kind: "idle" });
  const [importing, setImporting] = useState(false);
  const readIssue = useCallback(async (number) => {
    setRead({ kind: "loading" });
    const out = await call(api, `issue?${query(project, { issue: String(number) })}`);
    setRead(out.ok ? { kind: "ready", issue: out.value } : { kind: "error", text: t(errorKey(out.code)) });
  }, [api, project]);
  useEffect(() => {
    if ("number" in opened) void readIssue(opened.number);
  }, [opened, readIssue]);
  const submitLookup = () => {
    const parsed = parseIssueInput(typed, repo);
    if ("problem" in parsed) {
      setProblem(t(`problem.${parsed.problem}`, { repo: repo ?? "" }));
      return;
    }
    setProblem(null);
    void readIssue(parsed.number);
  };
  const issue = read.kind === "ready" ? read.issue : null;
  const closed = issue?.state === "closed";
  const runImport = async (plan = false) => {
    if (!issue) return;
    setImporting(true);
    const out = await (plan ? onImportAndPlan : onImport)(issue.number);
    setImporting(false);
    if ("id" in out) setRead({ kind: "ready", issue: { ...issue, todo: out } });
    else setRead({ kind: "error", text: t(errorKey(out.code)) });
  };
  const href = safeHref(issue?.url);
  return /* @__PURE__ */ createElement(Dialog2, { open: true, onOpenChange: (open) => {
    if (!open) onClose();
  } }, /* @__PURE__ */ createElement(DialogContent2, { "data-issue-dialog": "", className: "flex max-h-[85vh] max-w-[900px] flex-col gap-3 overflow-hidden" }, /* @__PURE__ */ createElement(DialogTitle2, { className: "flex min-w-0 flex-wrap items-center gap-2 text-sm" }, /* @__PURE__ */ createElement(Icon, { d: ICONS.issue, className: "size-4 shrink-0 text-muted-foreground" }), /* @__PURE__ */ createElement("span", { "data-issue-title": "", className: "min-w-0 truncate" }, issue ? issue.title : t("dialog.lookupTitle")), issue && /* @__PURE__ */ createElement("span", { className: cn2(CHIP, "bg-foreground/[0.06] text-muted-foreground") }, meta(issue.number, issue.author)), issue && /* @__PURE__ */ createElement(LabelChips, { labels: issue.labels })), /* @__PURE__ */ createElement(DialogDescription2, { className: "sr-only" }, t("dialog.text")), lookup && /* @__PURE__ */ createElement("div", { className: "flex items-end gap-2" }, /* @__PURE__ */ createElement("div", { className: "flex min-w-0 flex-1 flex-col gap-1" }, /* @__PURE__ */ createElement(Label2, { htmlFor: "github-issues-lookup", className: "text-[11.5px] text-muted-foreground" }, t("dialog.lookupLabel")), /* @__PURE__ */ createElement(
    Input2,
    {
      id: "github-issues-lookup",
      value: typed,
      autoFocus: true,
      maxLength: 300,
      placeholder: t("dialog.lookupPlaceholder"),
      "aria-invalid": problem !== null,
      onChange: (e) => {
        setTyped(e.target.value);
        setProblem(null);
      },
      onKeyDown: (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submitLookup();
        }
      }
    }
  )), /* @__PURE__ */ createElement(Button2, { type: "button", variant: "outline", onClick: submitLookup, disabled: read.kind === "loading", className: "shrink-0" }, read.kind === "loading" ? t("dialog.reading") : t("dialog.read"))), problem && /* @__PURE__ */ createElement("p", { "data-issue-problem": "", className: "text-[11.5px] text-red-600 dark:text-red-400" }, problem), (issue || read.kind === "loading" || read.kind === "error") && /* @__PURE__ */ createElement("div", { className: "grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_19rem]" }, /* @__PURE__ */ createElement("section", { className: cn2(ISLAND, "flex min-h-0 min-w-0 flex-col gap-2 p-3"), "aria-label": t("dialog.text") }, /* @__PURE__ */ createElement("h3", { className: "text-[11.5px] font-medium text-muted-foreground" }, t("dialog.text")), read.kind === "loading" ? /* @__PURE__ */ createElement("p", { className: "text-xs text-muted-foreground" }, t("loading")) : read.kind === "error" ? /* @__PURE__ */ createElement("p", { "data-issue-error": "", className: "text-xs text-red-600 dark:text-red-400" }, read.text) : issue && /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement("div", { "data-issue-body": "", className: "scrollbar-thin max-h-[45vh] overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-background/60 px-3 py-2 text-[12.5px] leading-relaxed" }, issue.body.trim() ? issue.body : /* @__PURE__ */ createElement("span", { className: "text-muted-foreground" }, t("dialog.noText"))), issue.truncated && /* @__PURE__ */ createElement("p", { className: "text-[11px] text-muted-foreground" }, t("dialog.cut")))), issue && /* @__PURE__ */ createElement("section", { className: cn2(ISLAND, "flex min-w-0 flex-col gap-2 p-3"), "aria-label": t("dialog.importSection") }, /* @__PURE__ */ createElement("h3", { className: "text-[11.5px] font-medium text-muted-foreground" }, t("dialog.importSection")), /* @__PURE__ */ createElement("dl", { className: "flex flex-col gap-2" }, /* @__PURE__ */ createElement(Row, { label: t("dialog.project") }, project), /* @__PURE__ */ createElement(Row, { label: t("dialog.link") }, href ? /* @__PURE__ */ createElement("a", { href, target: "_blank", rel: "noopener noreferrer", className: "text-primary underline-offset-2 hover:underline" }, `github · ${issue.repo}#${issue.number}`) : `github · ${issue.repo}#${issue.number}`), closed && /* @__PURE__ */ createElement(Row, { label: t("dialog.state") }, t("dialog.stateClosed")), issue.todo && /* @__PURE__ */ createElement(Row, { label: t("chip.todo") }, /* @__PURE__ */ createElement("span", { className: cn2(CHIP, TODO_TONE) }, `#${issue.todo.id}`))))), /* @__PURE__ */ createElement("div", { className: "flex flex-wrap items-center justify-end gap-2" }, /* @__PURE__ */ createElement(Button2, { type: "button", variant: "ghost", size: "sm", onClick: onClose }, t("dialog.close")), issue?.todo ? /* @__PURE__ */ createElement(Button2, { type: "button", size: "sm", onClick: () => onOpenTodo(issue.todo.id) }, /* @__PURE__ */ createElement("span", { "data-issue-dialog-open": "", className: "inline-flex items-center gap-1.5" }, /* @__PURE__ */ createElement(Icon, { d: ICONS.todo }), t("openTodo"))) : /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement(
    Button2,
    {
      type: "button",
      variant: "secondary",
      size: "sm",
      onClick: () => {
        void runImport(true);
      },
      disabled: !issue || closed || importing,
      title: closed ? t("dialog.closedHint") : t("planHint")
    },
    /* @__PURE__ */ createElement("span", { "data-issue-dialog-plan": "", className: "inline-flex items-center gap-1.5" }, /* @__PURE__ */ createElement(Icon, { d: ICONS.plan }), t("importAndPlan"))
  ), /* @__PURE__ */ createElement(
    Button2,
    {
      type: "button",
      size: "sm",
      onClick: () => {
        void runImport();
      },
      disabled: !issue || closed || importing,
      title: closed ? t("dialog.closedHint") : void 0
    },
    /* @__PURE__ */ createElement("span", { "data-issue-dialog-import": "", className: "inline-flex items-center gap-1.5" }, /* @__PURE__ */ createElement(Icon, { d: ICONS.import }), importing ? t("importing") : t("import"))
  )))));
}
function HiddenDialog({ api, project, onClose, onChanged }) {
  const [load, setLoad] = useState({ kind: "loading" });
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    let live = true;
    void call(api, `hidden?${query(project)}`).then((out) => {
      if (live) setLoad(out.ok ? { kind: "ready", issues: out.value.issues } : { kind: "error", text: t(errorKey(out.code)) });
    });
    return () => {
      live = false;
    };
  }, [api, project]);
  const show = async (number) => {
    setBusy(number);
    const out = await call(api, "dismiss", { method: "POST", body: { project, issue: number, hidden: false } });
    setBusy(null);
    if (!out.ok) {
      setNotice({ text: t(errorKey(out.code)), tone: "error" });
      return;
    }
    setLoad((prev) => prev.kind === "ready" ? { kind: "ready", issues: prev.issues.filter((i) => i.number !== number) } : prev);
    setNotice({ text: t("hidden.shown", { number }), tone: "info" });
    onChanged();
  };
  return /* @__PURE__ */ createElement(Dialog2, { open: true, onOpenChange: (open) => {
    if (!open) onClose();
  } }, /* @__PURE__ */ createElement(DialogContent2, { "data-issues-hidden-dialog": "", className: "flex max-h-[80vh] max-w-[560px] flex-col gap-3 overflow-hidden" }, /* @__PURE__ */ createElement(DialogTitle2, { className: "text-sm" }, t("hidden.title", { project })), /* @__PURE__ */ createElement(DialogDescription2, { className: "text-[11.5px] text-muted-foreground" }, t("hidden.description")), notice && /* @__PURE__ */ createElement("p", { role: "status", className: cn2("text-[11px]", notice.tone === "error" ? "text-red-600 dark:text-red-400" : "text-muted-foreground") }, notice.text), load.kind === "loading" ? /* @__PURE__ */ createElement("p", { className: "text-xs text-muted-foreground" }, t("loading")) : load.kind === "error" ? /* @__PURE__ */ createElement("p", { className: "text-xs text-red-600 dark:text-red-400" }, load.text) : load.issues.length === 0 ? /* @__PURE__ */ createElement(Empty, { text: t("hidden.empty") }) : /* @__PURE__ */ createElement("ul", { "data-issues-hidden-list": "", className: cn2(ISLAND, "scrollbar-thin flex min-h-0 flex-col gap-1 overflow-y-auto p-1.5") }, load.issues.map((issue) => {
    const href = safeHref(issue.url);
    return /* @__PURE__ */ createElement("li", { key: issue.number, "data-hidden-row": String(issue.number), className: "flex items-center gap-1 rounded-lg bg-background/60 py-2 pl-2.5 pr-1" }, /* @__PURE__ */ createElement("div", { className: "min-w-0 flex-1" }, /* @__PURE__ */ createElement("div", { className: "truncate text-[12.5px] font-medium text-foreground", title: issue.title ?? void 0 }, issue.title ?? t("hidden.untitled", { number: issue.number })), /* @__PURE__ */ createElement("div", { className: "text-[11px] tabular-nums text-muted-foreground" }, `#${issue.number}`)), href && /* @__PURE__ */ createElement("a", { href, target: "_blank", rel: "noopener noreferrer", title: t("openOnGitHub"), "aria-label": t("openOnGitHub"), className: ICON_BUTTON }, /* @__PURE__ */ createElement(Icon, { d: ICONS.external })), /* @__PURE__ */ createElement(
      "button",
      {
        type: "button",
        "data-hidden-show": String(issue.number),
        onClick: () => {
          void show(issue.number);
        },
        disabled: busy === issue.number,
        title: t("hidden.show"),
        "aria-label": t("hidden.show"),
        className: PRIMARY_ICON_BUTTON
      },
      /* @__PURE__ */ createElement(Icon, { d: ICONS.show })
    ));
  })), /* @__PURE__ */ createElement("div", { className: "flex justify-end" }, /* @__PURE__ */ createElement(Button2, { type: "button", variant: "ghost", size: "sm", onClick: onClose }, t("dialog.close")))));
}
function SettingsRow({ api }) {
  const settings = ui.useProjectSettings();
  const project = settings?.project ?? null;
  const [state, setState] = useState({ kind: "loading" });
  const [editing, setEditing] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const reload = useCallback(async () => {
    if (!project) {
      setState({ kind: "hidden" });
      return;
    }
    const out = await call(api, `project?${query(project)}`);
    if (!out.ok) {
      setState({ kind: "hidden" });
      return;
    }
    setState({ kind: "ready", label: out.value, count: null });
    if (!isEnabled(out.value)) return;
    const list = await call(api, `candidates?${query(project)}`);
    if (list.ok) setState({ kind: "ready", label: out.value, count: toImport(list.value.issues) });
  }, [api, project]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useIssuesSignal(project, () => {
    void reload();
  });
  const useDefault = async () => {
    if (!project) return;
    const out = await call(api, "project", { method: "PUT", body: { project, label: null } });
    if (out.ok) void reload();
  };
  const toggle = async (on) => {
    if (!project) return;
    if (!await setEnabled(api, project, on)) void reload();
  };
  if (state.kind !== "ready" || !project) return null;
  const { label, count } = state;
  const enabled = isEnabled(label);
  const status = !enabled ? t("settings.statusOff", { label: label.label }) : count === null ? t("settings.statusNoCount", { label: label.label }) : t("settings.status", { label: label.label, count });
  return /* @__PURE__ */ createElement("div", { "data-issues-settings": project, className: "flex min-w-0 items-center gap-2 rounded-md px-2.5 py-2" }, /* @__PURE__ */ createElement("div", { className: "min-w-0 flex-1" }, /* @__PURE__ */ createElement("div", { className: "text-[12.5px] font-medium text-foreground" }, t("settings.title")), /* @__PURE__ */ createElement("div", { "data-issues-settings-status": "", className: "truncate text-[11px] text-muted-foreground" }, status)), /* @__PURE__ */ createElement(Button2, { type: "button", variant: "outline", size: "sm", onClick: () => setEditing(true), className: "shrink-0" }, /* @__PURE__ */ createElement("span", { "data-issues-configure": "" }, t("settings.configure"))), /* @__PURE__ */ createElement(DropdownMenu2, { modal: false }, /* @__PURE__ */ createElement(DropdownMenuTrigger2, { asChild: true }, /* @__PURE__ */ createElement("button", { type: "button", "data-issues-settings-more": "", title: t("more"), "aria-label": t("more"), className: ICON_BUTTON }, /* @__PURE__ */ createElement(Icon, { d: ICONS.more }))), /* @__PURE__ */ createElement(DropdownMenuContent2, { sideOffset: 6, align: "end", className: MENU }, /* @__PURE__ */ createElement(NativeViewCover2, null), /* @__PURE__ */ createElement(DropdownMenuItem2, { "data-menu-toggle": enabled ? "off" : "on", onSelect: () => {
    void toggle(!enabled);
  }, className: MENU_ITEM }, /* @__PURE__ */ createElement(Icon, { d: ICONS.power }), t(enabled ? "settings.switchOff" : "settings.switchOn")), label.hidden > 0 && /* @__PURE__ */ createElement(DropdownMenuItem2, { "data-menu-review-hidden": "", onSelect: () => setReviewing(true), className: MENU_ITEM }, /* @__PURE__ */ createElement(Icon, { d: ICONS.show }), t("settings.reviewHidden", { count: label.hidden })), label.custom && /* @__PURE__ */ createElement(DropdownMenuItem2, { "data-menu-default-label": "", onSelect: () => {
    void useDefault();
  }, className: MENU_ITEM }, /* @__PURE__ */ createElement(Icon, { d: ICONS.refresh }), t("settings.useDefault")))), reviewing && /* @__PURE__ */ createElement(HiddenDialog, { api, project, onClose: () => setReviewing(false), onChanged: () => {
    void reload();
  } }), editing && /* @__PURE__ */ createElement(LabelDialog, { api, project, current: label.label, onClose: () => setEditing(false), onSaved: () => {
    setEditing(false);
    void reload();
  } }));
}
function LabelDialog({ api, project, current, onClose, onSaved }) {
  const [value, setValue] = useState(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const problem = labelProblem(value);
  const save = async () => {
    if (problem) return;
    setSaving(true);
    const out = await call(api, "project", { method: "PUT", body: { project, label: value.trim() } });
    setSaving(false);
    if (out.ok) onSaved();
    else setError(t(errorKey(out.code)));
  };
  return /* @__PURE__ */ createElement(Dialog2, { open: true, onOpenChange: (open) => {
    if (!open) onClose();
  } }, /* @__PURE__ */ createElement(DialogContent2, { "data-issues-label-dialog": "", className: "max-w-[460px]" }, /* @__PURE__ */ createElement(DialogTitle2, { className: "text-sm" }, t("settings.dialogTitle", { project })), /* @__PURE__ */ createElement(DialogDescription2, { className: "sr-only" }, t("settings.label")), /* @__PURE__ */ createElement("div", { className: "flex flex-col gap-1.5" }, /* @__PURE__ */ createElement(Label2, { htmlFor: "github-issues-label", className: "text-[11.5px] text-muted-foreground" }, t("settings.label")), /* @__PURE__ */ createElement(
    Input2,
    {
      id: "github-issues-label",
      value,
      autoFocus: true,
      maxLength: 60,
      "aria-invalid": problem !== null && value !== "",
      onChange: (e) => {
        setValue(e.target.value);
        setError(null);
      },
      onKeyDown: (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          void save();
        }
      }
    }
  ), problem && value !== "" && /* @__PURE__ */ createElement("p", { className: "text-[11.5px] text-red-600 dark:text-red-400" }, t(`labelProblem.${problem}`)), error && /* @__PURE__ */ createElement("p", { className: "text-[11.5px] text-red-600 dark:text-red-400" }, error)), /* @__PURE__ */ createElement("div", { className: "flex justify-end gap-2" }, /* @__PURE__ */ createElement(Button2, { type: "button", variant: "ghost", size: "sm", onClick: onClose }, t("settings.cancel")), /* @__PURE__ */ createElement(Button2, { type: "button", size: "sm", onClick: () => {
    void save();
  }, disabled: !!problem || saving }, /* @__PURE__ */ createElement("span", { "data-issues-label-save": "" }, saving ? t("settings.saving") : t("settings.save"))))));
}
function apply(ctx) {
  const api = (path, init) => ctx.api(path, init);
  const Widget = (props) => /* @__PURE__ */ createElement(IssuesWidget, { api, ...props });
  const Settings = () => /* @__PURE__ */ createElement(SettingsRow, { api });
  const disposers = [
    ctx.slots.register({
      slot: "cockpit.widget",
      key: "issues",
      widget: {
        title: t("widget.title"),
        description: t("widget.description"),
        icon: ISSUES_PICTO,
        // Its count stays on its tab ("Issues 2") while another tab is in front.
        liveCount: true,
        zone: "droite",
        frame: "none",
        height: 320,
        minHeight: 160
      }
    }, Widget),
    ctx.slots.register({ slot: "project.settings" }, Settings),
    // An imported idea moved elsewhere: the list read before is stale.
    ctx.realtime.subscribe("issues", (payload) => {
      const signal = issuesSignal(payload);
      if (!signal) return;
      lastRead.delete(signal.project);
      lastTry.delete(signal.project);
      for (const listen of signalListeners) listen(signal);
    }),
    // Another account's issues are not this one's: a tab remounted within the
    // minute must read its own. Client API 20; absent from an older host,
    // where the manifest's 19 still loads this half.
    typeof ui.onAccountChange === "function" ? ui.onAccountChange(() => {
      lastRead.clear();
      lastTry.clear();
    }) : () => {
    }
  ];
  return () => {
    for (const dispose of disposers.reverse()) dispose();
  };
}
export {
  apply
};
