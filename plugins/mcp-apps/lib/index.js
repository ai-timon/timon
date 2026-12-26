// src/catalog/airtable.json
var airtable_default = {
  slug: "airtable",
  name: "Airtable",
  publisher: "Airtable",
  category: "productivity",
  tagline: {
    en: "Bases, tables and records",
    fr: "Bases, tables et enregistrements"
  },
  description: {
    en: "Lets your agents read the bases of your Airtable account and create, update or search their records.",
    fr: "Vos agents lisent les bases de votre compte Airtable et créent, modifient ou cherchent leurs enregistrements."
  },
  examples: {
    en: [
      "Add these three leads to the CRM base",
      "Which records of the content calendar are due this week?",
      "Describe the tables of this base"
    ],
    fr: [
      "Ajoute ces trois prospects à la base CRM",
      "Quels enregistrements du calendrier éditorial tombent cette semaine ?",
      "Décris les tables de cette base"
    ]
  },
  mcp: {
    url: "https://mcp.airtable.com/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://www.airtable.com",
    privacy: "https://www.airtable.com/company/privacy",
    terms: "https://www.airtable.com/company/tos"
  },
  registry: {
    name: "com.airtable/mcp",
    proof: "domain"
  },
  icon: {
    monogram: "Ai",
    color: "#18BFFF",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M11.992 1.966c-.434 0-.87.086-1.28.257L1.779 5.917c-.503.208-.49.908.012 1.116l8.982 3.558a3.266 3.266 0 0 0 2.454 0l8.982-3.558c.503-.196.503-.908.012-1.116l-8.957-3.694a3.255 3.255 0 0 0-1.272-.257zM23.4 8.056a.589.589 0 0 0-.222.045l-10.012 3.877a.612.612 0 0 0-.38.564v8.896a.6.6 0 0 0 .821.552L23.62 18.1a.583.583 0 0 0 .38-.551V8.653a.6.6 0 0 0-.6-.596zM.676 8.095a.644.644 0 0 0-.48.19C.086 8.396 0 8.53 0 8.69v8.355c0 .442.515.737.908.54l6.27-3.006.307-.147 2.969-1.436c.466-.22.43-.908-.061-1.092L.883 8.138a.57.57 0 0 0-.207-.044z"
        }
      ],
      source: "https://simpleicons.org/?q=airtable"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/atlassian.json
var atlassian_default = {
  slug: "atlassian",
  name: "Atlassian",
  publisher: "Atlassian",
  category: "productivity",
  tagline: {
    en: "Jira issues and Confluence pages",
    fr: "Tickets Jira et pages Confluence"
  },
  description: {
    en: "Lets your agents search and update Jira issues and read or write Confluence pages, with the permissions of your Atlassian account.",
    fr: "Vos agents cherchent et mettent à jour les tickets Jira, et lisent ou écrivent des pages Confluence, avec les droits de votre compte Atlassian."
  },
  examples: {
    en: [
      "Which Jira tickets of the sprint are still unassigned?",
      "Create a Confluence page with these release notes",
      "Summarise the comments on this ticket"
    ],
    fr: [
      "Quels tickets Jira du sprint ne sont toujours pas assignés ?",
      "Crée une page Confluence avec ces notes de version",
      "Résume les commentaires de ce ticket"
    ]
  },
  mcp: {
    url: "https://mcp.atlassian.com/v2/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://www.atlassian.com",
    privacy: "https://www.atlassian.com/legal/privacy-policy",
    terms: "https://www.atlassian.com/legal/cloud-terms-of-service"
  },
  registry: {
    name: "com.atlassian/atlassian-mcp-server",
    proof: "domain"
  },
  icon: {
    monogram: "At",
    color: "#0052CC",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M7.12 11.084a.683.683 0 00-1.16.126L.075 22.974a.703.703 0 00.63 1.018h8.19a.678.678 0 00.63-.39c1.767-3.65.696-9.203-2.406-12.52zM11.434.386a15.515 15.515 0 00-.906 15.317l3.95 7.9a.703.703 0 00.628.388h8.19a.703.703 0 00.63-1.017L12.63.38a.664.664 0 00-1.196.006z"
        }
      ],
      source: "https://simpleicons.org/?q=atlassian"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata with a registration endpoint"
  }
};

// src/catalog/canva.json
var canva_default = {
  slug: "canva",
  name: "Canva",
  publisher: "Canva",
  category: "design",
  tagline: {
    en: "Designs, presentations and brand assets",
    fr: "Designs, présentations et éléments de marque"
  },
  description: {
    en: "Lets your agents search, create and edit your Canva designs, fill templates, and export a design as an image or a PDF.",
    fr: "Vos agents cherchent, créent et modifient vos designs Canva, remplissent des modèles et exportent un design en image ou en PDF."
  },
  examples: {
    en: [
      "Create a social post from my brand template",
      "Find the presentation I made for the quarterly review",
      "Export this design as a PDF"
    ],
    fr: [
      "Crée un post pour les réseaux depuis mon modèle de marque",
      "Retrouve la présentation faite pour la revue trimestrielle",
      "Exporte ce design en PDF"
    ]
  },
  mcp: {
    url: "https://mcp.canva.com/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://www.canva.com",
    privacy: "https://www.canva.com/policies/privacy-policy/",
    terms: "https://www.canva.com/policies/terms-of-use/"
  },
  registry: {
    name: "com.canva.mcp/mcp",
    proof: "domain"
  },
  icon: {
    monogram: "Ca",
    color: "#00C4CC",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zM6.962 7.68c.754 0 1.337.549 1.405 1.2.069.583-.171 1.097-.822 1.406-.343.171-.48.172-.549.069-.034-.069 0-.137.069-.206.617-.514.617-.926.548-1.508-.034-.378-.308-.618-.583-.618-1.2 0-2.914 2.674-2.674 4.629.103.754.549 1.646 1.509 1.646.308 0 .65-.103.96-.24.5-.264.799-.47 1.097-.8-.073-.885.704-2.046 1.851-2.046.515 0 .926.205.96.583.068.514-.377.582-.514.582s-.378-.034-.378-.17c-.034-.138.309-.07.275-.378-.035-.206-.24-.274-.446-.274-.72 0-1.131.994-1.029 1.611.035.275.172.549.447.549.205 0 .514-.31.617-.755.068-.308.343-.514.583-.514.102 0 .17.034.205.171v.138c-.034.137-.137.548-.102.651 0 .069.034.171.17.171.092 0 .436-.18.777-.459.117-.59.253-1.298.253-1.357.034-.24.137-.48.617-.48.103 0 .171.034.205.171v.138l-.136.617c.445-.583 1.097-.994 1.508-.994.172 0 .309.102.309.274 0 .103 0 .274-.069.446-.137.377-.309.96-.412 1.474 0 .137.035.274.207.274.171 0 .685-.206 1.096-.754l.007-.004c-.002-.068-.007-.134-.007-.202 0-.411.035-.754.104-.994.068-.274.411-.514.617-.514.103 0 .205.069.205.171 0 .035 0 .103-.034.137-.137.446-.24.857-.24 1.269 0 .24.034.582.102.788 0 .034.035.069.07.069.068 0 .548-.445.89-1.028-.308-.206-.48-.549-.48-.96 0-.72.446-1.097.858-1.097.343 0 .617.24.617.72 0 .308-.103.65-.274.96h.102a.77.77 0 0 0 .584-.24.293.293 0 0 1 .134-.117c.335-.425.83-.74 1.41-.74.48 0 .924.205.959.582.068.515-.378.618-.515.618l-.002-.002c-.138 0-.377-.035-.377-.172 0-.137.309-.068.274-.376-.034-.206-.24-.275-.446-.275-.686 0-1.13.891-1.028 1.611.034.275.171.583.445.583.206 0 .515-.308.652-.754.068-.274.343-.514.583-.514.103 0 .17.034.205.171 0 .069 0 .206-.137.652-.17.308-.171.48-.137.617.034.274.171.48.309.583.034.034.068.102.068.102 0 .069-.034.138-.137.138-.034 0-.068 0-.103-.035-.514-.205-.72-.548-.789-.891-.205.24-.445.377-.72.377-.445 0-.89-.411-.96-.926a1.609 1.609 0 0 1 .075-.649c-.203.13-.422.203-.623.203h-.17c-.447.652-.927 1.098-1.27 1.303a.896.896 0 0 1-.377.104c-.068 0-.171-.035-.205-.104-.095-.152-.156-.392-.193-.667-.481.527-1.145.805-1.453.805-.343 0-.548-.206-.582-.55v-.376c.102-.754.377-1.2.377-1.337a.074.074 0 0 0-.069-.07c-.24 0-1.028.824-1.166 1.373l-.103.445c-.068.309-.377.515-.582.515-.103 0-.172-.035-.206-.172v-.137l.046-.233c-.435.31-.87.508-1.075.508-.308 0-.48-.172-.514-.412-.206.274-.445.412-.754.412-.352 0-.696-.24-.862-.593-.244.275-.523.553-.852.764-.48.309-1.028.549-1.68.549-.582 0-1.097-.309-1.371-.583-.412-.377-.651-.96-.686-1.509-.205-1.68.823-3.84 2.4-4.8.378-.205.755-.343 1.132-.343zm9.77 3.291c-.104 0-.172.172-.172.343 0 .274.137.583.309.755a1.74 1.74 0 0 0 .102-.583c0-.343-.137-.515-.24-.515z",
          fill: "#FFFFFF"
        }
      ],
      source: "https://simpleicons.org/?q=canva"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/cloudflare.json
