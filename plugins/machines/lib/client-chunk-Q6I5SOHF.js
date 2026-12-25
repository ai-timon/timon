// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  machines: {
    thisComputer: "Dieser Computer",
    backToLocal: "Zurück zu diesem Computer",
    status: {
      online: "Online",
      unreachable: "Nicht erreichbar",
      unauthorized: "Zugriff widerrufen",
      tls_error: "Zertifikat abgelehnt",
      error: "Fehler",
      unknown: "Noch nicht geprüft"
    },
    switcher: {
      trigger: "Rechner: {name}. Rechner wechseln",
      menuTitle: "Rechner",
      actingAs: "als {account}",
      add: "Rechner hinzufügen…",
      manage: "Verbindungen verwalten",
      active: "Aktiv",
      switching: "Wechsel zu {name}…",
      loadError: "Die Rechner konnten nicht geladen werden."
    },
    settings: {
      description: "Andere Timon-Rechner, die dieser Computer steuern kann. Ein Wechsel ersetzt die ganze Oberfläche im selben Fenster durch die des gewählten Rechners: Jeder Rechner behält seine eigenen Agenten, Projekte und Einstellungen.",
      local: "Der Rechner, von dem diese Oberfläche ausgeliefert wird.",
      add: "Rechner hinzufügen",
      addTitle: "Rechner hinzufügen",
      addHint: "Öffne auf dem anderen Rechner {settingsPath} und autorisiere ein neues Gerät: Es zeigt einen Einmalcode, 5 Minuten gültig. Der Rechner muss über HTTPS erreichbar sein (tailscale serve, ein Reverse Proxy…).",
      urlLabel: "Adresse des Rechners",
      urlPlaceholder: "https://mein-server.example.net",
      codeLabel: "Kopplungscode",
      nameLabel: "Name (optional)",
      pair: "Koppeln",
      pairing: "Wird gekoppelt…",
      paired: "{name} hinzugefügt.",
      repaired: "{name} erneut gekoppelt.",
      listTitle: "Gekoppelte Rechner",
      empty: "Noch kein anderer Rechner.",
      loadError: "Die Rechnerliste konnte nicht geladen werden.",
      active: "Aktiv",
      switchTo: "Dorthin wechseln",
      check: "Jetzt prüfen",
      checking: "Wird geprüft…",
      online: "{name} antwortet.",
      rename: "Umbenennen",
      renameLabel: "Name des Rechners",
      renamed: "Rechner umbenannt.",
      save: "Speichern",
      cancel: "Abbrechen",
      remove: "Entfernen",
      removeConfirm: "{name} von diesem Computer entfernen? Sein Zugriff wird auf diesem Rechner widerrufen, und was dieser Browser dafür gespeichert hat, wird gelöscht.",
      removeAction: "Rechner entfernen",
      removed: "Rechner entfernt.",
      removedNotRevoked: "Rechner entfernt. Er war nicht erreichbar: Widerrufe diesen Computer in seinen Geräteeinstellungen.",
      version: "Version {version}",
      versionUnknown: "Version unbekannt",
      apiNewer: "Neuer als diese Oberfläche",
      apiUnknown: "Oberflächenstufe unbekannt",
      apiTooOld: "Zu alt für diese Oberfläche",
      lastSeen: "Zuletzt erreicht {date}",
      neverSeen: "Nie erreicht",
      actingAs: "Handelt als {account}",
      actingAsAdmin: "Handelt als {account}, Administrator"
    },
    errors: {
      invalidCode: "Der Rechner hat diesen Code abgelehnt: falsch, abgelaufen oder bereits verwendet. Fordere einen neuen an.",
      invalidUrl: "Diese Adresse ist nicht verwendbar: Gib nur die Adresse des Rechners an, ohne Login, Query oder Fragment.",
      httpsRequired: "Der Rechner muss über HTTPS erreicht werden. Reines HTTP wird nur auf diesem Computer selbst akzeptiert.",
      blockedAddress: "Diese Adresse zeigt nie auf einen Timon-Rechner.",
      notTimon: "Unter dieser Adresse antwortet kein Timon-Rechner.",
      requiresTls: "Der Rechner sieht diese Verbindung nicht als HTTPS: Prüfe die HTTPS-Einstellungen seines Reverse Proxys.",
      unreachable: "Der Rechner ist gerade nicht erreichbar.",
      unauthorized: "Der Rechner akzeptiert diesen Computer nicht mehr: Sein Zugriff wurde widerrufen oder ist abgelaufen. Kopple ihn erneut.",
      tlsError: "Das Zertifikat des Rechners wurde abgelehnt.",
      redirect: "Der Rechner hat mit einer Weiterleitung geantwortet: Gib seine endgültige Adresse an.",
      badResponse: "Der Rechner hat etwas Unerwartetes geantwortet.",
      throttled: "Zu viele Versuche. Warte ein paar Minuten, bevor du es erneut versuchst.",
      tooMany: "Ein Verbund umfasst höchstens 50 Rechner.",
      vault: "Der Geheimnistresor ist nicht verfügbar: Der Rechnerzugriff kann nicht gespeichert werden.",
      incompatible: "Auf diesem Rechner läuft eine zu alte Timon-Version für diese Oberfläche. Aktualisiere ihn zuerst.",
      notFound: "Dieser Rechner ist nicht mehr in deinem Verbund.",
      notHere: "Rechner werden aus einem Browser verwaltet, der an diesem Computer angemeldet ist.",
      sessionRequired: "Melde dich zuerst an diesem Computer an.",
      invalidName: "Dieser Name ist nicht verwendbar.",
      generic: "Etwas ist schiefgelaufen. Versuche es erneut."
    },
    banner: {
      unreachable: "{name} ist gerade nicht erreichbar.",
      apiUnknown: "{name} sagt nicht, welche Oberfläche er erwartet: Manche Bildschirme funktionieren eventuell nicht.",
      apiNewer: "Auf {name} läuft ein neueres Timon als diese Oberfläche: Aktualisiere diese App, um ihn voll zu nutzen.",
      retry: "Wiederholen",
      dismiss: "Ausblenden"
    },
    blocked: {
      unnamed: "Dieser Rechner"
    },
    sharing: {
      switch: "Share the computer use of this computer with {name}",
      hint: "Lets agents of {name} control this computer's screen, only the agents and applications listed below. Off by default; you can stop it at any time with the stop button.",
      agentsTitle: "Agents of {name} allowed to control this computer",
      agentsHint: "An agent also needs the application in its own list on {name}: the stricter mode of the two applies.",
      noAgents: "No agent is allowed yet. An agent that asks will appear here for you to allow or refuse.",
      noApps: "No application yet: this agent can do nothing.",
      addAgentLabel: "Agent name",
      addAgentPlaceholder: "Agent name on that machine",
      addAgent: "Allow agent",
      removeAgent: "Remove",
      addAppLabel: "Add an application for {agent}",
      addAppPlaceholder: "Application name",
      addApp: "Add",
      removeApp: "Remove {app}",
      modeFor: "Mode for {app}",
      modeForeground: "foreground",
      modeVirtual: "free pointer",
      modeBackground: "background",
      request: "{agent} on {machine} asks to control {apps}",
      requestAllApps: "all applications (except the ones you exclude on its side)",
      requestNoApp: "this computer",
      requestHint: "Allowing adds it to the list below, with these applications and modes. You can change or remove it later.",
      requestBadge: "Computer-use request",
      allow: "Allow",
      refuse: "Refuse",
      allowed: "{agent} is allowed.",
      refused: "{agent} was refused.",
      saveFailed: "Could not save the sharing settings.",
      answerFailed: "Could not apply your answer: the request may have expired.",
      allApps: "All applications for {agent}",
      allAppsLabel: "All applications",
      allAppsWarning: "This agent can drive every application on this computer except the excluded ones; the applications listed below only set their own mode. Only turn it on for an agent you trust.",
      excludedCount: "{count, plural, =0 {No application excluded} one {# application excluded} other {# applications excluded}}",
      excludedEdit: "Edit exclusions"
    }
  }
};

