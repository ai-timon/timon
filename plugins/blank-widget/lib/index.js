// src/store.ts
import { randomUUID } from "node:crypto";
var MAX_WIDGETS_PER_ACCOUNT = 50;
var SUMMARY = "id, owner_user_id, title, author, mission_id, revision, created_at, filled_at";
function createStore(sql) {
  const get = (owner, id) => sql.prepare("SELECT * FROM widget WHERE id = ? AND owner_user_id = ?").get(id, owner);
  return {
    get,
    list: (owner) => sql.prepare(`SELECT ${SUMMARY} FROM widget WHERE owner_user_id = ? ORDER BY created_at, rowid`).all(owner),
    /** `null` when the account already has as many as it may. */
    create(owner, title) {
      return sql.transaction(() => {
        const count = Number(sql.prepare("SELECT COUNT(*) AS n FROM widget WHERE owner_user_id = ?").get(owner)?.n);
        if (count >= MAX_WIDGETS_PER_ACCOUNT) return null;
        const id = randomUUID();
        sql.prepare("INSERT INTO widget (id, owner_user_id, title, created_at) VALUES (?, ?, ?, ?)").run(id, owner, title, Date.now());
        return get(owner, id) ?? null;
      });
    },
    rename: (owner, id, title) => sql.prepare("UPDATE widget SET title = ? WHERE id = ? AND owner_user_id = ?").run(title, id, owner).changes > 0,
    fill(owner, id, { html, author, missionId }) {
      sql.prepare(
        `UPDATE widget SET html = ?, author = ?, mission_id = ?, filled_at = ?, revision = revision + 1
         WHERE id = ? AND owner_user_id = ?`
      ).run(html, author, missionId, Date.now(), id, owner);
    },
    /** Back to blank: any agent of the account may fill it again. */
    empty: (owner, id) => sql.prepare(
      `UPDATE widget SET html = NULL, author = NULL, mission_id = NULL, filled_at = NULL, revision = revision + 1
         WHERE id = ? AND owner_user_id = ?`
    ).run(id, owner).changes > 0,
    remove: (owner, id) => sql.prepare("DELETE FROM widget WHERE id = ? AND owner_user_id = ?").run(id, owner).changes > 0,
    /** An agent renamed keeps its widgets. Returns the accounts whose screen shows one. */
    renameAuthor(before, after) {
      const owners = sql.prepare("SELECT DISTINCT owner_user_id FROM widget WHERE author = ?").all(before);
      sql.prepare("UPDATE widget SET author = ? WHERE author = ?").run(after, before);
      return owners.map((row) => String(row.owner_user_id));
    }
  };
}

