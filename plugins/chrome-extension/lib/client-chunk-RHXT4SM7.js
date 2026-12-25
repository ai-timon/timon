// src/strings.ts
import { createTranslator } from "@timon/ui";

// locales/de.json
var de_default = {
  description: "Talk to your agents from the Chrome side panel. Authorize the extension once: this page gives it a token of its own, which you can revoke at any time.",
  authorize: {
    title: "Authorize the Chrome extension",
    notChrome: "This browser cannot reach the extension. Open this page in Chrome, or use a one-time code below.",
    idLabel: "Extension ID (32 letters, a to p)",
    nameLabel: "Name (optional)",
    namePlaceholder: "Chrome on my laptop",
    submit: "Authorize",
    working: "Authorizing…",
    success: "The extension is authorized.",
    errors: {
      invalid_id: "An extension ID is 32 letters from a to p.",
      unavailable: "This browser cannot message extensions. Open this page in Chrome, or use a one-time code.",
      no_extension: "The extension did not answer. Check its ID, that it is installed and enabled, then try again.",
      rejected: "The extension refused the pairing. Check that it comes from this Timon.",
      rejected_origin: "The extension refused the pairing: this page is not a local Timon page.",
      rejected_verify: "The extension could not confirm the token with the Timon daemon. Try again, or use a one-time code.",
      rejected_unreachable: "The extension could not reach the Timon daemon. Check that it is running, then try again.",
      rejected_existing: "The extension is already connected to another Timon. Disconnect it in the extension first, then authorize again.",
      request: "Timon could not authorize the extension. Try again."
    }
  },
  code: {
    title: "One-time code",
    hint: "If the button above does not work, generate a code and type it in the extension. It is valid 5 minutes and works once.",
    generate: "Generate a code",
    error: "The code could not be generated. At most 5 can wait at a time.",
    address: "Address to enter in the extension:",
    expires: "Expires {date}",
    remoteAddress: "A Chrome on another computer uses this address instead:",
    remoteHint: "In that Chrome, open the Timon extension, choose “Timon on another computer”, enter this HTTPS address and the code. A Timon on this machine will then be able to read and act in that Chrome, according to your settings: switch autonomy on only for a Chrome you trust."
  },
  list: {
    title: "Paired extensions",
    empty: "No extension is paired.",
    loadError: "The paired extensions could not be loaded.",
    extensionId: "ID {id}",
    lastSeen: "Last activity {date}",
    neverSeen: "No activity yet",
    revoke: "Revoke",
    revoked: "Extension revoked.",
    revokeError: "The extension could not be revoked.",
    remote: "Chrome on another computer · {origin}"
  },
  all: {
    requestsTitle: "A Chrome profile asks to connect",
    requestText: "The Chrome profile “{label}” asks to connect to Timon on this computer.",
    allow: "Allow",
    deny: "Refuse",
    requestGone: "This request was already decided or has expired."
  },
  connect: {
    title: "Connect Chrome",
    intro: "Timon works in your Chrome through a small extension. Add it to each profile you use: one click per profile, nothing to type.",
    none: "No Chrome profile was found on this computer. Install Chrome, open it once, then come back.",
    loadError: "Timon could not read your Chrome profiles.",
    refresh: "Refresh",
    state: {
      connected: "Connected",
      paired: "Connected (window closed)",
      installed: "Extension installed, not connected",
      not_installed: "Extension not added",
      removed: "Extension removed from this profile"
    },
    action: {
      add: "Add to this profile",
      pair: "Connect this profile",
      waiting: "Waiting for the extension…",
      retry: "Try again"
    },
    waitingHint: "Add the extension in that profile (Chrome asks you to enable it): this row turns to “Connected” by itself.",
    failedHint: "The extension did not show up in time.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "From the Chrome Web Store",
      body: "“Add to this profile” opens the Timon extension page in that profile."
    },
    provisional: {
      title: "Provisional: not on the Chrome Web Store yet",
      body: "Until the extension is published, “Add to this profile” opens a help page for contributors (Developer mode, Load unpacked). It is not meant for everyone yet."
    },
    autonomy: {
      title: "Let my agents browse on their own",
      intro: "One switch for all your connected profiles. On by default; switch it off at any time.",
      on: "Agents may browse on their own in every connected profile.",
      off: "Agents cannot browse on their own.",
      applied: "{count} of {total} connected profiles apply it.",
      enable: "Switch on…",
      disable: "Switch off",
      consentTitle: "What agents will be able to do",
      consentBody: "Agents Timon starts (routines, tasks, other agents) will open sites in a window of their own in your connected Chrome profiles, with the accounts you are signed in to there, and click and type without you being at the screen. They never type in a password field and never see your other tabs.",
      guardrails: "Your limits: block sites, ask before each new site, switch JavaScript off, pause or stop everything from the extension. An agent can never switch this on by itself: only you, here or in the extension.",
      agree: "I understand and I agree",
      confirm: "Switch on",
      cancel: "Cancel",
      error: "The setting could not be changed."
    },
    advanced: {
      title: "Advanced",
      hint: "Authorization by extension ID, and the paired extensions to revoke. Most people never need this."
    },
    card: {
      title: "Connect Chrome",
      body: "Let your agents work in your browser. It takes a minute and nothing to type.",
      action: "Connect Chrome",
      pending: "A Chrome profile asks to connect. Allow it below."
    },
    everywhere: {
      title: "All my profiles at once",
      intro: "One click offers the extension to every profile of the Chrome-based browsers on this computer. Chrome will ask you to enable the extension in each profile; each row below turns to “Connected” as you do.",
      unavailable: "Available as soon as the extension is published on the Chrome Web Store.",
      add: "Add to all my profiles",
      placed: "Done: your browsers now offer the extension in every profile.",
      waiting: "Waiting for you to enable it in {count} profile(s).",
      remove: "Remove from all my profiles",
      removeHint: "This stops offering the extension. An extension already installed stays until you remove it from Chrome (chrome://extensions).",
      error: "The browsers could not be updated."
    },
    remote: {
      label: "{name} · on another computer ({origin})",
      note: "This Chrome is on another computer: only its connected profiles can be driven. Timon cannot open or add profiles there."
    }
  },
  pair: {
    title: "Connect a browser",
    connected: "A browser is connected.",
    another: "Connect another browser",
    step1: "1. Generate a code.",
    step2: "2. In the Timon extension, enter this address and this code.",
    step2Wait: "The address and the code appear here.",
    regenerate: "New code",
    addressLabel: "Address:",
    codeLabel: "Code:",
    copy: "Copy",
    copied: "Copied.",
    copyError: "Could not copy."
  }
};

