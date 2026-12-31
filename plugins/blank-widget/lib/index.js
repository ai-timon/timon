// src/live.ts
var PATIENCE_MS = 2500;
var ASK_AGAIN_SECONDS = 3;
var IDLE_SECONDS = 60;
var KEEP_EVERY_MS = 6e4;
var late = (ms) => new Promise((resolve) => {
  setTimeout(() => resolve(null), ms).unref();
});
var fromPlugin = (id) => id.includes("/");
function createLive(ctx, store) {
  const catalogue = ctx.timon["data-sources"];
  async function read(owner, id) {
    const answer = await Promise.race([catalogue.read(owner, id), late(PATIENCE_MS)]);
    const reading = answer ?? { status: "waiting", title: null, at: null, value: null };
    if (!fromPlugin(id)) return { reading, again: answer === null };
    if (reading.status === "denied") {
      store.forgetReading(owner, id);
    } else if (reading.at !== null) {
      store.keepReading(owner, id, { title: reading.title ?? id, value: reading.value, at: reading.at }, KEEP_EVERY_MS);
    } else {
      const last = store.lastReading(owner, id);
      if (last) return { reading: { ...reading, ...last }, again: answer === null };
    }
    return { reading, again: answer === null };
  }
  return {
    /** The values of one widget now, and in how many seconds to ask again (`null`: only when told). */
    async snapshot(owner, row) {
      const every = new Map(catalogue.list(owner).map((source) => [source.id, source.refreshSeconds]));
      const answers = await Promise.all(row.sources.map(async (id) => ({ id, ...await read(owner, id) })));
      const waits = answers.map(({ id, again }) => again ? ASK_AGAIN_SECONDS : every.get(id) ?? IDLE_SECONDS);
      return {
        data: {
          sources: Object.fromEntries(answers.map(({ id, reading }) => [id, reading])),
          values: row.figures === null ? null : JSON.parse(row.figures),
          valuesAt: row.figures_at
        },
        refreshSeconds: waits.length ? Math.min(...waits) : null
      };
    }
  };
}

// src/store.ts
import { randomUUID } from "node:crypto";
var MAX_WIDGETS_PER_ACCOUNT = 50;
var SUMMARY = "id, owner_user_id, title, author, mission_id, revision, created_at, filled_at, sources, figures_at";
var parsed = (row) => ({ ...row, sources: JSON.parse(row.sources) });
function createStore(sql) {
  const get = (owner, id) => {
    const row = sql.prepare("SELECT * FROM widget WHERE id = ? AND owner_user_id = ?").get(id, owner);
    return row && parsed(row);
  };
  const dropUnused = (owner) => {
    sql.prepare(
      `DELETE FROM reading WHERE owner_user_id = ? AND source NOT IN
         (SELECT used.value FROM widget, json_each(widget.sources) AS used WHERE widget.owner_user_id = ?)`
    ).run(owner, owner);
  };
  return {
    get,
    list: (owner) => sql.prepare(`SELECT ${SUMMARY} FROM widget WHERE owner_user_id = ? ORDER BY created_at, rowid`).all(owner).map((row) => parsed(row)),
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
    fill(owner, id, { html, author, missionId, sources, keepFigures }) {
      sql.transaction(() => {
        sql.prepare(
          `UPDATE widget SET html = ?, author = ?, mission_id = ?, filled_at = ?, sources = ?, revision = revision + 1
             ${keepFigures ? "" : ", figures = NULL, figures_at = NULL"}
           WHERE id = ? AND owner_user_id = ?`
        ).run(html, author, missionId, Date.now(), JSON.stringify(sources), id, owner);
        dropUnused(owner);
      });
    },
    /** The page stays as it is on screen: its revision does not move. */
    setFigures(owner, id, figures) {
      sql.prepare("UPDATE widget SET figures = ?, figures_at = ? WHERE id = ? AND owner_user_id = ?").run(figures, Date.now(), id, owner);
    },
    /** Back to blank: any agent of the account may fill it again. */
    empty(owner, id) {
      return sql.transaction(() => {
        const done = sql.prepare(
          `UPDATE widget SET html = NULL, author = NULL, mission_id = NULL, filled_at = NULL, sources = '[]', figures = NULL, figures_at = NULL,
             revision = revision + 1
           WHERE id = ? AND owner_user_id = ?`
        ).run(id, owner).changes > 0;
        dropUnused(owner);
        return done;
      });
    },
    remove(owner, id) {
      return sql.transaction(() => {
        const done = sql.prepare("DELETE FROM widget WHERE id = ? AND owner_user_id = ?").run(id, owner).changes > 0;
        dropUnused(owner);
        return done;
      });
    },
    /** The accounts that show a source. */
    ownersOf: (source) => sql.prepare("SELECT DISTINCT owner_user_id FROM widget, json_each(widget.sources) AS used WHERE used.value = ?").all(source).map((row) => String(row.owner_user_id)),
    lastReading(owner, source) {
      const row = sql.prepare("SELECT title, value, read_at FROM reading WHERE owner_user_id = ? AND source = ?").get(owner, source);
      return row ? { title: String(row.title), value: JSON.parse(String(row.value)), at: Number(row.read_at) } : null;
    },
    /** Written again only once the kept one is `every` ms older. */
    keepReading(owner, source, { title, value, at }, every) {
      sql.prepare(
        `INSERT INTO reading (owner_user_id, source, title, value, read_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT DO UPDATE SET title = excluded.title, value = excluded.value, read_at = excluded.read_at
             WHERE excluded.read_at - reading.read_at >= ?`
      ).run(owner, source, title, JSON.stringify(value), at, every);
    },
    forgetReading: (owner, source) => {
      sql.prepare("DELETE FROM reading WHERE owner_user_id = ? AND source = ?").run(owner, source);
    },
    /** An agent renamed keeps its widgets. Returns the accounts whose screen shows one. */
    renameAuthor(before, after) {
      const owners = sql.prepare("SELECT DISTINCT owner_user_id FROM widget WHERE author = ?").all(before);
      sql.prepare("UPDATE widget SET author = ? WHERE author = ?").run(after, before);
      return owners.map((row) => String(row.owner_user_id));
    }
  };
}

