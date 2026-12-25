import {
  ProjectTodoTile
} from "/api/ui/plugin-bundles/kanban/client-chunk-YW7AUFMH.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-YR7OHWHJ.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-MVAVZQBN.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-XSAZZMXI.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-RAJ4BN5L.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-BZG3QSA2.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-7ND6UXJG.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-YJNI4BIH.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-FPVXZCKS.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-FGKCCQR5.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-AJ6I3JEB.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-TN5ISWK5.js";
import "/api/ui/plugin-bundles/kanban/client-chunk-D7X7F4J5.js";

// src/project-todo-project-widget.tsx
import { createElement, useEffect, useMemo, useState } from "react";
import { machineScopedStorage, sharedGet, useChatRail } from "@timon/system";
import { t } from "@timon/ui";
var CLE_CHOIX = "timon.project-todo.project";
function lireChoix() {
  if (typeof window === "undefined") return null;
  return machineScopedStorage(window.localStorage).getItem(CLE_CHOIX) || null;
}
function ProjectTodoWidget(props) {
  const chat = useChatRail();
  const [choix, setChoix] = useState(null);
  const [projets, setProjets] = useState([]);
  useEffect(() => {
    setChoix(lireChoix());
  }, []);
  const contexte = chat?.slug ?? null;
  const slug = contexte ?? choix;
  useEffect(() => {
    if (contexte) return;
    let vivant = true;
    void (async () => {
      try {
        const r = await sharedGet("/api/ui/projects");
        const j = await r.json();
        if (vivant) setProjets(j.projects ?? []);
      } catch {
      }
    })();
    return () => {
      vivant = false;
    };
  }, [contexte]);
  const selecteur = useMemo(() => {
    if (contexte) return null;
    return /* @__PURE__ */ createElement(
      "select",
      {
        value: choix ?? "",
        "aria-label": t("projectTodo.selectProject"),
        onChange: (e) => {
          const v = e.target.value || null;
          setChoix(v);
          if (v) machineScopedStorage(window.localStorage).setItem(CLE_CHOIX, v);
          else machineScopedStorage(window.localStorage).removeItem(CLE_CHOIX);
        },
        className: "max-w-[10rem] rounded border border-border bg-background/40 px-1 py-0.5 text-[10px] uppercase tracking-[0.1em] text-muted-foreground/80 outline-none transition-colors focus:border-primary/60 [@media_(pointer:coarse)]:text-[16px]"
      },
      /* @__PURE__ */ createElement("option", { value: "" }, t("projectTodo.noProjectOption")),
      projets.map((p) => /* @__PURE__ */ createElement("option", { key: p.slug, value: p.slug }, p.name || p.slug))
    );
  }, [contexte, choix, projets]);
  return /* @__PURE__ */ createElement(
    ProjectTodoTile,
    {
      ...props,
      scope: { kind: "project", slug },
      titre: t("projectTodo.titleProject"),
      entete: selecteur
    }
  );
}
export {
  ProjectTodoWidget
};