var cloudflare_default = {
  slug: "cloudflare",
  name: "Cloudflare Workers",
  publisher: "Cloudflare",
  category: "code",
  tagline: {
    en: "Workers, KV, R2 and D1",
    fr: "Workers, KV, R2 et D1"
  },
  description: {
    en: "Lets your agents manage the resources of your Cloudflare account that Workers build on: Workers, KV namespaces, R2 buckets, D1 databases and Hyperdrive.",
    fr: "Vos agents gèrent les ressources de votre compte Cloudflare sur lesquelles reposent les Workers : Workers, espaces KV, buckets R2, bases D1 et Hyperdrive."
  },
  examples: {
    en: [
      "List the Workers of my account",
      "Create a KV namespace for the session cache",
      "Run this query on my D1 database"
    ],
    fr: [
      "Liste les Workers de mon compte",
      "Crée un espace KV pour le cache des sessions",
      "Lance cette requête sur ma base D1"
    ]
  },
  mcp: {
    url: "https://bindings.mcp.cloudflare.com/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://www.cloudflare.com",
    privacy: "https://www.cloudflare.com/privacypolicy/",
    terms: "https://www.cloudflare.com/website-terms/"
  },
  registry: {
    name: "com.cloudflare.mcp/mcp",
    proof: "domain"
  },
  icon: {
    monogram: "CF",
    color: "#FFFFFF",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M16.5088 16.8447c.1475-.5068.0908-.9707-.1553-1.3154-.2246-.3164-.6045-.499-1.0615-.5205l-8.6592-.1123a.1559.1559 0 0 1-.1333-.0713c-.0283-.042-.0351-.0986-.021-.1553.0278-.084.1123-.1484.2036-.1562l8.7359-.1123c1.0351-.0489 2.1601-.8868 2.5537-1.9136l.499-1.3013c.0215-.0561.0293-.1128.0147-.168-.5625-2.5463-2.835-4.4453-5.5499-4.4453-2.5039 0-4.6284 1.6177-5.3876 3.8614-.4927-.3658-1.1187-.5625-1.794-.499-1.2026.119-2.1665 1.083-2.2861 2.2856-.0283.31-.0069.6128.0635.894C1.5683 13.171 0 14.7754 0 16.752c0 .1748.0142.3515.0352.5273.0141.083.0844.1475.1689.1475h15.9814c.0909 0 .1758-.0645.2032-.1553l.12-.4268zm2.7568-5.5634c-.0771 0-.1611 0-.2383.0112-.0566 0-.1054.0415-.127.0976l-.3378 1.1744c-.1475.5068-.0918.9707.1543 1.3164.2256.3164.6055.498 1.0625.5195l1.8437.1133c.0557 0 .1055.0263.1329.0703.0283.043.0351.1074.0214.1562-.0283.084-.1132.1485-.204.1553l-1.921.1123c-1.041.0488-2.1582.8867-2.5527 1.914l-.1406.3585c-.0283.0713.0215.1416.0986.1416h6.5977c.0771 0 .1474-.0489.169-.126.1122-.4082.1757-.837.1757-1.2803 0-2.6025-2.125-4.727-4.7344-4.727",
          fill: "#F38020"
        }
      ],
      source: "https://simpleicons.org/?q=cloudflare"
    }
  },
  palette: ["#5B2A9D", "#F38020", "#8B46D6"],
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/context7.json
var context7_default = {
  slug: "context7",
  name: "Context7",
  publisher: "Upstash",
  category: "code",
  tagline: {
    en: "Up-to-date library documentation",
    fr: "Documentation à jour des bibliothèques"
  },
  description: {
    en: "Gives your agents the current documentation and code examples of thousands of libraries and frameworks, so that they write code against the version you use. Works without an account.",
    fr: "Vos agents disposent de la documentation et des exemples à jour de milliers de bibliothèques et frameworks, pour écrire du code sur la version que vous utilisez. Fonctionne sans compte."
  },
  examples: {
    en: [
      "How do I declare a route in the latest version of this framework?",
      "Show an example of a streaming response with this SDK",
      "What changed in the configuration format of version 5?"
    ],
    fr: [
      "Comment déclarer une route dans la dernière version de ce framework ?",
      "Montre un exemple de réponse en streaming avec ce SDK",
      "Qu’est-ce qui a changé dans le format de configuration de la version 5 ?"
    ]
  },
  mcp: {
    url: "https://mcp.context7.com/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "none"
  },
  links: {
    website: "https://context7.com",
    privacy: "https://upstash.com/trust/privacy.pdf",
    terms: "https://upstash.com/trust/terms.pdf"
  },
  registry: {
    name: "io.github.upstash/context7",
    proof: "documented",
    evidence: "https://github.com/upstash/context7"
  },
  icon: {
    monogram: "C7",
    color: "#000000",
    logo: {
      viewBox: "5 5 18 18",
      paths: [
        {
          d: "M10.5724 15.2565C10.5724 17.5025 9.6613 19.3778 8.17805 21.1047H11.6319L11.6319 22.7786H6.33459V21.1895C7.95557 19.3566 8.58065 17.8628 8.58065 15.2565L10.5724 15.2565Z"
        },
        {
          d: "M17.4276 15.2565C17.4276 17.5025 18.3387 19.3778 19.822 21.1047H16.3681V22.7786H21.6654V21.1895C20.0444 19.3566 19.4194 17.8628 19.4194 15.2565H17.4276Z"
        },
        {
          d: "M10.5724 12.7435C10.5724 10.4975 9.66131 8.62224 8.17807 6.89532L11.6319 6.89532V5.22137L6.33461 5.22137V6.81056C7.95558 8.64343 8.58066 10.1373 8.58066 12.7435L10.5724 12.7435Z"
        },
        {
          d: "M17.4276 12.7435C17.4276 10.4975 18.3387 8.62224 19.822 6.89532L16.3681 6.89532L16.3681 5.22138L21.6654 5.22138V6.81056C20.0445 8.64343 19.4194 10.1373 19.4194 12.7435H17.4276Z"
        }
      ],
      source: "https://context7.com"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "none: anonymous initialize answered 200"
  }
};

// src/catalog/github.json
var github_default = {
  slug: "github",
  name: "GitHub",
  publisher: "GitHub",
  category: "code",
  tagline: {
    en: "Repositories, issues and pull requests",
    fr: "Dépôts, issues et pull requests"
  },
  description: {
    en: "Lets your agents read code, open and review pull requests, triage issues and follow workflow runs on GitHub. Connects with a fine-grained personal access token: the token sets which repositories and actions the agent may reach.",
    fr: "Vos agents lisent le code, ouvrent et relisent des pull requests, trient les issues et suivent les workflows sur GitHub. La connexion se fait avec un jeton d’accès personnel à granularité fine : c’est lui qui fixe les dépôts et les actions permis à l’agent."
  },
  examples: {
    en: [
      "List the open pull requests waiting for my review",
      "Summarise the last ten issues labelled bug in this repository",
      "Why did the latest workflow run on main fail?"
    ],
    fr: [
      "Liste les pull requests ouvertes qui attendent ma relecture",
      "Résume les dix dernières issues marquées bug dans ce dépôt",
      "Pourquoi le dernier workflow sur main a-t-il échoué ?"
    ]
  },
  mcp: {
    url: "https://api.githubcopilot.com/mcp/",
    transport: "streamable-http"
  },
  auth: {
    type: "key",
    header: "Authorization",
    prefix: "Bearer ",
    help_url: "https://github.com/settings/personal-access-tokens",
    label: {
      en: "Personal access token",
      fr: "Jeton d’accès personnel"
    }
  },
  links: {
    website: "https://github.com",
    privacy: "https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement",
    terms: "https://docs.github.com/site-policy/github-terms/github-terms-of-service"
  },
  registry: {
    name: "io.github.github/github-mcp-server",
    proof: "documented",
    evidence: "https://github.com/github/github-mcp-server"
  },
  icon: {
    monogram: "GH",
    color: "#24292F",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        }
      ],
      source: "https://simpleicons.org/?q=github"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "key: anonymous initialize refused (401); OAuth metadata has no dynamic client registration"
  }
};