// locales/en.json
var en_default = {
  machines: {
    thisComputer: "This computer",
    backToLocal: "Back to this computer",
    status: {
      online: "Online",
      unreachable: "Unreachable",
      unauthorized: "Access revoked",
      tls_error: "Certificate refused",
      error: "Error",
      unknown: "Not checked yet"
    },
    switcher: {
      trigger: "Machine: {name}. Switch machines",
      menuTitle: "Machines",
      actingAs: "as {account}",
      add: "Add a machine…",
      manage: "Manage connections",
      active: "Active",
      switching: "Switching to {name}…",
      loadError: "The machines could not be loaded."
    },
    settings: {
      description: "Other Timon machines this computer can drive. Switching replaces the whole interface with the chosen machine's, in this same window: each machine keeps its own agents, projects and settings.",
      local: "The machine this interface is served from.",
      add: "Add a machine",
      addTitle: "Add a machine",
      addHint: "On the other machine, open {settingsPath} and authorize a new device: it shows a one-time code, valid 5 minutes. The machine must be reachable over HTTPS (tailscale serve, a reverse proxy…).",
      urlLabel: "Address of the machine",
      urlPlaceholder: "https://my-server.example.net",
      codeLabel: "Pairing code",
      nameLabel: "Name (optional)",
      pair: "Pair",
      pairing: "Pairing…",
      paired: "{name} added.",
      repaired: "{name} paired again.",
      listTitle: "Paired machines",
      empty: "No other machine yet.",
      loadError: "The list of machines could not be loaded.",
      active: "Active",
      switchTo: "Switch to it",
      check: "Check now",
      checking: "Checking…",
      online: "{name} answers.",
      rename: "Rename",
      renameLabel: "Machine name",
      renamed: "Machine renamed.",
      save: "Save",
      cancel: "Cancel",
      remove: "Remove",
      removeConfirm: "Remove {name} from this computer? Its access is revoked on that machine, and what this browser kept for it is erased.",
      removeAction: "Remove the machine",
      removed: "Machine removed.",
      removedNotRevoked: "Machine removed. It could not be reached: revoke this computer in its Devices settings.",
      version: "Version {version}",
      versionUnknown: "Version unknown",
      apiNewer: "Newer than this interface",
      apiUnknown: "Interface level unknown",
      apiTooOld: "Too old for this interface",
      lastSeen: "Last reached {date}",
      neverSeen: "Never reached",
      actingAs: "Acts as {account}",
      actingAsAdmin: "Acts as {account}, administrator"
    },
    errors: {
      invalidCode: "The machine refused this code: wrong, expired or already used. Ask it for a new one.",
      invalidUrl: "This address cannot be used: give the machine's address alone, with no login, query or fragment.",
      httpsRequired: "The machine must be reached over HTTPS. Plain HTTP is only accepted on this computer itself.",
      blockedAddress: "This address never points to a Timon machine.",
      notTimon: "No Timon machine answers at this address.",
      requiresTls: "The machine does not see this connection as HTTPS: check the HTTPS settings of its reverse proxy.",
      unreachable: "The machine cannot be reached right now.",
      unauthorized: "The machine no longer accepts this computer: its access was revoked or expired. Pair it again.",
      tlsError: "The machine's certificate was refused.",
      redirect: "The machine answered with a redirect: give its final address.",
      badResponse: "The machine answered something unexpected.",
      throttled: "Too many attempts. Wait a few minutes before trying again.",
      tooMany: "A fleet holds at most 50 machines.",
      vault: "The secrets vault is unavailable: machine access cannot be kept.",
      incompatible: "This machine runs a Timon version too old for this interface. Update it first.",
      notFound: "This machine is no longer in your fleet.",
      notHere: "Machines are managed from a browser signed in on this computer.",
      sessionRequired: "Sign in on this computer first.",
      invalidName: "This name cannot be used.",
      generic: "Something went wrong. Try again."
    },
    banner: {
      unreachable: "{name} cannot be reached right now.",
      apiUnknown: "{name} does not say which interface it expects: some screens may not work.",
      apiNewer: "{name} runs a newer Timon than this interface: update this app to use it fully.",
      retry: "Retry",
      dismiss: "Dismiss"
    },
    blocked: {
      unnamed: "This machine"
    },
    sharing: {
      switch: "Share the computer use of this computer with {name}",
      hint: "Lets agents of {name} control this computer's screen, only the agents and applications listed below. Off by default; you can stop it at any time with the stop button.",
      agentsTitle: "Agents of {name} allowed to control this computer",
      agentsHint: "An agent also needs the application in its own list on {name}: the stricter mode of the two applies.",
      noAgents: "No agent is allowed yet. An agent that asks will appear here for you to allow or refuse.",
      noApps: "No application yet: this agent can do nothing.",
      addAgentLabel: "Agent name",
      addAgentPlaceholder: "Agent name on that machine",
      addAgent: "Allow agent",
      removeAgent: "Remove",
      addAppLabel: "Add an application for {agent}",
      addAppPlaceholder: "Application name",
      addApp: "Add",
      removeApp: "Remove {app}",
      modeFor: "Mode for {app}",
      modeForeground: "foreground",
      modeVirtual: "free pointer",
      modeBackground: "background",
      request: "{agent} on {machine} asks to control {apps}",
      requestAllApps: "all applications (except the ones you exclude on its side)",
      requestNoApp: "this computer",
      requestHint: "Allowing adds it to the list below, with these applications and modes. You can change or remove it later.",
      requestBadge: "Computer-use request",
      allow: "Allow",
      refuse: "Refuse",
      allowed: "{agent} is allowed.",
      refused: "{agent} was refused.",
      saveFailed: "Could not save the sharing settings.",
      answerFailed: "Could not apply your answer: the request may have expired.",
      allApps: "All applications for {agent}",
      allAppsLabel: "All applications",
      allAppsWarning: "This agent can drive every application on this computer except the excluded ones; the applications listed below only set their own mode. Only turn it on for an agent you trust.",
      excludedCount: "{count, plural, =0 {No application excluded} one {# application excluded} other {# applications excluded}}",
      excludedEdit: "Edit exclusions"
    }
  }
};

// locales/es.json
var es_default = {
  machines: {
    thisComputer: "Este equipo",
    backToLocal: "Volver a este equipo",
    status: {
      online: "En línea",
      unreachable: "Inaccesible",
      unauthorized: "Acceso revocado",
      tls_error: "Certificado rechazado",
      error: "Error",
      unknown: "Aún sin comprobar"
    },
    switcher: {
      trigger: "Máquina: {name}. Cambiar de máquina",
      menuTitle: "Máquinas",
      actingAs: "como {account}",
      add: "Añadir una máquina…",
      manage: "Gestionar conexiones",
      active: "Activa",
      switching: "Cambiando a {name}…",
      loadError: "No se pudieron cargar las máquinas."
    },
    settings: {
      description: "Otras máquinas Timon que este equipo puede controlar. Al cambiar, toda la interfaz se sustituye por la de la máquina elegida, en esta misma ventana: cada máquina conserva sus propios agentes, proyectos y ajustes.",
      local: "La máquina desde la que se sirve esta interfaz.",
      add: "Añadir una máquina",
      addTitle: "Añadir una máquina",
      addHint: "En la otra máquina, abre {settingsPath} y autoriza un dispositivo nuevo: mostrará un código de un solo uso, válido durante 5 minutos. La máquina debe ser accesible por HTTPS (tailscale serve, un proxy inverso…).",
      urlLabel: "Dirección de la máquina",
      urlPlaceholder: "https://my-server.example.net",
      codeLabel: "Código de emparejamiento",
      nameLabel: "Nombre (opcional)",
      pair: "Emparejar",
      pairing: "Emparejando…",
      paired: "{name} añadida.",
      repaired: "{name} emparejada de nuevo.",
      listTitle: "Máquinas emparejadas",
      empty: "Todavía no hay otras máquinas.",
      loadError: "No se pudo cargar la lista de máquinas.",
      active: "Activa",
      switchTo: "Cambiar a ella",
      check: "Comprobar ahora",
      checking: "Comprobando…",
      online: "{name} responde.",
      rename: "Renombrar",
      renameLabel: "Nombre de la máquina",
      renamed: "Máquina renombrada.",
      save: "Guardar",
      cancel: "Cancelar",
      remove: "Quitar",
      removeConfirm: "¿Quitar {name} de este equipo? Se revoca su acceso en esa máquina y se borra lo que este navegador guardó sobre ella.",
      removeAction: "Quitar la máquina",
      removed: "Máquina quitada.",
      removedNotRevoked: "Máquina quitada. No se pudo contactar con ella: revoca este equipo en sus ajustes de Dispositivos.",
      version: "Versión {version}",
      versionUnknown: "Versión desconocida",
      apiNewer: "Más reciente que esta interfaz",
      apiUnknown: "Nivel de interfaz desconocido",
      apiTooOld: "Demasiado antigua para esta interfaz",
      lastSeen: "Último acceso: {date}",
      neverSeen: "Nunca se ha accedido",
      actingAs: "Actúa como {account}",
      actingAsAdmin: "Actúa como {account}, administrador"
    },
    errors: {
      invalidCode: "La máquina rechazó este código: es incorrecto, ha caducado o ya se usó. Pídele uno nuevo.",
      invalidUrl: "No se puede usar esta dirección: indica solo la dirección de la máquina, sin usuario, consulta ni fragmento.",
      httpsRequired: "La máquina debe ser accesible por HTTPS. HTTP sin cifrar solo se acepta en este mismo equipo.",
      blockedAddress: "Esta dirección nunca apunta a una máquina Timon.",
      notTimon: "Ninguna máquina Timon responde en esta dirección.",
      requiresTls: "La máquina no ve esta conexión como HTTPS: revisa los ajustes HTTPS de su proxy inverso.",
      unreachable: "No se puede acceder a la máquina en este momento.",
      unauthorized: "La máquina ya no acepta este equipo: su acceso fue revocado o ha caducado. Vuelve a emparejarla.",
      tlsError: "Se rechazó el certificado de la máquina.",
      redirect: "La máquina respondió con una redirección: indica su dirección final.",
      badResponse: "La máquina respondió algo inesperado.",
      throttled: "Demasiados intentos. Espera unos minutos antes de volver a intentarlo.",
      tooMany: "Una flota admite como máximo 50 máquinas.",
      vault: "El almacén de secretos no está disponible: no se puede conservar el acceso a la máquina.",
      incompatible: "Esta máquina ejecuta una versión de Timon demasiado antigua para esta interfaz. Actualízala primero.",
      notFound: "Esta máquina ya no está en tu flota.",
      notHere: "Las máquinas se gestionan desde un navegador con sesión iniciada en este equipo.",
      sessionRequired: "Primero inicia sesión en este equipo.",
      invalidName: "No se puede usar este nombre.",
      generic: "Algo salió mal. Vuelve a intentarlo."
    },
    banner: {
      unreachable: "No se puede acceder a {name} en este momento.",
      apiUnknown: "{name} no indica qué interfaz espera: puede que algunas pantallas no funcionen.",
      apiNewer: "{name} ejecuta un Timon más reciente que esta interfaz: actualiza esta aplicación para usarla por completo.",
      retry: "Reintentar",
      dismiss: "Descartar"
    },
    blocked: {
      unnamed: "Esta máquina"
    },
    sharing: {
      switch: "Share the computer use of this computer with {name}",
      hint: "Lets agents of {name} control this computer's screen, only the agents and applications listed below. Off by default; you can stop it at any time with the stop button.",
      agentsTitle: "Agents of {name} allowed to control this computer",
      agentsHint: "An agent also needs the application in its own list on {name}: the stricter mode of the two applies.",
      noAgents: "No agent is allowed yet. An agent that asks will appear here for you to allow or refuse.",
      noApps: "No application yet: this agent can do nothing.",
      addAgentLabel: "Agent name",
      addAgentPlaceholder: "Agent name on that machine",
      addAgent: "Allow agent",
      removeAgent: "Remove",
      addAppLabel: "Add an application for {agent}",
      addAppPlaceholder: "Application name",
      addApp: "Add",
      removeApp: "Remove {app}",
      modeFor: "Mode for {app}",
      modeForeground: "foreground",
      modeVirtual: "free pointer",
      modeBackground: "background",
      request: "{agent} on {machine} asks to control {apps}",
      requestAllApps: "all applications (except the ones you exclude on its side)",
      requestNoApp: "this computer",
      requestHint: "Allowing adds it to the list below, with these applications and modes. You can change or remove it later.",
      requestBadge: "Computer-use request",
      allow: "Allow",
      refuse: "Refuse",
      allowed: "{agent} is allowed.",
      refused: "{agent} was refused.",
      saveFailed: "Could not save the sharing settings.",
      answerFailed: "Could not apply your answer: the request may have expired.",
      allApps: "All applications for {agent}",
      allAppsLabel: "All applications",
      allAppsWarning: "This agent can drive every application on this computer except the excluded ones; the applications listed below only set their own mode. Only turn it on for an agent you trust.",
      excludedCount: "{count, plural, =0 {No application excluded} one {# application excluded} other {# applications excluded}}",
      excludedEdit: "Edit exclusions"
    }
  }
};