// locales/en.json
var en_default = {
  description: "Talk to your agents from the Chrome side panel. Authorize the extension once: this page gives it a token of its own, which you can revoke at any time.",
  authorize: {
    title: "Authorize the Chrome extension",
    notChrome: "This browser cannot reach the extension. Open this page in Chrome, or use a one-time code below.",
    idLabel: "Extension ID (32 letters, a to p)",
    nameLabel: "Name (optional)",
    namePlaceholder: "Chrome on my laptop",
    submit: "Authorize",
    working: "Authorizing…",
    success: "The extension is authorized.",
    errors: {
      invalid_id: "An extension ID is 32 letters from a to p.",
      unavailable: "This browser cannot message extensions. Open this page in Chrome, or use a one-time code.",
      no_extension: "The extension did not answer. Check its ID, that it is installed and enabled, then try again.",
      rejected: "The extension refused the pairing. Check that it comes from this Timon.",
      rejected_origin: "The extension refused the pairing: this page is not a local Timon page.",
      rejected_verify: "The extension could not confirm the token with the Timon daemon. Try again, or use a one-time code.",
      rejected_unreachable: "The extension could not reach the Timon daemon. Check that it is running, then try again.",
      rejected_existing: "The extension is already connected to another Timon. Disconnect it in the extension first, then authorize again.",
      request: "Timon could not authorize the extension. Try again."
    }
  },
  code: {
    title: "One-time code",
    hint: "If the button above does not work, generate a code and type it in the extension. It is valid 5 minutes and works once.",
    generate: "Generate a code",
    error: "The code could not be generated. At most 5 can wait at a time.",
    address: "Address to enter in the extension:",
    expires: "Expires {date}",
    remoteAddress: "A Chrome on another computer uses this address instead:",
    remoteHint: "In that Chrome, open the Timon extension, choose “Timon on another computer”, enter this HTTPS address and the code. A Timon on this machine will then be able to read and act in that Chrome, according to your settings: switch autonomy on only for a Chrome you trust."
  },
  list: {
    title: "Paired extensions",
    empty: "No extension is paired.",
    loadError: "The paired extensions could not be loaded.",
    extensionId: "ID {id}",
    lastSeen: "Last activity {date}",
    neverSeen: "No activity yet",
    revoke: "Revoke",
    revoked: "Extension revoked.",
    revokeError: "The extension could not be revoked.",
    remote: "Chrome on another computer · {origin}"
  },
  all: {
    requestsTitle: "A Chrome profile asks to connect",
    requestText: "The Chrome profile “{label}” asks to connect to Timon on this computer.",
    allow: "Allow",
    deny: "Refuse",
    requestGone: "This request was already decided or has expired."
  },
  connect: {
    title: "Connect Chrome",
    intro: "Timon works in your Chrome through a small extension. Add it to each profile you use: one click per profile, nothing to type.",
    none: "No Chrome profile was found on this computer. Install Chrome, open it once, then come back.",
    loadError: "Timon could not read your Chrome profiles.",
    refresh: "Refresh",
    state: {
      connected: "Connected",
      paired: "Connected (window closed)",
      installed: "Extension installed, not connected",
      not_installed: "Extension not added",
      removed: "Extension removed from this profile"
    },
    action: {
      add: "Add to this profile",
      pair: "Connect this profile",
      waiting: "Waiting for the extension…",
      retry: "Try again"
    },
    waitingHint: "Add the extension in that profile (Chrome asks you to enable it): this row turns to “Connected” by itself.",
    failedHint: "The extension did not show up in time.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "From the Chrome Web Store",
      body: "“Add to this profile” opens the Timon extension page in that profile."
    },
    provisional: {
      title: "Provisional: not on the Chrome Web Store yet",
      body: "Until the extension is published, “Add to this profile” opens a help page for contributors (Developer mode, Load unpacked). It is not meant for everyone yet."
    },
    autonomy: {
      title: "Let my agents browse on their own",
      intro: "One switch for all your connected profiles. On by default; switch it off at any time.",
      on: "Agents may browse on their own in every connected profile.",
      off: "Agents cannot browse on their own.",
      applied: "{count} of {total} connected profiles apply it.",
      enable: "Switch on…",
      disable: "Switch off",
      consentTitle: "What agents will be able to do",
      consentBody: "Agents Timon starts (routines, tasks, other agents) will open sites in a window of their own in your connected Chrome profiles, with the accounts you are signed in to there, and click and type without you being at the screen. They never type in a password field and never see your other tabs.",
      guardrails: "Your limits: block sites, ask before each new site, switch JavaScript off, pause or stop everything from the extension. An agent can never switch this on by itself: only you, here or in the extension.",
      agree: "I understand and I agree",
      confirm: "Switch on",
      cancel: "Cancel",
      error: "The setting could not be changed."
    },
    advanced: {
      title: "Advanced",
      hint: "Authorization by extension ID, and the paired extensions to revoke. Most people never need this."
    },
    card: {
      title: "Connect Chrome",
      body: "Let your agents work in your browser. It takes a minute and nothing to type.",
      action: "Connect Chrome",
      pending: "A Chrome profile asks to connect. Allow it below."
    },
    everywhere: {
      title: "All my profiles at once",
      intro: "One click offers the extension to every profile of the Chrome-based browsers on this computer. Chrome will ask you to enable the extension in each profile; each row below turns to “Connected” as you do.",
      unavailable: "Available as soon as the extension is published on the Chrome Web Store.",
      add: "Add to all my profiles",
      placed: "Done: your browsers now offer the extension in every profile.",
      waiting: "Waiting for you to enable it in {count} profile(s).",
      remove: "Remove from all my profiles",
      removeHint: "This stops offering the extension. An extension already installed stays until you remove it from Chrome (chrome://extensions).",
      error: "The browsers could not be updated."
    },
    remote: {
      label: "{name} · on another computer ({origin})",
      note: "This Chrome is on another computer: only its connected profiles can be driven. Timon cannot open or add profiles there."
    }
  },
  pair: {
    title: "Connect a browser",
    connected: "A browser is connected.",
    another: "Connect another browser",
    step1: "1. Generate a code.",
    step2: "2. In the Timon extension, enter this address and this code.",
    step2Wait: "The address and the code appear here.",
    regenerate: "New code",
    addressLabel: "Address:",
    codeLabel: "Code:",
    copy: "Copy",
    copied: "Copied.",
    copyError: "Could not copy."
  }
};

// locales/es.json
var es_default = {
  description: "Talk to your agents from the Chrome side panel. Authorize the extension once: this page gives it a token of its own, which you can revoke at any time.",
  authorize: {
    title: "Authorize the Chrome extension",
    notChrome: "This browser cannot reach the extension. Open this page in Chrome, or use a one-time code below.",
    idLabel: "Extension ID (32 letters, a to p)",
    nameLabel: "Name (optional)",
    namePlaceholder: "Chrome on my laptop",
    submit: "Authorize",
    working: "Authorizing…",
    success: "The extension is authorized.",
    errors: {
      invalid_id: "An extension ID is 32 letters from a to p.",
      unavailable: "This browser cannot message extensions. Open this page in Chrome, or use a one-time code.",
      no_extension: "The extension did not answer. Check its ID, that it is installed and enabled, then try again.",
      rejected: "The extension refused the pairing. Check that it comes from this Timon.",
      rejected_origin: "The extension refused the pairing: this page is not a local Timon page.",
      rejected_verify: "The extension could not confirm the token with the Timon daemon. Try again, or use a one-time code.",
      rejected_unreachable: "The extension could not reach the Timon daemon. Check that it is running, then try again.",
      rejected_existing: "The extension is already connected to another Timon. Disconnect it in the extension first, then authorize again.",
      request: "Timon could not authorize the extension. Try again."
    }
  },
  code: {
    title: "One-time code",
    hint: "If the button above does not work, generate a code and type it in the extension. It is valid 5 minutes and works once.",
    generate: "Generate a code",
    error: "The code could not be generated. At most 5 can wait at a time.",
    address: "Address to enter in the extension:",
    expires: "Expires {date}",
    remoteAddress: "A Chrome on another computer uses this address instead:",
    remoteHint: "In that Chrome, open the Timon extension, choose “Timon on another computer”, enter this HTTPS address and the code. A Timon on this machine will then be able to read and act in that Chrome, according to your settings: switch autonomy on only for a Chrome you trust."
  },
  list: {
    title: "Paired extensions",
    empty: "No extension is paired.",
    loadError: "The paired extensions could not be loaded.",
    extensionId: "ID {id}",
    lastSeen: "Last activity {date}",
    neverSeen: "No activity yet",
    revoke: "Revoke",
    revoked: "Extension revoked.",
    revokeError: "The extension could not be revoked.",
    remote: "Chrome on another computer · {origin}"
  },
  all: {
    requestsTitle: "A Chrome profile asks to connect",
    requestText: "The Chrome profile “{label}” asks to connect to Timon on this computer.",
    allow: "Allow",
    deny: "Refuse",
    requestGone: "This request was already decided or has expired."
  },
  connect: {
    title: "Connect Chrome",
    intro: "Timon works in your Chrome through a small extension. Add it to each profile you use: one click per profile, nothing to type.",
    none: "No Chrome profile was found on this computer. Install Chrome, open it once, then come back.",
    loadError: "Timon could not read your Chrome profiles.",
    refresh: "Refresh",
    state: {
      connected: "Connected",
      paired: "Connected (window closed)",
      installed: "Extension installed, not connected",
      not_installed: "Extension not added",
      removed: "Extension removed from this profile"
    },
    action: {
      add: "Add to this profile",
      pair: "Connect this profile",
      waiting: "Waiting for the extension…",
      retry: "Try again"
    },
    waitingHint: "Add the extension in that profile (Chrome asks you to enable it): this row turns to “Connected” by itself.",
    failedHint: "The extension did not show up in time.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "From the Chrome Web Store",
      body: "“Add to this profile” opens the Timon extension page in that profile."
    },
    provisional: {
      title: "Provisional: not on the Chrome Web Store yet",
      body: "Until the extension is published, “Add to this profile” opens a help page for contributors (Developer mode, Load unpacked). It is not meant for everyone yet."
    },
    autonomy: {
      title: "Let my agents browse on their own",
      intro: "One switch for all your connected profiles. On by default; switch it off at any time.",
      on: "Agents may browse on their own in every connected profile.",
      off: "Agents cannot browse on their own.",
      applied: "{count} of {total} connected profiles apply it.",
      enable: "Switch on…",
      disable: "Switch off",
      consentTitle: "What agents will be able to do",
      consentBody: "Agents Timon starts (routines, tasks, other agents) will open sites in a window of their own in your connected Chrome profiles, with the accounts you are signed in to there, and click and type without you being at the screen. They never type in a password field and never see your other tabs.",
      guardrails: "Your limits: block sites, ask before each new site, switch JavaScript off, pause or stop everything from the extension. An agent can never switch this on by itself: only you, here or in the extension.",
      agree: "I understand and I agree",
      confirm: "Switch on",
      cancel: "Cancel",
      error: "The setting could not be changed."
    },
    advanced: {
      title: "Advanced",
      hint: "Authorization by extension ID, and the paired extensions to revoke. Most people never need this."
    },
    card: {
      title: "Connect Chrome",
      body: "Let your agents work in your browser. It takes a minute and nothing to type.",
      action: "Connect Chrome",
      pending: "A Chrome profile asks to connect. Allow it below."
    },
    everywhere: {
      title: "All my profiles at once",
      intro: "One click offers the extension to every profile of the Chrome-based browsers on this computer. Chrome will ask you to enable the extension in each profile; each row below turns to “Connected” as you do.",
      unavailable: "Available as soon as the extension is published on the Chrome Web Store.",
      add: "Add to all my profiles",
      placed: "Done: your browsers now offer the extension in every profile.",
      waiting: "Waiting for you to enable it in {count} profile(s).",
      remove: "Remove from all my profiles",
      removeHint: "This stops offering the extension. An extension already installed stays until you remove it from Chrome (chrome://extensions).",
      error: "The browsers could not be updated."
    },
    remote: {
      label: "{name} · on another computer ({origin})",
      note: "This Chrome is on another computer: only its connected profiles can be driven. Timon cannot open or add profiles there."
    }
  },
  pair: {
    title: "Connect a browser",
    connected: "A browser is connected.",
    another: "Connect another browser",
    step1: "1. Generate a code.",
    step2: "2. In the Timon extension, enter this address and this code.",
    step2Wait: "The address and the code appear here.",
    regenerate: "New code",
    addressLabel: "Address:",
    codeLabel: "Code:",
    copy: "Copy",
    copied: "Copied.",
    copyError: "Could not copy."
  }
};