// src/catalog/gitlab.json
var gitlab_default = {
  slug: "gitlab",
  name: "GitLab",
  publisher: "GitLab",
  category: "code",
  tagline: {
    en: "Projects, merge requests and pipelines",
    fr: "Projets, merge requests et pipelines"
  },
  description: {
    en: "Gives your agents access to your GitLab projects: issues, merge requests, pipelines and their jobs, with the rights of the account you sign in with.",
    fr: "Vos agents accèdent à vos projets GitLab : issues, merge requests, pipelines et leurs jobs, avec les droits du compte avec lequel vous vous connectez."
  },
  examples: {
    en: [
      "Which merge requests are assigned to me?",
      "Show the failed jobs of the last pipeline",
      "Open an issue for the bug we just found"
    ],
    fr: [
      "Quelles merge requests me sont assignées ?",
      "Montre les jobs en échec du dernier pipeline",
      "Ouvre une issue pour le bug qu’on vient de trouver"
    ]
  },
  mcp: {
    url: "https://gitlab.com/api/v4/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://about.gitlab.com",
    privacy: "https://about.gitlab.com/privacy/",
    terms: "https://handbook.gitlab.com/handbook/legal/subscription-agreement/"
  },
  registry: {
    name: "com.gitlab/mcp",
    proof: "domain"
  },
  icon: {
    monogram: "GL",
    color: "#FFFFFF",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "m23.6004 9.5927-.0337-.0862L20.3.9814a.851.851 0 0 0-.3362-.405.8748.8748 0 0 0-.9997.0539.8748.8748 0 0 0-.29.4399l-2.2055 6.748H7.5375l-2.2057-6.748a.8573.8573 0 0 0-.29-.4412.8748.8748 0 0 0-.9997-.0537.8585.8585 0 0 0-.3362.4049L.4332 9.5015l-.0325.0862a6.0657 6.0657 0 0 0 2.0119 7.0105l.0113.0087.03.0213 4.976 3.7264 2.462 1.8633 1.4995 1.1321a1.0085 1.0085 0 0 0 1.2197 0l1.4995-1.1321 2.4619-1.8633 5.006-3.7489.0125-.01a6.0682 6.0682 0 0 0 2.0094-7.003z",
          fill: "#FC6D26"
        }
      ],
      source: "https://simpleicons.org/?q=gitlab"
    }
  },
  palette: ["#E24329", "#FC6D26", "#FCA326"],
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/huggingface.json
var huggingface_default = {
  slug: "huggingface",
  name: "Hugging Face",
  publisher: "Hugging Face",
  category: "data",
  tagline: {
    en: "Models, datasets and Spaces",
    fr: "Modèles, datasets et Spaces"
  },
  description: {
    en: "Lets your agents search the models, datasets, papers and Spaces of the Hugging Face Hub, and use the Spaces your account enables as tools.",
    fr: "Vos agents cherchent les modèles, datasets, articles et Spaces du Hub Hugging Face, et utilisent comme outils les Spaces activés sur votre compte."
  },
  examples: {
    en: [
      "Find a small open model for French text classification",
      "Which datasets exist for invoice extraction?",
      "Summarise the paper behind this model"
    ],
    fr: [
      "Trouve un petit modèle ouvert pour classer du texte en français",
      "Quels datasets existent pour l’extraction de factures ?",
      "Résume l’article derrière ce modèle"
    ]
  },
  mcp: {
    url: "https://huggingface.co/mcp?login",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://huggingface.co",
    privacy: "https://huggingface.co/privacy",
    terms: "https://huggingface.co/terms-of-service"
  },
  registry: {
    name: "co.huggingface/hf-mcp-server",
    proof: "domain"
  },
  icon: {
    monogram: "HF",
    color: "#FFD21E",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M12.025 1.13c-5.77 0-10.449 4.647-10.449 10.378 0 1.112.178 2.181.503 3.185.064-.222.203-.444.416-.577a.96.96 0 0 1 .524-.15c.293 0 .584.124.84.284.278.173.48.408.71.694.226.282.458.611.684.951v-.014c.017-.324.106-.622.264-.874s.403-.487.762-.543c.3-.047.596.06.787.203s.31.313.4.467c.15.257.212.468.233.542.01.026.653 1.552 1.657 2.54.616.605 1.01 1.223 1.082 1.912.055.537-.096 1.059-.38 1.572.637.121 1.294.187 1.967.187.657 0 1.298-.063 1.921-.178-.287-.517-.44-1.041-.384-1.581.07-.69.465-1.307 1.081-1.913 1.004-.987 1.647-2.513 1.657-2.539.021-.074.083-.285.233-.542.09-.154.208-.323.4-.467a1.08 1.08 0 0 1 .787-.203c.359.056.604.29.762.543s.247.55.265.874v.015c.225-.34.457-.67.683-.952.23-.286.432-.52.71-.694.257-.16.547-.284.84-.285a.97.97 0 0 1 .524.151c.228.143.373.388.43.625l.006.04a10.3 10.3 0 0 0 .534-3.273c0-5.731-4.678-10.378-10.449-10.378M8.327 6.583a1.5 1.5 0 0 1 .713.174 1.487 1.487 0 0 1 .617 2.013c-.183.343-.762-.214-1.102-.094-.38.134-.532.914-.917.71a1.487 1.487 0 0 1 .69-2.803m7.486 0a1.487 1.487 0 0 1 .689 2.803c-.385.204-.536-.576-.916-.71-.34-.12-.92.437-1.103.094a1.487 1.487 0 0 1 .617-2.013 1.5 1.5 0 0 1 .713-.174m-10.68 1.55a.96.96 0 1 1 0 1.921.96.96 0 0 1 0-1.92m13.838 0a.96.96 0 1 1 0 1.92.96.96 0 0 1 0-1.92M8.489 11.458c.588.01 1.965 1.157 3.572 1.164 1.607-.007 2.984-1.155 3.572-1.164.196-.003.305.12.305.454 0 .886-.424 2.328-1.563 3.202-.22-.756-1.396-1.366-1.63-1.32q-.011.001-.02.006l-.044.026-.01.008-.03.024q-.018.017-.035.036l-.032.04a1 1 0 0 0-.058.09l-.014.025q-.049.088-.11.19a1 1 0 0 1-.083.116 1.2 1.2 0 0 1-.173.18q-.035.029-.075.058a1.3 1.3 0 0 1-.251-.243 1 1 0 0 1-.076-.107c-.124-.193-.177-.363-.337-.444-.034-.016-.104-.008-.2.022q-.094.03-.216.087-.06.028-.125.063l-.13.074q-.067.04-.136.086a3 3 0 0 0-.135.096 3 3 0 0 0-.26.219 2 2 0 0 0-.12.121 2 2 0 0 0-.106.128l-.002.002a2 2 0 0 0-.09.132l-.001.001a1.2 1.2 0 0 0-.105.212q-.013.036-.024.073c-1.139-.875-1.563-2.317-1.563-3.203 0-.334.109-.457.305-.454m.836 10.354c.824-1.19.766-2.082-.365-3.194-1.13-1.112-1.789-2.738-1.789-2.738s-.246-.945-.806-.858-.97 1.499.202 2.362c1.173.864-.233 1.45-.685.64-.45-.812-1.683-2.896-2.322-3.295s-1.089-.175-.938.647 2.822 2.813 2.562 3.244-1.176-.506-1.176-.506-2.866-2.567-3.49-1.898.473 1.23 2.037 2.16c1.564.932 1.686 1.178 1.464 1.53s-3.675-2.511-4-1.297c-.323 1.214 3.524 1.567 3.287 2.405-.238.839-2.71-1.587-3.216-.642-.506.946 3.49 2.056 3.522 2.064 1.29.33 4.568 1.028 5.713-.624m5.349 0c-.824-1.19-.766-2.082.365-3.194 1.13-1.112 1.789-2.738 1.789-2.738s.246-.945.806-.858.97 1.499-.202 2.362c-1.173.864.233 1.45.685.64.451-.812 1.683-2.896 2.322-3.295s1.089-.175.938.647-2.822 2.813-2.562 3.244 1.176-.506 1.176-.506 2.866-2.567 3.49-1.898-.473 1.23-2.037 2.16c-1.564.932-1.686 1.178-1.464 1.53s3.675-2.511 4-1.297c.323 1.214-3.524 1.567-3.287 2.405.238.839 2.71-1.587 3.216-.642.506.946-3.49 2.056-3.522 2.064-1.29.33-4.568 1.028-5.713-.624"
        }
      ],
      source: "https://simpleicons.org/?q=huggingface"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/linear.json