// locales/fr.json
var fr_default = {
  machines: {
    thisComputer: "Cet ordinateur",
    backToLocal: "Revenir à cet ordinateur",
    status: {
      online: "En ligne",
      unreachable: "Injoignable",
      unauthorized: "Accès révoqué",
      tls_error: "Certificat refusé",
      error: "Erreur",
      unknown: "Pas encore vérifiée"
    },
    switcher: {
      trigger: "Machine : {name}. Changer de machine",
      menuTitle: "Machines",
      actingAs: "en tant que {account}",
      add: "Ajouter une machine…",
      manage: "Gérer les connexions",
      active: "Active",
      switching: "Bascule vers {name}…",
      loadError: "Les machines n'ont pas pu être chargées."
    },
    settings: {
      description: "Les autres machines Timon que cet ordinateur peut piloter. Basculer remplace toute l'interface par celle de la machine choisie, dans cette même fenêtre : chaque machine garde ses agents, ses projets et ses réglages.",
      local: "La machine qui sert cette interface.",
      add: "Ajouter une machine",
      addTitle: "Ajouter une machine",
      addHint: "Sur l'autre machine, ouvrez {settingsPath} et autorisez un nouvel appareil : un code à usage unique s'affiche, valable 5 minutes. La machine doit être joignable en HTTPS (tailscale serve, un reverse proxy…).",
      urlLabel: "Adresse de la machine",
      urlPlaceholder: "https://mon-serveur.exemple.net",
      codeLabel: "Code d'appairage",
      nameLabel: "Nom (facultatif)",
      pair: "Appairer",
      pairing: "Appairage…",
      paired: "{name} ajoutée.",
      repaired: "{name} appairée de nouveau.",
      listTitle: "Machines appairées",
      empty: "Aucune autre machine pour l'instant.",
      loadError: "La liste des machines n'a pas pu être chargée.",
      active: "Active",
      switchTo: "Basculer dessus",
      check: "Vérifier",
      checking: "Vérification…",
      online: "{name} répond.",
      rename: "Renommer",
      renameLabel: "Nom de la machine",
      renamed: "Machine renommée.",
      save: "Enregistrer",
      cancel: "Annuler",
      remove: "Retirer",
      removeConfirm: "Retirer {name} de cet ordinateur ? Son accès est révoqué sur cette machine, et ce que ce navigateur gardait pour elle est effacé.",
      removeAction: "Retirer la machine",
      removed: "Machine retirée.",
      removedNotRevoked: "Machine retirée. Elle n'a pas pu être jointe : révoquez cet ordinateur dans ses réglages Appareils.",
      version: "Version {version}",
      versionUnknown: "Version inconnue",
      apiNewer: "Plus récente que cette interface",
      apiUnknown: "Niveau d'interface inconnu",
      apiTooOld: "Trop ancienne pour cette interface",
      lastSeen: "Jointe le {date}",
      neverSeen: "Jamais jointe",
      actingAs: "Agit en tant que {account}",
      actingAsAdmin: "Agit en tant que {account}, administrateur"
    },
    errors: {
      invalidCode: "La machine a refusé ce code : erroné, expiré ou déjà utilisé. Demandez-lui-en un nouveau.",
      invalidUrl: "Cette adresse ne convient pas : donnez l'adresse de la machine seule, sans identifiants, paramètres ni fragment.",
      httpsRequired: "La machine doit être jointe en HTTPS. Le HTTP simple n'est accepté que sur cet ordinateur lui-même.",
      blockedAddress: "Cette adresse ne désigne jamais une machine Timon.",
      notTimon: "Aucune machine Timon ne répond à cette adresse.",
      requiresTls: "La machine ne voit pas cette connexion comme du HTTPS : vérifiez les réglages HTTPS de son reverse proxy.",
      unreachable: "La machine est injoignable pour le moment.",
      unauthorized: "La machine n'accepte plus cet ordinateur : son accès a été révoqué ou a expiré. Appairez-la de nouveau.",
      tlsError: "Le certificat de la machine a été refusé.",
      redirect: "La machine a répondu par une redirection : donnez son adresse finale.",
      badResponse: "La machine a répondu quelque chose d'inattendu.",
      throttled: "Trop de tentatives. Patientez quelques minutes avant de réessayer.",
      tooMany: "Un parc compte au plus 50 machines.",
      vault: "Le coffre des secrets est indisponible : l'accès aux machines ne peut pas être gardé.",
      incompatible: "Cette machine fait tourner une version de Timon trop ancienne pour cette interface. Mettez-la à jour d'abord.",
      notFound: "Cette machine ne fait plus partie de votre parc.",
      notHere: "Les machines se gèrent depuis un navigateur connecté sur cet ordinateur.",
      sessionRequired: "Connectez-vous d'abord sur cet ordinateur.",
      invalidName: "Ce nom ne convient pas.",
      generic: "Une erreur est survenue. Réessayez."
    },
    banner: {
      unreachable: "{name} est injoignable pour le moment.",
      apiUnknown: "{name} ne dit pas quelle interface elle attend : certains écrans peuvent ne pas fonctionner.",
      apiNewer: "{name} fait tourner un Timon plus récent que cette interface : mettez cette application à jour pour en profiter pleinement.",
      retry: "Réessayer",
      dismiss: "Masquer"
    },
    blocked: {
      unnamed: "Cette machine"
    },
    sharing: {
      switch: "Partager le computer-use de cet ordinateur avec {name}",
      hint: "Permet aux agents de {name} de contrôler l'écran de cet ordinateur, seulement les agents et les applications listés ci-dessous. Désactivé par défaut ; vous pouvez l'arrêter à tout moment avec le bouton d'arrêt.",
      agentsTitle: "Agents de {name} autorisés à contrôler cet ordinateur",
      agentsHint: "Un agent a aussi besoin de l'application dans sa propre liste sur {name} : le mode le plus strict des deux s'applique.",
      noAgents: "Aucun agent n'est encore autorisé. Un agent qui en fait la demande apparaîtra ici, pour que vous l'autorisiez ou le refusiez.",
      noApps: "Aucune application pour l'instant : cet agent ne peut rien faire.",
      addAgentLabel: "Nom de l'agent",
      addAgentPlaceholder: "Nom de l'agent sur cette machine",
      addAgent: "Autoriser l'agent",
      removeAgent: "Retirer",
      addAppLabel: "Ajouter une application pour {agent}",
      addAppPlaceholder: "Nom de l'application",
      addApp: "Ajouter",
      removeApp: "Retirer {app}",
      modeFor: "Mode de {app}",
      modeForeground: "premier plan",
      modeVirtual: "pointeur libre",
      modeBackground: "arrière-plan",
      request: "{agent} sur {machine} demande à contrôler {apps}",
      requestAllApps: "toutes les applications (sauf celles qu'il exclut de son côté)",
      requestNoApp: "cet ordinateur",
      requestHint: "Autoriser l'ajoute à la liste ci-dessous, avec ces applications et ces modes. Vous pourrez le modifier ou le retirer plus tard.",
      requestBadge: "Demande de computer-use",
      allow: "Autoriser",
      refuse: "Refuser",
      allowed: "{agent} est autorisé.",
      refused: "{agent} a été refusé.",
      saveFailed: "Impossible d'enregistrer les réglages de partage.",
      answerFailed: "Impossible d'appliquer votre réponse : la demande a peut-être expiré.",
      allApps: "Toutes les applications pour {agent}",
      allAppsLabel: "Toutes les applications",
      allAppsWarning: "Cet agent peut piloter toutes les applications de cet ordinateur sauf celles exclues ; les applications listées ci-dessous ne fixent que leur propre mode. À n'activer que pour un agent de confiance.",
      excludedCount: "{count, plural, =0 {Aucune application exclue} one {# application exclue} other {# applications exclues}}",
      excludedEdit: "Modifier les exclusions"
    }
  }
};