// locales/fr.json
var fr_default = {
  description: "Parlez à vos agents depuis le panneau latéral de Chrome. Autorisez l'extension une fois : cette page lui remet un jeton qui lui est propre, que vous pouvez révoquer à tout moment.",
  authorize: {
    title: "Autoriser l'extension Chrome",
    notChrome: "Ce navigateur ne peut pas joindre l'extension. Ouvrez cette page dans Chrome, ou utilisez un code à usage unique ci-dessous.",
    idLabel: "Identifiant de l'extension (32 lettres, de a à p)",
    nameLabel: "Nom (facultatif)",
    namePlaceholder: "Chrome sur mon portable",
    submit: "Autoriser",
    working: "Autorisation…",
    success: "L'extension est autorisée.",
    errors: {
      invalid_id: "Un identifiant d'extension compte 32 lettres de a à p.",
      unavailable: "Ce navigateur ne peut pas écrire aux extensions. Ouvrez cette page dans Chrome, ou utilisez un code à usage unique.",
      no_extension: "L'extension n'a pas répondu. Vérifiez son identifiant, qu'elle est installée et activée, puis réessayez.",
      rejected: "L'extension a refusé l'appairage. Vérifiez qu'elle vient de ce Timon.",
      rejected_origin: "L'extension a refusé l'appairage : cette page n'est pas une page Timon locale.",
      rejected_verify: "L'extension n'a pas pu faire confirmer le jeton par le daemon Timon. Réessayez, ou utilisez un code à usage unique.",
      rejected_unreachable: "L'extension n'a pas pu joindre le daemon Timon. Vérifiez qu'il tourne, puis réessayez.",
      rejected_existing: "L'extension est déjà connectée à un autre Timon. Déconnectez-la d'abord dans l'extension, puis autorisez à nouveau.",
      request: "Timon n'a pas pu autoriser l'extension. Réessayez."
    }
  },
  code: {
    title: "Code à usage unique",
    hint: "Si le bouton ci-dessus ne marche pas, générez un code et saisissez-le dans l'extension. Il est valable 5 minutes et ne sert qu'une fois.",
    generate: "Générer un code",
    error: "Le code n'a pas pu être généré. Au plus 5 peuvent attendre en même temps.",
    address: "Adresse à saisir dans l'extension :",
    expires: "Expire le {date}",
    remoteAddress: "Un Chrome sur un autre ordinateur utilise plutôt cette adresse :",
    remoteHint: "Dans ce Chrome, ouvrez l’extension Timon, choisissez « Timon sur un autre ordinateur », saisissez cette adresse HTTPS et le code. Un Timon sur cette machine pourra alors lire et agir dans ce Chrome selon vos réglages : n’activez l’autonomie que pour un Chrome de confiance."
  },
  list: {
    title: "Extensions appairées",
    empty: "Aucune extension n'est appairée.",
    loadError: "Les extensions appairées n'ont pas pu être chargées.",
    extensionId: "ID {id}",
    lastSeen: "Dernière activité {date}",
    neverSeen: "Aucune activité pour l'instant",
    revoke: "Révoquer",
    revoked: "Extension révoquée.",
    revokeError: "L'extension n'a pas pu être révoquée.",
    remote: "Chrome sur un autre ordinateur · {origin}"
  },
  all: {
    requestsTitle: "Un profil Chrome demande à se connecter",
    requestText: "Le profil Chrome « {label} » demande à se connecter à Timon sur cet ordinateur.",
    allow: "Autoriser",
    deny: "Refuser",
    requestGone: "Cette demande a déjà été traitée ou a expiré."
  },
  connect: {
    title: "Connecter Chrome",
    intro: "Timon travaille dans votre Chrome grâce à une petite extension. Ajoutez-la à chaque profil que vous utilisez : un clic par profil, rien à saisir.",
    none: "Aucun profil Chrome trouvé sur cet ordinateur. Installez Chrome, ouvrez-le une fois, puis revenez.",
    loadError: "Timon n’a pas pu lire vos profils Chrome.",
    refresh: "Actualiser",
    state: {
      connected: "Connecté",
      paired: "Connecté (fenêtre fermée)",
      installed: "Extension installée, pas connectée",
      not_installed: "Extension non ajoutée",
      removed: "Extension retirée de ce profil"
    },
    action: {
      add: "Ajouter à ce profil",
      pair: "Connecter ce profil",
      waiting: "En attente de l’extension…",
      retry: "Réessayer"
    },
    waitingHint: "Ajoutez l’extension dans ce profil (Chrome vous demande de l’activer) : cette ligne passe à « Connecté » toute seule.",
    failedHint: "L’extension n’est pas apparue à temps.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "Depuis le Chrome Web Store",
      body: "« Ajouter à ce profil » ouvre la page de l’extension Timon dans ce profil."
    },
    provisional: {
      title: "Provisoire : pas encore sur le Chrome Web Store",
      body: "Tant que l’extension n’est pas publiée, « Ajouter à ce profil » ouvre une page d’aide pour les contributeurs (mode développeur, charger l’extension non empaquetée). Elle n’est pas encore destinée à tout le monde."
    },
    autonomy: {
      title: "Laisser mes agents naviguer seuls",
      intro: "Un seul interrupteur pour tous vos profils connectés. Activé par défaut ; désactivez-le à tout moment.",
      on: "Les agents peuvent naviguer seuls dans tous les profils connectés.",
      off: "Les agents ne peuvent pas naviguer seuls.",
      applied: "{count} profils connectés sur {total} l’appliquent.",
      enable: "Activer…",
      disable: "Désactiver",
      consentTitle: "Ce que les agents pourront faire",
      consentBody: "Les agents lancés par Timon (routines, tâches, autres agents) ouvriront des sites dans une fenêtre à eux, dans vos profils Chrome connectés, avec les comptes où vous êtes connecté, et cliqueront et saisiront sans que vous soyez devant l’écran. Ils ne saisissent jamais dans un champ de mot de passe et ne voient jamais vos autres onglets.",
      guardrails: "Vos limites : bloquer des sites, demander avant chaque nouveau site, désactiver JavaScript, mettre en pause ou tout arrêter depuis l’extension. Un agent ne peut jamais l’activer lui-même : vous seul, ici ou dans l’extension.",
      agree: "J’ai compris et j’accepte",
      confirm: "Activer",
      cancel: "Annuler",
      error: "Le réglage n’a pas pu être modifié."
    },
    advanced: {
      title: "Avancé",
      hint: "Autorisation par identifiant d’extension, et extensions appairées à révoquer. La plupart des gens n’en ont jamais besoin."
    },
    card: {
      title: "Connecter Chrome",
      body: "Laissez vos agents travailler dans votre navigateur. Une minute, rien à saisir.",
      action: "Connecter Chrome",
      pending: "Un profil Chrome demande à se connecter. Autorisez-le ci-dessous."
    },
    everywhere: {
      title: "Tous mes profils d’un coup",
      intro: "Un clic propose l’extension à chaque profil des navigateurs basés sur Chrome de cet ordinateur. Chrome vous demandera d’activer l’extension dans chaque profil ; chaque ligne ci-dessous passe à « Connecté » au fur et à mesure.",
      unavailable: "Disponible dès la publication sur le Chrome Web Store.",
      add: "Ajouter à tous mes profils",
      placed: "C’est fait : vos navigateurs proposent maintenant l’extension dans chaque profil.",
      waiting: "En attente de votre activation dans {count} profil(s).",
      remove: "Retirer de tous mes profils",
      removeHint: "Cela arrête de proposer l’extension. Une extension déjà installée reste en place tant que vous ne la retirez pas depuis Chrome (chrome://extensions).",
      error: "Les navigateurs n’ont pas pu être mis à jour."
    },
    remote: {
      label: "{name} · sur un autre ordinateur ({origin})",
      note: "Ce Chrome est sur un autre ordinateur : seuls ses profils connectés sont pilotables. Timon ne peut pas y ouvrir ni y ajouter de profil."
    }
  },
  pair: {
    title: "Connecter un navigateur",
    connected: "Un navigateur est connecté.",
    another: "Connecter un autre navigateur",
    step1: "1. Générez un code.",
    step2: "2. Dans l’extension Timon, saisissez cette adresse et ce code.",
    step2Wait: "L’adresse et le code s’affichent ici.",
    regenerate: "Nouveau code",
    addressLabel: "Adresse :",
    codeLabel: "Code :",
    copy: "Copier",
    copied: "Copié.",
    copyError: "Copie impossible."
  }
};