var linear_default = {
  slug: "linear",
  name: "Linear",
  publisher: "Linear",
  category: "productivity",
  tagline: {
    en: "Issues, projects and cycles",
    fr: "Issues, projets et cycles"
  },
  description: {
    en: "Lets your agents find, create and update Linear issues, follow projects and cycles, and comment on behalf of your account.",
    fr: "Vos agents trouvent, créent et mettent à jour les issues Linear, suivent les projets et les cycles, et commentent au nom de votre compte."
  },
  examples: {
    en: [
      "What is left in the current cycle of my team?",
      "Create an issue for this bug and assign it to me",
      "Summarise the progress of the onboarding project"
    ],
    fr: [
      "Que reste-t-il dans le cycle en cours de mon équipe ?",
      "Crée une issue pour ce bug et assigne-la-moi",
      "Résume l’avancement du projet d’onboarding"
    ]
  },
  mcp: {
    url: "https://mcp.linear.app/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://linear.app",
    privacy: "https://linear.app/privacy",
    terms: "https://linear.app/terms"
  },
  registry: {
    name: "app.linear/linear",
    proof: "domain"
  },
  icon: {
    monogram: "Li",
    color: "#5E6AD2",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z"
        }
      ],
      source: "https://simpleicons.org/?q=linear"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/miro.json