// locales/it.json
var it_default = {
  machines: {
    thisComputer: "Questo computer",
    backToLocal: "Torna a questo computer",
    status: {
      online: "Online",
      unreachable: "Irraggiungibile",
      unauthorized: "Accesso revocato",
      tls_error: "Certificato rifiutato",
      error: "Errore",
      unknown: "Non ancora verificata"
    },
    switcher: {
      trigger: "Macchina: {name}. Cambia macchina",
      menuTitle: "Macchine",
      actingAs: "come {account}",
      add: "Aggiungi una macchina…",
      manage: "Gestisci le connessioni",
      active: "Attiva",
      switching: "Passaggio a {name}…",
      loadError: "Impossibile caricare le macchine."
    },
    settings: {
      description: "Altre macchine Timon che questo computer può pilotare. Il cambio sostituisce l’intera interfaccia con quella della macchina scelta, in questa stessa finestra: ogni macchina mantiene i propri agenti, progetti e impostazioni.",
      local: "La macchina da cui viene servita questa interfaccia.",
      add: "Aggiungi una macchina",
      addTitle: "Aggiungi una macchina",
      addHint: "Sull’altra macchina, apri {settingsPath} e autorizza un nuovo dispositivo: mostra un codice monouso, valido 5 minuti. La macchina deve essere raggiungibile via HTTPS (tailscale serve, un reverse proxy…).",
      urlLabel: "Indirizzo della macchina",
      urlPlaceholder: "https://my-server.example.net",
      codeLabel: "Codice di abbinamento",
      nameLabel: "Nome (facoltativo)",
      pair: "Abbina",
      pairing: "Abbinamento…",
      paired: "{name} aggiunta.",
      repaired: "{name} abbinata di nuovo.",
      listTitle: "Macchine abbinate",
      empty: "Nessun’altra macchina per ora.",
      loadError: "Impossibile caricare l’elenco delle macchine.",
      active: "Attiva",
      switchTo: "Passa a questa",
      check: "Controlla ora",
      checking: "Controllo…",
      online: "{name} risponde.",
      rename: "Rinomina",
      renameLabel: "Nome della macchina",
      renamed: "Macchina rinominata.",
      save: "Salva",
      cancel: "Annulla",
      remove: "Rimuovi",
      removeConfirm: "Rimuovere {name} da questo computer? Il suo accesso viene revocato su quella macchina e ciò che questo browser conservava per essa viene cancellato.",
      removeAction: "Rimuovi la macchina",
      removed: "Macchina rimossa.",
      removedNotRevoked: "Macchina rimossa. Non è stato possibile raggiungerla: revoca questo computer nelle sue impostazioni Dispositivi.",
      version: "Versione {version}",
      versionUnknown: "Versione sconosciuta",
      apiNewer: "Più recente di questa interfaccia",
      apiUnknown: "Livello dell’interfaccia sconosciuto",
      apiTooOld: "Troppo vecchia per questa interfaccia",
      lastSeen: "Ultimo contatto {date}",
      neverSeen: "Mai raggiunta",
      actingAs: "Agisce come {account}",
      actingAsAdmin: "Agisce come {account}, amministratore"
    },
    errors: {
      invalidCode: "La macchina ha rifiutato questo codice: errato, scaduto o già usato. Chiedigliene uno nuovo.",
      invalidUrl: "Questo indirizzo non può essere usato: indica solo l’indirizzo della macchina, senza login, query o frammento.",
      httpsRequired: "La macchina deve essere raggiunta via HTTPS. L’HTTP semplice è accettato solo su questo stesso computer.",
      blockedAddress: "Questo indirizzo non punta mai a una macchina Timon.",
      notTimon: "Nessuna macchina Timon risponde a questo indirizzo.",
      requiresTls: "La macchina non vede questa connessione come HTTPS: controlla le impostazioni HTTPS del suo reverse proxy.",
      unreachable: "La macchina non è raggiungibile in questo momento.",
      unauthorized: "La macchina non accetta più questo computer: il suo accesso è stato revocato o è scaduto. Abbinala di nuovo.",
      tlsError: "Il certificato della macchina è stato rifiutato.",
      redirect: "La macchina ha risposto con un reindirizzamento: indica il suo indirizzo finale.",
      badResponse: "La macchina ha risposto qualcosa di inatteso.",
      throttled: "Troppi tentativi. Attendi qualche minuto prima di riprovare.",
      tooMany: "Una flotta contiene al massimo 50 macchine.",
      vault: "L’archivio dei segreti non è disponibile: non è possibile conservare l’accesso alla macchina.",
      incompatible: "Questa macchina esegue una versione di Timon troppo vecchia per questa interfaccia. Aggiornala prima.",
      notFound: "Questa macchina non è più nella tua flotta.",
      notHere: "Le macchine si gestiscono da un browser con accesso effettuato su questo computer.",
      sessionRequired: "Accedi prima su questo computer.",
      invalidName: "Questo nome non può essere usato.",
      generic: "Qualcosa è andato storto. Riprova."
    },
    banner: {
      unreachable: "{name} non è raggiungibile in questo momento.",
      apiUnknown: "{name} non dice quale interfaccia si aspetta: alcune schermate potrebbero non funzionare.",
      apiNewer: "{name} esegue un Timon più recente di questa interfaccia: aggiorna questa app per usarla appieno.",
      retry: "Riprova",
      dismiss: "Ignora"
    },
    blocked: {
      unnamed: "Questa macchina"
    },
    sharing: {
      switch: "Share the computer use of this computer with {name}",
      hint: "Lets agents of {name} control this computer's screen, only the agents and applications listed below. Off by default; you can stop it at any time with the stop button.",
      agentsTitle: "Agents of {name} allowed to control this computer",
      agentsHint: "An agent also needs the application in its own list on {name}: the stricter mode of the two applies.",
      noAgents: "No agent is allowed yet. An agent that asks will appear here for you to allow or refuse.",
      noApps: "No application yet: this agent can do nothing.",
      addAgentLabel: "Agent name",
      addAgentPlaceholder: "Agent name on that machine",
      addAgent: "Allow agent",
      removeAgent: "Remove",
      addAppLabel: "Add an application for {agent}",
      addAppPlaceholder: "Application name",
      addApp: "Add",
      removeApp: "Remove {app}",
      modeFor: "Mode for {app}",
      modeForeground: "foreground",
      modeVirtual: "free pointer",
      modeBackground: "background",
      request: "{agent} on {machine} asks to control {apps}",
      requestAllApps: "all applications (except the ones you exclude on its side)",
      requestNoApp: "this computer",
      requestHint: "Allowing adds it to the list below, with these applications and modes. You can change or remove it later.",
      requestBadge: "Computer-use request",
      allow: "Allow",
      refuse: "Refuse",
      allowed: "{agent} is allowed.",
      refused: "{agent} was refused.",
      saveFailed: "Could not save the sharing settings.",
      answerFailed: "Could not apply your answer: the request may have expired.",
      allApps: "All applications for {agent}",
      allAppsLabel: "All applications",
      allAppsWarning: "This agent can drive every application on this computer except the excluded ones; the applications listed below only set their own mode. Only turn it on for an agent you trust.",
      excludedCount: "{count, plural, =0 {No application excluded} one {# application excluded} other {# applications excluded}}",
      excludedEdit: "Edit exclusions"
    }
  }
};

// locales/ja.json
var ja_default = {
  machines: {
    thisComputer: "このコンピューター",
    backToLocal: "このコンピューターに戻る",
    status: {
      online: "オンライン",
      unreachable: "接続不可",
      unauthorized: "アクセス取り消し済み",
      tls_error: "証明書が拒否されました",
      error: "エラー",
      unknown: "未確認"
    },
    switcher: {
      trigger: "マシン: {name}。マシンを切り替え",
      menuTitle: "マシン",
      actingAs: "{account} として",
      add: "マシンを追加…",
      manage: "接続を管理",
      active: "アクティブ",
      switching: "{name} に切り替え中…",
      loadError: "マシンを読み込めませんでした。"
    },
    settings: {
      description: "このコンピューターから操作できる他の Timon マシン。切り替えると、同じウィンドウでインターフェース全体が選んだマシンのものに置き換わります: 各マシンはそれぞれのエージェント、プロジェクト、設定を持ちます。",
      local: "このインターフェースを提供しているマシン。",
      add: "マシンを追加",
      addTitle: "マシンを追加",
      addHint: "もう一方のマシンで {settingsPath} を開き、新しいデバイスを承認してください: 5 分間有効なワンタイムコードが表示されます。マシンには HTTPS (tailscale serve、リバースプロキシ…) でアクセスできる必要があります。",
      urlLabel: "マシンのアドレス",
      urlPlaceholder: "https://my-server.example.net",
      codeLabel: "ペアリングコード",
      nameLabel: "名前 (任意)",
      pair: "ペアリング",
      pairing: "ペアリング中…",
      paired: "{name} を追加しました。",
      repaired: "{name} を再ペアリングしました。",
      listTitle: "ペアリング済みのマシン",
      empty: "他のマシンはまだありません。",
      loadError: "マシンの一覧を読み込めませんでした。",
      active: "アクティブ",
      switchTo: "切り替える",
      check: "今すぐ確認",
      checking: "確認中…",
      online: "{name} が応答しました。",
      rename: "名前を変更",
      renameLabel: "マシン名",
      renamed: "マシン名を変更しました。",
      save: "保存",
      cancel: "キャンセル",
      remove: "削除",
      removeConfirm: "このコンピューターから {name} を削除しますか？そのマシンでのアクセスは取り消され、このブラウザーが保持していた情報は消去されます。",
      removeAction: "マシンを削除",
      removed: "マシンを削除しました。",
      removedNotRevoked: "マシンを削除しました。接続できなかったため、そのマシンのデバイス設定でこのコンピューターを取り消してください。",
      version: "バージョン {version}",
      versionUnknown: "バージョン不明",
      apiNewer: "このインターフェースより新しい",
      apiUnknown: "インターフェースのレベル不明",
      apiTooOld: "このインターフェースには古すぎます",
      lastSeen: "最終接続 {date}",
      neverSeen: "未接続",
      actingAs: "{account} として操作",
      actingAsAdmin: "{account} (管理者) として操作"
    },
    errors: {
      invalidCode: "マシンがこのコードを拒否しました: 間違っているか、期限切れか、使用済みです。新しいコードを発行してもらってください。",
      invalidUrl: "このアドレスは使用できません: ログイン情報、クエリ、フラグメントを含まない、マシンのアドレスだけを指定してください。",
      httpsRequired: "マシンには HTTPS で接続する必要があります。平文の HTTP は、このコンピューター自身でのみ受け付けます。",
      blockedAddress: "このアドレスが Timon のマシンを指すことはありません。",
      notTimon: "このアドレスで応答する Timon マシンはありません。",
      requiresTls: "マシンはこの接続を HTTPS とみなしていません: リバースプロキシの HTTPS 設定を確認してください。",
      unreachable: "現在マシンに接続できません。",
      unauthorized: "マシンはこのコンピューターを受け付けなくなりました: アクセスが取り消されたか期限切れです。再度ペアリングしてください。",
      tlsError: "マシンの証明書が拒否されました。",
      redirect: "マシンがリダイレクトで応答しました: 最終的なアドレスを指定してください。",
      badResponse: "マシンが予期しない応答を返しました。",
      throttled: "試行回数が多すぎます。数分待ってからもう一度お試しください。",
      tooMany: "フリートに登録できるマシンは最大 50 台です。",
      vault: "シークレット保管庫を利用できません: マシンへのアクセスを保持できません。",
      incompatible: "このマシンは、このインターフェースには古すぎるバージョンの Timon を実行しています。先に更新してください。",
      notFound: "このマシンはもうフリートにありません。",
      notHere: "マシンは、このコンピューターでサインインしたブラウザーから管理します。",
      sessionRequired: "まずこのコンピューターでサインインしてください。",
      invalidName: "この名前は使用できません。",
      generic: "問題が発生しました。もう一度お試しください。"
    },
    banner: {
      unreachable: "現在 {name} に接続できません。",
      apiUnknown: "{name} は想定するインターフェースを示していません: 一部の画面が動作しない可能性があります。",
      apiNewer: "{name} はこのインターフェースより新しい Timon を実行しています: 十分に使うにはこのアプリを更新してください。",
      retry: "再試行",
      dismiss: "閉じる"
    },
    blocked: {
      unnamed: "このマシン"
    },
    sharing: {
      switch: "Share the computer use of this computer with {name}",
      hint: "Lets agents of {name} control this computer's screen, only the agents and applications listed below. Off by default; you can stop it at any time with the stop button.",
      agentsTitle: "Agents of {name} allowed to control this computer",
      agentsHint: "An agent also needs the application in its own list on {name}: the stricter mode of the two applies.",
      noAgents: "No agent is allowed yet. An agent that asks will appear here for you to allow or refuse.",
      noApps: "No application yet: this agent can do nothing.",
      addAgentLabel: "Agent name",
      addAgentPlaceholder: "Agent name on that machine",
      addAgent: "Allow agent",
      removeAgent: "Remove",
      addAppLabel: "Add an application for {agent}",
      addAppPlaceholder: "Application name",
      addApp: "Add",
      removeApp: "Remove {app}",
      modeFor: "Mode for {app}",
      modeForeground: "foreground",
      modeVirtual: "free pointer",
      modeBackground: "background",
      request: "{agent} on {machine} asks to control {apps}",
      requestAllApps: "all applications (except the ones you exclude on its side)",
      requestNoApp: "this computer",
      requestHint: "Allowing adds it to the list below, with these applications and modes. You can change or remove it later.",
      requestBadge: "Computer-use request",
      allow: "Allow",
      refuse: "Refuse",
      allowed: "{agent} is allowed.",
      refused: "{agent} was refused.",
      saveFailed: "Could not save the sharing settings.",
      answerFailed: "Could not apply your answer: the request may have expired.",
      allApps: "All applications for {agent}",
      allAppsLabel: "All applications",
      allAppsWarning: "This agent can drive every application on this computer except the excluded ones; the applications listed below only set their own mode. Only turn it on for an agent you trust.",
      excludedCount: "{count, plural, =0 {No application excluded} one {# application excluded} other {# applications excluded}}",
      excludedEdit: "Edit exclusions"
    }
  }
};