// locales/it.json
var it_default = {
  description: "Talk to your agents from the Chrome side panel. Authorize the extension once: this page gives it a token of its own, which you can revoke at any time.",
  authorize: {
    title: "Authorize the Chrome extension",
    notChrome: "This browser cannot reach the extension. Open this page in Chrome, or use a one-time code below.",
    idLabel: "Extension ID (32 letters, a to p)",
    nameLabel: "Name (optional)",
    namePlaceholder: "Chrome on my laptop",
    submit: "Authorize",
    working: "Authorizing…",
    success: "The extension is authorized.",
    errors: {
      invalid_id: "An extension ID is 32 letters from a to p.",
      unavailable: "This browser cannot message extensions. Open this page in Chrome, or use a one-time code.",
      no_extension: "The extension did not answer. Check its ID, that it is installed and enabled, then try again.",
      rejected: "The extension refused the pairing. Check that it comes from this Timon.",
      rejected_origin: "The extension refused the pairing: this page is not a local Timon page.",
      rejected_verify: "The extension could not confirm the token with the Timon daemon. Try again, or use a one-time code.",
      rejected_unreachable: "The extension could not reach the Timon daemon. Check that it is running, then try again.",
      rejected_existing: "The extension is already connected to another Timon. Disconnect it in the extension first, then authorize again.",
      request: "Timon could not authorize the extension. Try again."
    }
  },
  code: {
    title: "One-time code",
    hint: "If the button above does not work, generate a code and type it in the extension. It is valid 5 minutes and works once.",
    generate: "Generate a code",
    error: "The code could not be generated. At most 5 can wait at a time.",
    address: "Address to enter in the extension:",
    expires: "Expires {date}",
    remoteAddress: "A Chrome on another computer uses this address instead:",
    remoteHint: "In that Chrome, open the Timon extension, choose “Timon on another computer”, enter this HTTPS address and the code. A Timon on this machine will then be able to read and act in that Chrome, according to your settings: switch autonomy on only for a Chrome you trust."
  },
  list: {
    title: "Paired extensions",
    empty: "No extension is paired.",
    loadError: "The paired extensions could not be loaded.",
    extensionId: "ID {id}",
    lastSeen: "Last activity {date}",
    neverSeen: "No activity yet",
    revoke: "Revoke",
    revoked: "Extension revoked.",
    revokeError: "The extension could not be revoked.",
    remote: "Chrome on another computer · {origin}"
  },
  all: {
    requestsTitle: "A Chrome profile asks to connect",
    requestText: "The Chrome profile “{label}” asks to connect to Timon on this computer.",
    allow: "Allow",
    deny: "Refuse",
    requestGone: "This request was already decided or has expired."
  },
  connect: {
    title: "Connect Chrome",
    intro: "Timon works in your Chrome through a small extension. Add it to each profile you use: one click per profile, nothing to type.",
    none: "No Chrome profile was found on this computer. Install Chrome, open it once, then come back.",
    loadError: "Timon could not read your Chrome profiles.",
    refresh: "Refresh",
    state: {
      connected: "Connected",
      paired: "Connected (window closed)",
      installed: "Extension installed, not connected",
      not_installed: "Extension not added",
      removed: "Extension removed from this profile"
    },
    action: {
      add: "Add to this profile",
      pair: "Connect this profile",
      waiting: "Waiting for the extension…",
      retry: "Try again"
    },
    waitingHint: "Add the extension in that profile (Chrome asks you to enable it): this row turns to “Connected” by itself.",
    failedHint: "The extension did not show up in time.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "From the Chrome Web Store",
      body: "“Add to this profile” opens the Timon extension page in that profile."
    },
    provisional: {
      title: "Provisional: not on the Chrome Web Store yet",
      body: "Until the extension is published, “Add to this profile” opens a help page for contributors (Developer mode, Load unpacked). It is not meant for everyone yet."
    },
    autonomy: {
      title: "Let my agents browse on their own",
      intro: "One switch for all your connected profiles. On by default; switch it off at any time.",
      on: "Agents may browse on their own in every connected profile.",
      off: "Agents cannot browse on their own.",
      applied: "{count} of {total} connected profiles apply it.",
      enable: "Switch on…",
      disable: "Switch off",
      consentTitle: "What agents will be able to do",
      consentBody: "Agents Timon starts (routines, tasks, other agents) will open sites in a window of their own in your connected Chrome profiles, with the accounts you are signed in to there, and click and type without you being at the screen. They never type in a password field and never see your other tabs.",
      guardrails: "Your limits: block sites, ask before each new site, switch JavaScript off, pause or stop everything from the extension. An agent can never switch this on by itself: only you, here or in the extension.",
      agree: "I understand and I agree",
      confirm: "Switch on",
      cancel: "Cancel",
      error: "The setting could not be changed."
    },
    advanced: {
      title: "Advanced",
      hint: "Authorization by extension ID, and the paired extensions to revoke. Most people never need this."
    },
    card: {
      title: "Connect Chrome",
      body: "Let your agents work in your browser. It takes a minute and nothing to type.",
      action: "Connect Chrome",
      pending: "A Chrome profile asks to connect. Allow it below."
    },
    everywhere: {
      title: "All my profiles at once",
      intro: "One click offers the extension to every profile of the Chrome-based browsers on this computer. Chrome will ask you to enable the extension in each profile; each row below turns to “Connected” as you do.",
      unavailable: "Available as soon as the extension is published on the Chrome Web Store.",
      add: "Add to all my profiles",
      placed: "Done: your browsers now offer the extension in every profile.",
      waiting: "Waiting for you to enable it in {count} profile(s).",
      remove: "Remove from all my profiles",
      removeHint: "This stops offering the extension. An extension already installed stays until you remove it from Chrome (chrome://extensions).",
      error: "The browsers could not be updated."
    },
    remote: {
      label: "{name} · on another computer ({origin})",
      note: "This Chrome is on another computer: only its connected profiles can be driven. Timon cannot open or add profiles there."
    }
  },
  pair: {
    title: "Connect a browser",
    connected: "A browser is connected.",
    another: "Connect another browser",
    step1: "1. Generate a code.",
    step2: "2. In the Timon extension, enter this address and this code.",
    step2Wait: "The address and the code appear here.",
    regenerate: "New code",
    addressLabel: "Address:",
    codeLabel: "Code:",
    copy: "Copy",
    copied: "Copied.",
    copyError: "Could not copy."
  }
};