var miro_default = {
  slug: "miro",
  name: "Miro",
  publisher: "Miro",
  category: "design",
  tagline: {
    en: "Boards, diagrams and sticky notes",
    fr: "Tableaux, diagrammes et post-it"
  },
  description: {
    en: "Lets your agents read your Miro boards and add to them: sticky notes, diagrams, frames and documents generated from a conversation.",
    fr: "Vos agents lisent vos tableaux Miro et y ajoutent des éléments : post-it, diagrammes, cadres et documents tirés d’une conversation."
  },
  examples: {
    en: [
      "Summarise the sticky notes of the retrospective board",
      "Draw the architecture we just discussed as a diagram",
      "Group the ideas of this board by theme"
    ],
    fr: [
      "Résume les post-it du tableau de la rétrospective",
      "Dessine en diagramme l’architecture dont on vient de parler",
      "Regroupe les idées de ce tableau par thème"
    ]
  },
  mcp: {
    url: "https://mcp.miro.com/",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://miro.com",
    privacy: "https://miro.com/legal/privacy-policy/",
    terms: "https://miro.com/legal/terms-of-service/"
  },
  registry: {
    name: "io.github.miroapp/mcp-server",
    proof: "documented",
    evidence: "https://github.com/miroapp/miro-ai"
  },
  icon: {
    monogram: "Mi",
    color: "#FFD02F",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M17.392 0H13.9L17 4.808 10.444 0H6.949l3.102 6.3L3.494 0H0l3.05 8.131L0 24h3.494L10.05 6.985 6.949 24h3.494L17 5.494 13.899 24h3.493L24 3.672 17.392 0z",
          fill: "#050038"
        }
      ],
      source: "https://simpleicons.org/?q=miro"
    }
  },
  palette: ["#FFD02F", "#FFE57F", "#050038"],
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/monday.json
var monday_default = {
  slug: "monday",
  name: "monday.com",
  publisher: "monday.com",
  category: "productivity",
  tagline: {
    en: "Boards, items and updates",
    fr: "Tableaux, éléments et mises à jour"
  },
  description: {
    en: "Lets your agents read your monday.com boards, create and update items, and post updates for your team.",
    fr: "Vos agents lisent vos tableaux monday.com, créent et mettent à jour des éléments, et publient des mises à jour pour votre équipe."
  },
  examples: {
    en: [
      "What items of the launch board are late?",
      "Create an item for each task of this list",
      "Post an update on the status of this item"
    ],
    fr: [
      "Quels éléments du tableau de lancement sont en retard ?",
      "Crée un élément pour chaque tâche de cette liste",
      "Publie une mise à jour sur l’état de cet élément"
    ]
  },
  mcp: {
    url: "https://mcp.monday.com/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://monday.com",
    privacy: "https://monday.com/l/privacy/privacy-policy/",
    terms: "https://monday.com/l/legal/tos/"
  },
  registry: {
    name: "com.monday/monday.com",
    proof: "domain"
  },
  icon: {
    monogram: "Mo",
    color: "#FFFFFF",
    logo: {
      viewBox: "14 15 94 94",
      paths: [
        {
          d: "M26.1249 89.4621C21.8937 89.4583 17.9979 87.255 15.9501 83.7076C13.9023 80.1603 14.0251 75.8276 16.2707 72.3919L37.2233 40.3436C39.3754 36.854 43.3343 34.7579 47.5633 34.869C51.7924 34.9801 55.6255 37.2808 57.5748 40.8782C59.5241 44.4755 59.2826 48.803 56.9441 52.1807L36.0039 84.229C33.8741 87.4897 30.1398 89.4678 26.1249 89.4621Z",
          fill: "#FB275D"
        },
        {
          d: "M61.8246 89.462C57.6004 89.4582 53.711 87.2602 51.6665 83.7213C49.6221 80.1823 49.7446 75.86 51.9865 72.4324L72.8986 40.4602C75.017 36.9197 78.9898 34.7734 83.2506 34.8677C87.5114 34.962 91.3764 37.2816 93.3217 40.912C95.2669 44.5424 94.9803 48.901 92.5748 52.2692L71.6627 84.2414C69.541 87.4872 65.8241 89.4596 61.8246 89.462V89.462Z",
          fill: "#FFCC00"
        },
        {
          d: "M96.6298 89.5272C103.029 89.5272 108.217 84.3486 108.217 77.9605C108.217 71.5723 103.029 66.3937 96.6298 66.3937C90.2306 66.3937 85.043 71.5723 85.043 77.9605C85.043 84.3486 90.2306 89.5272 96.6298 89.5272Z",
          fill: "#00CA72"
        }
      ],
      source: "https://monday.com"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/neon.json
var neon_default = {
  slug: "neon",
  name: "Neon",
  publisher: "Neon",
  category: "data",
  tagline: {
    en: "Serverless Postgres and branches",
    fr: "Postgres serverless et branches"
  },
  description: {
    en: "Lets your agents manage your Neon projects: create database branches, run SQL, compare schemas and prepare migrations on a branch before they reach production.",
    fr: "Vos agents gèrent vos projets Neon : créer des branches de base, lancer du SQL, comparer des schémas et préparer des migrations sur une branche avant la production."
  },
  examples: {
    en: [
      "Create a branch of the main database to test a migration",
      "Describe the schema of the orders table",
      "Which queries are the slowest on this branch?"
    ],
    fr: [
      "Crée une branche de la base principale pour tester une migration",
      "Décris le schéma de la table orders",
      "Quelles requêtes sont les plus lentes sur cette branche ?"
    ]
  },
  mcp: {
    url: "https://mcp.neon.tech/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://neon.com",
    privacy: "https://neon.com/privacy-policy",
    terms: "https://neon.com/terms-of-service"
  },
  registry: {
    name: "com.neon/mcp",
    proof: "documented",
    evidence: "https://neon.com/docs/ai/neon-mcp-server"
  },
  icon: {
    monogram: "Ne",
    color: "#0C0D0D",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M24 0V24l-9.365-8.045V24H0V0ZM2.942 21.087h8.751V9.563l9.365 8.204V2.919L2.942 2.914Z",
          fill: "#34D59A"
        }
      ],
      source: "https://simpleicons.org/?q=neon"
    }
  },
  palette: ["#0C0D0D", "#34D59A", "#00E599"],
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/notion.json
var notion_default = {
  slug: "notion",
  name: "Notion",
  publisher: "Notion",
  category: "productivity",
  tagline: {
    en: "Pages, databases and notes",
    fr: "Pages, bases de données et notes"
  },
  description: {
    en: "Lets your agents search your Notion workspace, read and write pages, and add or update entries of your databases.",
    fr: "Vos agents cherchent dans votre espace Notion, lisent et écrivent des pages, et ajoutent ou modifient des entrées de vos bases de données."
  },
  examples: {
    en: [
      "Find our notes about the pricing decision",
      "Add this meeting summary to the team wiki",
      "List the tasks of the roadmap database due this month"
    ],
    fr: [
      "Retrouve nos notes sur la décision de prix",
      "Ajoute ce compte rendu de réunion au wiki de l’équipe",
      "Liste les tâches de la base roadmap prévues ce mois-ci"
    ]
  },
  mcp: {
    url: "https://mcp.notion.com/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://www.notion.com",
    privacy: "https://www.notion.com/trust/privacy-policy",
    terms: "https://www.notion.so/notion/Terms-and-Privacy-28ffdd083dc3473e9c2da6ec011b58ac"
  },
  registry: {
    name: "com.notion/mcp",
    proof: "domain"
  },
  icon: {
    monogram: "N",
    color: "#FFFFFF",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z",
          fill: "#000000"
        }
      ],
      source: "https://simpleicons.org/?q=notion"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/paypal.json
var paypal_default = {
  slug: "paypal",
  name: "PayPal",
  publisher: "PayPal",
  category: "business",
  tagline: {
    en: "Orders, invoices and transactions",
    fr: "Commandes, factures et transactions"
  },
  description: {
    en: "Lets your agents create and send PayPal invoices, look up orders and transactions, and follow disputes of your business account.",
    fr: "Vos agents créent et envoient des factures PayPal, consultent commandes et transactions, et suivent les litiges de votre compte professionnel."
  },
  examples: {
    en: [
      "Send an invoice of 450 € to this client",
      "List the transactions of yesterday",
      "Which disputes are still open?"
    ],
    fr: [
      "Envoie une facture de 450 € à ce client",
      "Liste les transactions d’hier",
      "Quels litiges sont toujours ouverts ?"
    ]
  },
  mcp: {
    url: "https://mcp.paypal.com/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://www.paypal.com",
    privacy: "https://www.paypal.com/myaccount/privacy/privacyhub",
    terms: "https://www.paypal.com/us/legalhub/paypal/useragreement-full"
  },
  registry: {
    name: "com.paypal.mcp/mcp",
    proof: "domain"
  },
  icon: {
    monogram: "PP",
    color: "#FFFFFF",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M15.607 4.653H8.941L6.645 19.251H1.82L4.862 0h7.995c3.754 0 6.375 2.294 6.473 5.513-.648-.478-2.105-.86-3.722-.86m6.57 5.546c0 3.41-3.01 6.853-6.958 6.853h-2.493L11.595 24H6.74l1.845-11.538h3.592c4.208 0 7.346-3.634 7.153-6.949a5.24 5.24 0 0 1 2.848 4.686M9.653 5.546h6.408c.907 0 1.942.222 2.363.541-.195 2.741-2.655 5.483-6.441 5.483H8.714Z",
          fill: "#003087"
        }
      ],
      source: "https://simpleicons.org/?q=paypal"
    }
  },
  palette: ["#003087", "#009CDE"],
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/posthog.json
var posthog_default = {
  slug: "posthog",
  name: "PostHog",
  publisher: "PostHog",
  category: "data",
  tagline: {
    en: "Product analytics, flags and experiments",
    fr: "Analytique produit, flags et expériences"
  },
  description: {
    en: "Lets your agents query your PostHog product analytics, read insights and dashboards, and manage feature flags and experiments.",
    fr: "Vos agents interrogent l’analytique produit de PostHog, lisent les insights et tableaux de bord, et gèrent les feature flags et les expériences."
  },
  examples: {
    en: [
      "How many users signed up last week?",
      "Roll the new-onboarding flag out to 20 % of users",
      "Which events changed the most since the last release?"
    ],
    fr: [
      "Combien d’utilisateurs se sont inscrits la semaine dernière ?",
      "Active le flag new-onboarding pour 20 % des utilisateurs",
      "Quels événements ont le plus changé depuis la dernière version ?"
    ]
  },
  mcp: {
    url: "https://mcp.posthog.com/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://posthog.com",
    privacy: "https://posthog.com/privacy",
    terms: "https://posthog.com/terms"
  },
  registry: {
    name: "io.github.PostHog/mcp",
    proof: "documented",
    evidence: "https://posthog.com/docs/model-context-protocol"
  },
  icon: {
    monogram: "PH",
    color: "#F54E00",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M9.854 14.5 5 9.647.854 5.5A.5.5 0 0 0 0 5.854V8.44a.5.5 0 0 0 .146.353L5 13.647l.147.146L9.854 18.5l.146.147v-.049c.065.03.134.049.207.049h2.586a.5.5 0 0 0 .353-.854L9.854 14.5zm0-5-4-4a.487.487 0 0 0-.409-.144.515.515 0 0 0-.356.21.493.493 0 0 0-.089.288V8.44a.5.5 0 0 0 .147.353l9 9a.5.5 0 0 0 .853-.354v-2.585a.5.5 0 0 0-.146-.354l-5-5zm1-4a.5.5 0 0 0-.854.354V8.44a.5.5 0 0 0 .147.353l4 4a.5.5 0 0 0 .853-.354V9.854a.5.5 0 0 0-.146-.354l-4-4zm12.647 11.515a3.863 3.863 0 0 1-2.232-1.1l-4.708-4.707a.5.5 0 0 0-.854.354v6.585a.5.5 0 0 0 .5.5H23.5a.5.5 0 0 0 .5-.5v-.6c0-.276-.225-.497-.499-.532zm-5.394.032a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6zM.854 15.5a.5.5 0 0 0-.854.354v2.293a.5.5 0 0 0 .5.5h2.293c.222 0 .39-.135.462-.309a.493.493 0 0 0-.109-.545L.854 15.501zM5 14.647.854 10.5a.5.5 0 0 0-.854.353v2.586a.5.5 0 0 0 .146.353L4.854 18.5l.146.147h2.793a.5.5 0 0 0 .353-.854L5 14.647z"
        }
      ],
      source: "https://simpleicons.org/?q=posthog"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/sentry.json