// locales/ko.json
var ko_default = {
  machines: {
    thisComputer: "이 컴퓨터",
    backToLocal: "이 컴퓨터로 돌아가기",
    status: {
      online: "온라인",
      unreachable: "연결할 수 없음",
      unauthorized: "접근 취소됨",
      tls_error: "인증서 거부됨",
      error: "오류",
      unknown: "아직 확인 안 됨"
    },
    switcher: {
      trigger: "머신: {name}. 머신 전환",
      menuTitle: "머신",
      actingAs: "{account}(으)로",
      add: "머신 추가…",
      manage: "연결 관리",
      active: "활성",
      switching: "{name}(으)로 전환 중…",
      loadError: "머신을 불러올 수 없습니다."
    },
    settings: {
      description: "이 컴퓨터가 조작할 수 있는 다른 Timon 머신입니다. 전환하면 같은 창에서 인터페이스 전체가 선택한 머신의 것으로 바뀝니다: 각 머신은 자체 에이전트, 프로젝트, 설정을 유지합니다.",
      local: "이 인터페이스를 제공하는 머신.",
      add: "머신 추가",
      addTitle: "머신 추가",
      addHint: "다른 머신에서 {settingsPath}을(를) 열고 새 기기를 승인하세요: 5분 동안 유효한 일회용 코드가 표시됩니다. 머신은 HTTPS(tailscale serve, 리버스 프록시…)로 접근할 수 있어야 합니다.",
      urlLabel: "머신 주소",
      urlPlaceholder: "https://my-server.example.net",
      codeLabel: "페어링 코드",
      nameLabel: "이름 (선택 사항)",
      pair: "페어링",
      pairing: "페어링 중…",
      paired: "{name}이(가) 추가되었습니다.",
      repaired: "{name}이(가) 다시 페어링되었습니다.",
      listTitle: "페어링된 머신",
      empty: "아직 다른 머신이 없습니다.",
      loadError: "머신 목록을 불러올 수 없습니다.",
      active: "활성",
      switchTo: "전환",
      check: "지금 확인",
      checking: "확인 중…",
      online: "{name}이(가) 응답합니다.",
      rename: "이름 바꾸기",
      renameLabel: "머신 이름",
      renamed: "머신 이름이 바뀌었습니다.",
      save: "저장",
      cancel: "취소",
      remove: "제거",
      removeConfirm: "이 컴퓨터에서 {name}을(를) 제거하시겠습니까? 그 머신에서 접근 권한이 취소되며, 이 브라우저가 보관한 정보는 지워집니다.",
      removeAction: "머신 제거",
      removed: "머신이 제거되었습니다.",
      removedNotRevoked: "머신이 제거되었습니다. 연결할 수 없었으니 그 머신의 기기 설정에서 이 컴퓨터를 취소하세요.",
      version: "버전 {version}",
      versionUnknown: "버전 알 수 없음",
      apiNewer: "이 인터페이스보다 새로움",
      apiUnknown: "인터페이스 수준 알 수 없음",
      apiTooOld: "이 인터페이스에 비해 너무 오래됨",
      lastSeen: "마지막 연결 {date}",
      neverSeen: "연결된 적 없음",
      actingAs: "{account}(으)로 동작",
      actingAsAdmin: "{account}(관리자)(으)로 동작"
    },
    errors: {
      invalidCode: "머신이 이 코드를 거부했습니다: 틀렸거나, 만료되었거나, 이미 사용되었습니다. 새 코드를 요청하세요.",
      invalidUrl: "이 주소는 사용할 수 없습니다: 로그인 정보, 쿼리, 프래그먼트 없이 머신 주소만 입력하세요.",
      httpsRequired: "머신은 HTTPS로 접근해야 합니다. 일반 HTTP는 이 컴퓨터 자체에서만 허용됩니다.",
      blockedAddress: "이 주소는 절대 Timon 머신을 가리키지 않습니다.",
      notTimon: "이 주소에서 응답하는 Timon 머신이 없습니다.",
      requiresTls: "머신이 이 연결을 HTTPS로 보지 않습니다: 리버스 프록시의 HTTPS 설정을 확인하세요.",
      unreachable: "지금은 머신에 연결할 수 없습니다.",
      unauthorized: "머신이 더 이상 이 컴퓨터를 받지 않습니다: 접근이 취소되었거나 만료되었습니다. 다시 페어링하세요.",
      tlsError: "머신의 인증서가 거부되었습니다.",
      redirect: "머신이 리디렉션으로 응답했습니다: 최종 주소를 입력하세요.",
      badResponse: "머신이 예상치 못한 응답을 보냈습니다.",
      throttled: "시도 횟수가 너무 많습니다. 몇 분 기다린 뒤 다시 시도하세요.",
      tooMany: "플릿에는 머신을 최대 50대까지 둘 수 있습니다.",
      vault: "시크릿 볼트를 사용할 수 없습니다: 머신 접근 권한을 보관할 수 없습니다.",
      incompatible: "이 머신은 이 인터페이스에 비해 너무 오래된 Timon 버전을 실행 중입니다. 먼저 업데이트하세요.",
      notFound: "이 머신은 더 이상 플릿에 없습니다.",
      notHere: "머신은 이 컴퓨터에서 로그인한 브라우저로 관리합니다.",
      sessionRequired: "먼저 이 컴퓨터에서 로그인하세요.",
      invalidName: "이 이름은 사용할 수 없습니다.",
      generic: "문제가 발생했습니다. 다시 시도하세요."
    },
    banner: {
      unreachable: "지금은 {name}에 연결할 수 없습니다.",
      apiUnknown: "{name}이(가) 어떤 인터페이스를 기대하는지 밝히지 않습니다: 일부 화면이 작동하지 않을 수 있습니다.",
      apiNewer: "{name}은(는) 이 인터페이스보다 새로운 Timon을 실행 중입니다: 완전히 사용하려면 이 앱을 업데이트하세요.",
      retry: "다시 시도",
      dismiss: "닫기"
    },
    blocked: {
      unnamed: "이 머신"
    },
    sharing: {
      switch: "Share the computer use of this computer with {name}",
      hint: "Lets agents of {name} control this computer's screen, only the agents and applications listed below. Off by default; you can stop it at any time with the stop button.",
      agentsTitle: "Agents of {name} allowed to control this computer",
      agentsHint: "An agent also needs the application in its own list on {name}: the stricter mode of the two applies.",
      noAgents: "No agent is allowed yet. An agent that asks will appear here for you to allow or refuse.",
      noApps: "No application yet: this agent can do nothing.",
      addAgentLabel: "Agent name",
      addAgentPlaceholder: "Agent name on that machine",
      addAgent: "Allow agent",
      removeAgent: "Remove",
      addAppLabel: "Add an application for {agent}",
      addAppPlaceholder: "Application name",
      addApp: "Add",
      removeApp: "Remove {app}",
      modeFor: "Mode for {app}",
      modeForeground: "foreground",
      modeVirtual: "free pointer",
      modeBackground: "background",
      request: "{agent} on {machine} asks to control {apps}",
      requestAllApps: "all applications (except the ones you exclude on its side)",
      requestNoApp: "this computer",
      requestHint: "Allowing adds it to the list below, with these applications and modes. You can change or remove it later.",
      requestBadge: "Computer-use request",
      allow: "Allow",
      refuse: "Refuse",
      allowed: "{agent} is allowed.",
      refused: "{agent} was refused.",
      saveFailed: "Could not save the sharing settings.",
      answerFailed: "Could not apply your answer: the request may have expired.",
      allApps: "All applications for {agent}",
      allAppsLabel: "All applications",
      allAppsWarning: "This agent can drive every application on this computer except the excluded ones; the applications listed below only set their own mode. Only turn it on for an agent you trust.",
      excludedCount: "{count, plural, =0 {No application excluded} one {# application excluded} other {# applications excluded}}",
      excludedEdit: "Edit exclusions"
    }
  }
};