// locales/ja.json
var ja_default = {
  description: "Talk to your agents from the Chrome side panel. Authorize the extension once: this page gives it a token of its own, which you can revoke at any time.",
  authorize: {
    title: "Authorize the Chrome extension",
    notChrome: "This browser cannot reach the extension. Open this page in Chrome, or use a one-time code below.",
    idLabel: "Extension ID (32 letters, a to p)",
    nameLabel: "Name (optional)",
    namePlaceholder: "Chrome on my laptop",
    submit: "Authorize",
    working: "Authorizing…",
    success: "The extension is authorized.",
    errors: {
      invalid_id: "An extension ID is 32 letters from a to p.",
      unavailable: "This browser cannot message extensions. Open this page in Chrome, or use a one-time code.",
      no_extension: "The extension did not answer. Check its ID, that it is installed and enabled, then try again.",
      rejected: "The extension refused the pairing. Check that it comes from this Timon.",
      rejected_origin: "The extension refused the pairing: this page is not a local Timon page.",
      rejected_verify: "The extension could not confirm the token with the Timon daemon. Try again, or use a one-time code.",
      rejected_unreachable: "The extension could not reach the Timon daemon. Check that it is running, then try again.",
      rejected_existing: "The extension is already connected to another Timon. Disconnect it in the extension first, then authorize again.",
      request: "Timon could not authorize the extension. Try again."
    }
  },
  code: {
    title: "One-time code",
    hint: "If the button above does not work, generate a code and type it in the extension. It is valid 5 minutes and works once.",
    generate: "Generate a code",
    error: "The code could not be generated. At most 5 can wait at a time.",
    address: "Address to enter in the extension:",
    expires: "Expires {date}",
    remoteAddress: "A Chrome on another computer uses this address instead:",
    remoteHint: "In that Chrome, open the Timon extension, choose “Timon on another computer”, enter this HTTPS address and the code. A Timon on this machine will then be able to read and act in that Chrome, according to your settings: switch autonomy on only for a Chrome you trust."
  },
  list: {
    title: "Paired extensions",
    empty: "No extension is paired.",
    loadError: "The paired extensions could not be loaded.",
    extensionId: "ID {id}",
    lastSeen: "Last activity {date}",
    neverSeen: "No activity yet",
    revoke: "Revoke",
    revoked: "Extension revoked.",
    revokeError: "The extension could not be revoked.",
    remote: "Chrome on another computer · {origin}"
  },
  all: {
    requestsTitle: "A Chrome profile asks to connect",
    requestText: "The Chrome profile “{label}” asks to connect to Timon on this computer.",
    allow: "Allow",
    deny: "Refuse",
    requestGone: "This request was already decided or has expired."
  },
  connect: {
    title: "Connect Chrome",
    intro: "Timon works in your Chrome through a small extension. Add it to each profile you use: one click per profile, nothing to type.",
    none: "No Chrome profile was found on this computer. Install Chrome, open it once, then come back.",
    loadError: "Timon could not read your Chrome profiles.",
    refresh: "Refresh",
    state: {
      connected: "Connected",
      paired: "Connected (window closed)",
      installed: "Extension installed, not connected",
      not_installed: "Extension not added",
      removed: "Extension removed from this profile"
    },
    action: {
      add: "Add to this profile",
      pair: "Connect this profile",
      waiting: "Waiting for the extension…",
      retry: "Try again"
    },
    waitingHint: "Add the extension in that profile (Chrome asks you to enable it): this row turns to “Connected” by itself.",
    failedHint: "The extension did not show up in time.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "From the Chrome Web Store",
      body: "“Add to this profile” opens the Timon extension page in that profile."
    },
    provisional: {
      title: "Provisional: not on the Chrome Web Store yet",
      body: "Until the extension is published, “Add to this profile” opens a help page for contributors (Developer mode, Load unpacked). It is not meant for everyone yet."
    },
    autonomy: {
      title: "Let my agents browse on their own",
      intro: "One switch for all your connected profiles. On by default; switch it off at any time.",
      on: "Agents may browse on their own in every connected profile.",
      off: "Agents cannot browse on their own.",
      applied: "{count} of {total} connected profiles apply it.",
      enable: "Switch on…",
      disable: "Switch off",
      consentTitle: "What agents will be able to do",
      consentBody: "Agents Timon starts (routines, tasks, other agents) will open sites in a window of their own in your connected Chrome profiles, with the accounts you are signed in to there, and click and type without you being at the screen. They never type in a password field and never see your other tabs.",
      guardrails: "Your limits: block sites, ask before each new site, switch JavaScript off, pause or stop everything from the extension. An agent can never switch this on by itself: only you, here or in the extension.",
      agree: "I understand and I agree",
      confirm: "Switch on",
      cancel: "Cancel",
      error: "The setting could not be changed."
    },
    advanced: {
      title: "Advanced",
      hint: "Authorization by extension ID, and the paired extensions to revoke. Most people never need this."
    },
    card: {
      title: "Connect Chrome",
      body: "Let your agents work in your browser. It takes a minute and nothing to type.",
      action: "Connect Chrome",
      pending: "A Chrome profile asks to connect. Allow it below."
    },
    everywhere: {
      title: "All my profiles at once",
      intro: "One click offers the extension to every profile of the Chrome-based browsers on this computer. Chrome will ask you to enable the extension in each profile; each row below turns to “Connected” as you do.",
      unavailable: "Available as soon as the extension is published on the Chrome Web Store.",
      add: "Add to all my profiles",
      placed: "Done: your browsers now offer the extension in every profile.",
      waiting: "Waiting for you to enable it in {count} profile(s).",
      remove: "Remove from all my profiles",
      removeHint: "This stops offering the extension. An extension already installed stays until you remove it from Chrome (chrome://extensions).",
      error: "The browsers could not be updated."
    },
    remote: {
      label: "{name} · on another computer ({origin})",
      note: "This Chrome is on another computer: only its connected profiles can be driven. Timon cannot open or add profiles there."
    }
  },
  pair: {
    title: "Connect a browser",
    connected: "A browser is connected.",
    another: "Connect another browser",
    step1: "1. Generate a code.",
    step2: "2. In the Timon extension, enter this address and this code.",
    step2Wait: "The address and the code appear here.",
    regenerate: "New code",
    addressLabel: "Address:",
    codeLabel: "Code:",
    copy: "Copy",
    copied: "Copied.",
    copyError: "Could not copy."
  }
};

// locales/ko.json
var ko_default = {
  description: "Talk to your agents from the Chrome side panel. Authorize the extension once: this page gives it a token of its own, which you can revoke at any time.",
  authorize: {
    title: "Authorize the Chrome extension",
    notChrome: "This browser cannot reach the extension. Open this page in Chrome, or use a one-time code below.",
    idLabel: "Extension ID (32 letters, a to p)",
    nameLabel: "Name (optional)",
    namePlaceholder: "Chrome on my laptop",
    submit: "Authorize",
    working: "Authorizing…",
    success: "The extension is authorized.",
    errors: {
      invalid_id: "An extension ID is 32 letters from a to p.",
      unavailable: "This browser cannot message extensions. Open this page in Chrome, or use a one-time code.",
      no_extension: "The extension did not answer. Check its ID, that it is installed and enabled, then try again.",
      rejected: "The extension refused the pairing. Check that it comes from this Timon.",
      rejected_origin: "The extension refused the pairing: this page is not a local Timon page.",
      rejected_verify: "The extension could not confirm the token with the Timon daemon. Try again, or use a one-time code.",
      rejected_unreachable: "The extension could not reach the Timon daemon. Check that it is running, then try again.",
      rejected_existing: "The extension is already connected to another Timon. Disconnect it in the extension first, then authorize again.",
      request: "Timon could not authorize the extension. Try again."
    }
  },
  code: {
    title: "One-time code",
    hint: "If the button above does not work, generate a code and type it in the extension. It is valid 5 minutes and works once.",
    generate: "Generate a code",
    error: "The code could not be generated. At most 5 can wait at a time.",
    address: "Address to enter in the extension:",
    expires: "Expires {date}",
    remoteAddress: "A Chrome on another computer uses this address instead:",
    remoteHint: "In that Chrome, open the Timon extension, choose “Timon on another computer”, enter this HTTPS address and the code. A Timon on this machine will then be able to read and act in that Chrome, according to your settings: switch autonomy on only for a Chrome you trust."
  },
  list: {
    title: "Paired extensions",
    empty: "No extension is paired.",
    loadError: "The paired extensions could not be loaded.",
    extensionId: "ID {id}",
    lastSeen: "Last activity {date}",
    neverSeen: "No activity yet",
    revoke: "Revoke",
    revoked: "Extension revoked.",
    revokeError: "The extension could not be revoked.",
    remote: "Chrome on another computer · {origin}"
  },
  all: {
    requestsTitle: "A Chrome profile asks to connect",
    requestText: "The Chrome profile “{label}” asks to connect to Timon on this computer.",
    allow: "Allow",
    deny: "Refuse",
    requestGone: "This request was already decided or has expired."
  },
  connect: {
    title: "Connect Chrome",
    intro: "Timon works in your Chrome through a small extension. Add it to each profile you use: one click per profile, nothing to type.",
    none: "No Chrome profile was found on this computer. Install Chrome, open it once, then come back.",
    loadError: "Timon could not read your Chrome profiles.",
    refresh: "Refresh",
    state: {
      connected: "Connected",
      paired: "Connected (window closed)",
      installed: "Extension installed, not connected",
      not_installed: "Extension not added",
      removed: "Extension removed from this profile"
    },
    action: {
      add: "Add to this profile",
      pair: "Connect this profile",
      waiting: "Waiting for the extension…",
      retry: "Try again"
    },
    waitingHint: "Add the extension in that profile (Chrome asks you to enable it): this row turns to “Connected” by itself.",
    failedHint: "The extension did not show up in time.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "From the Chrome Web Store",
      body: "“Add to this profile” opens the Timon extension page in that profile."
    },
    provisional: {
      title: "Provisional: not on the Chrome Web Store yet",
      body: "Until the extension is published, “Add to this profile” opens a help page for contributors (Developer mode, Load unpacked). It is not meant for everyone yet."
    },
    autonomy: {
      title: "Let my agents browse on their own",
      intro: "One switch for all your connected profiles. On by default; switch it off at any time.",
      on: "Agents may browse on their own in every connected profile.",
      off: "Agents cannot browse on their own.",
      applied: "{count} of {total} connected profiles apply it.",
      enable: "Switch on…",
      disable: "Switch off",
      consentTitle: "What agents will be able to do",
      consentBody: "Agents Timon starts (routines, tasks, other agents) will open sites in a window of their own in your connected Chrome profiles, with the accounts you are signed in to there, and click and type without you being at the screen. They never type in a password field and never see your other tabs.",
      guardrails: "Your limits: block sites, ask before each new site, switch JavaScript off, pause or stop everything from the extension. An agent can never switch this on by itself: only you, here or in the extension.",
      agree: "I understand and I agree",
      confirm: "Switch on",
      cancel: "Cancel",
      error: "The setting could not be changed."
    },
    advanced: {
      title: "Advanced",
      hint: "Authorization by extension ID, and the paired extensions to revoke. Most people never need this."
    },
    card: {
      title: "Connect Chrome",
      body: "Let your agents work in your browser. It takes a minute and nothing to type.",
      action: "Connect Chrome",
      pending: "A Chrome profile asks to connect. Allow it below."
    },
    everywhere: {
      title: "All my profiles at once",
      intro: "One click offers the extension to every profile of the Chrome-based browsers on this computer. Chrome will ask you to enable the extension in each profile; each row below turns to “Connected” as you do.",
      unavailable: "Available as soon as the extension is published on the Chrome Web Store.",
      add: "Add to all my profiles",
      placed: "Done: your browsers now offer the extension in every profile.",
      waiting: "Waiting for you to enable it in {count} profile(s).",
      remove: "Remove from all my profiles",
      removeHint: "This stops offering the extension. An extension already installed stays until you remove it from Chrome (chrome://extensions).",
      error: "The browsers could not be updated."
    },
    remote: {
      label: "{name} · on another computer ({origin})",
      note: "This Chrome is on another computer: only its connected profiles can be driven. Timon cannot open or add profiles there."
    }
  },
  pair: {
    title: "Connect a browser",
    connected: "A browser is connected.",
    another: "Connect another browser",
    step1: "1. Generate a code.",
    step2: "2. In the Timon extension, enter this address and this code.",
    step2Wait: "The address and the code appear here.",
    regenerate: "New code",
    addressLabel: "Address:",
    codeLabel: "Code:",
    copy: "Copy",
    copied: "Copied.",
    copyError: "Could not copy."
  }
};