var sentry_default = {
  slug: "sentry",
  name: "Sentry",
  publisher: "Sentry",
  category: "code",
  tagline: {
    en: "Errors, issues and releases",
    fr: "Erreurs, issues et versions"
  },
  description: {
    en: "Lets your agents search the errors and performance issues of your Sentry organisations, read stack traces and events, and follow a fix from the issue to the release.",
    fr: "Vos agents cherchent les erreurs et problèmes de performance de vos organisations Sentry, lisent les traces et les événements, et suivent un correctif de l’issue à la version."
  },
  examples: {
    en: [
      "What are the most frequent unresolved errors this week?",
      "Explain the stack trace of the latest crash in production",
      "Which release introduced this issue?"
    ],
    fr: [
      "Quelles sont les erreurs non résolues les plus fréquentes cette semaine ?",
      "Explique la trace du dernier crash en production",
      "Quelle version a introduit cette issue ?"
    ]
  },
  mcp: {
    url: "https://mcp.sentry.dev/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://sentry.io",
    privacy: "https://sentry.io/privacy/",
    terms: "https://sentry.io/terms/"
  },
  registry: {
    name: "io.github.getsentry/sentry-mcp",
    proof: "documented",
    evidence: "https://docs.sentry.io/product/sentry-mcp/"
  },
  icon: {
    monogram: "Se",
    color: "#362D59",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M13.91 2.505c-.873-1.448-2.972-1.448-3.844 0L6.904 7.92a15.478 15.478 0 0 1 8.53 12.811h-2.221A13.301 13.301 0 0 0 5.784 9.814l-2.926 5.06a7.65 7.65 0 0 1 4.435 5.848H2.194a.365.365 0 0 1-.298-.534l1.413-2.402a5.16 5.16 0 0 0-1.614-.913L.296 19.275a2.182 2.182 0 0 0 .812 2.999 2.24 2.24 0 0 0 1.086.288h6.983a9.322 9.322 0 0 0-3.845-8.318l1.11-1.922a11.47 11.47 0 0 1 4.95 10.24h5.915a17.242 17.242 0 0 0-7.885-15.28l2.244-3.845a.37.37 0 0 1 .504-.13c.255.14 9.75 16.708 9.928 16.9a.365.365 0 0 1-.327.543h-2.287c.029.612.029 1.223 0 1.831h2.297a2.206 2.206 0 0 0 1.922-3.31z"
        }
      ],
      source: "https://simpleicons.org/?q=sentry"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/stripe.json
var stripe_default = {
  slug: "stripe",
  name: "Stripe",
  publisher: "Stripe",
  category: "business",
  tagline: {
    en: "Payments, customers and subscriptions",
    fr: "Paiements, clients et abonnements"
  },
  description: {
    en: "Lets your agents look up customers, payments, invoices and subscriptions in your Stripe account, create payment links and search the Stripe documentation.",
    fr: "Vos agents consultent clients, paiements, factures et abonnements de votre compte Stripe, créent des liens de paiement et cherchent dans la documentation Stripe."
  },
  examples: {
    en: [
      "How much did we bill last month?",
      "Create a payment link for the yearly plan",
      "Which subscriptions failed to renew this week?"
    ],
    fr: [
      "Combien avons-nous facturé le mois dernier ?",
      "Crée un lien de paiement pour l’offre annuelle",
      "Quels abonnements n’ont pas pu être renouvelés cette semaine ?"
    ]
  },
  mcp: {
    url: "https://mcp.stripe.com",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://stripe.com",
    privacy: "https://stripe.com/privacy",
    terms: "https://stripe.com/legal/ssa"
  },
  registry: {
    name: "com.stripe/mcp",
    proof: "domain"
  },
  icon: {
    monogram: "S",
    color: "#635BFF",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
        }
      ],
      source: "https://simpleicons.org/?q=stripe"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/supabase.json