// locales/nl.json
var nl_default = {
  machines: {
    thisComputer: "Deze computer",
    backToLocal: "Terug naar deze computer",
    status: {
      online: "Online",
      unreachable: "Onbereikbaar",
      unauthorized: "Toegang ingetrokken",
      tls_error: "Certificaat geweigerd",
      error: "Fout",
      unknown: "Nog niet gecontroleerd"
    },
    switcher: {
      trigger: "Machine: {name}. Van machine wisselen",
      menuTitle: "Machines",
      actingAs: "als {account}",
      add: "Machine toevoegen…",
      manage: "Verbindingen beheren",
      active: "Actief",
      switching: "Wisselen naar {name}…",
      loadError: "De machines konden niet worden geladen."
    },
    settings: {
      description: "Andere Timon-machines die deze computer kan besturen. Wisselen vervangt de hele interface door die van de gekozen machine, in hetzelfde venster: elke machine houdt haar eigen agents, projecten en instellingen.",
      local: "De machine waarvandaan deze interface wordt geserveerd.",
      add: "Machine toevoegen",
      addTitle: "Machine toevoegen",
      addHint: "Open op de andere machine {settingsPath} en autoriseer een nieuw apparaat: het toont een eenmalige code, 5 minuten geldig. De machine moet via HTTPS bereikbaar zijn (tailscale serve, een reverse proxy…).",
      urlLabel: "Adres van de machine",
      urlPlaceholder: "https://mijn-server.example.net",
      codeLabel: "Koppelcode",
      nameLabel: "Naam (optioneel)",
      pair: "Koppelen",
      pairing: "Koppelen…",
      paired: "{name} toegevoegd.",
      repaired: "{name} opnieuw gekoppeld.",
      listTitle: "Gekoppelde machines",
      empty: "Nog geen andere machine.",
      loadError: "De lijst met machines kon niet worden geladen.",
      active: "Actief",
      switchTo: "Ernaar wisselen",
      check: "Nu controleren",
      checking: "Controleren…",
      online: "{name} antwoordt.",
      rename: "Hernoemen",
      renameLabel: "Naam van de machine",
      renamed: "Machine hernoemd.",
      save: "Opslaan",
      cancel: "Annuleren",
      remove: "Verwijderen",
      removeConfirm: "{name} van deze computer verwijderen? De toegang wordt op die machine ingetrokken, en wat deze browser ervoor bewaarde, wordt gewist.",
      removeAction: "Machine verwijderen",
      removed: "Machine verwijderd.",
      removedNotRevoked: "Machine verwijderd. Ze was niet bereikbaar: trek deze computer in via haar instellingen voor Apparaten.",
      version: "Versie {version}",
      versionUnknown: "Versie onbekend",
      apiNewer: "Nieuwer dan deze interface",
      apiUnknown: "Interfaceniveau onbekend",
      apiTooOld: "Te oud voor deze interface",
      lastSeen: "Laatst bereikt {date}",
      neverSeen: "Nooit bereikt",
      actingAs: "Handelt als {account}",
      actingAsAdmin: "Handelt als {account}, beheerder"
    },
    errors: {
      invalidCode: "De machine weigerde deze code: onjuist, verlopen of al gebruikt. Vraag een nieuwe.",
      invalidUrl: "Dit adres kan niet worden gebruikt: geef alleen het adres van de machine, zonder login, query of fragment.",
      httpsRequired: "De machine moet via HTTPS worden bereikt. Gewone HTTP wordt alleen op deze computer zelf geaccepteerd.",
      blockedAddress: "Dit adres wijst nooit naar een Timon-machine.",
      notTimon: "Er antwoordt geen Timon-machine op dit adres.",
      requiresTls: "De machine ziet deze verbinding niet als HTTPS: controleer de HTTPS-instellingen van haar reverse proxy.",
      unreachable: "De machine is nu niet bereikbaar.",
      unauthorized: "De machine accepteert deze computer niet meer: de toegang is ingetrokken of verlopen. Koppel haar opnieuw.",
      tlsError: "Het certificaat van de machine is geweigerd.",
      redirect: "De machine antwoordde met een omleiding: geef haar uiteindelijke adres.",
      badResponse: "De machine antwoordde iets onverwachts.",
      throttled: "Te veel pogingen. Wacht een paar minuten voordat je het opnieuw probeert.",
      tooMany: "Een vloot telt hooguit 50 machines.",
      vault: "De geheimenkluis is niet beschikbaar: machinetoegang kan niet worden bewaard.",
      incompatible: "Deze machine draait een Timon-versie die te oud is voor deze interface. Werk haar eerst bij.",
      notFound: "Deze machine zit niet meer in je vloot.",
      notHere: "Machines worden beheerd vanuit een browser die op deze computer is aangemeld.",
      sessionRequired: "Meld je eerst aan op deze computer.",
      invalidName: "Deze naam kan niet worden gebruikt.",
      generic: "Er ging iets mis. Probeer het opnieuw."
    },
    banner: {
      unreachable: "{name} is nu niet bereikbaar.",
      apiUnknown: "{name} zegt niet welke interface hij verwacht: sommige schermen werken misschien niet.",
      apiNewer: "{name} draait een nieuwere Timon dan deze interface: werk deze app bij om hem volledig te gebruiken.",
      retry: "Opnieuw proberen",
      dismiss: "Sluiten"
    },
    blocked: {
      unnamed: "Deze machine"
    },
    sharing: {
      switch: "Share the computer use of this computer with {name}",
      hint: "Lets agents of {name} control this computer's screen, only the agents and applications listed below. Off by default; you can stop it at any time with the stop button.",
      agentsTitle: "Agents of {name} allowed to control this computer",
      agentsHint: "An agent also needs the application in its own list on {name}: the stricter mode of the two applies.",
      noAgents: "No agent is allowed yet. An agent that asks will appear here for you to allow or refuse.",
      noApps: "No application yet: this agent can do nothing.",
      addAgentLabel: "Agent name",
      addAgentPlaceholder: "Agent name on that machine",
      addAgent: "Allow agent",
      removeAgent: "Remove",
      addAppLabel: "Add an application for {agent}",
      addAppPlaceholder: "Application name",
      addApp: "Add",
      removeApp: "Remove {app}",
      modeFor: "Mode for {app}",
      modeForeground: "foreground",
      modeVirtual: "free pointer",
      modeBackground: "background",
      request: "{agent} on {machine} asks to control {apps}",
      requestAllApps: "all applications (except the ones you exclude on its side)",
      requestNoApp: "this computer",
      requestHint: "Allowing adds it to the list below, with these applications and modes. You can change or remove it later.",
      requestBadge: "Computer-use request",
      allow: "Allow",
      refuse: "Refuse",
      allowed: "{agent} is allowed.",
      refused: "{agent} was refused.",
      saveFailed: "Could not save the sharing settings.",
      answerFailed: "Could not apply your answer: the request may have expired.",
      allApps: "All applications for {agent}",
      allAppsLabel: "All applications",
      allAppsWarning: "This agent can drive every application on this computer except the excluded ones; the applications listed below only set their own mode. Only turn it on for an agent you trust.",
      excludedCount: "{count, plural, =0 {No application excluded} one {# application excluded} other {# applications excluded}}",
      excludedEdit: "Edit exclusions"
    }
  }
};

// locales/pl.json
var pl_default = {
  machines: {
    thisComputer: "Ten komputer",
    backToLocal: "Wróć do tego komputera",
    status: {
      online: "Online",
      unreachable: "Nieosiągalna",
      unauthorized: "Dostęp odwołany",
      tls_error: "Certyfikat odrzucony",
      error: "Błąd",
      unknown: "Jeszcze niesprawdzona"
    },
    switcher: {
      trigger: "Maszyna: {name}. Przełącz maszyny",
      menuTitle: "Maszyny",
      actingAs: "jako {account}",
      add: "Dodaj maszynę…",
      manage: "Zarządzaj połączeniami",
      active: "Aktywna",
      switching: "Przełączanie na {name}…",
      loadError: "Nie udało się wczytać maszyn."
    },
    settings: {
      description: "Inne maszyny Timon, którymi ten komputer może sterować. Przełączenie zastępuje cały interfejs interfejsem wybranej maszyny, w tym samym oknie: każda maszyna zachowuje własnych agentów, projekty i ustawienia.",
      local: "Maszyna, z której serwowany jest ten interfejs.",
      add: "Dodaj maszynę",
      addTitle: "Dodaj maszynę",
      addHint: "Na drugiej maszynie otwórz {settingsPath} i autoryzuj nowe urządzenie: pokaże jednorazowy kod ważny 5 minut. Maszyna musi być osiągalna przez HTTPS (tailscale serve, reverse proxy…).",
      urlLabel: "Adres maszyny",
      urlPlaceholder: "https://my-server.example.net",
      codeLabel: "Kod parowania",
      nameLabel: "Nazwa (opcjonalnie)",
      pair: "Sparuj",
      pairing: "Parowanie…",
      paired: "Dodano {name}.",
      repaired: "Ponownie sparowano {name}.",
      listTitle: "Sparowane maszyny",
      empty: "Brak innych maszyn.",
      loadError: "Nie udało się wczytać listy maszyn.",
      active: "Aktywna",
      switchTo: "Przełącz na nią",
      check: "Sprawdź teraz",
      checking: "Sprawdzanie…",
      online: "{name} odpowiada.",
      rename: "Zmień nazwę",
      renameLabel: "Nazwa maszyny",
      renamed: "Zmieniono nazwę maszyny.",
      save: "Zapisz",
      cancel: "Anuluj",
      remove: "Usuń",
      removeConfirm: "Usunąć {name} z tego komputera? Jego dostęp zostanie odwołany na tamtej maszynie, a to, co ta przeglądarka dla niej przechowywała, zostanie usunięte.",
      removeAction: "Usuń maszynę",
      removed: "Maszyna usunięta.",
      removedNotRevoked: "Maszyna usunięta. Nie udało się z nią połączyć: odwołaj ten komputer w jej ustawieniach Urządzenia.",
      version: "Wersja {version}",
      versionUnknown: "Wersja nieznana",
      apiNewer: "Nowsza niż ten interfejs",
      apiUnknown: "Poziom interfejsu nieznany",
      apiTooOld: "Za stara dla tego interfejsu",
      lastSeen: "Ostatnio osiągnięta {date}",
      neverSeen: "Nigdy nieosiągnięta",
      actingAs: "Działa jako {account}",
      actingAsAdmin: "Działa jako {account}, administrator"
    },
    errors: {
      invalidCode: "Maszyna odrzuciła ten kod: błędny, wygasły lub już użyty. Poproś ją o nowy.",
      invalidUrl: "Tego adresu nie można użyć: podaj sam adres maszyny, bez loginu, zapytania i fragmentu.",
      httpsRequired: "Z maszyną trzeba łączyć się przez HTTPS. Zwykły HTTP jest akceptowany tylko na tym komputerze.",
      blockedAddress: "Ten adres nigdy nie wskazuje maszyny Timon.",
      notTimon: "Pod tym adresem nie odpowiada żadna maszyna Timon.",
      requiresTls: "Maszyna nie widzi tego połączenia jako HTTPS: sprawdź ustawienia HTTPS jej reverse proxy.",
      unreachable: "Z maszyną nie można się teraz połączyć.",
      unauthorized: "Maszyna nie akceptuje już tego komputera: jego dostęp odwołano lub wygasł. Sparuj ją ponownie.",
      tlsError: "Certyfikat maszyny został odrzucony.",
      redirect: "Maszyna odpowiedziała przekierowaniem: podaj jej docelowy adres.",
      badResponse: "Maszyna odpowiedziała czymś nieoczekiwanym.",
      throttled: "Zbyt wiele prób. Odczekaj kilka minut przed ponowną próbą.",
      tooMany: "Flota może liczyć najwyżej 50 maszyn.",
      vault: "Sejf sekretów jest niedostępny: nie można przechować dostępu do maszyny.",
      incompatible: "Ta maszyna ma wersję Timon zbyt starą dla tego interfejsu. Najpierw ją zaktualizuj.",
      notFound: "Tej maszyny nie ma już w twojej flocie.",
      notHere: "Maszynami zarządza się z przeglądarki zalogowanej na tym komputerze.",
      sessionRequired: "Najpierw zaloguj się na tym komputerze.",
      invalidName: "Tej nazwy nie można użyć.",
      generic: "Coś poszło nie tak. Spróbuj ponownie."
    },
    banner: {
      unreachable: "Z {name} nie można się teraz połączyć.",
      apiUnknown: "{name} nie mówi, jakiego interfejsu oczekuje: niektóre ekrany mogą nie działać.",
      apiNewer: "{name} ma nowszy Timon niż ten interfejs: zaktualizuj tę aplikację, aby w pełni z niej korzystać.",
      retry: "Ponów",
      dismiss: "Odrzuć"
    },
    blocked: {
      unnamed: "Ta maszyna"
    },
    sharing: {
      switch: "Share the computer use of this computer with {name}",
      hint: "Lets agents of {name} control this computer's screen, only the agents and applications listed below. Off by default; you can stop it at any time with the stop button.",
      agentsTitle: "Agents of {name} allowed to control this computer",
      agentsHint: "An agent also needs the application in its own list on {name}: the stricter mode of the two applies.",
      noAgents: "No agent is allowed yet. An agent that asks will appear here for you to allow or refuse.",
      noApps: "No application yet: this agent can do nothing.",
      addAgentLabel: "Agent name",
      addAgentPlaceholder: "Agent name on that machine",
      addAgent: "Allow agent",
      removeAgent: "Remove",
      addAppLabel: "Add an application for {agent}",
      addAppPlaceholder: "Application name",
      addApp: "Add",
      removeApp: "Remove {app}",
      modeFor: "Mode for {app}",
      modeForeground: "foreground",
      modeVirtual: "free pointer",
      modeBackground: "background",
      request: "{agent} on {machine} asks to control {apps}",
      requestAllApps: "all applications (except the ones you exclude on its side)",
      requestNoApp: "this computer",
      requestHint: "Allowing adds it to the list below, with these applications and modes. You can change or remove it later.",
      requestBadge: "Computer-use request",
      allow: "Allow",
      refuse: "Refuse",
      allowed: "{agent} is allowed.",
      refused: "{agent} was refused.",
      saveFailed: "Could not save the sharing settings.",
      answerFailed: "Could not apply your answer: the request may have expired.",
      allApps: "All applications for {agent}",
      allAppsLabel: "All applications",
      allAppsWarning: "This agent can drive every application on this computer except the excluded ones; the applications listed below only set their own mode. Only turn it on for an agent you trust.",
      excludedCount: "{count, plural, =0 {No application excluded} one {# application excluded} other {# applications excluded}}",
      excludedEdit: "Edit exclusions"
    }
  }
};