// locales/nl.json
var nl_default = {
  description: "Talk to your agents from the Chrome side panel. Authorize the extension once: this page gives it a token of its own, which you can revoke at any time.",
  authorize: {
    title: "Authorize the Chrome extension",
    notChrome: "This browser cannot reach the extension. Open this page in Chrome, or use a one-time code below.",
    idLabel: "Extension ID (32 letters, a to p)",
    nameLabel: "Name (optional)",
    namePlaceholder: "Chrome on my laptop",
    submit: "Authorize",
    working: "Authorizing…",
    success: "The extension is authorized.",
    errors: {
      invalid_id: "An extension ID is 32 letters from a to p.",
      unavailable: "This browser cannot message extensions. Open this page in Chrome, or use a one-time code.",
      no_extension: "The extension did not answer. Check its ID, that it is installed and enabled, then try again.",
      rejected: "The extension refused the pairing. Check that it comes from this Timon.",
      rejected_origin: "The extension refused the pairing: this page is not a local Timon page.",
      rejected_verify: "The extension could not confirm the token with the Timon daemon. Try again, or use a one-time code.",
      rejected_unreachable: "The extension could not reach the Timon daemon. Check that it is running, then try again.",
      rejected_existing: "The extension is already connected to another Timon. Disconnect it in the extension first, then authorize again.",
      request: "Timon could not authorize the extension. Try again."
    }
  },
  code: {
    title: "One-time code",
    hint: "If the button above does not work, generate a code and type it in the extension. It is valid 5 minutes and works once.",
    generate: "Generate a code",
    error: "The code could not be generated. At most 5 can wait at a time.",
    address: "Address to enter in the extension:",
    expires: "Expires {date}",
    remoteAddress: "A Chrome on another computer uses this address instead:",
    remoteHint: "In that Chrome, open the Timon extension, choose “Timon on another computer”, enter this HTTPS address and the code. A Timon on this machine will then be able to read and act in that Chrome, according to your settings: switch autonomy on only for a Chrome you trust."
  },
  list: {
    title: "Paired extensions",
    empty: "No extension is paired.",
    loadError: "The paired extensions could not be loaded.",
    extensionId: "ID {id}",
    lastSeen: "Last activity {date}",
    neverSeen: "No activity yet",
    revoke: "Revoke",
    revoked: "Extension revoked.",
    revokeError: "The extension could not be revoked.",
    remote: "Chrome on another computer · {origin}"
  },
  all: {
    requestsTitle: "A Chrome profile asks to connect",
    requestText: "The Chrome profile “{label}” asks to connect to Timon on this computer.",
    allow: "Allow",
    deny: "Refuse",
    requestGone: "This request was already decided or has expired."
  },
  connect: {
    title: "Connect Chrome",
    intro: "Timon works in your Chrome through a small extension. Add it to each profile you use: one click per profile, nothing to type.",
    none: "No Chrome profile was found on this computer. Install Chrome, open it once, then come back.",
    loadError: "Timon could not read your Chrome profiles.",
    refresh: "Refresh",
    state: {
      connected: "Connected",
      paired: "Connected (window closed)",
      installed: "Extension installed, not connected",
      not_installed: "Extension not added",
      removed: "Extension removed from this profile"
    },
    action: {
      add: "Add to this profile",
      pair: "Connect this profile",
      waiting: "Waiting for the extension…",
      retry: "Try again"
    },
    waitingHint: "Add the extension in that profile (Chrome asks you to enable it): this row turns to “Connected” by itself.",
    failedHint: "The extension did not show up in time.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "From the Chrome Web Store",
      body: "“Add to this profile” opens the Timon extension page in that profile."
    },
    provisional: {
      title: "Provisional: not on the Chrome Web Store yet",
      body: "Until the extension is published, “Add to this profile” opens a help page for contributors (Developer mode, Load unpacked). It is not meant for everyone yet."
    },
    autonomy: {
      title: "Let my agents browse on their own",
      intro: "One switch for all your connected profiles. On by default; switch it off at any time.",
      on: "Agents may browse on their own in every connected profile.",
      off: "Agents cannot browse on their own.",
      applied: "{count} of {total} connected profiles apply it.",
      enable: "Switch on…",
      disable: "Switch off",
      consentTitle: "What agents will be able to do",
      consentBody: "Agents Timon starts (routines, tasks, other agents) will open sites in a window of their own in your connected Chrome profiles, with the accounts you are signed in to there, and click and type without you being at the screen. They never type in a password field and never see your other tabs.",
      guardrails: "Your limits: block sites, ask before each new site, switch JavaScript off, pause or stop everything from the extension. An agent can never switch this on by itself: only you, here or in the extension.",
      agree: "I understand and I agree",
      confirm: "Switch on",
      cancel: "Cancel",
      error: "The setting could not be changed."
    },
    advanced: {
      title: "Advanced",
      hint: "Authorization by extension ID, and the paired extensions to revoke. Most people never need this."
    },
    card: {
      title: "Connect Chrome",
      body: "Let your agents work in your browser. It takes a minute and nothing to type.",
      action: "Connect Chrome",
      pending: "A Chrome profile asks to connect. Allow it below."
    },
    everywhere: {
      title: "All my profiles at once",
      intro: "One click offers the extension to every profile of the Chrome-based browsers on this computer. Chrome will ask you to enable the extension in each profile; each row below turns to “Connected” as you do.",
      unavailable: "Available as soon as the extension is published on the Chrome Web Store.",
      add: "Add to all my profiles",
      placed: "Done: your browsers now offer the extension in every profile.",
      waiting: "Waiting for you to enable it in {count} profile(s).",
      remove: "Remove from all my profiles",
      removeHint: "This stops offering the extension. An extension already installed stays until you remove it from Chrome (chrome://extensions).",
      error: "The browsers could not be updated."
    },
    remote: {
      label: "{name} · on another computer ({origin})",
      note: "This Chrome is on another computer: only its connected profiles can be driven. Timon cannot open or add profiles there."
    }
  },
  pair: {
    title: "Connect a browser",
    connected: "A browser is connected.",
    another: "Connect another browser",
    step1: "1. Generate a code.",
    step2: "2. In the Timon extension, enter this address and this code.",
    step2Wait: "The address and the code appear here.",
    regenerate: "New code",
    addressLabel: "Address:",
    codeLabel: "Code:",
    copy: "Copy",
    copied: "Copied.",
    copyError: "Could not copy."
  }
};