var supabase_default = {
  slug: "supabase",
  name: "Supabase",
  publisher: "Supabase",
  category: "data",
  tagline: {
    en: "Postgres projects, tables and functions",
    fr: "Projets Postgres, tables et fonctions"
  },
  description: {
    en: "Lets your agents work on your Supabase projects: browse tables, run SQL, apply migrations, read logs and manage edge functions.",
    fr: "Vos agents travaillent sur vos projets Supabase : parcourir les tables, lancer du SQL, appliquer des migrations, lire les logs et gérer les edge functions."
  },
  examples: {
    en: [
      "Which tables of my project have no row-level security?",
      "Write and apply a migration that adds a created_at column",
      "Show the errors of the API logs in the last hour"
    ],
    fr: [
      "Quelles tables de mon projet n’ont pas de row-level security ?",
      "Écris et applique une migration qui ajoute une colonne created_at",
      "Montre les erreurs des logs de l’API de la dernière heure"
    ]
  },
  mcp: {
    url: "https://mcp.supabase.com/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://supabase.com",
    privacy: "https://supabase.com/privacy",
    terms: "https://supabase.com/terms"
  },
  registry: {
    name: "com.supabase/mcp",
    proof: "domain"
  },
  icon: {
    monogram: "Sb",
    color: "#1C1C1C",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "M11.9 1.036c-.015-.986-1.26-1.41-1.874-.637L.764 12.05C-.33 13.427.65 15.455 2.409 15.455h9.579l.113 7.51c.014.985 1.259 1.408 1.873.636l9.262-11.653c1.093-1.375.113-3.403-1.645-3.403h-9.642z",
          fill: "#3ECF8E"
        }
      ],
      source: "https://simpleicons.org/?q=supabase"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/vercel.json
var vercel_default = {
  slug: "vercel",
  name: "Vercel",
  publisher: "Vercel",
  category: "code",
  tagline: {
    en: "Projects, deployments and logs",
    fr: "Projets, déploiements et logs"
  },
  description: {
    en: "Lets your agents look at your Vercel teams and projects, follow deployments, read build logs and search the Vercel documentation.",
    fr: "Vos agents consultent vos équipes et projets Vercel, suivent les déploiements, lisent les logs de build et cherchent dans la documentation Vercel."
  },
  examples: {
    en: [
      "Why did the last deployment of this project fail?",
      "List my projects and their production domains",
      "Show the build logs of the latest preview"
    ],
    fr: [
      "Pourquoi le dernier déploiement de ce projet a-t-il échoué ?",
      "Liste mes projets et leurs domaines de production",
      "Montre les logs de build de la dernière preview"
    ]
  },
  mcp: {
    url: "https://mcp.vercel.com",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://vercel.com",
    privacy: "https://vercel.com/legal/privacy-policy",
    terms: "https://vercel.com/legal/terms"
  },
  registry: {
    name: "com.vercel/vercel-mcp",
    proof: "domain"
  },
  icon: {
    monogram: "V",
    color: "#000000",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "m12 1.608 12 20.784H0Z"
        }
      ],
      source: "https://simpleicons.org/?q=vercel"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/catalog/webflow.json
var webflow_default = {
  slug: "webflow",
  name: "Webflow",
  publisher: "Webflow",
  category: "design",
  tagline: {
    en: "Sites, pages and CMS collections",
    fr: "Sites, pages et collections CMS"
  },
  description: {
    en: "Lets your agents work on your Webflow sites: read and update pages and their SEO fields, manage CMS collections and items, and publish.",
    fr: "Vos agents travaillent sur vos sites Webflow : lire et modifier les pages et leurs champs SEO, gérer les collections et éléments du CMS, et publier."
  },
  examples: {
    en: [
      "List the pages of my site that have no meta description",
      "Add three draft posts to the blog collection",
      "Publish the site once the changes are done"
    ],
    fr: [
      "Liste les pages de mon site sans meta description",
      "Ajoute trois articles en brouillon à la collection du blog",
      "Publie le site une fois les changements faits"
    ]
  },
  mcp: {
    url: "https://mcp.webflow.com/mcp",
    transport: "streamable-http"
  },
  auth: {
    type: "oauth"
  },
  links: {
    website: "https://webflow.com",
    privacy: "https://webflow.com/legal/eu-privacy-policy",
    terms: "https://webflow.com/legal/terms"
  },
  registry: {
    name: "com.webflow/mcp",
    proof: "domain"
  },
  icon: {
    monogram: "Wf",
    color: "#146EF5",
    logo: {
      viewBox: "0 0 24 24",
      paths: [
        {
          d: "m24 4.515-7.658 14.97H9.149l3.205-6.204h-.144C9.566 16.713 5.621 18.973 0 19.485v-6.118s3.596-.213 5.71-2.435H0V4.515h6.417v5.278l.144-.001 2.622-5.277h4.854v5.244h.144l2.72-5.244H24Z"
        }
      ],
      source: "https://simpleicons.org/?q=webflow"
    }
  },
  reviewed: {
    on: "2026-11-04",
    probe: "oauth: 401 then metadata and dynamic client registration accepted"
  }
};

// src/timon.ts
var timon;
function useTimon(api) {
  timon = api;
}

// src/schema.ts
var APP_CATEGORIES = ["code", "data", "design", "productivity", "business"];
function build() {
  const { z } = timon.kit;
  const https = z.string().max(2048).refine((value) => {
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  }, "must be an https URL");
  const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
  const text = (max) => z.string().trim().min(1).max(max);
  const localized = (max) => z.object({ en: text(max), fr: text(max) }).strict();
  const examples = z.array(text(160)).min(2).max(3);
  const auth = z.discriminatedUnion("type", [
    z.object({ type: z.literal("oauth") }).strict(),
    z.object({
      type: z.literal("key"),
      header: z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,63}$/),
      prefix: z.string().max(16).regex(/^[A-Za-z0-9 _-]*$/).optional(),
      /** Where the publisher lets a user create the key. */
      help_url: https,
      label: localized(60)
    }).strict(),
    z.object({ type: z.literal("none") }).strict()
  ]);
  const registry = z.discriminatedUnion("proof", [
    z.object({ name: z.string().regex(/^[A-Za-z0-9.-]+\/[A-Za-z0-9._-]+$/), proof: z.literal("domain") }).strict(),
    z.object({ name: z.string().regex(/^[A-Za-z0-9.-]+\/[A-Za-z0-9._-]+$/), proof: z.literal("documented"), evidence: https }).strict()
  ]);
  return z.object({
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/),
    name: text(40),
    publisher: text(60),
    category: z.enum(APP_CATEGORIES),
    tagline: localized(90),
    description: localized(420),
    examples: z.object({ en: examples, fr: examples }).strict(),
    mcp: z.object({
      url: https,
      // `type: "http"` of the agents' MCP configurations is streamable HTTP:
      // an SSE-only endpoint would be written in a shape no CLI reads.
      transport: z.literal("streamable-http")
    }).strict(),
    auth,
    links: z.object({ website: https, privacy: https, terms: https }).strict(),
    registry,
    /**
     * The brand tile: `color` is its background, `monogram` what a card paints
     * when there is no `logo`. `logo` is the publisher's mark as SVG path data,
     * painted with `fill` or, without it, in the ink that reads on `color`.
     * Path data rather than SVG markup: a card draws `<path d>` itself, so a
     * reviewed file can never carry a script or an external reference.
     */
    icon: z.object({
      monogram: z.string().regex(/^[A-Za-z0-9]{1,2}$/),
      color: hexColor,
      logo: z.object({
        viewBox: z.string().regex(/^-?\d+(\.\d+)? -?\d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)?$/),
        paths: z.array(z.object({
          d: z.string().min(1).max(12e3).regex(/^[MmZzLlHhVvCcSsQqTtAa0-9eE.,\s+-]+$/),
          fill: hexColor.optional()
        }).strict()).min(1).max(8),
        /** Where the mark was taken from: Simple Icons (CC0 drawings) or the publisher's own site. */
        source: https
      }).strict().optional()
    }).strict(),
    /**
     * Colours of the banner at the head of the connector's page, when the logo's
     * own do not say the brand (a white tile, a second brand colour). The first
     * one is the ground.
     */
    palette: z.array(hexColor).min(2).max(4).optional(),
    reviewed: z.object({
      on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      /** What the live probe answered on that day (`node scripts/mcp-apps-catalog.mjs probe`). */
      probe: text(200)
    }).strict()
  }).strict();
}
var schema = null;
function appEntrySchema() {
  return schema ??= build();
}