// locales/pt-BR.json
var pt_BR_default = {
  machines: {
    thisComputer: "Este computador",
    backToLocal: "Voltar a este computador",
    status: {
      online: "Online",
      unreachable: "Inacessível",
      unauthorized: "Acesso revogado",
      tls_error: "Certificado recusado",
      error: "Erro",
      unknown: "Ainda não verificada"
    },
    switcher: {
      trigger: "Máquina: {name}. Trocar de máquina",
      menuTitle: "Máquinas",
      actingAs: "como {account}",
      add: "Adicionar uma máquina…",
      manage: "Gerenciar conexões",
      active: "Ativa",
      switching: "Mudando para {name}…",
      loadError: "Não foi possível carregar as máquinas."
    },
    settings: {
      description: "Outras máquinas Timon que este computador pode controlar. Trocar substitui toda a interface pela da máquina escolhida, nesta mesma janela: cada máquina mantém seus próprios agentes, projetos e configurações.",
      local: "A máquina que serve esta interface.",
      add: "Adicionar uma máquina",
      addTitle: "Adicionar uma máquina",
      addHint: "Na outra máquina, abra {settingsPath} e autorize um novo dispositivo: ele mostra um código de uso único, válido por 5 minutos. A máquina deve estar acessível por HTTPS (tailscale serve, um proxy reverso…).",
      urlLabel: "Endereço da máquina",
      urlPlaceholder: "https://my-server.example.net",
      codeLabel: "Código de pareamento",
      nameLabel: "Nome (opcional)",
      pair: "Parear",
      pairing: "Pareando…",
      paired: "{name} adicionada.",
      repaired: "{name} pareada novamente.",
      listTitle: "Máquinas pareadas",
      empty: "Nenhuma outra máquina ainda.",
      loadError: "Não foi possível carregar a lista de máquinas.",
      active: "Ativa",
      switchTo: "Mudar para ela",
      check: "Verificar agora",
      checking: "Verificando…",
      online: "{name} responde.",
      rename: "Renomear",
      renameLabel: "Nome da máquina",
      renamed: "Máquina renomeada.",
      save: "Salvar",
      cancel: "Cancelar",
      remove: "Remover",
      removeConfirm: "Remover {name} deste computador? O acesso dela é revogado nessa máquina e o que este navegador guardou sobre ela é apagado.",
      removeAction: "Remover a máquina",
      removed: "Máquina removida.",
      removedNotRevoked: "Máquina removida. Não foi possível alcançá-la: revogue este computador nas configurações de Dispositivos dela.",
      version: "Versão {version}",
      versionUnknown: "Versão desconhecida",
      apiNewer: "Mais recente que esta interface",
      apiUnknown: "Nível de interface desconhecido",
      apiTooOld: "Antiga demais para esta interface",
      lastSeen: "Último contato {date}",
      neverSeen: "Nunca alcançada",
      actingAs: "Atua como {account}",
      actingAsAdmin: "Atua como {account}, administrador"
    },
    errors: {
      invalidCode: "A máquina recusou este código: incorreto, expirado ou já usado. Peça um novo a ela.",
      invalidUrl: "Este endereço não pode ser usado: informe apenas o endereço da máquina, sem login, query ou fragmento.",
      httpsRequired: "A máquina deve ser acessada por HTTPS. HTTP simples só é aceito neste próprio computador.",
      blockedAddress: "Este endereço nunca aponta para uma máquina Timon.",
      notTimon: "Nenhuma máquina Timon responde neste endereço.",
      requiresTls: "A máquina não enxerga esta conexão como HTTPS: verifique as configurações de HTTPS do proxy reverso dela.",
      unreachable: "Não foi possível alcançar a máquina agora.",
      unauthorized: "A máquina não aceita mais este computador: o acesso foi revogado ou expirou. Pareie-a novamente.",
      tlsError: "O certificado da máquina foi recusado.",
      redirect: "A máquina respondeu com um redirecionamento: informe o endereço final dela.",
      badResponse: "A máquina respondeu algo inesperado.",
      throttled: "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.",
      tooMany: "Uma frota comporta no máximo 50 máquinas.",
      vault: "O cofre de segredos está indisponível: não é possível manter o acesso às máquinas.",
      incompatible: "Esta máquina executa uma versão do Timon antiga demais para esta interface. Atualize-a primeiro.",
      notFound: "Esta máquina não está mais na sua frota.",
      notHere: "As máquinas são gerenciadas a partir de um navegador com sessão iniciada neste computador.",
      sessionRequired: "Entre primeiro neste computador.",
      invalidName: "Este nome não pode ser usado.",
      generic: "Algo deu errado. Tente novamente."
    },
    banner: {
      unreachable: "Não foi possível alcançar {name} agora.",
      apiUnknown: "{name} não informa qual interface espera: algumas telas podem não funcionar.",
      apiNewer: "{name} executa um Timon mais recente que esta interface: atualize este aplicativo para usá-la plenamente.",
      retry: "Tentar novamente",
      dismiss: "Dispensar"
    },
    blocked: {
      unnamed: "Esta máquina"
    },
    sharing: {
      switch: "Share the computer use of this computer with {name}",
      hint: "Lets agents of {name} control this computer's screen, only the agents and applications listed below. Off by default; you can stop it at any time with the stop button.",
      agentsTitle: "Agents of {name} allowed to control this computer",
      agentsHint: "An agent also needs the application in its own list on {name}: the stricter mode of the two applies.",
      noAgents: "No agent is allowed yet. An agent that asks will appear here for you to allow or refuse.",
      noApps: "No application yet: this agent can do nothing.",
      addAgentLabel: "Agent name",
      addAgentPlaceholder: "Agent name on that machine",
      addAgent: "Allow agent",
      removeAgent: "Remove",
      addAppLabel: "Add an application for {agent}",
      addAppPlaceholder: "Application name",
      addApp: "Add",
      removeApp: "Remove {app}",
      modeFor: "Mode for {app}",
      modeForeground: "foreground",
      modeVirtual: "free pointer",
      modeBackground: "background",
      request: "{agent} on {machine} asks to control {apps}",
      requestAllApps: "all applications (except the ones you exclude on its side)",
      requestNoApp: "this computer",
      requestHint: "Allowing adds it to the list below, with these applications and modes. You can change or remove it later.",
      requestBadge: "Computer-use request",
      allow: "Allow",
      refuse: "Refuse",
      allowed: "{agent} is allowed.",
      refused: "{agent} was refused.",
      saveFailed: "Could not save the sharing settings.",
      answerFailed: "Could not apply your answer: the request may have expired.",
      allApps: "All applications for {agent}",
      allAppsLabel: "All applications",
      allAppsWarning: "This agent can drive every application on this computer except the excluded ones; the applications listed below only set their own mode. Only turn it on for an agent you trust.",
      excludedCount: "{count, plural, =0 {No application excluded} one {# application excluded} other {# applications excluded}}",
      excludedEdit: "Edit exclusions"
    }
  }
};