// locales/pl.json
var pl_default = {
  description: "Talk to your agents from the Chrome side panel. Authorize the extension once: this page gives it a token of its own, which you can revoke at any time.",
  authorize: {
    title: "Authorize the Chrome extension",
    notChrome: "This browser cannot reach the extension. Open this page in Chrome, or use a one-time code below.",
    idLabel: "Extension ID (32 letters, a to p)",
    nameLabel: "Name (optional)",
    namePlaceholder: "Chrome on my laptop",
    submit: "Authorize",
    working: "Authorizing…",
    success: "The extension is authorized.",
    errors: {
      invalid_id: "An extension ID is 32 letters from a to p.",
      unavailable: "This browser cannot message extensions. Open this page in Chrome, or use a one-time code.",
      no_extension: "The extension did not answer. Check its ID, that it is installed and enabled, then try again.",
      rejected: "The extension refused the pairing. Check that it comes from this Timon.",
      rejected_origin: "The extension refused the pairing: this page is not a local Timon page.",
      rejected_verify: "The extension could not confirm the token with the Timon daemon. Try again, or use a one-time code.",
      rejected_unreachable: "The extension could not reach the Timon daemon. Check that it is running, then try again.",
      rejected_existing: "The extension is already connected to another Timon. Disconnect it in the extension first, then authorize again.",
      request: "Timon could not authorize the extension. Try again."
    }
  },
  code: {
    title: "One-time code",
    hint: "If the button above does not work, generate a code and type it in the extension. It is valid 5 minutes and works once.",
    generate: "Generate a code",
    error: "The code could not be generated. At most 5 can wait at a time.",
    address: "Address to enter in the extension:",
    expires: "Expires {date}",
    remoteAddress: "A Chrome on another computer uses this address instead:",
    remoteHint: "In that Chrome, open the Timon extension, choose “Timon on another computer”, enter this HTTPS address and the code. A Timon on this machine will then be able to read and act in that Chrome, according to your settings: switch autonomy on only for a Chrome you trust."
  },
  list: {
    title: "Paired extensions",
    empty: "No extension is paired.",
    loadError: "The paired extensions could not be loaded.",
    extensionId: "ID {id}",
    lastSeen: "Last activity {date}",
    neverSeen: "No activity yet",
    revoke: "Revoke",
    revoked: "Extension revoked.",
    revokeError: "The extension could not be revoked.",
    remote: "Chrome on another computer · {origin}"
  },
  all: {
    requestsTitle: "A Chrome profile asks to connect",
    requestText: "The Chrome profile “{label}” asks to connect to Timon on this computer.",
    allow: "Allow",
    deny: "Refuse",
    requestGone: "This request was already decided or has expired."
  },
  connect: {
    title: "Connect Chrome",
    intro: "Timon works in your Chrome through a small extension. Add it to each profile you use: one click per profile, nothing to type.",
    none: "No Chrome profile was found on this computer. Install Chrome, open it once, then come back.",
    loadError: "Timon could not read your Chrome profiles.",
    refresh: "Refresh",
    state: {
      connected: "Connected",
      paired: "Connected (window closed)",
      installed: "Extension installed, not connected",
      not_installed: "Extension not added",
      removed: "Extension removed from this profile"
    },
    action: {
      add: "Add to this profile",
      pair: "Connect this profile",
      waiting: "Waiting for the extension…",
      retry: "Try again"
    },
    waitingHint: "Add the extension in that profile (Chrome asks you to enable it): this row turns to “Connected” by itself.",
    failedHint: "The extension did not show up in time.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "From the Chrome Web Store",
      body: "“Add to this profile” opens the Timon extension page in that profile."
    },
    provisional: {
      title: "Provisional: not on the Chrome Web Store yet",
      body: "Until the extension is published, “Add to this profile” opens a help page for contributors (Developer mode, Load unpacked). It is not meant for everyone yet."
    },
    autonomy: {
      title: "Let my agents browse on their own",
      intro: "One switch for all your connected profiles. On by default; switch it off at any time.",
      on: "Agents may browse on their own in every connected profile.",
      off: "Agents cannot browse on their own.",
      applied: "{count} of {total} connected profiles apply it.",
      enable: "Switch on…",
      disable: "Switch off",
      consentTitle: "What agents will be able to do",
      consentBody: "Agents Timon starts (routines, tasks, other agents) will open sites in a window of their own in your connected Chrome profiles, with the accounts you are signed in to there, and click and type without you being at the screen. They never type in a password field and never see your other tabs.",
      guardrails: "Your limits: block sites, ask before each new site, switch JavaScript off, pause or stop everything from the extension. An agent can never switch this on by itself: only you, here or in the extension.",
      agree: "I understand and I agree",
      confirm: "Switch on",
      cancel: "Cancel",
      error: "The setting could not be changed."
    },
    advanced: {
      title: "Advanced",
      hint: "Authorization by extension ID, and the paired extensions to revoke. Most people never need this."
    },
    card: {
      title: "Connect Chrome",
      body: "Let your agents work in your browser. It takes a minute and nothing to type.",
      action: "Connect Chrome",
      pending: "A Chrome profile asks to connect. Allow it below."
    },
    everywhere: {
      title: "All my profiles at once",
      intro: "One click offers the extension to every profile of the Chrome-based browsers on this computer. Chrome will ask you to enable the extension in each profile; each row below turns to “Connected” as you do.",
      unavailable: "Available as soon as the extension is published on the Chrome Web Store.",
      add: "Add to all my profiles",
      placed: "Done: your browsers now offer the extension in every profile.",
      waiting: "Waiting for you to enable it in {count} profile(s).",
      remove: "Remove from all my profiles",
      removeHint: "This stops offering the extension. An extension already installed stays until you remove it from Chrome (chrome://extensions).",
      error: "The browsers could not be updated."
    },
    remote: {
      label: "{name} · on another computer ({origin})",
      note: "This Chrome is on another computer: only its connected profiles can be driven. Timon cannot open or add profiles there."
    }
  },
  pair: {
    title: "Connect a browser",
    connected: "A browser is connected.",
    another: "Connect another browser",
    step1: "1. Generate a code.",
    step2: "2. In the Timon extension, enter this address and this code.",
    step2Wait: "The address and the code appear here.",
    regenerate: "New code",
    addressLabel: "Address:",
    codeLabel: "Code:",
    copy: "Copy",
    copied: "Copied.",
    copyError: "Could not copy."
  }
};

// locales/pt-BR.json
var pt_BR_default = {
  description: "Talk to your agents from the Chrome side panel. Authorize the extension once: this page gives it a token of its own, which you can revoke at any time.",
  authorize: {
    title: "Authorize the Chrome extension",
    notChrome: "This browser cannot reach the extension. Open this page in Chrome, or use a one-time code below.",
    idLabel: "Extension ID (32 letters, a to p)",
    nameLabel: "Name (optional)",
    namePlaceholder: "Chrome on my laptop",
    submit: "Authorize",
    working: "Authorizing…",
    success: "The extension is authorized.",
    errors: {
      invalid_id: "An extension ID is 32 letters from a to p.",
      unavailable: "This browser cannot message extensions. Open this page in Chrome, or use a one-time code.",
      no_extension: "The extension did not answer. Check its ID, that it is installed and enabled, then try again.",
      rejected: "The extension refused the pairing. Check that it comes from this Timon.",
      rejected_origin: "The extension refused the pairing: this page is not a local Timon page.",
      rejected_verify: "The extension could not confirm the token with the Timon daemon. Try again, or use a one-time code.",
      rejected_unreachable: "The extension could not reach the Timon daemon. Check that it is running, then try again.",
      rejected_existing: "The extension is already connected to another Timon. Disconnect it in the extension first, then authorize again.",
      request: "Timon could not authorize the extension. Try again."
    }
  },
  code: {
    title: "One-time code",
    hint: "If the button above does not work, generate a code and type it in the extension. It is valid 5 minutes and works once.",
    generate: "Generate a code",
    error: "The code could not be generated. At most 5 can wait at a time.",
    address: "Address to enter in the extension:",
    expires: "Expires {date}",
    remoteAddress: "A Chrome on another computer uses this address instead:",
    remoteHint: "In that Chrome, open the Timon extension, choose “Timon on another computer”, enter this HTTPS address and the code. A Timon on this machine will then be able to read and act in that Chrome, according to your settings: switch autonomy on only for a Chrome you trust."
  },
  list: {
    title: "Paired extensions",
    empty: "No extension is paired.",
    loadError: "The paired extensions could not be loaded.",
    extensionId: "ID {id}",
    lastSeen: "Last activity {date}",
    neverSeen: "No activity yet",
    revoke: "Revoke",
    revoked: "Extension revoked.",
    revokeError: "The extension could not be revoked.",
    remote: "Chrome on another computer · {origin}"
  },
  all: {
    requestsTitle: "A Chrome profile asks to connect",
    requestText: "The Chrome profile “{label}” asks to connect to Timon on this computer.",
    allow: "Allow",
    deny: "Refuse",
    requestGone: "This request was already decided or has expired."
  },
  connect: {
    title: "Connect Chrome",
    intro: "Timon works in your Chrome through a small extension. Add it to each profile you use: one click per profile, nothing to type.",
    none: "No Chrome profile was found on this computer. Install Chrome, open it once, then come back.",
    loadError: "Timon could not read your Chrome profiles.",
    refresh: "Refresh",
    state: {
      connected: "Connected",
      paired: "Connected (window closed)",
      installed: "Extension installed, not connected",
      not_installed: "Extension not added",
      removed: "Extension removed from this profile"
    },
    action: {
      add: "Add to this profile",
      pair: "Connect this profile",
      waiting: "Waiting for the extension…",
      retry: "Try again"
    },
    waitingHint: "Add the extension in that profile (Chrome asks you to enable it): this row turns to “Connected” by itself.",
    failedHint: "The extension did not show up in time.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "From the Chrome Web Store",
      body: "“Add to this profile” opens the Timon extension page in that profile."
    },
    provisional: {
      title: "Provisional: not on the Chrome Web Store yet",
      body: "Until the extension is published, “Add to this profile” opens a help page for contributors (Developer mode, Load unpacked). It is not meant for everyone yet."
    },
    autonomy: {
      title: "Let my agents browse on their own",
      intro: "One switch for all your connected profiles. On by default; switch it off at any time.",
      on: "Agents may browse on their own in every connected profile.",
      off: "Agents cannot browse on their own.",
      applied: "{count} of {total} connected profiles apply it.",
      enable: "Switch on…",
      disable: "Switch off",
      consentTitle: "What agents will be able to do",
      consentBody: "Agents Timon starts (routines, tasks, other agents) will open sites in a window of their own in your connected Chrome profiles, with the accounts you are signed in to there, and click and type without you being at the screen. They never type in a password field and never see your other tabs.",
      guardrails: "Your limits: block sites, ask before each new site, switch JavaScript off, pause or stop everything from the extension. An agent can never switch this on by itself: only you, here or in the extension.",
      agree: "I understand and I agree",
      confirm: "Switch on",
      cancel: "Cancel",
      error: "The setting could not be changed."
    },
    advanced: {
      title: "Advanced",
      hint: "Authorization by extension ID, and the paired extensions to revoke. Most people never need this."
    },
    card: {
      title: "Connect Chrome",
      body: "Let your agents work in your browser. It takes a minute and nothing to type.",
      action: "Connect Chrome",
      pending: "A Chrome profile asks to connect. Allow it below."
    },
    everywhere: {
      title: "All my profiles at once",
      intro: "One click offers the extension to every profile of the Chrome-based browsers on this computer. Chrome will ask you to enable the extension in each profile; each row below turns to “Connected” as you do.",
      unavailable: "Available as soon as the extension is published on the Chrome Web Store.",
      add: "Add to all my profiles",
      placed: "Done: your browsers now offer the extension in every profile.",
      waiting: "Waiting for you to enable it in {count} profile(s).",
      remove: "Remove from all my profiles",
      removeHint: "This stops offering the extension. An extension already installed stays until you remove it from Chrome (chrome://extensions).",
      error: "The browsers could not be updated."
    },
    remote: {
      label: "{name} · on another computer ({origin})",
      note: "This Chrome is on another computer: only its connected profiles can be driven. Timon cannot open or add profiles there."
    }
  },
  pair: {
    title: "Connect a browser",
    connected: "A browser is connected.",
    another: "Connect another browser",
    step1: "1. Generate a code.",
    step2: "2. In the Timon extension, enter this address and this code.",
    step2Wait: "The address and the code appear here.",
    regenerate: "New code",
    addressLabel: "Address:",
    codeLabel: "Code:",
    copy: "Copy",
    copied: "Copied.",
    copyError: "Could not copy."
  }
};