// src/routes.ts
function registerRoutes(ctx, store, changed) {
  const { agents, documents, identity, kit, secrets } = ctx.timon;
  const { z } = kit;
  const router = ctx.router();
  const title = z.string().trim().min(1).max(120).refine((text) => !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(text), "one line of text");
  const TitleBody = z.object({ title }).strict();
  const EmptyBody = z.object({}).strict();
  const ContentBody = z.object({
    html: z.string().min(1).optional(),
    path: z.string().min(1).max(4096).optional()
  }).strict().refine((body) => body.html === void 0 !== (body.path === void 0), "exactly one of html and path");
  const invalid = (res, message) => {
    res.status(400).json({ error: "invalid_request", message });
  };
  const missing = (res) => {
    res.status(404).json(kit.apiError("not_found", "not_found"));
  };
  function callerOf(req, res) {
    const auth = req.auth;
    const user = ctx.user();
    if (!auth) {
      res.status(401).json({ error: "unauthorized" });
      return null;
    }
    if (user && identity.isPersonAuth(auth)) return { owner: user.id, kind: "person" };
    if (user && auth.kind === "api-token" && auth.missionId) {
      const mission = documents.mission(identity.viewerFromRequest(req), auth.missionId);
      if (mission) return { owner: user.id, kind: "agent", agent: mission.agent_name, missionId: mission.id };
    }
    identity.forbidden(req, res, { kind: "scope", reason: "a blank widget is reached from its owner's session or by a mission that works for them" });
    return null;
  }
  function personOf(req, res) {
    const caller = callerOf(req, res);
    if (!caller) return null;
    if (caller.kind === "person") return caller.owner;
    identity.forbidden(req, res, { kind: "scope", reason: "only the owner's session adds, names, empties, deletes or displays a blank widget" });
    return null;
  }
  function widgetOf(req, res, owner) {
    const id = documents.DocumentId.safeParse(req.params.id);
    const row = id.success ? store.get(owner, id.data.toLowerCase()) : void 0;
    if (!row) {
      missing(res);
      return null;
    }
    return row;
  }
  const mayWrite = (row, agent) => row.author === null || row.author === agent || !agents.exists(row.author);
  function view(row, caller) {
    return {
      id: row.id,
      title: row.title,
      status: row.author === null ? "blank" : "filled",
      author: row.author,
      revision: row.revision,
      createdAt: row.created_at,
      updatedAt: row.filled_at,
      ...caller.kind === "agent" ? { writable: mayWrite(row, caller.agent) } : {}
    };
  }
  router.use((_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  router.get("/widgets", (req, res) => {
    const caller = callerOf(req, res);
    if (caller) res.json({ widgets: store.list(caller.owner).map((row) => view(row, caller)) });
  });
  router.get("/widgets/:id", (req, res) => {
    const caller = callerOf(req, res);
    const row = caller && widgetOf(req, res, caller.owner);
    if (!row) return;
    const own = caller.kind === "agent" && row.author === caller.agent;
    res.json({ widget: { ...view(row, caller), ...own ? { html: row.html } : {} } });
  });
  router.post("/widgets", (req, res) => {
    const owner = personOf(req, res);
    if (!owner) return;
    const body = TitleBody.safeParse(req.body);
    if (!body.success) return invalid(res, "expected { title }");
    const row = store.create(owner, body.data.title);
    if (!row) {
      res.status(409).json({ error: "too_many_widgets", message: `at most ${MAX_WIDGETS_PER_ACCOUNT} blank widgets per account` });
      return;
    }
    identity.auditRequest(req, "blank_widget.create", row.id);
    changed(owner);
    res.status(201).json({ widget: view(row, { owner, kind: "person" }) });
  });
  function change(action, run) {
    return (req, res) => {
      const owner = personOf(req, res);
      const row = owner && widgetOf(req, res, owner);
      if (!row || !run(req, res, owner, row.id)) return;
      identity.auditRequest(req, `blank_widget.${action}`, row.id);
      changed(owner);
      const now = store.get(owner, row.id);
      res.json(now ? { widget: view(now, { owner, kind: "person" }) } : { ok: true });
    };
  }
  router.patch("/widgets/:id", change("rename", (req, res, owner, id) => {
    const body = TitleBody.safeParse(req.body);
    if (!body.success) {
      invalid(res, "expected { title }");
      return false;
    }
    return store.rename(owner, id, body.data.title);
  }));
  router.post("/widgets/:id/empty", change("empty", (req, res, owner, id) => {
    if (!EmptyBody.safeParse(req.body ?? {}).success) {
      invalid(res, "expected an empty body");
      return false;
    }
    return store.empty(owner, id);
  }));
  router.delete("/widgets/:id", change("delete", (_req, _res, owner, id) => store.remove(owner, id)));
  router.put("/widgets/:id/content", (req, res) => {
    const caller = callerOf(req, res);
    if (!caller) return;
    if (caller.kind !== "agent") {
      identity.forbidden(req, res, { kind: "scope", reason: "a blank widget is filled by an agent, from its own mission" });
      return;
    }
    const row = widgetOf(req, res, caller.owner);
    if (!row) return;
    const body = ContentBody.safeParse(req.body);
    if (!body.success) return invalid(res, "expected { html | path }");
    if (!mayWrite(row, caller.agent)) {
      res.status(409).json({
        error: "held_by_another_agent",
        message: `${row.author} filled this widget: the user empties it from the card before another agent can fill it`
      });
      return;
    }
    let html = body.data.html;
    if (html === void 0) {
      const mission = documents.mission(identity.viewerFromRequest(req), caller.missionId);
      if (!mission) return missing(res);
      try {
        html = documents.readHtml(mission, body.data.path, true);
      } catch (err) {
        if (!(err instanceof documents.HtmlFileError)) throw err;
        res.status(err.status).json({ error: err.code, ...err.detail ? { message: err.detail } : {} });
        return;
      }
    }
    if (Buffer.byteLength(html, "utf8") > documents.MAX_HTML_BYTES) {
      res.status(413).json({ error: "document_too_large", message: `at most ${documents.MAX_HTML_BYTES} bytes of HTML` });
      return;
    }
    store.fill(caller.owner, row.id, {
      html: secrets.redactText(html),
      author: caller.agent,
      missionId: caller.missionId
    });
    identity.auditRequest(req, "blank_widget.fill", row.id);
    changed(caller.owner);
    res.json({ widget: view(store.get(caller.owner, row.id), caller) });
  });
  router.get("/widgets/:id/document", (req, res) => {
    const owner = personOf(req, res);
    const row = owner && widgetOf(req, res, owner);
    if (!row) return;
    if (row.html === null) return missing(res);
    res.status(200).set(documents.documentHeaders()).send(documents.injectBootstrap(row.html));
  });
}

// src/index.ts
function apply(ctx) {
  const store = createStore(ctx.sql);
  const changed = (ownerUserId) => {
    try {
      ctx.realtime.publish("changed", {}, { ownerUserId });
    } catch {
      console.warn("[blank-widget] the page could not be told");
    }
  };
  registerRoutes(ctx, store, changed);
  ctx.timon.events.on((event) => {
    if (event.kind !== "agent_updated" || !event.previousName) return;
    for (const owner of store.renameAuthor(event.previousName, event.agent.name)) changed(owner);
  });
}
export {
  apply
};