// locales/zh-CN.json
var zh_CN_default = {
  machines: {
    thisComputer: "本机",
    backToLocal: "返回本机",
    status: {
      online: "在线",
      unreachable: "无法连接",
      unauthorized: "访问权限已撤销",
      tls_error: "证书未获信任",
      error: "错误",
      unknown: "尚未检查"
    },
    switcher: {
      trigger: "设备：{name}。切换设备",
      menuTitle: "设备",
      actingAs: "以 {account} 身份访问",
      add: "添加设备…",
      manage: "管理连接",
      active: "当前设备",
      switching: "正在切换到 {name}…",
      loadError: "无法加载设备列表。"
    },
    settings: {
      description: "管理本机可控制的其他 Timon 设备。切换后，当前窗口会显示所选设备的完整界面。每台设备都有独立的智能体、项目和设置。",
      local: "此界面由本机提供。",
      add: "添加设备",
      addTitle: "添加设备",
      addHint: "在另一台设备上打开 {settingsPath}，授权新设备以获取有效期为 5 分钟的一次性配对码。必须能通过 HTTPS 访问该设备（例如通过 tailscale serve 或反向代理）。",
      urlLabel: "设备地址",
      urlPlaceholder: "https://my-server.example.net",
      codeLabel: "配对码",
      nameLabel: "名称（可选）",
      pair: "配对",
      pairing: "正在配对…",
      paired: "已添加 {name}。",
      repaired: "已重新配对 {name}。",
      listTitle: "已配对的设备",
      empty: "尚未添加其他设备。",
      loadError: "无法加载设备列表。",
      active: "当前设备",
      switchTo: "切换到此设备",
      check: "立即检查",
      checking: "正在检查…",
      online: "{name} 连接正常。",
      rename: "重命名",
      renameLabel: "设备名称",
      renamed: "设备已重命名。",
      save: "保存",
      cancel: "取消",
      remove: "移除",
      removeConfirm: "要从本机移除 {name} 吗？本机在该设备上的访问权限将被撤销，浏览器为该设备保存的数据也将被清除。",
      removeAction: "移除设备",
      removed: "设备已移除。",
      removedNotRevoked: "设备已移除，但未能连接到该设备。请在该设备的「设备」设置中撤销本机的访问权限。",
      version: "版本 {version}",
      versionUnknown: "版本未知",
      apiNewer: "版本高于当前界面",
      apiUnknown: "接口级别未知",
      apiTooOld: "版本过旧，与当前界面不兼容",
      lastSeen: "上次连接成功：{date}",
      neverSeen: "从未连接成功",
      actingAs: "以 {account} 身份访问",
      actingAsAdmin: "以 {account}（管理员）身份访问"
    },
    errors: {
      invalidCode: "设备拒绝了此配对码：配对码不正确、已过期或已使用。请在该设备上生成新的配对码。",
      invalidUrl: "此地址不可用：请仅输入设备地址，不要包含登录信息、查询参数或片段。",
      httpsRequired: "必须通过 HTTPS 访问设备。只有访问本机时才允许使用 HTTP。",
      blockedAddress: "此地址不可能指向 Timon 设备。",
      notTimon: "此地址没有 Timon 设备响应。",
      requiresTls: "设备未将此连接识别为 HTTPS。请检查其反向代理的 HTTPS 设置。",
      unreachable: "目前无法连接到该设备。",
      unauthorized: "该设备不再允许本机访问：访问权限已撤销或已过期。请重新配对。",
      tlsError: "设备的证书未获信任。",
      redirect: "设备返回了重定向。请输入最终地址。",
      badResponse: "设备返回了意外的响应。",
      throttled: "尝试次数过多。请等待几分钟后重试。",
      tooMany: "最多可管理 50 台设备。",
      vault: "密钥保险库不可用，无法保存设备访问凭据。",
      incompatible: "该设备上的 Timon 版本过旧，与当前界面不兼容。请先更新该设备上的 Timon。",
      notFound: "该设备已不在你的设备列表中。",
      notHere: "请在已登录本机的浏览器中管理设备。",
      sessionRequired: "请先登录本机。",
      invalidName: "此名称不可用。",
      generic: "出了点问题，请重试。"
    },
    banner: {
      unreachable: "目前无法连接到 {name}。",
      apiUnknown: "{name} 未报告其所需的接口级别，部分页面可能无法使用。",
      apiNewer: "{name} 上的 Timon 版本比当前界面更新。请更新此应用以使用全部功能。",
      retry: "重试",
      dismiss: "关闭"
    },
    blocked: {
      unnamed: "此设备"
    },
    sharing: {
      switch: "Share the computer use of this computer with {name}",
      hint: "Lets agents of {name} control this computer's screen, only the agents and applications listed below. Off by default; you can stop it at any time with the stop button.",
      agentsTitle: "Agents of {name} allowed to control this computer",
      agentsHint: "An agent also needs the application in its own list on {name}: the stricter mode of the two applies.",
      noAgents: "No agent is allowed yet. An agent that asks will appear here for you to allow or refuse.",
      noApps: "No application yet: this agent can do nothing.",
      addAgentLabel: "Agent name",
      addAgentPlaceholder: "Agent name on that machine",
      addAgent: "Allow agent",
      removeAgent: "Remove",
      addAppLabel: "Add an application for {agent}",
      addAppPlaceholder: "Application name",
      addApp: "Add",
      removeApp: "Remove {app}",
      modeFor: "Mode for {app}",
      modeForeground: "foreground",
      modeVirtual: "free pointer",
      modeBackground: "background",
      request: "{agent} on {machine} asks to control {apps}",
      requestAllApps: "all applications (except the ones you exclude on its side)",
      requestNoApp: "this computer",
      requestHint: "Allowing adds it to the list below, with these applications and modes. You can change or remove it later.",
      requestBadge: "Computer-use request",
      allow: "Allow",
      refuse: "Refuse",
      allowed: "{agent} is allowed.",
      refused: "{agent} was refused.",
      saveFailed: "Could not save the sharing settings.",
      answerFailed: "Could not apply your answer: the request may have expired.",
      allApps: "All applications for {agent}",
      allAppsLabel: "All applications",
      allAppsWarning: "This agent can drive every application on this computer except the excluded ones; the applications listed below only set their own mode. Only turn it on for an agent you trust.",
      excludedCount: "{count, plural, =0 {No application excluded} one {# application excluded} other {# applications excluded}}",
      excludedEdit: "Edit exclusions"
    }
  }
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

// src/fleet-store.ts
import { useEffect, useState } from "react";
import { listMachines } from "@timon/system";
var state = { machines: null, failed: false };
var inFlight = null;
var listeners = /* @__PURE__ */ new Set();
function publish(next) {
  state = next;
  for (const listener of listeners) listener(next);
}
function refreshFleet() {
  if (inFlight) return inFlight;
  const request = listMachines().then((result) => {
    publish(result.ok ? { machines: result.value, failed: false } : { ...state, failed: true });
  }).finally(() => {
    inFlight = null;
  });
  inFlight = request;
  return request;
}
function updateFleetMachine(machine) {
  if (!state.machines) return;
  publish({ ...state, machines: state.machines.map((row) => row.id === machine.id ? machine : row) });
}
function useFleet() {
  const [current, setCurrent] = useState(state);
  useEffect(() => {
    listeners.add(setCurrent);
    setCurrent(state);
    if (state.machines === null) void refreshFleet();
    return () => {
      listeners.delete(setCurrent);
    };
  }, []);
  return current;
}

// src/status-dot.tsx
import { createElement } from "react";
import { cn } from "@timon/ui";
var TONE = {
  online: "bg-emerald-500",
  unreachable: "bg-destructive",
  unauthorized: "bg-destructive",
  tls_error: "bg-destructive",
  error: "bg-amber-500",
  unknown: "bg-muted-foreground/50"
};
function StatusDot({ status, className }) {
  const label = t(`machines.status.${status}`);
  return /* @__PURE__ */ createElement("span", { role: "img", "aria-label": label, title: label, className: cn("inline-block size-2 shrink-0 rounded-full", TONE[status], className) });
}

// ../../app/node_modules/lucide-react/dist/esm/createLucideIcon.js
import { forwardRef as forwardRef2, createElement as createElement3 } from "react";

// ../../app/node_modules/lucide-react/dist/esm/shared/src/utils.js
var toKebabCase = (string) => string.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
var mergeClasses = (...classes) => classes.filter((className, index, array) => {
  return Boolean(className) && className.trim() !== "" && array.indexOf(className) === index;
}).join(" ").trim();

// ../../app/node_modules/lucide-react/dist/esm/Icon.js
import { forwardRef, createElement as createElement2 } from "react";

// ../../app/node_modules/lucide-react/dist/esm/defaultAttributes.js
var defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};

// ../../app/node_modules/lucide-react/dist/esm/Icon.js
var Icon = forwardRef(
  ({
    color = "currentColor",
    size = 24,
    strokeWidth = 2,
    absoluteStrokeWidth,
    className = "",
    children,
    iconNode,
    ...rest
  }, ref) => {
    return createElement2(
      "svg",
      {
        ref,
        ...defaultAttributes,
        width: size,
        height: size,
        stroke: color,
        strokeWidth: absoluteStrokeWidth ? Number(strokeWidth) * 24 / Number(size) : strokeWidth,
        className: mergeClasses("lucide", className),
        ...rest
      },
      [
        ...iconNode.map(([tag, attrs]) => createElement2(tag, attrs)),
        ...Array.isArray(children) ? children : [children]
      ]
    );
  }
);

// ../../app/node_modules/lucide-react/dist/esm/createLucideIcon.js
var createLucideIcon = (iconName, iconNode) => {
  const Component = forwardRef2(
    ({ className, ...props }, ref) => createElement3(Icon, {
      ref,
      iconNode,
      className: mergeClasses(`lucide-${toKebabCase(iconName)}`, className),
      ...props
    })
  );
  Component.displayName = `${iconName}`;
  return Component;
};

// ../../app/node_modules/lucide-react/dist/esm/icons/check.js
var Check = createLucideIcon("Check", [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]]);

// ../../app/node_modules/lucide-react/dist/esm/icons/chevrons-up-down.js
var ChevronsUpDown = createLucideIcon("ChevronsUpDown", [
  ["path", { d: "m7 15 5 5 5-5", key: "1hf1tw" }],
  ["path", { d: "m7 9 5-5 5 5", key: "sgt6xg" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/laptop.js
var Laptop = createLucideIcon("Laptop", [
  [
    "path",
    {
      d: "M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16",
      key: "tarvll"
    }
  ]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/plus.js
var Plus = createLucideIcon("Plus", [
  ["path", { d: "M5 12h14", key: "1ays0h" }],
  ["path", { d: "M12 5v14", key: "s699le" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/server.js
var Server = createLucideIcon("Server", [
  ["rect", { width: "20", height: "8", x: "2", y: "2", rx: "2", ry: "2", key: "ngkwjq" }],
  ["rect", { width: "20", height: "8", x: "2", y: "14", rx: "2", ry: "2", key: "iecqi9" }],
  ["line", { x1: "6", x2: "6.01", y1: "6", y2: "6", key: "16zg32" }],
  ["line", { x1: "6", x2: "6.01", y1: "18", y2: "18", key: "nzw8ys" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/settings-2.js
var Settings2 = createLucideIcon("Settings2", [
  ["path", { d: "M20 7h-9", key: "3s1dr2" }],
  ["path", { d: "M14 17H5", key: "gfn3mx" }],
  ["circle", { cx: "17", cy: "17", r: "3", key: "18b49y" }],
  ["circle", { cx: "7", cy: "7", r: "3", key: "dfmy0x" }]
]);

// ../../app/node_modules/lucide-react/dist/esm/icons/x.js
var X = createLucideIcon("X", [
  ["path", { d: "M18 6 6 18", key: "1bl5f8" }],
  ["path", { d: "m6 6 12 12", key: "d8bk6v" }]
]);

export {
  Check,
  ChevronsUpDown,
  Laptop,
  Plus,
  Server,
  Settings2,
  X,
  t,
  refreshFleet,
  updateFleetMachine,
  useFleet,
  StatusDot
};