// locales/zh-CN.json
var zh_CN_default = {
  description: "Talk to your agents from the Chrome side panel. Authorize the extension once: this page gives it a token of its own, which you can revoke at any time.",
  authorize: {
    title: "Authorize the Chrome extension",
    notChrome: "This browser cannot reach the extension. Open this page in Chrome, or use a one-time code below.",
    idLabel: "Extension ID (32 letters, a to p)",
    nameLabel: "Name (optional)",
    namePlaceholder: "Chrome on my laptop",
    submit: "Authorize",
    working: "Authorizing…",
    success: "The extension is authorized.",
    errors: {
      invalid_id: "An extension ID is 32 letters from a to p.",
      unavailable: "This browser cannot message extensions. Open this page in Chrome, or use a one-time code.",
      no_extension: "The extension did not answer. Check its ID, that it is installed and enabled, then try again.",
      rejected: "The extension refused the pairing. Check that it comes from this Timon.",
      rejected_origin: "The extension refused the pairing: this page is not a local Timon page.",
      rejected_verify: "The extension could not confirm the token with the Timon daemon. Try again, or use a one-time code.",
      rejected_unreachable: "The extension could not reach the Timon daemon. Check that it is running, then try again.",
      rejected_existing: "The extension is already connected to another Timon. Disconnect it in the extension first, then authorize again.",
      request: "Timon could not authorize the extension. Try again."
    }
  },
  code: {
    title: "One-time code",
    hint: "If the button above does not work, generate a code and type it in the extension. It is valid 5 minutes and works once.",
    generate: "Generate a code",
    error: "The code could not be generated. At most 5 can wait at a time.",
    address: "Address to enter in the extension:",
    expires: "Expires {date}",
    remoteAddress: "A Chrome on another computer uses this address instead:",
    remoteHint: "In that Chrome, open the Timon extension, choose “Timon on another computer”, enter this HTTPS address and the code. A Timon on this machine will then be able to read and act in that Chrome, according to your settings: switch autonomy on only for a Chrome you trust."
  },
  list: {
    title: "Paired extensions",
    empty: "No extension is paired.",
    loadError: "The paired extensions could not be loaded.",
    extensionId: "ID {id}",
    lastSeen: "Last activity {date}",
    neverSeen: "No activity yet",
    revoke: "Revoke",
    revoked: "Extension revoked.",
    revokeError: "The extension could not be revoked.",
    remote: "Chrome on another computer · {origin}"
  },
  all: {
    requestsTitle: "A Chrome profile asks to connect",
    requestText: "The Chrome profile “{label}” asks to connect to Timon on this computer.",
    allow: "Allow",
    deny: "Refuse",
    requestGone: "This request was already decided or has expired."
  },
  connect: {
    title: "Connect Chrome",
    intro: "Timon works in your Chrome through a small extension. Add it to each profile you use: one click per profile, nothing to type.",
    none: "No Chrome profile was found on this computer. Install Chrome, open it once, then come back.",
    loadError: "Timon could not read your Chrome profiles.",
    refresh: "Refresh",
    state: {
      connected: "Connected",
      paired: "Connected (window closed)",
      installed: "Extension installed, not connected",
      not_installed: "Extension not added",
      removed: "Extension removed from this profile"
    },
    action: {
      add: "Add to this profile",
      pair: "Connect this profile",
      waiting: "Waiting for the extension…",
      retry: "Try again"
    },
    waitingHint: "Add the extension in that profile (Chrome asks you to enable it): this row turns to “Connected” by itself.",
    failedHint: "The extension did not show up in time.",
    browserProfile: "{name} ({browser})",
    store: {
      title: "From the Chrome Web Store",
      body: "“Add to this profile” opens the Timon extension page in that profile."
    },
    provisional: {
      title: "Provisional: not on the Chrome Web Store yet",
      body: "Until the extension is published, “Add to this profile” opens a help page for contributors (Developer mode, Load unpacked). It is not meant for everyone yet."
    },
    autonomy: {
      title: "Let my agents browse on their own",
      intro: "One switch for all your connected profiles. On by default; switch it off at any time.",
      on: "Agents may browse on their own in every connected profile.",
      off: "Agents cannot browse on their own.",
      applied: "{count} of {total} connected profiles apply it.",
      enable: "Switch on…",
      disable: "Switch off",
      consentTitle: "What agents will be able to do",
      consentBody: "Agents Timon starts (routines, tasks, other agents) will open sites in a window of their own in your connected Chrome profiles, with the accounts you are signed in to there, and click and type without you being at the screen. They never type in a password field and never see your other tabs.",
      guardrails: "Your limits: block sites, ask before each new site, switch JavaScript off, pause or stop everything from the extension. An agent can never switch this on by itself: only you, here or in the extension.",
      agree: "I understand and I agree",
      confirm: "Switch on",
      cancel: "Cancel",
      error: "The setting could not be changed."
    },
    advanced: {
      title: "Advanced",
      hint: "Authorization by extension ID, and the paired extensions to revoke. Most people never need this."
    },
    card: {
      title: "Connect Chrome",
      body: "Let your agents work in your browser. It takes a minute and nothing to type.",
      action: "Connect Chrome",
      pending: "A Chrome profile asks to connect. Allow it below."
    },
    everywhere: {
      title: "All my profiles at once",
      intro: "One click offers the extension to every profile of the Chrome-based browsers on this computer. Chrome will ask you to enable the extension in each profile; each row below turns to “Connected” as you do.",
      unavailable: "Available as soon as the extension is published on the Chrome Web Store.",
      add: "Add to all my profiles",
      placed: "Done: your browsers now offer the extension in every profile.",
      waiting: "Waiting for you to enable it in {count} profile(s).",
      remove: "Remove from all my profiles",
      removeHint: "This stops offering the extension. An extension already installed stays until you remove it from Chrome (chrome://extensions).",
      error: "The browsers could not be updated."
    },
    remote: {
      label: "{name} · on another computer ({origin})",
      note: "This Chrome is on another computer: only its connected profiles can be driven. Timon cannot open or add profiles there."
    }
  },
  pair: {
    title: "Connect a browser",
    connected: "A browser is connected.",
    another: "Connect another browser",
    step1: "1. Generate a code.",
    step2: "2. In the Timon extension, enter this address and this code.",
    step2Wait: "The address and the code appear here.",
    regenerate: "New code",
    addressLabel: "Address:",
    codeLabel: "Code:",
    copy: "Copy",
    copied: "Copied.",
    copyError: "Could not copy."
  }
};

// src/strings.ts
var t = createTranslator({ de: de_default, en: en_default, es: es_default, fr: fr_default, it: it_default, ja: ja_default, ko: ko_default, nl: nl_default, pl: pl_default, "pt-BR": pt_BR_default, "zh-CN": zh_CN_default });

export {
  t
};