// src/routes.ts
var MAX_SOURCES_PER_WIDGET = 8;
function registerRoutes(ctx, store, live, tell) {
  const { agents, "data-sources": catalogue, documents, identity, kit, secrets } = ctx.timon;
  const { changed } = tell;
  const { z } = kit;
  const router = ctx.router();
  const title = z.string().trim().min(1).max(120).refine((text) => !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(text), "one line of text");
  const TitleBody = z.object({ title }).strict();
  const EmptyBody = z.object({}).strict();
  const ContentBody = z.object({
    html: z.string().min(1).optional(),
    path: z.string().min(1).max(4096).optional(),
    sources: z.array(z.string().min(1).max(100)).max(MAX_SOURCES_PER_WIDGET).optional()
  }).strict().refine((body) => body.html === void 0 !== (body.path === void 0), "exactly one of html and path");
  const DataBody = z.object({ values: z.record(z.string(), z.unknown()) }).strict();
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
      sources: row.sources,
      valuesAt: row.figures_at,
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
    res.json({
      widget: { ...view(row, caller), ...own ? { html: row.html, values: row.figures === null ? null : JSON.parse(row.figures) } : {} }
    });
  });
  router.get("/sources", (req, res) => {
    const caller = callerOf(req, res);
    if (caller) res.json({ sources: catalogue.list(caller.owner) });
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
  function writerOf(req, res) {
    const caller = callerOf(req, res);
    if (!caller) return null;
    if (caller.kind !== "agent") {
      identity.forbidden(req, res, { kind: "scope", reason: "a blank widget is filled by an agent, from its own mission" });
      return null;
    }
    const row = widgetOf(req, res, caller.owner);
    if (!row) return null;
    if (mayWrite(row, caller.agent)) return { caller, row };
    res.status(409).json({
      error: "held_by_another_agent",
      message: `${row.author} filled this widget: the user empties it from the card before another agent can fill it`
    });
    return null;
  }
  router.put("/widgets/:id/content", (req, res) => {
    const writer = writerOf(req, res);
    if (!writer) return;
    const { caller, row } = writer;
    const body = ContentBody.safeParse(req.body);
    if (!body.success) return invalid(res, `expected { html | path, sources? }, at most ${MAX_SOURCES_PER_WIDGET} sources`);
    const own = row.author === caller.agent;
    const sources = [...new Set(body.data.sources ?? (own ? row.sources : []))];
    const offered = /* @__PURE__ */ new Set([...catalogue.list(caller.owner).map((source) => source.id), ...own ? row.sources : []]);
    const unknown = sources.filter((id) => !offered.has(id));
    if (unknown.length) {
      res.status(400).json({ error: "unknown_source", message: `no live source ${unknown.join(", ")}: widgets_blank_get with \`sources\` lists them` });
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
      missionId: caller.missionId,
      sources,
      keepFigures: own
    });
    identity.auditRequest(req, "blank_widget.fill", row.id);
    changed(caller.owner);
    res.json({ widget: view(store.get(caller.owner, row.id), caller) });
  });
  router.put("/widgets/:id/data", (req, res) => {
    const writer = writerOf(req, res);
    if (!writer) return;
    const { caller, row } = writer;
    if (row.author !== caller.agent) {
      res.status(409).json({ error: "not_filled", message: "fill this widget with widgets_blank_write first: its page reads the values" });
      return;
    }
    const body = DataBody.safeParse(req.body);
    if (!body.success) return invalid(res, "expected { values }, an object");
    let figures;
    try {
      figures = JSON.stringify(catalogue.clean(body.data.values));
    } catch (err) {
      return invalid(res, `values: ${err.message}`);
    }
    store.setFigures(caller.owner, row.id, figures);
    identity.auditRequest(req, "blank_widget.data", row.id);
    tell.figures(caller.owner, row.id);
    res.json({ widget: view(store.get(caller.owner, row.id), caller) });
  });
  router.get("/widgets/:id/data", async (req, res) => {
    const owner = personOf(req, res);
    const row = owner && widgetOf(req, res, owner);
    if (row) res.json(await live.snapshot(owner, row));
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
  const tell = (topic, payload, ownerUserId) => {
    try {
      ctx.realtime.publish(topic, payload, { ownerUserId });
    } catch {
      console.warn("[blank-widget] the page could not be told");
    }
  };
  registerRoutes(ctx, store, createLive(ctx, store), {
    changed: (owner) => tell("changed", {}, owner),
    figures: (owner, id) => tell("data", { widget: id }, owner)
  });
  ctx.timon["data-sources"].onChange((source, owner) => {
    for (const one of store.ownersOf(source)) if (owner === null || one === owner) tell("data", { source }, one);
  });
  ctx.timon.events.on((event) => {
    if (event.kind !== "agent_updated" || !event.previousName) return;
    for (const owner of store.renameAuthor(event.previousName, event.agent.name)) tell("changed", {}, owner);
  });
}
export {
  apply
};