// src/catalog.ts
var RAW = [airtable_default, atlassian_default, canva_default, cloudflare_default, context7_default, github_default, gitlab_default, huggingface_default, linear_default, miro_default, monday_default, neon_default, notion_default, paypal_default, posthog_default, sentry_default, stripe_default, supabase_default, vercel_default, webflow_default];
function load(raw) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of raw) {
    const entry = appEntrySchema().parse(item);
    if (seen.has(entry.slug)) throw new Error(`mcp-apps: duplicate slug ${entry.slug}`);
    seen.add(entry.slug);
    out.push(Object.freeze(entry));
  }
  return Object.freeze(out.sort((a, b) => a.name.localeCompare(b.name)));
}
var catalog = null;
function appCatalog() {
  return catalog ??= load(RAW);
}
function appEntry(slug) {
  return appCatalog().find((entry) => entry.slug === slug);
}
function appServerId(slug) {
  return `app-${slug}`;
}

// src/routes.ts
function viewOf(entry, servers) {
  const id = appServerId(entry.slug);
  const server = servers.get(id);
  const ours = !!server && server.app_slug === entry.slug;
  return {
    ...entry,
    state: {
      connected: ours,
      blocked: !!server && !ours,
      mcp_id: id,
      oauth_status: ours ? server.oauth_status : null,
      last_status: ours ? server.last_status ?? null : null
    }
  };
}
function listAppViews() {
  const servers = new Map(timon.mcp.listMcp().map((s) => [s.id, s]));
  return appCatalog().map((entry) => viewOf(entry, servers));
}
var connectBody = () => timon.kit.z.object({
  key: timon.kit.z.string().trim().min(8).max(4096).regex(/^[\x21-\x7E]+$/, "printable characters without spaces").optional()
}).strict();
function appSecretName(slug) {
  return `MCP_APP_${slug.toUpperCase().replace(/-/g, "_")}_KEY`;
}
function rejectAppWrite(req, res) {
  const { apiError } = timon.kit;
  const { isMissionToken, rejectIfDenied, requireAuth } = timon.identity;
  if (!requireAuth(req, res)) return true;
  if (isMissionToken(req)) {
    const reason = "Connecting an app is a gesture of the user, not of an agent.";
    res.status(403).json({ ...apiError("mission_refused", reason), reason });
    return true;
  }
  return rejectIfDenied(req, res, "mcp:manage");
}
function registerMcpAppsRoutes(router) {
  const { apiError } = timon.kit;
  const { auditRequest, rejectOverride, requireAuth } = timon.identity;
  const { deleteMcp, getMcp, globalRefusal, upsertMcp } = timon.mcp;
  const { createSecret, deleteSecret, vaultEnabled } = timon.secrets;
  const connect = connectBody();
  appCatalog();
  router.get("/api/mcp-apps", (req, res) => {
    if (!requireAuth(req, res)) return;
    res.json({ apps: listAppViews(), vault: vaultEnabled() });
  });
  router.post("/api/mcp-apps/:slug/connect", (req, res) => {
    if (rejectAppWrite(req, res)) return;
    const entry = appEntry(req.params.slug ?? "");
    if (!entry) {
      res.status(404).json(apiError("mcp_app_unknown", "unknown app"));
      return;
    }
    const parsed = connect.safeParse(req.body ?? {});
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => i.message);
      res.status(400).json({ ...apiError("invalid_detail", "invalid body", { detail: issues.join("; ") }), issues });
      return;
    }
    const id = appServerId(entry.slug);
    const existing = getMcp(id);
    if (existing && existing.app_slug !== entry.slug) {
      const reason = `An MCP server named ${id} already exists and was not added from Apps.`;
      res.status(409).json({ ...apiError("mcp_app_id_taken", reason, { id }), reason });
      return;
    }
    if (existing?.scope === "all") {
      const refused = globalRefusal(req, id);
      if (refused) {
        rejectOverride(req, res, "mcp.write_denied", `mcp:${id}`, refused);
        return;
      }
    }
    const auth = entry.auth;
    const key = parsed.data.key;
    if (auth.type === "key" && !key) {
      res.status(400).json(apiError("mcp_app_key_required", "this app needs a key"));
      return;
    }
    if (auth.type !== "key" && key) {
      res.status(400).json(apiError("mcp_app_takes_no_key", "no key for this app"));
      return;
    }
    if (auth.type === "key" && !vaultEnabled()) {
      const reason = "The key is kept in the secrets vault, which is switched off.";
      res.status(409).json({ ...apiError("mcp_app_vault_off", reason), reason });
      return;
    }
    let secretId = null;
    try {
      if (auth.type === "key" && key) {
        secretId = createSecret({ name: appSecretName(entry.slug), value: key, note: `Apps: ${entry.name} key (server ${id})` }).id;
      }
      upsertMcp({
        id,
        name: id,
        description: entry.tagline.en,
        transport: { type: "http", url: entry.mcp.url },
        appSlug: entry.slug,
        ...auth.type === "key" && secretId ? { headerSecrets: { [auth.header]: { secret_id: secretId, ...auth.prefix ? { prefix: auth.prefix } : {} } } } : {}
      });
    } catch (err) {
      if (secretId) {
        try {
          deleteSecret(secretId);
        } catch {
        }
      }
      res.status(500).json(apiError("mcp_app_connect_failed", err.message, { detail: err.message }));
      return;
    }
    auditRequest(req, "mcp-apps.connect", `mcp:${id} — ${entry.name} (${auth.type})`);
    const view = listAppViews().find((app) => app.slug === entry.slug);
    res.json({ app: view, next: auth.type === "oauth" ? "oauth" : null });
  });
  router.delete("/api/mcp-apps/:slug", (req, res) => {
    if (rejectAppWrite(req, res)) return;
    const entry = appEntry(req.params.slug ?? "");
    if (!entry) {
      res.status(404).json(apiError("mcp_app_unknown", "unknown app"));
      return;
    }
    const id = appServerId(entry.slug);
    const existing = getMcp(id);
    if (!existing || existing.app_slug !== entry.slug) {
      res.status(404).json(apiError("mcp_app_not_connected", "not connected"));
      return;
    }
    deleteMcp(id);
    auditRequest(req, "mcp-apps.disconnect", `mcp:${id} — ${entry.name}`);
    res.json({ ok: true });
  });
}

// src/index.ts
function apply(ctx) {
  useTimon(ctx.timon);
  registerMcpAppsRoutes(ctx.timon.http.router());
}
export {
  apply
};
