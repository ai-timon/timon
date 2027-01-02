// ../../orchestrator/node_modules/zod/v4/core/util.js
function getEnumValues(entries) {
  const numericValues = Object.values(entries).filter((v) => typeof v === "number");
  const values = Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
  return values;
}
function jsonStringifyReplacer(_, value) {
  if (typeof value === "bigint")
    return value.toString();
  return value;
}
var Cached = class {
  constructor(getter) {
    this._getter = getter;
    this._value = void 0;
  }
  get value() {
    const getter = this._getter;
    if (getter !== void 0) {
      this._value = getter();
      this._getter = void 0;
    }
    return this._value;
  }
};
function cached(getter) {
  return new Cached(getter);
}
function nullish(input) {
  return input === null || input === void 0;
}
function cleanRegex(source) {
  const start = source.startsWith("^") ? 1 : 0;
  const end = source.endsWith("$") ? source.length - 1 : source.length;
  return source.slice(start, end);
}
function assignProp(target, prop, value) {
  Object.defineProperty(target, prop, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  });
}
var captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {
};
function isObject(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}
var propertyKeyTypes = /* @__PURE__ */ new Set(["string", "number", "symbol"]);
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
  const cl = new inst._zod.constr(def ?? inst._zod.def);
  if (!def || params?.parent)
    cl._zod.parent = inst;
  return cl;
}
function normalizeParams(_params) {
  const params = _params;
  if (!params)
    return {};
  if (typeof params === "string")
    return { error: () => params };
  if (params?.message !== void 0) {
    if (params?.error !== void 0)
      throw new Error("Cannot specify both `message` and `error` params");
    params.error = params.message;
  }
  delete params.message;
  if (typeof params.error === "string")
    return { ...params, error: () => params.error };
  return params;
}
function optionalKeys(shape) {
  return Object.keys(shape).filter((k) => {
    return shape[k]._zod.optin !== void 0 && shape[k]._zod.optout === "optional";
  });
}
var NUMBER_FORMAT_RANGES = /* @__PURE__ */ (() => ({
  safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  int32: [-2147483648, 2147483647],
  uint32: [0, 4294967295],
  float32: [-34028234663852886e22, 34028234663852886e22],
  float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
}))();
var BIGINT_FORMAT_RANGES = {
  int64: [/* @__PURE__ */ BigInt("-9223372036854775808"), /* @__PURE__ */ BigInt("9223372036854775807")],
  uint64: [/* @__PURE__ */ BigInt(0), /* @__PURE__ */ BigInt("18446744073709551615")]
};
function aborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i = startIndex; i < x.issues.length; i++) {
    if (x.issues[i]?.continue !== true) {
      return true;
    }
  }
  return false;
}
function explicitlyAborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i = startIndex; i < x.issues.length; i++) {
    if (x.issues[i]?.continue === false) {
      return true;
    }
  }
  return false;
}
function prefixIssues(path, issues) {
  return issues.map((iss) => {
    var _a3;
    (_a3 = iss).path ?? (_a3.path = []);
    iss.path.unshift(path);
    return iss;
  });
}
function unwrapMessage(message) {
  return typeof message === "string" ? message : message?.message;
}
function sizeCaps(defChecks) {
  const caps = [];
  for (const ch of defChecks ?? []) {
    const d = ch._zod.def;
    if (!/_(length|size)$|_equals$/.test(d.check))
      break;
    const max = d.maximum ?? d.length ?? d.size;
    if (max >= 0)
      caps.push([max, ch]);
  }
  return caps;
}
function attachSchema(issues, start, inst) {
  var _a3;
  for (let i = start; i < issues.length; i++) {
    (_a3 = issues[i]).schema ?? (_a3.schema = inst);
  }
}
function finalizeIssue(iss, ctx, config2) {
  var _a3;
  const traits = iss.inst?._zod?.traits;
  if (traits?.has("$ZodType")) {
    if (traits.has("$ZodCheck"))
      (_a3 = iss).schema ?? (_a3.schema = iss.inst);
    else
      iss.schema = iss.inst;
  }
  const schemaError = iss.schema !== iss.inst ? iss.schema?._zod.def?.error : void 0;
  const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(schemaError?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config2.customError?.(iss)) ?? unwrapMessage(config2.localeError?.(iss)) ?? "Invalid input";
  const full = {};
  for (const k of Object.keys(iss)) {
    if (k === "inst" || k === "schema" || k === "continue" || k === "input" || k === "__proto__")
      continue;
    full[k] = iss[k];
  }
  full.path ?? (full.path = []);
  full.message = message;
  if (ctx?.reportInput) {
    full.input = iss.input;
  }
  return full;
}
var highSurrogate = /[\uD800-\uDBFF]/;
function codePointLength(str) {
  const units = str.length;
  if (!highSurrogate.test(str))
    return units;
  let count = units;
  for (let i = 0; i < units - 1; i++) {
    if ((str.charCodeAt(i) & 64512) === 55296 && (str.charCodeAt(i + 1) & 64512) === 56320) {
      count--;
      i++;
    }
  }
  return count;
}
function getLengthableOrigin(input) {
  if (Array.isArray(input))
    return "array";
  if (typeof input === "string")
    return "string";
  return "unknown";
}
function issue(...args) {
  const [iss, input, inst] = args;
  if (typeof iss === "string") {
    return {
      message: iss,
      code: "custom",
      input,
      inst
    };
  }
  return { ...iss };
}
function members(proto, table) {
  for (const key2 in table) {
    const desc = Object.getOwnPropertyDescriptor(table, key2);
    if (desc.get)
      Object.defineProperty(proto, key2, { ...desc, enumerable: false });
    else
      defineBound(proto, key2, desc.value);
  }
}
function own(inst, key2, value, enumerable = true) {
  Object.defineProperty(inst, key2, { configurable: true, writable: true, enumerable, value });
  return value;
}
function hide(inst, key2, value) {
  return own(inst, key2, value, false);
}
function defineBound(proto, key2, fn) {
  Object.defineProperty(proto, key2, {
    configurable: true,
    get() {
      return this == null ? fn : own(this, key2, fn.bind(this));
    },
    set(value) {
      own(this, key2, value);
    }
  });
}
function claim(inst, sentinel) {
  const proto = Object.getPrototypeOf(inst);
  return sentinel in proto ? void 0 : proto;
}
var installing;
var broke = false;
var breaker = {
  configurable: true,
  get() {
    broke = true;
    return void 0;
  }
};
function defineLazyInternal(inst, key2, compute) {
  const proto = Object.getPrototypeOf(inst._zod);
  if (key2 in proto && installing !== inst._zod) {
    installing = void 0;
    return;
  }
  installing = inst._zod;
  Object.defineProperty(proto, key2, {
    configurable: true,
    get() {
      Object.defineProperty(this, key2, breaker);
      const outer = broke;
      broke = false;
      try {
        const value = compute(this);
        if (broke)
          delete this[key2];
        else
          Object.defineProperty(this, key2, { configurable: true, writable: true, value });
        broke = broke || outer;
        return value;
      } catch (err) {
        delete this[key2];
        broke = broke || outer;
        throw err;
      }
    },
    set(value) {
      Object.defineProperty(this, key2, { configurable: true, writable: true, value });
    }
  });
}
function installLazyProp(inst, key2, make, enumerable) {
  const proto = claim(inst, key2);
  if (!proto)
    return;
  Object.defineProperty(proto, key2, {
    configurable: true,
    get() {
      const desc = { configurable: true, writable: true, enumerable, value: void 0 };
      Object.defineProperty(this, key2, desc);
      desc.value = make(this);
      Object.defineProperty(this, key2, desc);
      return desc.value;
    },
    set(value) {
      Object.defineProperty(this, key2, { configurable: true, writable: true, enumerable, value });
    }
  });
}

// ../../orchestrator/node_modules/zod/v4/core/core.js
var _a;
var _zodDesc = { value: void 0, enumerable: false };
var _E = "captureStackTrace" in Error ? Error : null;
function newError(Definition) {
  const E = _E;
  if (E) {
    const saved = E.stackTraceLimit;
    if (typeof saved === "number") {
      try {
        E.stackTraceLimit = 0;
      } catch {
        _E = null;
        return new Definition();
      }
      try {
        return new Definition();
      } finally {
        E.stackTraceLimit = saved;
      }
    }
  }
  return new Definition();
}
// @__NO_SIDE_EFFECTS__
function $constructor(name2, initializer2, proto, params) {
  const zodProto = {};
  function Internals(def) {
    this.def = def;
    this.constr = _;
    this.traits = /* @__PURE__ */ new Set();
  }
  Internals.prototype = zodProto;
  const protoMembers = proto;
  const initialized = protoMembers && /* @__PURE__ */ new WeakSet();
  function init(inst, def) {
    if (!inst._zod) {
      _zodDesc.value = new Internals(def);
      try {
        Object.defineProperty(inst, "_zod", _zodDesc);
      } finally {
        _zodDesc.value = void 0;
      }
    } else if (inst._zod.traits.has(name2)) {
      return;
    }
    inst._zod.traits.add(name2);
    initializer2(inst, def);
    if (initialized) {
      const own2 = Object.getPrototypeOf(inst);
      const ctorProto = inst._zod.constr.prototype;
      let up = own2;
      while (up && up !== ctorProto)
        up = Object.getPrototypeOf(up);
      const target = up ?? own2;
      if (!initialized.has(target)) {
        initialized.add(target);
        members(target, protoMembers);
      }
    }
    const proto2 = _.prototype;
    for (const k in proto2) {
      if (!Object.prototype.hasOwnProperty.call(proto2, k))
        continue;
      if (!(k in inst)) {
        inst[k] = proto2[k].bind(inst);
      }
    }
  }
  const Parent = params?.Parent ?? Object;
  class Definition extends Parent {
  }
  Object.defineProperty(Definition, "name", { value: name2 });
  function _(def) {
    const inst = params?.Parent ? newError(Definition) : this;
    init(inst, def);
    const deferred = inst._zod.deferred;
    if (deferred) {
      for (const fn of deferred) {
        fn();
      }
      inst._zod.deferred = void 0;
    }
    const pp = globalThis.__zod_globalConfig?.postProcessor;
    if (pp)
      pp(inst);
    return inst;
  }
  Object.defineProperty(_, "init", { value: init });
  Object.defineProperty(_, Symbol.hasInstance, {
    value: (inst) => {
      if (params?.Parent && inst instanceof params.Parent)
        return true;
      return inst?._zod?.traits?.has(name2);
    }
  });
  Object.defineProperty(_, "name", { value: name2 });
  return _;
}
var $ZodAsyncError = class extends Error {
  constructor() {
    super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
  }
};
(_a = globalThis).__zod_globalConfig ?? (_a.__zod_globalConfig = {});
var globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
  if (newConfig)
    Object.assign(globalConfig, newConfig);
  return globalConfig;
}

// ../../orchestrator/node_modules/zod/v4/core/errors.js
function _getMessage() {
  const internals = this._zod;
  internals.message ?? (internals.message = JSON.stringify(internals.def, jsonStringifyReplacer, 2));
  return internals.message;
}
function _setMessage(value) {
  this._zod.message = value;
}
var _messageDesc = {
  get: _getMessage,
  set: _setMessage,
  enumerable: true,
  configurable: true
};
var _issuesDesc = { value: void 0, enumerable: false };
var _installedToString = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
var initializer = (inst, def) => {
  inst.name = "$ZodError";
  _issuesDesc.value = def;
  Object.defineProperty(inst, "issues", _issuesDesc);
  _issuesDesc.value = void 0;
  Object.defineProperty(inst, "message", _messageDesc);
  const proto = Object.getPrototypeOf(inst);
  if (!_installedToString.has(proto)) {
    _installedToString.add(proto);
    Object.defineProperty(proto, "toString", {
      configurable: true,
      enumerable: false,
      get() {
        const value = () => this.message;
        Object.defineProperty(this, "toString", { value, configurable: true, writable: true });
        return value;
      },
      set(value) {
        Object.defineProperty(this, "toString", { value, configurable: true, writable: true });
      }
    });
  }
};
var $ZodError = $constructor("$ZodError", initializer);
var $ZodRealError = $constructor("$ZodError", initializer, void 0, {
  Parent: Error
});
function toDotPath(_path) {
  const segs = [];
  const path = _path.map((seg) => typeof seg === "object" ? seg.key : seg);
  for (const seg of path) {
    if (typeof seg === "number")
      segs.push(`[${seg}]`);
    else if (typeof seg === "symbol")
      segs.push(`[${JSON.stringify(String(seg))}]`);
    else if (/[^\w$]/.test(seg))
      segs.push(`[${JSON.stringify(seg)}]`);
    else {
      if (segs.length)
        segs.push(".");
      segs.push(seg);
    }
  }
  return segs.join("");
}
function prettifyError(error) {
  const lines = [];
  const issues = [...error.issues].sort((a, b) => (a.path ?? []).length - (b.path ?? []).length);
  for (const issue2 of issues) {
    lines.push(`✖ ${issue2.message}`);
    if (issue2.path?.length)
      lines.push(`  → at ${toDotPath(issue2.path)}`);
  }
  return lines.join("\n");
}

// ../../orchestrator/node_modules/zod/v4/core/parse.js
var _parse = (_Err) => {
  const fn = (schema, value, _ctx, _params) => {
    const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
    const result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise) {
      throw new $ZodAsyncError();
    }
    if (result.issues.length) {
      const e = new (_params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
      captureStackTrace(e, _params?.callee ?? fn);
      throw e;
    }
    return result.value;
  };
  return fn;
};
var parse = /* @__PURE__ */ _parse($ZodRealError);
var _parseAsync = (_Err) => {
  const fn = async (schema, value, _ctx, params) => {
    const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
    let result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise)
      result = await result;
    if (result.issues.length) {
      const e = new (params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
      captureStackTrace(e, params?.callee ?? fn);
      throw e;
    }
    return result.value;
  };
  return fn;
};
var parseAsync = /* @__PURE__ */ _parseAsync($ZodRealError);
var _safeParse = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError();
  }
  return result.issues.length ? failure(_Err, result.issues, ctx) : { success: true, data: result.value };
};
var safeParse = /* @__PURE__ */ _safeParse($ZodRealError);
function failure(Err, issues, ctx) {
  let error;
  return {
    success: false,
    get error() {
      if (!error) {
        error = new Err(issues.map((iss) => finalizeIssue(iss, ctx, config())));
        issues = void 0;
        ctx = void 0;
      }
      return error;
    },
    set error(e) {
      error = e;
      issues = void 0;
      ctx = void 0;
    }
  };
}
var _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length ? failure(_Err, result.issues, ctx) : { success: true, data: result.value };
};
var safeParseAsync = /* @__PURE__ */ _safeParseAsync($ZodRealError);

// ../../orchestrator/node_modules/zod/v4/core/regexes.js
var base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
var base64url = /^(?:[A-Za-z0-9_-]{4})*(?:[A-Za-z0-9_-]{2,3})?$/;
var anyString = /^[\s\S]{0,}$/;
var integer = /^-?\d+$/;
var number = /^-?\d+(?:\.\d+)?$/;
var boolean = /^(?:true|false)$/i;

// ../../orchestrator/node_modules/zod/v4/core/checks.js
var $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
  var _a3;
  inst._zod ?? (inst._zod = {});
  inst._zod.def = def;
  (_a3 = inst._zod).onattach ?? (_a3.onattach = []);
});
var _whenHasLength = (payload) => {
  const val = payload.value;
  return !nullish(val) && val.length !== void 0;
};
var numericOriginMap = {
  number: "number",
  bigint: "bigint",
  object: "date"
};
var $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value <= def.value : payload.value < def.value) {
      return;
    }
    payload.issues.push({
      origin: numericOriginMap[typeof payload.value] ?? origin,
      code: "too_big",
      maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value >= def.value : payload.value > def.value) {
      return;
    }
    payload.issues.push({
      origin: numericOriginMap[typeof payload.value] ?? origin,
      code: "too_small",
      minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
  $ZodCheck.init(inst, def);
  def.format = def.format || "float64";
  const isInt = def.format?.includes("int");
  const origin = isInt ? "int" : "number";
  const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
  inst._zod.check = (payload) => {
    const input = payload.value;
    if (isInt) {
      if (!Number.isInteger(input)) {
        payload.issues.push({
          expected: origin,
          format: def.format,
          code: "invalid_type",
          continue: false,
          input,
          inst
        });
        return;
      }
      if (!Number.isSafeInteger(input)) {
        if (input > 0) {
          payload.issues.push({
            input,
            code: "too_big",
            maximum: Number.MAX_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        } else {
          payload.issues.push({
            input,
            code: "too_small",
            minimum: Number.MIN_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        }
        return;
      }
    }
    if (input < minimum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_small",
        minimum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
    if (input > maximum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_big",
        maximum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = _whenHasLength);
  inst._zod.check = (payload) => {
    const input = payload.value;
    const units = input.length;
    const length = typeof input === "string" && units > def.maximum ? codePointLength(input) : units;
    if (length <= def.maximum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.maximum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = _whenHasLength);
  inst._zod.check = (payload) => {
    const input = payload.value;
    const units = input.length;
    const length = typeof input === "string" && units >= def.minimum && units < def.minimum * 2 ? codePointLength(input) : units;
    if (length >= def.minimum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.minimum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
  var _a3, _b;
  $ZodCheck.init(inst, def);
  if (def.pattern)
    (_a3 = inst._zod).check ?? (_a3.check = (payload) => {
      def.pattern.lastIndex = 0;
      if (def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: def.format,
        input: payload.value,
        ...def.pattern ? { pattern: def.pattern.toString() } : {},
        inst,
        continue: !def.abort
      });
    });
  else
    (_b = inst._zod).check ?? (_b.check = () => {
    });
});
var $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    def.pattern.lastIndex = 0;
    if (def.pattern.test(payload.value))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "regex",
      input: payload.value,
      pattern: def.pattern.toString(),
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckOverwrite = /* @__PURE__ */ $constructor("$ZodCheckOverwrite", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.check = (payload) => {
    payload.value = def.tx(payload.value);
  };
});

// ../../orchestrator/node_modules/zod/v4/core/versions.js
var version = {
  major: 4,
  minor: 6,
  patch: 7
};

// ../../orchestrator/node_modules/zod/v4/core/schemas.js
var $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
  var _a3;
  inst ?? (inst = {});
  inst._zod.def = def;
  inst._zod.bag = inst._zod.bag || {};
  inst._zod.version = version;
  const defChecks = inst._zod.def.checks;
  const checks = inst._zod.traits.has("$ZodCheck") ? [inst, ...defChecks ?? []] : defChecks?.length ? [...defChecks] : [];
  for (const ch of checks) {
    for (const fn of ch._zod.onattach) {
      fn(inst);
    }
  }
  if (checks.length === 0) {
    (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
    inst._zod.deferred?.push(() => {
      inst._zod.run = inst._zod.parse;
    });
  } else {
    const runChecks = (payload, checks2, ctx) => {
      if (payload.memo)
        return payload;
      let isAborted = aborted(payload);
      let asyncResult;
      for (const ch of checks2) {
        if (ch._zod.def.when) {
          if (explicitlyAborted(payload))
            continue;
          const shouldRun = ch._zod.def.when(payload);
          if (!shouldRun)
            continue;
        } else if (isAborted) {
          continue;
        }
        const currLen = payload.issues.length;
        const _ = ch._zod.check(payload);
        if (_ instanceof Promise && ctx?.async === false) {
          throw new $ZodAsyncError();
        }
        if (asyncResult || _ instanceof Promise) {
          asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
            await _;
            const nextLen = payload.issues.length;
            if (nextLen === currLen)
              return;
            attachSchema(payload.issues, currLen, inst);
            if (!isAborted)
              isAborted = aborted(payload, currLen);
          });
        } else {
          const nextLen = payload.issues.length;
          if (nextLen === currLen)
            continue;
          attachSchema(payload.issues, currLen, inst);
          if (!isAborted)
            isAborted = aborted(payload, currLen);
        }
      }
      if (asyncResult) {
        return asyncResult.then(() => {
          return payload;
        });
      }
      return payload;
    };
    const handleCanaryResult = (canary, payload, ctx) => {
      if (aborted(canary)) {
        canary.aborted = true;
        return canary;
      }
      const checkResult = runChecks(payload, checks, ctx);
      if (checkResult instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return checkResult.then((checkResult2) => inst._zod.parse(checkResult2, ctx));
      }
      return inst._zod.parse(checkResult, ctx);
    };
    inst._zod.run = (payload, ctx) => {
      if (ctx.skipChecks) {
        return inst._zod.parse(payload, ctx);
      }
      if (ctx.direction === "backward") {
        const canary = inst._zod.parse({ value: payload.value, issues: [] }, { ...ctx, skipChecks: true });
        if (canary instanceof Promise) {
          return canary.then((canary2) => {
            return handleCanaryResult(canary2, payload, ctx);
          });
        }
        return handleCanaryResult(canary, payload, ctx);
      }
      const result = inst._zod.parse(payload, ctx);
      if (result instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return result.then((result2) => runChecks(result2, checks, ctx));
      }
      return runChecks(result, checks, ctx);
    };
  }
}, {
  // Wrappers extend this by installing a richer factory over it; reading it eagerly would defeat the laziness.
  get "~standard"() {
    return hide(this, "~standard", standardProps(this));
  },
  set "~standard"(value) {
    own(this, "~standard", value);
  }
});
var toStandardResult = (r, ctx) => r.issues.length ? { issues: r.issues.map((iss) => finalizeIssue(iss, ctx, config())) } : { value: r.value };
async function validateAsync(inst, value) {
  const ctx = { async: true };
  return toStandardResult(await inst._zod.run({ value, issues: [] }, ctx), ctx);
}
function standardProps(inst) {
  return {
    validate: (value) => {
      const ctx = { async: false };
      try {
        const r = inst._zod.run({ value, issues: [] }, ctx);
        if (!(r instanceof Promise))
          return toStandardResult(r, ctx);
      } catch (_) {
      }
      return validateAsync(inst, value);
    },
    vendor: "zod",
    version: 1
  };
}
var $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = def.pattern ?? anyString;
  inst._zod.parse = (payload, _) => {
    if (def.coerce)
      try {
        payload.value = String(payload.value);
      } catch (_2) {
      }
    if (typeof payload.value === "string")
      return payload;
    payload.issues.push({
      expected: "string",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
var base64Charset = /^[0-9a-zA-Z+/]*={0,2}$/;
var base64urlCharset = /^[A-Za-z0-9_-]*$/;
var $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = number;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Number(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) {
      return payload;
    }
    const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? String(input) : void 0 : void 0;
    payload.issues.push({
      expected: "number",
      code: "invalid_type",
      input,
      inst,
      ...received ? { received } : {}
    });
    return payload;
  };
});
var $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumberFormat", (inst, def) => {
  $ZodCheckNumberFormat.init(inst, def);
  $ZodNumber.init(inst, def);
});
var $ZodBoolean = /* @__PURE__ */ $constructor("$ZodBoolean", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = boolean;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Boolean(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "boolean")
      return payload;
    payload.issues.push({
      expected: "boolean",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload) => payload;
});
var $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.issues.push({
      expected: "never",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
function capSize(inst, size) {
  const caps = sizeCaps(inst._zod.def.checks);
  if (!caps.length)
    return;
  const cap = Math.min(...caps.map((c) => c[0]));
  const parse3 = inst._zod.parse;
  inst._zod.parse = (payload, ctx) => {
    const n = size(payload.value);
    if (n > cap && !ctx?.skipChecks && ctx?.direction !== "backward") {
      for (const [max, ch] of sizeCaps(inst._zod.def.checks)) {
        if (n > max && ch._zod.def.when(payload)) {
          const start = payload.issues.length;
          ch._zod.check(payload);
          payload.issues[start].continue = false;
          attachSchema(payload.issues, start, inst);
          return payload;
        }
      }
    }
    return parse3(payload, ctx);
  };
}
var arraySize = (input) => Array.isArray(input) ? input.length : -1;
function handleArrayResult(result, final, index) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(index, result.issues));
  }
  final.value[index] = result.value;
}
var $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
  $ZodType.init(inst, def);
  const memo = globalConfig.memoizer;
  memo?.attach(inst);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!Array.isArray(input)) {
      payload.issues.push({
        expected: "array",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = memo ? memo.alloc(inst, payload, Array(input.length), ctx) : Array(input.length);
    const proms = [];
    const abortEarly = ctx?.abortEarly;
    for (let i = 0; i < input.length; i++) {
      const item = input[i];
      const result = def.element._zod.run({
        value: item,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        proms.push(result.then((result2) => handleArrayResult(result2, payload, i)));
      } else {
        handleArrayResult(result, payload, i);
        if (abortEarly && result.issues.length !== 0 && aborted(result))
          break;
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
  capSize(inst, arraySize);
});
function handlePropertyResult(result, final, key2, input, optin, optout) {
  const isPresent = key2 in input;
  const isOptionalOut = optout === "optional";
  if (!isPresent && isOptionalOut && optin === "optional") {
    return;
  }
  if (result.issues.length) {
    if (optin !== void 0 && isOptionalOut && !isPresent) {
      return;
    }
    final.issues.push(...prefixIssues(key2, result.issues));
  }
  if (!isPresent && optin === void 0) {
    if (!result.issues.length) {
      final.issues.push({
        code: "invalid_type",
        expected: "nonoptional",
        input: void 0,
        path: [key2]
      });
    }
    return;
  }
  if (result.value === void 0) {
    if (isPresent || optin === "defaulted" && !isOptionalOut) {
      final.value[key2] = void 0;
    }
  } else {
    final.value[key2] = result.value;
  }
}
var NO_SYMBOL_KEYS = [];
function normalizeDef(def) {
  const keys = Object.keys(def.shape);
  const ownSymbols = Object.getOwnPropertySymbols(def.shape);
  const symbolKeys = ownSymbols.length ? ownSymbols : NO_SYMBOL_KEYS;
  const allKeys = symbolKeys.length ? [...keys, ...symbolKeys] : keys;
  for (const k of allKeys) {
    if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) {
      throw new Error(`Invalid element at key "${String(k)}": expected a Zod schema`);
    }
  }
  const okeys = optionalKeys(def.shape);
  return {
    ...def,
    allKeys,
    symbolKeys,
    // string-only: handleCatchall matches it against `for...in`, which never yields a symbol
    keySet: new Set(keys),
    numKeys: keys.length,
    optionalKeys: new Set(okeys)
  };
}
function handleCatchall(proms, input, payload, ctx, def, inst, abortEarly) {
  const unrecognized = [];
  const keySet = def.keySet;
  const _catchall = def.catchall._zod;
  const t = _catchall.def.type;
  const optin = _catchall.optin;
  const optout = _catchall.optout;
  let seen = 0;
  for (const key2 in input) {
    if (abortEarly && payload.issues.length !== seen) {
      if (aborted(payload, seen))
        break;
      seen = payload.issues.length;
    }
    if (keySet.has(key2))
      continue;
    if (key2 === "__proto__") {
      if (t === "never")
        unrecognized.push(key2);
      continue;
    }
    if (t === "never") {
      unrecognized.push(key2);
      continue;
    }
    const r = _catchall.run({ value: input[key2], issues: [] }, ctx);
    if (r instanceof Promise) {
      proms.push(r.then((r2) => handlePropertyResult(r2, payload, key2, input, optin, optout)));
    } else {
      handlePropertyResult(r, payload, key2, input, optin, optout);
    }
  }
  if (unrecognized.length) {
    payload.issues.push({
      code: "unrecognized_keys",
      keys: unrecognized,
      input,
      inst,
      // Describes the shape of the input, not the validity of the parsed value, so it never aborts. The parse still fails; the schema's own checks just get to run first, and an enclosing intersection can reconcile the key against a sibling operand.
      continue: true
    });
  }
  if (!proms.length)
    return payload;
  return Promise.all(proms).then(() => {
    return payload;
  });
}
var $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
  $ZodType.init(inst, def);
  const desc = Object.getOwnPropertyDescriptor(def, "shape");
  const sh = desc?.get ? desc.get.raw : def.shape ?? {};
  if (sh) {
    const get = () => {
      const newSh = { ...sh };
      Object.defineProperty(def, "shape", { value: newSh });
      get.raw = newSh;
      return newSh;
    };
    get.raw = sh;
    Object.defineProperty(def, "shape", { get });
  }
  const _normalized = cached(() => normalizeDef(def));
  defineLazyInternal(inst, "propValues", (zod) => {
    const shape = zod.def.shape;
    const propValues = {};
    for (const key2 in shape) {
      const field = shape[key2]._zod;
      if (field.values) {
        if (!Object.prototype.hasOwnProperty.call(propValues, key2)) {
          assignProp(propValues, key2, /* @__PURE__ */ new Set());
        }
        for (const v of field.values)
          propValues[key2].add(v);
        if (field.optin !== void 0)
          propValues[key2].add(void 0);
      }
    }
    return propValues;
  });
  const isObject2 = isObject;
  const catchall = def.catchall;
  let value;
  const memo = globalConfig.memoizer;
  memo?.attach(inst);
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
    const proms = [];
    const shape = value.shape;
    const abortEarly = ctx?.abortEarly;
    let seen = payload.issues.length;
    for (const key2 of value.allKeys) {
      if (abortEarly && payload.issues.length !== seen) {
        if (aborted(payload, seen))
          break;
        seen = payload.issues.length;
      }
      if (key2 === "__proto__")
        continue;
      const el = shape[key2];
      const optin = el._zod.optin;
      const optout = el._zod.optout;
      const r = el._zod.run({ value: input[key2], issues: [] }, ctx);
      if (r instanceof Promise) {
        proms.push(r.then((r2) => handlePropertyResult(r2, payload, key2, input, optin, optout)));
      } else {
        handlePropertyResult(r, payload, key2, input, optin, optout);
      }
    }
    if (!catchall) {
      return proms.length ? Promise.all(proms).then(() => payload) : payload;
    }
    return handleCatchall(proms, input, payload, ctx, _normalized.value, inst, abortEarly === true);
  };
});
function handleUnionResults(results, final, inst, ctx) {
  for (const result of results) {
    if (result.issues.length === 0) {
      final.value = result.value;
      return final;
    }
  }
  const nonaborted = results.filter((r) => !aborted(r));
  if (nonaborted.length === 1) {
    final.value = nonaborted[0].value;
    return nonaborted[0];
  }
  final.issues.push({
    code: "invalid_union",
    input: final.value,
    inst,
    errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  });
  return final;
}
var $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.options.some((o) => o._zod.optin === "defaulted") ? "defaulted" : zod.def.options.some((o) => o._zod.optin !== void 0) ? "optional" : void 0);
  defineLazyInternal(inst, "optout", (zod) => zod.def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
  defineLazyInternal(inst, "values", (zod) => {
    if (zod.def.options.every((o) => o._zod.values)) {
      return new Set(zod.def.options.flatMap((option) => Array.from(option._zod.values)));
    }
    return void 0;
  });
  defineLazyInternal(inst, "pattern", (zod) => {
    if (zod.def.options.every((o) => o._zod.pattern)) {
      const patterns = zod.def.options.map((o) => o._zod.pattern);
      return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
    }
    return void 0;
  });
  const first = def.options.length === 1 ? def.options[0]._zod.run : null;
  inst._zod.parse = (payload, ctx) => {
    if (first) {
      return first(payload, ctx);
    }
    let async = false;
    const results = [];
    for (const option of def.options) {
      const result = option._zod.run({
        value: payload.value,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        results.push(result);
        async = true;
      } else {
        if (result.issues.length === 0)
          return result;
        results.push(result);
      }
    }
    if (!async)
      return handleUnionResults(results, payload, inst, ctx);
    return Promise.all(results).then((results2) => {
      return handleUnionResults(results2, payload, inst, ctx);
    });
  };
});
var $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
  $ZodType.init(inst, def);
  const values = getEnumValues(def.entries);
  const valuesSet = new Set(values);
  inst._zod.values = valuesSet;
  defineLazyInternal(inst, "pattern", (zod) => {
    const patternValues = getEnumValues(zod.def.entries).filter((k) => propertyKeyTypes.has(typeof k));
    return new RegExp(patternValues.length ? `^(${patternValues.map((o) => escapeRegex(o.toString())).join("|")})$` : "^[^\\s\\S]$");
  });
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (valuesSet.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodLiteral = /* @__PURE__ */ $constructor("$ZodLiteral", (inst, def) => {
  $ZodType.init(inst, def);
  const values = new Set(def.values);
  inst._zod.values = values;
  defineLazyInternal(inst, "pattern", (zod) => {
    const vals = zod.def.values;
    return new RegExp(vals.length ? `^(${vals.map((o) => typeof o === "string" ? escapeRegex(o) : o ? escapeRegex(o.toString()) : String(o)).join("|")})$` : "^[^\\s\\S]$");
  });
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (values.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values: def.values,
      input,
      inst
    });
    return payload;
  };
});
function handleOptionalResult(payload, result) {
  payload.value = result.issues.length ? void 0 : result.value;
  return payload;
}
var $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
  inst._zod.optout = "optional";
  defineLazyInternal(inst, "values", (zod) => {
    const values = zod.def.innerType._zod.values;
    return values ? /* @__PURE__ */ new Set([...values, void 0]) : void 0;
  });
  defineLazyInternal(inst, "pattern", (zod) => {
    const pattern2 = zod.def.innerType._zod.pattern;
    return pattern2 ? new RegExp(`^(${cleanRegex(pattern2.source)})?$`) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === void 0) {
      if (def.innerType._zod.optin !== "defaulted")
        return payload;
      const result = def.innerType._zod.run({ value: payload.value, issues: [] }, ctx);
      if (result instanceof Promise)
        return result.then((result2) => handleOptionalResult(payload, result2));
      return handleOptionalResult(payload, result);
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin);
  defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
  defineLazyInternal(inst, "pattern", (zod) => {
    const pattern2 = zod.def.innerType._zod.pattern;
    return pattern2 ? new RegExp(`^(${cleanRegex(pattern2.source)}|null)$`) : void 0;
  });
  defineLazyInternal(inst, "values", (zod) => {
    return zod.def.innerType._zod.values ? /* @__PURE__ */ new Set([...zod.def.innerType._zod.values, null]) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === null)
      return payload;
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
  $ZodCheck.init(inst, def);
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _) => {
    return payload;
  };
  inst._zod.check = (payload) => {
    const input = payload.value;
    const r = def.fn(input);
    if (r instanceof Promise) {
      return r.then((r2) => handleRefineResult(r2, payload, input, inst));
    }
    handleRefineResult(r, payload, input, inst);
    return;
  };
});
function handleRefineResult(result, payload, input, inst) {
  if (!result) {
    const _iss = {
      code: "custom",
      input,
      inst,
      // incorporates params.error into issue reporting
      path: [...inst._zod.def.path ?? []],
      // incorporates params.error into issue reporting
      continue: !inst._zod.def.abort
      // params: inst._zod.def.params,
    };
    if (inst._zod.def.params)
      _iss.params = inst._zod.def.params;
    payload.issues.push(issue(_iss));
  }
}

// ../../orchestrator/node_modules/zod/v4/core/registries.js
var _a2;
var $ZodRegistry = class {
  constructor() {
    this._map = /* @__PURE__ */ new WeakMap();
    this._idmap = /* @__PURE__ */ new Map();
  }
  add(schema, ..._meta) {
    const meta2 = _meta[0];
    this._map.set(schema, meta2);
    if (meta2 && typeof meta2 === "object" && "id" in meta2) {
      this._idmap.set(meta2.id, schema);
    }
    return this;
  }
  clear() {
    this._map = /* @__PURE__ */ new WeakMap();
    this._idmap = /* @__PURE__ */ new Map();
    return this;
  }
  remove(schema) {
    const meta2 = this._map.get(schema);
    if (meta2 && typeof meta2 === "object" && "id" in meta2) {
      this._idmap.delete(meta2.id);
    }
    this._map.delete(schema);
    return this;
  }
  get(schema) {
    const p = schema._zod.parent;
    if (p) {
      const pm = { ...this.get(p) ?? {} };
      delete pm.id;
      const f = { ...pm, ...this._map.get(schema) };
      return Object.keys(f).length ? f : void 0;
    }
    return this._map.get(schema);
  }
  has(schema) {
    return this._map.has(schema);
  }
};
function registry() {
  return new $ZodRegistry();
}
(_a2 = globalThis).__zod_globalRegistry ?? (_a2.__zod_globalRegistry = registry());
var globalRegistry = globalThis.__zod_globalRegistry;

// ../../orchestrator/node_modules/zod/v4/core/api.js
function snapshotChecks(def) {
  if (def.checks)
    def.checks = [...def.checks];
  return def;
}
// @__NO_SIDE_EFFECTS__
function _string(Class, params) {
  return new Class(snapshotChecks({ type: "string", ...normalizeParams(params) }));
}
// @__NO_SIDE_EFFECTS__
function _int(Class, params) {
  return new Class({
    type: "number",
    check: "number_format",
    abort: false,
    format: "safeint",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _boolean(Class, params) {
  return new Class({
    type: "boolean",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _unknown(Class) {
  return new Class({
    type: "unknown"
  });
}
// @__NO_SIDE_EFFECTS__
function _never(Class, params) {
  return new Class({
    type: "never",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _lte(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
// @__NO_SIDE_EFFECTS__
function _gte(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
// @__NO_SIDE_EFFECTS__
function _maxLength(maximum, params) {
  const ch = new $ZodCheckMaxLength({
    check: "max_length",
    ...normalizeParams(params),
    maximum
  });
  return ch;
}
// @__NO_SIDE_EFFECTS__
function _minLength(minimum, params) {
  return new $ZodCheckMinLength({
    check: "min_length",
    ...normalizeParams(params),
    minimum
  });
}
// @__NO_SIDE_EFFECTS__
function _regex(pattern2, params) {
  return new $ZodCheckRegex({
    check: "string_format",
    format: "regex",
    ...normalizeParams(params),
    pattern: pattern2
  });
}
// @__NO_SIDE_EFFECTS__
function _overwrite(tx) {
  return new $ZodCheckOverwrite({
    check: "overwrite",
    tx
  });
}
// @__NO_SIDE_EFFECTS__
function _trim() {
  return /* @__PURE__ */ _overwrite((input) => input.trim());
}
// @__NO_SIDE_EFFECTS__
function _refine(Class, fn, _params) {
  const schema = new Class({
    type: "custom",
    check: "custom",
    fn,
    ...normalizeParams(_params)
  });
  return schema;
}
// @__NO_SIDE_EFFECTS__
function describe(description) {
  const ch = new $ZodCheck({ check: "describe" });
  ch._zod.onattach = [
    (inst) => {
      const existing = globalRegistry.get(inst) ?? {};
      globalRegistry.add(inst, { ...existing, description });
    }
  ];
  ch._zod.check = () => {
  };
  return ch;
}

// ../../orchestrator/node_modules/zod/v4/core/to-json-schema.js
function assignProps(target, ...sources) {
  for (const source of sources) {
    for (const key2 of Reflect.ownKeys(source)) {
      if (Object.prototype.propertyIsEnumerable.call(source, key2)) {
        assignProp(target, key2, source[key2]);
      }
    }
  }
  return target;
}
function initializeContext(params) {
  let target = params?.target ?? "draft-2020-12";
  if (target === "draft-4")
    target = "draft-04";
  if (target === "draft-7")
    target = "draft-07";
  return {
    processors: params.processors ?? {},
    metadataRegistry: params?.metadata ?? globalRegistry,
    target,
    unrepresentable: params?.unrepresentable ?? "throw",
    override: params?.override ?? (() => {
    }),
    io: params?.io ?? "output",
    counter: 0,
    seen: /* @__PURE__ */ new Map(),
    sharedDefsExtractedFor: void 0,
    sharedEmitDoneFor: void 0,
    cycles: params?.cycles ?? "ref",
    reused: params?.reused ?? "inline",
    intersections: [],
    deferred: [],
    external: params?.external ?? void 0
  };
}
function handleUnrepresentable(schema, ctx, json, params, message) {
  const result = typeof ctx.unrepresentable === "function" ? ctx.unrepresentable({ zodSchema: schema, path: params.path, message }) : ctx.unrepresentable;
  if (result === "any")
    return false;
  if (result === void 0 || result === "throw")
    throw new Error(message);
  Object.assign(json, result);
  return true;
}
function processSchema(schema, ctx, _params = { path: [], schemaPath: [] }) {
  var _a3;
  const def = schema._zod.def;
  const seen = ctx.seen.get(schema);
  if (seen) {
    seen.count++;
    const isCycle = _params.schemaPath.includes(schema);
    if (isCycle) {
      seen.cycle = _params.path;
    }
    return seen.schema;
  }
  const result = { schema: {}, count: 1, cycle: void 0, path: _params.path };
  ctx.seen.set(schema, result);
  ctx.sharedDefsExtractedFor = void 0;
  ctx.sharedEmitDoneFor = void 0;
  const overrideSchema = schema._zod.toJSONSchema?.();
  if (overrideSchema) {
    result.schema = overrideSchema;
  } else {
    const params = {
      ..._params,
      schemaPath: [..._params.schemaPath, schema],
      path: _params.path
    };
    if (schema._zod.processJSONSchema) {
      schema._zod.processJSONSchema(ctx, result.schema, params);
    } else {
      const _json = result.schema;
      const processor = ctx.processors[def.type];
      if (!processor) {
        throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
      }
      processor(schema, ctx, _json, params);
    }
    const parent = schema._zod.parent;
    if (parent) {
      if (!result.ref)
        result.ref = parent;
      processSchema(parent, ctx, params);
      ctx.seen.get(parent).isParent = true;
    }
  }
  const meta2 = ctx.metadataRegistry.get(schema);
  if (meta2)
    assignProps(result.schema, meta2);
  if (ctx.io === "input" && isTransforming(schema)) {
    delete result.schema.examples;
    delete result.schema.default;
  }
  if (ctx.io === "input" && "_prefault" in result.schema)
    (_a3 = result.schema).default ?? (_a3.default = result.schema._prefault);
  delete result.schema._prefault;
  const _result = ctx.seen.get(schema);
  return _result.schema;
}
function encodeJSONPointerSegment(segment) {
  return segment.replace(/~/g, "~0").replace(/\//g, "~1");
}
function extractDefs(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  if (ctx.external && ctx.sharedDefsExtractedFor === ctx.external)
    return;
  const idToSchema = /* @__PURE__ */ new Map();
  for (const entry of ctx.seen.entries()) {
    const id2 = ctx.metadataRegistry.get(entry[0])?.id;
    if (id2) {
      const existing = idToSchema.get(id2);
      if (existing && existing !== entry[0]) {
        throw new Error(`Duplicate schema id "${id2}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
      }
      idToSchema.set(id2, entry[0]);
    }
  }
  const makeURI = (entry) => {
    const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
    if (ctx.external) {
      const externalId = ctx.external.registry.get(entry[0])?.id;
      const uriGenerator = ctx.external.uri ?? ((id3) => id3);
      if (externalId) {
        return { ref: uriGenerator(externalId) };
      }
      const id2 = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
      entry[1].defId = id2;
      return { defId: id2, ref: `${uriGenerator("__shared")}#/${defsSegment}/${encodeJSONPointerSegment(id2)}` };
    }
    const uriPrefix = `#`;
    const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
    if (entry[1] === root && !entry[1].schema.id) {
      return { ref: uriPrefix };
    }
    const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
    return { defId, ref: defUriPrefix + encodeJSONPointerSegment(defId) };
  };
  const extractToDef = (entry) => {
    if (entry[1].schema.$ref) {
      return;
    }
    const seen = entry[1];
    const { ref, defId } = makeURI(entry);
    seen.def = { ...seen.schema };
    if (defId)
      seen.defId = defId;
    const schema2 = seen.schema;
    for (const key2 in schema2) {
      delete schema2[key2];
    }
    schema2.$ref = ref;
  };
  if (ctx.cycles === "throw") {
    for (const entry of ctx.seen.entries()) {
      const seen = entry[1];
      if (seen.cycle) {
        throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
      }
    }
  }
  for (const entry of ctx.seen.entries()) {
    const seen = entry[1];
    if (schema === entry[0]) {
      extractToDef(entry);
      continue;
    }
    if (ctx.external) {
      const ext = ctx.external.registry.get(entry[0])?.id;
      if (schema !== entry[0] && ext) {
        extractToDef(entry);
        continue;
      }
    }
    const id2 = ctx.metadataRegistry.get(entry[0])?.id;
    if (id2) {
      extractToDef(entry);
      continue;
    }
    if (seen.cycle) {
      extractToDef(entry);
      continue;
    }
    if (seen.count > 1) {
      if (ctx.reused === "ref") {
        extractToDef(entry);
      }
    }
  }
  if (ctx.external)
    ctx.sharedDefsExtractedFor = ctx.external;
}
function compactTypeUnion(schema) {
  const options = schema.anyOf;
  if (!Array.isArray(options) || options.length === 0 || schema.type !== void 0)
    return;
  const types = [];
  for (const option of options) {
    if (!option || typeof option !== "object")
      return;
    compactTypeUnion(option);
    const keys = Object.keys(option);
    if (keys.length !== 1 || keys[0] !== "type")
      return;
    const type = option.type;
    for (const member of Array.isArray(type) ? type : [type]) {
      if (typeof member !== "string")
        return;
      if (!types.includes(member))
        types.push(member);
    }
  }
  delete schema.anyOf;
  schema.type = types.length === 1 ? types[0] : types;
}
var FOLDABLE_KEYS = /* @__PURE__ */ new Set(["type", "properties", "required", "additionalProperties"]);
var UNION_KEYS = ["oneOf", "anyOf"];
function undeclaredConstraint(member) {
  const extra = member.additionalProperties;
  if (extra === void 0 || extra === false || typeof extra !== "object" || extra === null)
    return null;
  return Object.keys(extra).length ? extra : null;
}
function foldObjects(members2) {
  const objects = [];
  for (const member of members2) {
    if (typeof member !== "object" || member.type !== "object")
      return null;
    for (const key2 in member) {
      if (!FOLDABLE_KEYS.has(key2))
        return null;
    }
    objects.push(member);
  }
  const properties = {};
  const required2 = /* @__PURE__ */ new Set();
  for (const object2 of objects) {
    for (const key2 in object2.properties) {
      if (Object.prototype.hasOwnProperty.call(properties, key2))
        continue;
      const parts = [];
      for (const other of objects) {
        const part = other.properties?.[key2] ?? undeclaredConstraint(other);
        if (part === null || part === void 0)
          continue;
        if (!parts.some((seen) => JSON.stringify(seen) === JSON.stringify(part)))
          parts.push(part);
      }
      const merged = parts.length === 1 ? parts[0] : foldObjects(parts) ?? { allOf: parts };
      assignProp(properties, key2, merged);
    }
    for (const key2 of object2.required ?? [])
      required2.add(key2);
  }
  const folded = { type: "object", properties };
  if (required2.size)
    folded.required = [...required2];
  if (objects.every((object2) => object2.additionalProperties === false)) {
    folded.additionalProperties = false;
  } else {
    const constraints = [];
    for (const object2 of objects) {
      const constraint = undeclaredConstraint(object2);
      if (constraint && !constraints.some((seen) => JSON.stringify(seen) === JSON.stringify(constraint)))
        constraints.push(constraint);
    }
    if (constraints.length === 1)
      folded.additionalProperties = constraints[0];
    else if (constraints.length > 1)
      folded.additionalProperties = { allOf: constraints };
  }
  return folded;
}
function foldIntersection(json) {
  const allOf = json.allOf;
  if (!Array.isArray(allOf) || allOf.length < 2)
    return;
  for (const key2 of FOLDABLE_KEYS)
    if (key2 in json)
      return;
  const unions = allOf.filter((m) => UNION_KEYS.some((k) => Array.isArray(m[k])));
  let folded = null;
  if (!unions.length) {
    folded = foldObjects(allOf);
  } else {
    const union2 = unions[0];
    const keyword = UNION_KEYS.find((k) => Array.isArray(union2[k]));
    if (Object.keys(union2).length !== 1)
      return;
    const rest = allOf.filter((m) => m !== union2);
    const branches = union2[keyword].map((branch) => foldObjects([...rest, branch]));
    if (branches.some((b) => !b))
      return;
    folded = { [keyword]: branches };
  }
  if (!folded)
    return;
  delete json.allOf;
  assignProps(json, folded);
}
function finalize(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  const flattenRef = (zodSchema) => {
    const seen = ctx.seen.get(zodSchema);
    if (seen.ref === null)
      return;
    const schema2 = seen.def ?? seen.schema;
    const _cached = { ...schema2 };
    const ref = seen.ref;
    seen.ref = null;
    if (ref) {
      flattenRef(ref);
      const refSeen = ctx.seen.get(ref);
      const refSchema = refSeen.schema;
      if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
        schema2.allOf = schema2.allOf ?? [];
        schema2.allOf.push(refSchema);
      } else {
        assignProps(schema2, refSchema);
      }
      assignProps(schema2, _cached);
      const isParentRef = zodSchema._zod.parent === ref;
      if (isParentRef) {
        for (const key2 in schema2) {
          if (key2 === "$ref" || key2 === "allOf")
            continue;
          if (!(key2 in _cached)) {
            delete schema2[key2];
          }
        }
      }
      if (refSchema.$ref && refSeen.def) {
        for (const key2 in schema2) {
          if (key2 === "$ref" || key2 === "allOf")
            continue;
          if (key2 in refSeen.def && JSON.stringify(schema2[key2]) === JSON.stringify(refSeen.def[key2])) {
            delete schema2[key2];
          }
        }
      }
    }
    const parent = zodSchema._zod.parent;
    if (parent && parent !== ref) {
      flattenRef(parent);
      const parentSeen = ctx.seen.get(parent);
      if (parentSeen?.schema.$ref) {
        schema2.$ref = parentSeen.schema.$ref;
        if (parentSeen.def) {
          for (const key2 in schema2) {
            if (key2 === "$ref" || key2 === "allOf")
              continue;
            if (key2 in parentSeen.def && JSON.stringify(schema2[key2]) === JSON.stringify(parentSeen.def[key2])) {
              delete schema2[key2];
            }
          }
        }
      }
    }
    ctx.override({
      zodSchema,
      jsonSchema: schema2,
      path: seen.path ?? []
    });
  };
  if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
    for (const entry of [...ctx.seen.entries()].reverse()) {
      flattenRef(entry[0]);
    }
    if (ctx.target !== "openapi-3.0") {
      for (const entry of ctx.seen.entries()) {
        compactTypeUnion(entry[1].def ?? entry[1].schema);
      }
    }
    for (const rewrite of ctx.deferred)
      rewrite();
    if (ctx.intersections.length) {
      const carriers = /* @__PURE__ */ new Map();
      for (const seen of ctx.seen.values()) {
        for (const json of [seen.schema, seen.def]) {
          const allOf = json?.allOf;
          if (!Array.isArray(allOf))
            continue;
          const existing = carriers.get(allOf);
          if (existing)
            existing.push(json);
          else
            carriers.set(allOf, [json]);
        }
      }
      for (const allOf of ctx.intersections) {
        for (const json of carriers.get(allOf) ?? [])
          foldIntersection(json);
      }
    }
  }
  const result = {};
  if (ctx.target === "draft-2020-12") {
    result.$schema = "https://json-schema.org/draft/2020-12/schema";
  } else if (ctx.target === "draft-07") {
    result.$schema = "http://json-schema.org/draft-07/schema#";
  } else if (ctx.target === "draft-04") {
    result.$schema = "http://json-schema.org/draft-04/schema#";
  } else if (ctx.target === "openapi-3.0") {
  } else {
  }
  if (ctx.external?.uri) {
    const id2 = ctx.external.registry.get(schema)?.id;
    if (!id2)
      throw new Error("Schema is missing an `id` property");
    result.$id = ctx.external.uri(id2);
  }
  assignProps(result, root.defId ? root.schema : root.def ?? root.schema);
  const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
  if (rootMetaId !== void 0 && result.id === rootMetaId)
    delete result.id;
  const defs = ctx.external?.defs ?? {};
  if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
    for (const entry of ctx.seen.entries()) {
      const seen = entry[1];
      if (seen.def && seen.defId) {
        if (seen.def.id === seen.defId)
          delete seen.def.id;
        assignProp(defs, seen.defId, seen.def);
      }
    }
  }
  if (ctx.external)
    ctx.sharedEmitDoneFor = ctx.external;
  if (ctx.external) {
  } else {
    if (Object.keys(defs).length > 0) {
      if (ctx.target === "draft-2020-12") {
        result.$defs = defs;
      } else {
        result.definitions = defs;
      }
    }
  }
  try {
    const finalized = JSON.parse(JSON.stringify(result));
    Object.defineProperty(finalized, "~standard", {
      value: {
        ...schema["~standard"],
        jsonSchema: {
          input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
          output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
        }
      },
      enumerable: false,
      writable: false
    });
    return finalized;
  } catch (_err) {
    throw new Error("Error converting schema to JSON.");
  }
}
function isTransforming(_schema, _ctx) {
  const ctx = _ctx ?? { seen: /* @__PURE__ */ new Set() };
  if (ctx.seen.has(_schema))
    return false;
  ctx.seen.add(_schema);
  const def = _schema._zod.def;
  if (def.type === "transform")
    return true;
  if (def.type === "array")
    return isTransforming(def.element, ctx);
  if (def.type === "set")
    return isTransforming(def.valueType, ctx);
  if (def.type === "lazy")
    return isTransforming(def.getter(), ctx);
  if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault" || def.type === "catch") {
    return isTransforming(def.innerType, ctx);
  }
  if (def.type === "intersection") {
    return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
  }
  if (def.type === "record" || def.type === "map") {
    return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
  }
  if (def.type === "pipe") {
    if (_schema._zod.traits.has("$ZodCodec"))
      return true;
    return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
  }
  if (def.type === "object") {
    for (const key2 in def.shape) {
      if (isTransforming(def.shape[key2], ctx))
        return true;
    }
    return false;
  }
  if (def.type === "union") {
    for (const option of def.options) {
      if (isTransforming(option, ctx))
        return true;
    }
    return false;
  }
  if (def.type === "tuple") {
    for (const item of def.items) {
      if (isTransforming(item, ctx))
        return true;
    }
    if (def.rest && isTransforming(def.rest, ctx))
      return true;
    return false;
  }
  return false;
}
var createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
  const { libraryOptions, target } = params ?? {};
  const ctx = initializeContext({ ...libraryOptions ?? {}, target, io, processors });
  processSchema(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
};

// ../../orchestrator/node_modules/zod/v4/core/json-schema-processors.js
var narrowMin = (agg, key2, value) => {
  if (agg[key2] === void 0 || value > agg[key2])
    agg[key2] = value;
};
var narrowMax = (agg, key2, value) => {
  if (agg[key2] === void 0 || value < agg[key2])
    agg[key2] = value;
};
var narrowBoth = (agg, value) => {
  narrowMin(agg, "minimum", value);
  narrowMax(agg, "maximum", value);
};
var addDivisor = (agg, value) => {
  agg.multipleOf ?? (agg.multipleOf = []);
  if (!agg.multipleOf.includes(value))
    agg.multipleOf.push(value);
};
var addPattern = (agg, pattern2) => {
  agg.patterns ?? (agg.patterns = /* @__PURE__ */ new Set());
  agg.patterns.add(pattern2);
};
var intersectMime = (agg, mime) => {
  agg.mime = agg.mime ? agg.mime.filter((m) => mime.includes(m)) : [...mime];
};
var setFormat = (agg, format) => {
  agg.format = format;
  if (format.includes("int"))
    agg.isInt = true;
};
var minContributor = (agg, def) => narrowMin(agg, "minimum", def.minimum);
var maxContributor = (agg, def) => narrowMax(agg, "maximum", def.maximum);
var formatContributor = (ranges) => (agg, def) => {
  setFormat(agg, def.format);
  const [minimum, maximum] = ranges[def.format];
  narrowMin(agg, "minimum", minimum);
  narrowMax(agg, "maximum", maximum);
};
var contributors = {
  greater_than: (agg, def) => narrowMin(agg, def.inclusive ? "minimum" : "exclusiveMinimum", def.value),
  less_than: (agg, def) => narrowMax(agg, def.inclusive ? "maximum" : "exclusiveMaximum", def.value),
  multiple_of: (agg, def) => addDivisor(agg, def.value),
  number_format: formatContributor(NUMBER_FORMAT_RANGES),
  bigint_format: formatContributor(BIGINT_FORMAT_RANGES),
  min_length: minContributor,
  max_length: maxContributor,
  length_equals: (agg, def) => narrowBoth(agg, def.length),
  min_size: minContributor,
  max_size: maxContributor,
  size_equals: (agg, def) => narrowBoth(agg, def.size),
  string_format: (agg, def) => {
    setFormat(agg, def.format);
    if (def.pattern)
      addPattern(agg, def.pattern);
    if (def.format === "base64" || def.format === "base64url")
      agg.contentEncoding = def.format;
    if (def.local || def.precision === -1)
      agg.laxFormat = true;
  },
  mime_type: (agg, def) => intersectMime(agg, def.mime)
};
function aggregateChecks(schema) {
  const agg = {};
  const def = schema._zod.def;
  const list = schema._zod.traits.has("$ZodCheck") ? [schema, ...def.checks ?? []] : def.checks ?? [];
  for (const ch of list)
    contributors[ch._zod.def.check]?.(agg, ch._zod.def);
  const bag = schema._zod.bag;
  if (bag.minimum !== void 0)
    narrowMin(agg, "minimum", bag.minimum);
  if (bag.exclusiveMinimum !== void 0)
    narrowMin(agg, "exclusiveMinimum", bag.exclusiveMinimum);
  if (bag.maximum !== void 0)
    narrowMax(agg, "maximum", bag.maximum);
  if (bag.exclusiveMaximum !== void 0)
    narrowMax(agg, "exclusiveMaximum", bag.exclusiveMaximum);
  if (bag.multipleOf !== void 0)
    addDivisor(agg, bag.multipleOf);
  if (bag.format !== void 0) {
    agg.format ?? (agg.format = bag.format);
    if (bag.format.includes("int"))
      agg.isInt = true;
  }
  if (bag.mime)
    intersectMime(agg, bag.mime);
  for (const pattern2 of bag.patterns ?? [])
    addPattern(agg, pattern2);
  return agg;
}
var formatMap = {
  guid: "uuid",
  url: "uri",
  datetime: "date-time",
  json_string: "json-string",
  regex: ""
  // do not set
};
var exactPatterns = /* @__PURE__ */ new Map([
  [base64Charset, base64],
  [base64urlCharset, base64url]
]);
var exactPattern = (p) => exactPatterns.get(p) ?? p;
var stringProcessor = (schema, ctx, _json, _params) => {
  const json = _json;
  json.type = "string";
  const { minimum, maximum, format, patterns, contentEncoding, laxFormat } = aggregateChecks(schema);
  if (typeof minimum === "number")
    json.minLength = minimum;
  if (typeof maximum === "number")
    json.maxLength = maximum;
  if (format) {
    json.format = formatMap[format] ?? format;
    if (json.format === "")
      delete json.format;
    if (format === "time" || laxFormat) {
      delete json.format;
    }
  }
  if (contentEncoding)
    json.contentEncoding = contentEncoding;
  if (patterns && patterns.size > 0) {
    const patternList = [...patterns].map(exactPattern);
    if (patternList.length === 1)
      json.pattern = patternList[0].source;
    else if (patternList.length > 1) {
      json.allOf = [
        ...patternList.map((regex) => ({
          ...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
          pattern: regex.source
        }))
      ];
    }
  }
};
var numberProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const { minimum, maximum, multipleOf, exclusiveMaximum, exclusiveMinimum, isInt } = aggregateChecks(schema);
  json.type = isInt ? "integer" : "number";
  const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
  const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
  const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
  if (exMin) {
    if (legacy) {
      json.minimum = exclusiveMinimum;
      json.exclusiveMinimum = true;
    } else {
      json.exclusiveMinimum = exclusiveMinimum;
    }
  } else if (typeof minimum === "number") {
    json.minimum = minimum;
  }
  if (exMax) {
    if (legacy) {
      json.maximum = exclusiveMaximum;
      json.exclusiveMaximum = true;
    } else {
      json.exclusiveMaximum = exclusiveMaximum;
    }
  } else if (typeof maximum === "number") {
    json.maximum = maximum;
  }
  if (multipleOf) {
    const divisors = /* @__PURE__ */ new Set();
    for (const divisor of multipleOf) {
      if (Number.isFinite(divisor) && divisor !== 0)
        divisors.add(Math.abs(divisor));
      else
        handleUnrepresentable(schema, ctx, json, params, `A multipleOf divisor of ${divisor} cannot be represented in JSON Schema`);
    }
    const [first, ...rest] = divisors;
    if (first !== void 0)
      json.multipleOf = first;
    if (rest.length)
      json.allOf = [...json.allOf ?? [], ...rest.map((m) => ({ multipleOf: m }))];
  }
};
var booleanProcessor = (_schema, _ctx, json, _params) => {
  json.type = "boolean";
};
var bigintProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "BigInt cannot be represented in JSON Schema");
};
var symbolProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Symbols cannot be represented in JSON Schema");
};
var nullProcessor = (_schema, ctx, json, _params) => {
  if (ctx.target === "openapi-3.0") {
    json.type = "string";
    json.nullable = true;
    json.enum = [null];
  } else {
    json.type = "null";
  }
};
var undefinedProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Undefined cannot be represented in JSON Schema");
};
var voidProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Void cannot be represented in JSON Schema");
};
var neverProcessor = (_schema, _ctx, json, _params) => {
  json.not = {};
};
var anyProcessor = (_schema, _ctx, _json, _params) => {
};
var unknownProcessor = (_schema, _ctx, _json, _params) => {
};
var dateProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Date cannot be represented in JSON Schema");
};
var enumProcessor = (schema, _ctx, json, _params) => {
  const def = schema._zod.def;
  const values = getEnumValues(def.entries);
  if (values.length === 0) {
    json.not = {};
    return;
  }
  if (values.every((v) => typeof v === "number"))
    json.type = "number";
  if (values.every((v) => typeof v === "string"))
    json.type = "string";
  json.enum = values;
};
var literalProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  if (def.values.length === 0) {
    json.not = {};
    return;
  }
  const vals = [];
  for (const val of def.values) {
    if (val === void 0) {
      if (handleUnrepresentable(schema, ctx, json, params, "Literal `undefined` cannot be represented in JSON Schema"))
        return;
    } else if (typeof val === "bigint") {
      if (handleUnrepresentable(schema, ctx, json, params, "BigInt literals cannot be represented in JSON Schema"))
        return;
      vals.push(Number(val));
    } else {
      vals.push(val);
    }
  }
  if (vals.length === 0) {
  } else if (vals.length === 1) {
    const val = vals[0];
    json.type = val === null ? "null" : typeof val;
    if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") {
      json.enum = [val];
    } else {
      json.const = val;
    }
  } else {
    if (vals.every((v) => typeof v === "number"))
      json.type = "number";
    if (vals.every((v) => typeof v === "string"))
      json.type = "string";
    if (vals.every((v) => typeof v === "boolean"))
      json.type = "boolean";
    if (vals.every((v) => v === null))
      json.type = "null";
    json.enum = vals;
  }
};
var nanProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "NaN cannot be represented in JSON Schema");
};
var templateLiteralProcessor = (schema, _ctx, json, _params) => {
  const _json = json;
  const pattern2 = schema._zod.pattern;
  if (!pattern2)
    throw new Error("Pattern not found in template literal");
  _json.type = "string";
  _json.pattern = pattern2.source;
};
var fileProcessor = (schema, _ctx, json, _params) => {
  const _json = json;
  _json.type = "string";
  _json.format = "binary";
  _json.contentEncoding = "binary";
  const { minimum, maximum, mime } = aggregateChecks(schema);
  if (minimum !== void 0)
    _json.minLength = minimum;
  if (maximum !== void 0)
    _json.maxLength = maximum;
  if (!mime)
    return;
  if (mime.length === 0)
    _json.not = {};
  else if (mime.length === 1)
    _json.contentMediaType = mime[0];
  else
    _json.anyOf = mime.map((m) => ({ contentMediaType: m }));
};
var successProcessor = (_schema, _ctx, json, _params) => {
  json.type = "boolean";
};
var customProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Custom types cannot be represented in JSON Schema");
};
var functionProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Function types cannot be represented in JSON Schema");
};
var transformProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Transforms cannot be represented in JSON Schema");
};
var mapProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Map cannot be represented in JSON Schema");
};
var setProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Set cannot be represented in JSON Schema");
};
var arrayProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  const { minimum, maximum } = aggregateChecks(schema);
  if (typeof minimum === "number")
    json.minItems = minimum;
  if (typeof maximum === "number")
    json.maxItems = maximum;
  json.type = "array";
  json.items = processSchema(def.element, ctx, {
    ...params,
    path: [...params.path, "items"]
  });
};
function inputOptin(schema) {
  const def = schema._zod.def;
  if (def.type === "pipe" && def.in._zod.traits.has("$ZodTransform")) {
    return inputOptin(def.out);
  }
  if (def.type === "catch") {
    return inputOptin(def.innerType);
  }
  return schema._zod.optin;
}
var objectProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  const shape = def.shape;
  const symbolKeys = Object.getOwnPropertySymbols(shape);
  if (symbolKeys.length && handleUnrepresentable(schema, ctx, json, params, "Symbol keys cannot be represented in JSON Schema")) {
    return;
  }
  json.type = "object";
  json.properties = {};
  for (const key2 in shape) {
    assignProp(json.properties, key2, processSchema(shape[key2], ctx, {
      ...params,
      path: [...params.path, "properties", key2]
    }));
  }
  const requiredKeys = [];
  for (const key2 of Object.keys(shape)) {
    const field = def.shape[key2];
    if (ctx.io === "input" ? inputOptin(field) === void 0 : field._zod.optout === void 0) {
      requiredKeys.push(key2);
    }
  }
  if (requiredKeys.length > 0) {
    json.required = requiredKeys;
  }
  if (def.catchall?._zod.def.type === "never") {
    json.additionalProperties = false;
  } else if (!def.catchall) {
    if (ctx.io === "output")
      json.additionalProperties = false;
  } else if (def.catchall) {
    json.additionalProperties = processSchema(def.catchall, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
};
var unionProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const isExclusive = def.inclusive === false;
  const options = def.options.map((x, i) => processSchema(x, ctx, {
    ...params,
    path: [...params.path, isExclusive ? "oneOf" : "anyOf", i]
  }));
  if (isExclusive) {
    json.oneOf = options;
  } else {
    json.anyOf = options;
  }
};
var intersectionProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const a = processSchema(def.left, ctx, {
    ...params,
    path: [...params.path, "allOf", 0]
  });
  const b = processSchema(def.right, ctx, {
    ...params,
    path: [...params.path, "allOf", 1]
  });
  const isSimpleIntersection = (val) => "allOf" in val && Object.keys(val).length === 1;
  const allOf = [
    ...isSimpleIntersection(a) ? a.allOf : [a],
    ...isSimpleIntersection(b) ? b.allOf : [b]
  ];
  json.allOf = allOf;
  ctx.intersections.push(allOf);
};
var tupleProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  json.type = "array";
  const prefixPath = ctx.target === "draft-2020-12" ? "prefixItems" : "items";
  const restPath = ctx.target === "draft-2020-12" ? "items" : ctx.target === "openapi-3.0" ? "items" : "additionalItems";
  const prefixItems = def.items.map((x, i) => processSchema(x, ctx, {
    ...params,
    path: [...params.path, prefixPath, i]
  }));
  const rest = def.rest ? processSchema(def.rest, ctx, {
    ...params,
    path: [...params.path, restPath, ...ctx.target === "openapi-3.0" ? [def.items.length] : []]
  }) : null;
  let minItems = def.items.length;
  while (minItems > 0) {
    const item = def.items[minItems - 1];
    const optional2 = ctx.io === "input" ? inputOptin(item) !== void 0 : item._zod.optout === "optional";
    if (!optional2)
      break;
    minItems--;
  }
  const maxItems = def.items.length;
  const isClosed2 = !def.rest;
  if (ctx.target === "draft-2020-12") {
    json.prefixItems = prefixItems;
    if (isClosed2) {
      json.items = false;
    } else if (rest) {
      json.items = rest;
    }
    if (minItems > 0)
      json.minItems = minItems;
    if (isClosed2)
      json.maxItems = maxItems;
  } else if (ctx.target === "openapi-3.0") {
    json.items = {
      anyOf: prefixItems
    };
    if (rest) {
      json.items.anyOf.push(rest);
    }
    if (minItems > 0)
      json.minItems = minItems;
    if (isClosed2)
      json.maxItems = maxItems;
  } else {
    json.items = prefixItems;
    if (isClosed2) {
      json.additionalItems = false;
    } else if (rest) {
      json.additionalItems = rest;
    }
    if (minItems > 0)
      json.minItems = minItems;
    if (isClosed2)
      json.maxItems = maxItems;
  }
  const { minimum, maximum } = aggregateChecks(schema);
  if (typeof minimum === "number")
    json.minItems = minimum;
  if (typeof maximum === "number")
    json.maxItems = maximum;
};
function stringifyKeyNames(bySchema, json, visited) {
  if (json.$ref) {
    if (visited.has(json))
      return json;
    visited.add(json);
    const def = bySchema.get(json)?.def;
    if (!def)
      return json;
    const inlined = stringifyKeyNames(bySchema, def, visited);
    return inlined === def ? json : inlined;
  }
  for (const keyword of ["anyOf", "oneOf"]) {
    const branches = json[keyword];
    if (!Array.isArray(branches))
      continue;
    const mapped = branches.map((branch) => stringifyKeyNames(bySchema, branch, visited));
    if (mapped.some((branch, i) => branch !== branches[i]))
      json = { ...json, [keyword]: mapped };
  }
  const types = Array.isArray(json.type) ? json.type : [json.type];
  const numericType = !types.includes("string") && types.some((t) => t === "number" || t === "integer");
  const values = json.enum ?? (json.const !== void 0 ? [json.const] : void 0);
  if (!numericType && !values?.some((v) => typeof v === "number"))
    return json;
  const { minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf, format, id: id2, ...rest } = json;
  if (rest.enum)
    rest.enum = rest.enum.map((v) => typeof v === "number" ? String(v) : v);
  else if (typeof rest.const === "number")
    rest.const = String(rest.const);
  if (!numericType)
    return rest;
  rest.type = "string";
  if (!values)
    rest.pattern = (types.includes("number") ? number : integer).source;
  return rest;
}
var pendingRecords = /* @__PURE__ */ new WeakMap();
function rewriteKeyNames(ctx) {
  const bySchema = /* @__PURE__ */ new Map();
  for (const entry of ctx.seen.values()) {
    if (entry.def && !bySchema.has(entry.schema))
      bySchema.set(entry.schema, entry);
  }
  const rewrites = /* @__PURE__ */ new Map();
  for (const record of pendingRecords.get(ctx) ?? []) {
    const seen = ctx.seen.get(record);
    const names = (seen?.def ?? seen?.schema)?.propertyNames;
    if (!names || names === true || rewrites.has(names))
      continue;
    const rewritten = stringifyKeyNames(bySchema, names, /* @__PURE__ */ new Set());
    if (rewritten !== names)
      rewrites.set(names, rewritten);
  }
  if (!rewrites.size)
    return;
  for (const entry of ctx.seen.values()) {
    for (const carrier of [entry.schema, entry.def]) {
      const rewritten = carrier && rewrites.get(carrier.propertyNames);
      if (rewritten)
        carrier.propertyNames = rewritten;
    }
  }
}
var recordProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  json.type = "object";
  const keyType = def.keyType;
  const patterns = aggregateChecks(keyType).patterns;
  if (def.mode === "loose" && patterns && patterns.size > 0) {
    const valueSchema = processSchema(def.valueType, ctx, {
      ...params,
      path: [...params.path, "patternProperties", "*"]
    });
    json.patternProperties = {};
    for (const pattern2 of patterns) {
      assignProp(json.patternProperties, exactPattern(pattern2).source, valueSchema);
    }
  } else {
    if (ctx.target === "draft-07" || ctx.target === "draft-2020-12") {
      json.propertyNames = processSchema(def.keyType, ctx, {
        ...params,
        path: [...params.path, "propertyNames"]
      });
      let pending = pendingRecords.get(ctx);
      if (!pending) {
        pending = [];
        pendingRecords.set(ctx, pending);
        ctx.deferred.push(() => rewriteKeyNames(ctx));
      }
      pending.push(schema);
    }
    json.additionalProperties = processSchema(def.valueType, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
  const keyValues = keyType._zod.values;
  const omittableOnInput = ctx.io === "input" && inputOptin(def.valueType) !== void 0;
  if (keyValues && !def.partial && !omittableOnInput) {
    const validKeyValues = [...keyValues].filter((v) => typeof v === "string" || typeof v === "number");
    if (validKeyValues.length > 0) {
      json.required = validKeyValues.map(String);
    }
  }
};
var nullableProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const inner = processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  if (ctx.target === "openapi-3.0") {
    seen.ref = def.innerType;
    json.nullable = true;
  } else {
    json.anyOf = [inner, { type: "null" }];
  }
};
var nonoptionalProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};
var UNREPRESENTABLE_DEFAULT = /* @__PURE__ */ Symbol();
function serializeDefaultValue(value, schema, ctx, json, params) {
  let unrepresentable = false;
  const serialized = JSON.stringify(value, (_, val) => {
    if (typeof val !== "bigint")
      return val;
    unrepresentable = true;
    return null;
  });
  if (!unrepresentable)
    return JSON.parse(serialized);
  handleUnrepresentable(schema, ctx, json, params, "BigInt defaults cannot be represented in JSON Schema");
  return UNREPRESENTABLE_DEFAULT;
}
var defaultProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
  if (value !== UNREPRESENTABLE_DEFAULT)
    json.default = value;
};
var prefaultProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  if (ctx.io !== "input")
    return;
  const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
  if (value !== UNREPRESENTABLE_DEFAULT)
    json._prefault = value;
};
var catchProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  let catchValue;
  try {
    catchValue = def.catchValue(void 0);
  } catch {
    handleUnrepresentable(schema, ctx, json, params, "Dynamic catch values are not supported in JSON Schema");
    return;
  }
  json.default = catchValue;
};
var pipeProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  const inIsTransform = def.in._zod.traits.has("$ZodTransform");
  const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
  processSchema(innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = innerType;
};
var readonlyProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  json.readOnly = true;
};
var promiseProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};
var optionalProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};
var lazyProcessor = (schema, ctx, _json, params) => {
  const innerType = schema._zod.innerType;
  processSchema(innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = innerType;
};
var allProcessors = {
  string: stringProcessor,
  number: numberProcessor,
  boolean: booleanProcessor,
  bigint: bigintProcessor,
  symbol: symbolProcessor,
  null: nullProcessor,
  undefined: undefinedProcessor,
  void: voidProcessor,
  never: neverProcessor,
  any: anyProcessor,
  unknown: unknownProcessor,
  date: dateProcessor,
  enum: enumProcessor,
  literal: literalProcessor,
  nan: nanProcessor,
  template_literal: templateLiteralProcessor,
  file: fileProcessor,
  success: successProcessor,
  custom: customProcessor,
  function: functionProcessor,
  transform: transformProcessor,
  map: mapProcessor,
  set: setProcessor,
  array: arrayProcessor,
  object: objectProcessor,
  union: unionProcessor,
  intersection: intersectionProcessor,
  tuple: tupleProcessor,
  record: recordProcessor,
  nullable: nullableProcessor,
  nonoptional: nonoptionalProcessor,
  default: defaultProcessor,
  prefault: prefaultProcessor,
  catch: catchProcessor,
  pipe: pipeProcessor,
  readonly: readonlyProcessor,
  promise: promiseProcessor,
  optional: optionalProcessor,
  lazy: lazyProcessor
};
function toJSONSchema(input, params) {
  if ("_idmap" in input) {
    const registry2 = input;
    const ctx2 = initializeContext({ ...params, processors: allProcessors });
    const defs = {};
    for (const entry of registry2._idmap.entries()) {
      const [_, schema] = entry;
      processSchema(schema, ctx2);
    }
    const schemas = {};
    const external = {
      registry: registry2,
      uri: params?.uri,
      defs
    };
    ctx2.external = external;
    for (const entry of registry2._idmap.entries()) {
      const [key2, schema] = entry;
      extractDefs(ctx2, schema);
      assignProp(schemas, key2, finalize(ctx2, schema));
    }
    if (Object.keys(defs).length > 0) {
      const defsSegment = ctx2.target === "draft-2020-12" ? "$defs" : "definitions";
      schemas.__shared = {
        [defsSegment]: defs
      };
    }
    return { schemas };
  }
  const ctx = initializeContext({ ...params, processors: allProcessors });
  processSchema(input, ctx);
  extractDefs(ctx, input);
  return finalize(ctx, input);
}

// ../../orchestrator/node_modules/zod/v4/mini/schemas.js
var ZodMiniType = /* @__PURE__ */ $constructor("ZodMiniType", (inst, def) => {
  if (!inst._zod)
    throw new Error("Uninitialized schema in ZodMiniType.");
  $ZodType.init(inst, def);
  inst.def = def;
  inst.type = def.type;
}, {
  // `with` is an alias for `check`: the same function object, not a wrapper.
  get with() {
    return this.check;
  },
  set with(value) {
    own(this, "with", value);
  },
  parse(data, params) {
    return parse(this, data, params, { callee: this.parse });
  },
  parseAsync(data, params) {
    return parseAsync(this, data, params, { callee: this.parseAsync });
  },
  safeParse(data, params) {
    return safeParse(this, data, params);
  },
  safeParseAsync(data, params) {
    return safeParseAsync(this, data, params);
  },
  check(...checks) {
    const def = this.def;
    return this.clone({
      ...def,
      checks: [
        ...def.checks ?? [],
        ...checks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
      ]
    }, { parent: true });
  },
  clone(_def, params) {
    return clone(this, _def, params);
  },
  brand() {
    return this;
  },
  register(reg, meta2) {
    reg.add(this, meta2);
    return this;
  },
  apply(fn, ...args) {
    return args.length === 0 ? fn(this) : fn(this, ...args);
  }
});
var ZodMiniString = /* @__PURE__ */ $constructor("ZodMiniString", (inst, def) => {
  $ZodString.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function string2(params) {
  return _string(ZodMiniString, params);
}
var ZodMiniNumber = /* @__PURE__ */ $constructor("ZodMiniNumber", (inst, def) => {
  $ZodNumber.init(inst, def);
  ZodMiniType.init(inst, def);
});
var ZodMiniNumberFormat = /* @__PURE__ */ $constructor("ZodMiniNumberFormat", (inst, def) => {
  $ZodNumberFormat.init(inst, def);
  ZodMiniNumber.init(inst, def);
});
function int(params) {
  return _int(ZodMiniNumberFormat, params);
}
var ZodMiniBoolean = /* @__PURE__ */ $constructor("ZodMiniBoolean", (inst, def) => {
  $ZodBoolean.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function boolean2(params) {
  return _boolean(ZodMiniBoolean, params);
}
var ZodMiniUnknown = /* @__PURE__ */ $constructor("ZodMiniUnknown", (inst, def) => {
  $ZodUnknown.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function unknown() {
  return _unknown(ZodMiniUnknown);
}
var ZodMiniNever = /* @__PURE__ */ $constructor("ZodMiniNever", (inst, def) => {
  $ZodNever.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function never(params) {
  return _never(ZodMiniNever, params);
}
var ZodMiniArray = /* @__PURE__ */ $constructor("ZodMiniArray", (inst, def) => {
  $ZodArray.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function array(element, params) {
  return new ZodMiniArray({
    type: "array",
    element,
    ...normalizeParams(params)
  });
}
var ZodMiniObject = /* @__PURE__ */ $constructor("ZodMiniObject", (inst, def) => {
  $ZodObject.init(inst, def);
  ZodMiniType.init(inst, def);
  installLazyProp(inst, "shape", (self) => self._zod.def.shape, false);
});
// @__NO_SIDE_EFFECTS__
function object(shape, params) {
  const def = {
    type: "object",
    shape: shape ?? {},
    ...normalizeParams(params)
  };
  return new ZodMiniObject(def);
}
// @__NO_SIDE_EFFECTS__
function strictObject(shape, params) {
  return new ZodMiniObject({
    type: "object",
    shape,
    catchall: /* @__PURE__ */ never(),
    ...normalizeParams(params)
  });
}
var ZodMiniUnion = /* @__PURE__ */ $constructor("ZodMiniUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function union(options, params) {
  return new ZodMiniUnion({
    type: "union",
    options,
    ...normalizeParams(params)
  });
}
var ZodMiniEnum = /* @__PURE__ */ $constructor("ZodMiniEnum", (inst, def) => {
  $ZodEnum.init(inst, def);
  ZodMiniType.init(inst, def);
  inst.options = [...inst._zod.values];
});
// @__NO_SIDE_EFFECTS__
function _enum(values, params) {
  const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
  return new ZodMiniEnum({
    type: "enum",
    entries,
    ...normalizeParams(params)
  });
}
var ZodMiniLiteral = /* @__PURE__ */ $constructor("ZodMiniLiteral", (inst, def) => {
  $ZodLiteral.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function literal(value, params) {
  return new ZodMiniLiteral({
    type: "literal",
    values: Array.isArray(value) ? value : [value],
    ...normalizeParams(params)
  });
}
var ZodMiniOptional = /* @__PURE__ */ $constructor("ZodMiniOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function optional(innerType) {
  return new ZodMiniOptional({
    type: "optional",
    innerType
  });
}
var ZodMiniNullable = /* @__PURE__ */ $constructor("ZodMiniNullable", (inst, def) => {
  $ZodNullable.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function nullable(innerType) {
  return new ZodMiniNullable({
    type: "nullable",
    innerType
  });
}
var ZodMiniCustom = /* @__PURE__ */ $constructor("ZodMiniCustom", (inst, def) => {
  $ZodCustom.init(inst, def);
  ZodMiniType.init(inst, def);
});
// @__NO_SIDE_EFFECTS__
function refine(fn, _params = {}) {
  return _refine(ZodMiniCustom, fn, _params);
}
var describe2 = describe;

// src/work.ts
import { setImmediate } from "node:timers/promises";
var key = (part) => part.kind + ":" + part.id;
var started = (part) => part.kind === "mission" ? part.startedAt : part.createdAt;
function oldest(a, b) {
  return started(a) - started(b) || a.id.localeCompare(b.id);
}
var SLICE_MS = 20;
var sliceStart = 0;
async function breathe() {
  if (performance.now() - sliceStart < SLICE_MS) return;
  await setImmediate();
  sliceStart = performance.now();
}
async function collect(ctx, seed) {
  if (seed.kind === "task" && (await ctx.kanban.get(seed.id))?.mirror) return;
  const missions = /* @__PURE__ */ new Map();
  const tasks = /* @__PURE__ */ new Map();
  const runners = /* @__PURE__ */ new Set();
  const series = /* @__PURE__ */ new Set();
  const children = /* @__PURE__ */ new Set();
  const handovers = /* @__PURE__ */ new Map();
  const pending = /* @__PURE__ */ new Map([[key(seed), seed]]);
  const enqueue = (kind, id2) => {
    if (id2) pending.set(key({ kind, id: id2 }), { kind, id: id2 });
  };
  const addTasks = (rows) => {
    for (const task of rows) {
      tasks.set(task.id, task);
      if (task.missionId) runners.add(task.missionId);
      enqueue("mission", task.missionId);
    }
  };
  const addSeries = (page, first) => {
    if (!page) return;
    if (first) {
      if (series.has(page.id)) return;
      series.add(page.id);
      enqueue("mission", page.id);
      enqueue("mission", page.pilot?.id);
      if (page.pilot && page.pilot.id !== page.id) handovers.set(page.id, page.pilot.id);
    }
    addTasks(page.tasks.items);
    return page.tasks.next ?? void 0;
  };
  for (const { kind, id: id2 } of pending.values()) {
    if (kind === "mission") {
      let after;
      do {
        await breathe();
        const limit = !after && runners.has(id2) ? 1 : 100;
        const page = await ctx.missions.lineage(id2, { limit, after });
        if (!page) break;
        if (!after) {
          missions.set(id2, page.mission);
          if (page.parent) {
            children.add(id2);
            enqueue("mission", page.parent.id);
          }
        }
        if (!after || after.children) {
          for (const child of page.children.items) enqueue("mission", child.id);
        }
        if (!after || after.tasks) addTasks(page.tasks.items);
        const nextSeries = !after || after.series ? addSeries(page.series, !after) : void 0;
        if (!after && page.mission.taskId && !tasks.has(page.mission.taskId)) {
          enqueue("task", page.mission.taskId);
        }
        after = {
          children: !after || after.children ? page.children.next ?? void 0 : void 0,
          tasks: !after || after.tasks ? page.tasks.next ?? void 0 : void 0,
          series: nextSeries
        };
      } while (after.children || after.tasks || after.series);
    } else {
      let after;
      do {
        await breathe();
        const page = await ctx.kanban.lineage(id2, { limit: 100, after });
        if (!page) break;
        if (!after) {
          addTasks([page.task]);
          enqueue("mission", page.creator?.id);
          if (!page.creator) enqueue("task", page.task.followsTaskId);
        }
        if (!after || after.chain) {
          addTasks(page.chain.items);
        }
        after = {
          chain: !after || after.chain ? page.chain.next ?? void 0 : void 0,
          series: !after || after.series ? addSeries(page.series, !after) : void 0
        };
      } while (after.chain || after.series);
    }
  }
  const parts = [...missions.values(), ...tasks.values()].sort(oldest);
  const roots = parts.filter((p) => p.kind === "mission" && !p.taskId && !children.has(p.id));
  const replacements = new Set(handovers.values());
  const root = roots.find((p) => !replacements.has(p.id)) ?? roots[0] ?? parts.find((p) => p.kind === "task" && !p.followsTaskId) ?? parts[0];
  return root && { root, parts, series: [...series].sort(), handovers, children };
}

// src/jobs.ts
function summarize({ root, parts, series, handovers, children }, questions, approvals) {
  const actions = [];
  const blockers = [];
  const projects = /* @__PURE__ */ new Set();
  const progress = { done: 0, total: 0 };
  let lastOutcome = null;
  let working = false;
  let stopped = false;
  for (const part of parts) {
    if (part.project) projects.add(part.project);
    const source = key(part);
    const title = part.title || part.agent;
    let outcome = part.outcome;
    if (part.kind === "task") {
      progress.total++;
      if (part.status === "DONE") progress.done++;
      if (part.status === "PENDING" || part.status === "IN_PROGRESS") working = true;
      const pending = approvals.filter((a) => a.taskId === part.id);
      for (const a of pending) actions.push({ source, title, kind: a.kind, id: a.id });
      if (!pending.length && part.waitsFor.some((w) => w.kind === "person")) {
        actions.push({ source, title, kind: "person" });
      }
    } else {
      const cards = questions.filter((q) => q.missionId === part.id);
      for (const q of cards) {
        actions.push({ source, kind: q.kind, id: q.id, title: q.plan?.title || q.questions.map((i) => i.question).join(" ") || title });
      }
      if (part.taskId || handovers.has(part.id)) continue;
      const active = part.working || part.waitsFor.length > 0;
      if (active) working = true;
      if (outcome === "needs_decision" && !cards.length) actions.push({ source, title, kind: "decision" });
      if (!outcome && !active && !cards.length) {
        const delegated = children.has(part.id);
        if (part.status === "failed") {
          if (delegated || parts.length === 1) outcome = "no_conclusion";
        } else if (delegated || part.status === "completed") {
          outcome = "done";
        }
      }
    }
    if (outcome) {
      const at = part.kind === "task" ? part.statusChangedAt ?? part.createdAt : part.endedAt ?? part.startedAt;
      const result = { source, title, outcome, reason: part.blockedReason, at };
      if (!lastOutcome || at >= lastOutcome.at) lastOutcome = result;
      if (outcome === "blocked") blockers.push(result);
      if (outcome === "no_conclusion") stopped = true;
    }
  }
  const state = actions.length ? "waiting" : blockers.length ? "blocked" : working ? "working" : stopped || !lastOutcome ? "no_conclusion" : "done";
  return {
    id: key(root),
    title: root.title || parts.find((p) => p.title)?.title || root.agent,
    series,
    projects: [...projects].sort(),
    state,
    progress,
    lastOutcome,
    actions,
    blockers
  };
}
function changedAt(task) {
  return "status_changed_at" in task && typeof task.status_changed_at === "number" ? task.status_changed_at : task.created_at;
}
async function readJobs(ctx, ref, includeParts = false) {
  const questions = await ctx.questions.list({ limit: 500 });
  const approvals = await ctx.approvals.list();
  if (ref) {
    const work = await collect(ctx, ref);
    return work && { ...summarize(work, questions, approvals), ...includeParts && { parts: work.parts } };
  }
  return { jobs: await recentJobs(ctx, questions, approvals) };
}
async function recentJobs(ctx, questions, approvals, keep = () => true) {
  const seeds = [];
  for (const card of questions) seeds.push({ kind: "mission", id: card.missionId });
  for (const approval of approvals) seeds.push({ kind: "task", id: approval.taskId });
  const tasks = async (status) => {
    const recent = status === "BLOCKED" || status === "DONE";
    const rows = await ctx.kanban.list({ status, mirror: false, limit: recent ? void 0 : 25 });
    if (recent) rows.sort((a, b) => changedAt(b) - changedAt(a));
    for (const task of rows.slice(0, 25)) {
      seeds.push({ kind: "task", id: task.id });
    }
  };
  await tasks("IN_PROGRESS");
  await tasks("BLOCKED");
  await tasks("PENDING");
  for (const row of await ctx.missions.list({ limit: 50 })) {
    if (row && typeof row === "object" && "id" in row && typeof row.id === "string") {
      seeds.push({ kind: "mission", id: row.id });
    }
  }
  await tasks("DONE");
  const jobs = [];
  const seen = /* @__PURE__ */ new Set();
  for (const seed of seeds) {
    if (seen.has(key(seed))) continue;
    const work = await collect(ctx, seed);
    if (!work) continue;
    for (const part of work.parts) seen.add(key(part));
    if (!keep(work)) continue;
    jobs.push(summarize(work, questions, approvals));
    if (jobs.length === 20) break;
  }
  return jobs;
}

// src/mcp.ts
var fromMission = object({ auth: object({ kind: literal("api-token"), missionId: string2() }) });
var rpc = object({
  jsonrpc: literal("2.0"),
  id: optional(union([string2(), int()])),
  method: string2(),
  params: optional(unknown())
});
var call = object({ name: string2(), arguments: optional(unknown()) });
function serveMcp(router, path, server2, tools, instructions) {
  router.post(path, async (req, res) => {
    const request = rpc.safeParse(req.body);
    const id2 = request.success ? request.data.id ?? null : null;
    const error = (code, message) => res.json({ jsonrpc: "2.0", id: id2, error: { code, message } });
    const answer2 = (result) => res.json({ jsonrpc: "2.0", id: id2, result });
    if (!request.success) {
      error(-32600, "Invalid request");
      return;
    }
    const { method, params } = request.data;
    if (id2 === null) {
      res.status(202).end();
      return;
    }
    switch (method) {
      case "initialize": {
        const version2 = object({ protocolVersion: string2() }).safeParse(params);
        if (!version2.success) {
          error(-32602, "Invalid parameters");
          return;
        }
        const supported = ["2025-11-25", "2025-06-18", "2025-03-26"];
        const protocolVersion = supported.includes(version2.data.protocolVersion) ? version2.data.protocolVersion : supported[0];
        answer2({
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: server2, version: "0.1.0" },
          ...instructions ? { instructions } : {}
        });
        return;
      }
      case "ping":
        answer2({});
        return;
      case "tools/list":
        answer2({ tools: tools.map((tool2) => tool2.definition) });
        return;
      case "tools/call": {
        const input = call.safeParse(params);
        const result = input.success ? tools.find((tool2) => tool2.definition.name === input.data.name)?.call(input.data.arguments, fromMission.safeParse(req).data?.auth.missionId) : void 0;
        if (!result) {
          error(-32602, "Invalid tool or arguments");
          return;
        }
        answer2(await result);
        return;
      }
      default:
        error(-32601, "Method not found");
    }
  });
}

// src/workstreams/groups.ts
var oneLine = (text2, max) => {
  const line = text2.replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};
function provideMissionGroups(ctx, assign) {
  const workstreams = ctx.sql.prepare(`SELECT w.id, w.title, w.project, w.next_action, w.waiting_on, w.closed_at,
      COUNT(m.id) AS total, COUNT(m.validated_at) AS done,
      COALESCE(SUM(m.weight), 0) AS total_weight, COALESCE(SUM(CASE WHEN m.validated_at IS NOT NULL THEN m.weight END), 0) AS done_weight
    FROM workstream w LEFT JOIN milestone m ON m.workstream_id = w.id
    WHERE w.owner_user_id = ? GROUP BY w.id
    ORDER BY w.closed_at IS NOT NULL, w.closed_at DESC, w.state <> 'active', w.rank, w.created_at LIMIT 1000`);
  const work = ctx.sql.prepare(`SELECT l.workstream_id, l.kind, l.ref FROM link l JOIN workstream w ON w.id = l.workstream_id
    WHERE w.owner_user_id = ? AND l.kind <> 'pull_request' ORDER BY l.created_at DESC LIMIT 10000`);
  return ctx.missionGroups.register({
    assign,
    read({ ownerUserId }) {
      const links = /* @__PURE__ */ new Map();
      for (const { workstream_id: id2, kind, ref } of work.all(ownerUserId)) links.set(id2, [...links.get(id2) ?? [], { kind, ref }]);
      return workstreams.all(ownerUserId).map((row) => {
        const note = oneLine(row.next_action ?? row.waiting_on ?? "", 500);
        return {
          id: row.id,
          title: oneLine(row.title, 200),
          project: row.project || null,
          note: note || null,
          closedAt: row.closed_at,
          progress: row.total ? { done: row.done, total: row.total, percent: Math.floor(row.done_weight * 100 / row.total_weight) } : null,
          work: links.get(row.id) ?? []
        };
      });
    }
  });
}

// src/workstreams/types.ts
var WORKSTREAM_STATES = ["queued", "active", "delivered", "dropped"];
var LINK_KINDS = ["task", "mission", "series", "todo", "pull_request"];
var WORKSTREAM_CHANGED = "workstream.changed";
var WorkstreamError = class extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "WorkstreamError";
  }
  code;
};

// src/workstreams/schemas.ts
var id = string2().check(_regex(/^[A-Za-z0-9_-]{1,255}$/));
var text = (max) => string2().check(_trim(), _minLength(1), _maxLength(max));
var clearable = (max, description) => optional(nullable(text(max))).check(describe2(description));
var order = int().check(_gte(0), _lte(1e5));
var REFS = {
  task: /^[A-Za-z0-9_-]{1,255}$/,
  mission: /^[A-Za-z0-9_-]{1,255}$/,
  series: /^[A-Za-z0-9_-]{1,255}$/,
  todo: /^[1-9]\d{0,15}$/,
  pull_request: /^https:\/\/[^\s?#]+$/
};
var listInput = strictObject({
  states: optional(array(_enum(WORKSTREAM_STATES)).check(_minLength(1), _maxLength(WORKSTREAM_STATES.length))).check(describe2("Default: queued and active, plus those closed in the last 7 days.")),
  project: optional(text(200)).check(describe2("Main project slug. Default: every project."))
});
var getInput = strictObject({ id });
var milestoneInput = strictObject({
  id: optional(id).check(describe2("Omit to add a milestone.")),
  title: optional(text(300)).check(describe2("Required for a new milestone.")),
  weight: optional(union([literal(1), literal(2), literal(3)])).check(describe2("Share of the work, 1 by default.")),
  position: optional(order).check(describe2("Lower comes first. Default: after the others.")),
  proof: clearable(2e3, "Validates the milestone: what shows it is reached (commit, test, address). null opens it again."),
  remove: optional(literal(true)).check(describe2("Deletes the milestone. Its links stay on the workstream."))
}).check(refine((value) => value.id !== void 0 || value.title !== void 0 && !value.remove, "A new milestone needs a title."));
var saveInput = strictObject({
  id: optional(id).check(describe2("Omit to create a workstream.")),
  title: optional(text(200)).check(describe2("Required to create.")),
  doneWhen: optional(text(2e3)).check(describe2("What has to be true for it to be finished. Required to create.")),
  project: clearable(200, "Main project slug."),
  // No `delivered`: a delivery is confirmed (`deliveryInput`) or closed (`closeInput`), each with its own checks.
  state: optional(_enum(["queued", "active", "dropped"])).check(describe2("queued by default. Propose a delivery with delivery. active reopens a workstream an agent closed.")),
  rank: optional(order).check(describe2("Lower comes first.")),
  nextAction: clearable(500, "The next step, in one sentence."),
  waitingOn: clearable(500, "What it waits for outside Timon, such as a customer answer."),
  pilotAgent: clearable(255, "Name of the agent that leads it."),
  lastMissionId: optional(nullable(id)).check(describe2("Latest conversation of the pilot.")),
  milestones: optional(array(milestoneInput).check(_maxLength(50))).check(describe2("Milestones to add or change. The ones left out stay as they are.")),
  delivery: clearable(2e3, "Proposes the delivery: what was delivered, for a person to confirm. null withdraws the proposal.")
}).check(refine(
  (value) => value.id !== void 0 || value.title !== void 0 && value.doneWhen !== void 0,
  "A new workstream needs title and doneWhen."
));
var linkInput = strictObject({
  workstreamId: id,
  kind: _enum(LINK_KINDS),
  ref: text(500).check(describe2("Task or mission id, id of the series, number of the TO DO idea, or https address of the pull request. Link the root task only: its reviews and merges follow.")),
  milestoneId: optional(nullable(id)).check(describe2("Milestone of this workstream the work serves. null for the whole workstream.")),
  label: clearable(300, "Title to show, useful for a pull request."),
  remove: optional(literal(true)).check(describe2("Unlinks the work. The work itself is untouched."))
}).check(refine((value) => REFS[value.kind].test(value.ref), "This reference does not fit its kind."));
var deliveryInput = strictObject({ confirm: boolean2() });
var closeInput = strictObject({
  id,
  request: optional(text(500)).check(describe2("The words of the person asking to close it, quoted from this conversation. Never write them yourself. Leave out when nobody asked.")),
  delivery: optional(text(2e3)).check(describe2("What was delivered. Default: the proposed delivery, if any."))
});

// src/workstreams/routes.ts
var STATUS = {
  invalid: 400,
  forbidden: 403,
  not_found: 404,
  conflict: 409
};
var noQuery = strictObject({});
function parse2(schema, value) {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue2 = result.error.issues[0];
  const path = issue2?.path.join(".");
  throw new WorkstreamError("invalid", (path ? `${path}: ` : "") + (issue2?.message ?? "Invalid input"));
}
function registerWorkstreamRoutes(router, service) {
  const answer2 = (handle) => async (req, res, next) => {
    try {
      res.json(await handle(req));
    } catch (error) {
      if (error instanceof WorkstreamError) res.status(STATUS[error.code]).json({ code: error.code, error: error.message });
      else next(error);
    }
  };
  router.get("/workstreams", answer2(async (req) => {
    const { states, ...query } = req.query;
    return service.list(parse2(listInput, states === void 0 ? query : { ...query, states: [states].flat() }));
  }));
  router.get("/workstreams/:id", answer2(async (req) => {
    parse2(noQuery, req.query);
    return service.get(parse2(getInput, req.params).id);
  }));
  router.post("/workstreams", answer2(async (req) => service.save(parse2(saveInput, req.body))));
  router.post("/workstreams/links", answer2(async (req) => service.link(parse2(linkInput, req.body))));
  router.post("/workstreams/:id/delivery", answer2(async (req) => service.decideDelivery(parse2(getInput, req.params).id, parse2(deliveryInput, req.body))));
}

// src/workstreams/service.ts
import { randomUUID } from "node:crypto";

// src/workstreams/linked.ts
var LIMIT = 100;
var CHAIN_LIMIT = 10;
var silent = (title, state = "unknown", lastMovementAt = null) => ({ title, state, running: { tasks: 0, missions: 0 }, runningWork: [], waitingFor: [], blockers: [], lastMovementAt });
async function everyItem(first, read) {
  const items = [...first.items];
  for (let after = first.next; after; ) {
    const page = await read(after);
    if (!page) break;
    items.push(...page.items);
    after = page.next;
  }
  return items;
}
function gather(ctx) {
  const missions = /* @__PURE__ */ new Map();
  const tasks = /* @__PURE__ */ new Map();
  const children = /* @__PURE__ */ new Set();
  const handovers = /* @__PURE__ */ new Map();
  const visited = /* @__PURE__ */ new Set();
  async function addTasks(rows) {
    for (const task of rows) {
      if (tasks.has(task.id)) continue;
      tasks.set(task.id, task);
      if (task.missionId && task.status !== "DONE") await addMission(task.missionId);
    }
  }
  async function addChain(id2) {
    await breathe();
    const page = await ctx.kanban.lineage(id2, { limit: CHAIN_LIMIT });
    if (!page) return;
    await addTasks(await everyItem(page.chain, async (chain) => (await ctx.kanban.lineage(id2, { limit: CHAIN_LIMIT, after: { chain } }))?.chain));
    return page.task;
  }
  const seriesTasks = (id2, first) => everyItem(first, async (series) => (await ctx.missions.lineage(id2, { limit: LIMIT, after: { series } }))?.series?.tasks);
  async function addMission(id2) {
    if (visited.has(id2)) return missions.get(id2);
    visited.add(id2);
    await breathe();
    const page = await ctx.missions.lineage(id2, { limit: LIMIT });
    if (!page) return;
    missions.set(id2, page.mission);
    if (page.parent) children.add(id2);
    if (page.mission.taskId && !tasks.has(page.mission.taskId)) await addChain(page.mission.taskId);
    const delegated = await everyItem(page.children, async (after) => (await ctx.missions.lineage(id2, { limit: LIMIT, after: { children: after } }))?.children);
    for (const child of delegated) await addMission(child.id);
    await addTasks(await everyItem(page.tasks, async (after) => (await ctx.missions.lineage(id2, { limit: LIMIT, after: { tasks: after } }))?.tasks));
    const { series } = page;
    if (series && (series.id === id2 || series.pilot?.id === id2)) await addTasks(await seriesTasks(id2, series.tasks));
    return page.mission;
  }
  async function addSeries(id2) {
    const page = await ctx.missions.lineage(id2, { limit: LIMIT });
    const series = page?.series;
    if (!series || series.id !== id2 && series.pilot?.id !== id2) return;
    const pilot = series.pilot ?? page.mission;
    for (const mission of [page.mission, pilot]) {
      missions.set(mission.id, mission);
      if (mission.id !== pilot.id || mission.outcome !== "blocked" && mission.outcome !== "needs_decision") {
        handovers.set(mission.id, series.id);
      }
    }
    await addTasks(await seriesTasks(id2, series.tasks));
    return pilot;
  }
  return { missions, tasks, children, handovers, addChain, addMission, addSeries };
}
async function readLinkedWork(ctx) {
  const questions = await ctx.questions.list({ limit: 500 });
  const approvals = await ctx.approvals.list();
  const lastEvents = /* @__PURE__ */ new Map();
  for (const row of await ctx.missions.list({ status: "running", limit: 200 })) {
    if (row && typeof row === "object" && "id" in row && typeof row.id === "string" && "last_event_at" in row && typeof row.last_event_at === "number") lastEvents.set(row.id, row.last_event_at);
  }
  const movedAt = (part) => part.kind === "mission" ? Math.max(part.startedAt, part.endedAt ?? 0, lastEvents.get(part.id) ?? 0) : Math.max(part.createdAt, part.startedAt ?? 0, part.statusChangedAt ?? 0);
  async function readParts(kind, ref) {
    const work = gather(ctx);
    const root = kind === "task" ? await work.addChain(ref) : kind === "mission" ? await work.addMission(ref) : await work.addSeries(ref);
    if (!root) return;
    const { children, handovers } = work;
    const parts = [...work.missions.values(), ...work.tasks.values()];
    const { state, title, actions, blockers } = summarize({ root, parts, series: [], handovers, children }, questions, approvals);
    const bySource = new Map(parts.map((part) => [key(part), part]));
    const since = (source, id2) => {
      const card = id2 === void 0 ? void 0 : questions.find((question) => question.id === id2)?.createdAt ?? approvals.find((approval) => approval.id === id2)?.requestedAt;
      const part = bySource.get(source);
      return card ?? (part ? movedAt(part) : 0);
    };
    const waitingFor = actions.map((action) => ({ ...action, at: since(action.source, action.id) })).sort((a, b) => a.at - b.at);
    const own2 = parts.filter((part) => part.kind === "task" || !handovers.has(part.id));
    const running = own2.filter((part) => part.kind === "task" ? part.status === "IN_PROGRESS" : part.working && !part.taskId);
    const tasks = running.filter((part) => part.kind === "task").length;
    const held = new Set(actions.map((action) => action.source));
    const runningWork = running.map((part) => {
      const mission = part.kind === "mission" ? part : part.missionId ? work.missions.get(part.missionId) : void 0;
      return {
        source: key(part),
        title: part.title || part.agent,
        agent: part.agent,
        missionId: mission?.id ?? null,
        live: !!mission?.working && !held.has(key(part)) && !held.has(key(mission))
      };
    });
    const movements = [...own2.map(movedAt), ...waitingFor.map((item) => item.at)];
    return {
      title,
      state: state === "no_conclusion" ? "unknown" : state,
      running: { tasks, missions: running.length - tasks },
      runningWork,
      waitingFor,
      blockers: blockers.map(({ source, title: name2, reason, at }) => ({ source, title: name2, reason, at })),
      lastMovementAt: movements.length ? Math.max(...movements) : null
    };
  }
  async function readTarget({ kind, ref }) {
    if (kind === "pull_request") return silent(null);
    if (kind === "todo") {
      const id2 = Number(ref);
      const todo = Number.isSafeInteger(id2) ? await ctx.kanban.todos.get(id2) : void 0;
      if (!todo) return;
      if (todo.status === "done" || todo.progress === "done") return silent(todo.text, "done", todo.done_at ?? todo.updated_at);
      const work = todo.promoted_task_id ? await readParts("task", todo.promoted_task_id) : void 0;
      if (!work) return silent(todo.text, "unknown", todo.updated_at);
      return {
        ...work,
        title: todo.text,
        state: work.state === "done" ? "unknown" : work.state,
        lastMovementAt: Math.max(todo.updated_at, work.lastMovementAt ?? 0)
      };
    }
    if (kind === "task") {
      const card = await ctx.kanban.get(ref);
      if (card?.mirror) return silent(card.title, card.status === "DONE" ? "done" : "unknown", card.updated_at);
    }
    return readParts(kind, ref);
  }
  const readings = /* @__PURE__ */ new Map();
  const read = (target) => {
    const id2 = `${target.kind}:${target.ref}`;
    const known = readings.get(id2) ?? readTarget(target);
    readings.set(id2, known);
    return known;
  };
  return {
    async exists(target) {
      return await read(target) !== void 0;
    },
    async work(link) {
      const reading = await read(link) ?? silent(null);
      return { link, ...reading, title: reading.title ?? link.label ?? link.ref };
    },
    /** Recent jobs with no part among `links`. */
    async unlinked(links, project) {
      const linked = /* @__PURE__ */ new Set();
      for (const { kind, ref } of links) {
        linked.add(`${kind}:${ref}`);
        const id2 = kind === "todo" ? Number(ref) : NaN;
        const task = Number.isSafeInteger(id2) ? (await ctx.kanban.todos.get(id2))?.promoted_task_id : null;
        if (task) linked.add(`task:${task}`);
      }
      const jobs = await recentJobs(ctx, questions, approvals, ({ parts, series }) => (!project || parts.some((part) => part.project === project)) && !parts.some((part) => linked.has(key(part))) && !series.some((id2) => linked.has(`series:${id2}`)));
      return jobs.map(({ id: id2, title, projects, state }) => ({ id: id2, title, projects, state }));
    }
  };
}

// src/workstreams/progress.ts
function computeProgress(milestones, work) {
  const weigh = (list) => list.reduce((sum, milestone) => sum + milestone.weight, 0);
  const validated = milestones.filter((milestone) => milestone.validatedAt !== null);
  const total = weigh(milestones);
  const ready = milestones.filter((milestone) => {
    if (milestone.validatedAt !== null) return false;
    const linked = work.filter(({ link }) => link.milestoneId === milestone.id);
    return linked.length > 0 && linked.every(({ state }) => state === "done");
  });
  return {
    percent: total ? Math.floor(weigh(validated) * 100 / total) : 0,
    validated: validated.length,
    total: milestones.length,
    readyMilestoneIds: ready.map((milestone) => milestone.id)
  };
}
function computeActivity(work) {
  const running = new Map(work.flatMap((item) => item.runningWork).map((item) => [item.source, item]));
  const tasks = [...running.keys()].filter((source) => source.startsWith("task:")).length;
  const waitingFor = new Map(work.flatMap((item) => item.waitingFor).map((item) => [`${item.source} ${item.kind} ${item.id ?? ""}`, item]));
  const blockers = new Map(work.flatMap((item) => item.blockers).map((item) => [item.source, item]));
  const movements = work.flatMap((item) => item.lastMovementAt ?? []);
  return {
    state: waitingFor.size ? "waiting" : blockers.size ? "blocked" : work.some((item) => item.state === "working") ? "working" : "idle",
    running: { tasks, missions: running.size - tasks },
    runningWork: [...running.values()].sort((a, b) => Number(b.live) - Number(a.live)),
    waitingFor: [...waitingFor.values()].sort((a, b) => a.at - b.at),
    blockers: [...blockers.values()].sort((a, b) => a.at - b.at),
    lastMovementAt: movements.length ? Math.max(...movements) : null
  };
}

// src/workstreams/service.ts
var RECENTLY_CLOSED_MS = 7 * 24 * 60 * 60 * 1e3;
var MAX_RANK = 1e5;
var toWorkstream = (row) => ({
  id: row.id,
  ownerUserId: row.owner_user_id,
  project: row.project,
  title: row.title,
  doneWhen: row.done_when,
  state: row.state,
  rank: row.rank,
  nextAction: row.next_action,
  waitingOn: row.waiting_on,
  pilotAgent: row.pilot_agent,
  lastMissionId: row.last_mission_id,
  deliveryProposedAt: row.delivery_proposed_at,
  deliveryNote: row.delivery_note,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  closedAt: row.closed_at,
  closedBy: row.closed_by_agent === null || row.closed_by_mission === null ? null : { agent: row.closed_by_agent, missionId: row.closed_by_mission, request: row.closed_request }
});
var toMilestone = (row) => ({
  id: row.id,
  workstreamId: row.workstream_id,
  title: row.title,
  weight: row.weight,
  position: row.position,
  validatedAt: row.validated_at,
  proof: row.proof
});
var toLink = (row) => ({
  id: row.id,
  workstreamId: row.workstream_id,
  milestoneId: row.milestone_id,
  kind: row.kind,
  ref: row.ref,
  label: row.label,
  createdAt: row.created_at
});
var isClosed = (state) => state === "delivered" || state === "dropped";
function createWorkstreamService(ctx, onChange) {
  const { sql } = ctx;
  function owner() {
    const user = ctx.user();
    if (!user) throw new WorkstreamError("forbidden", "Workstreams belong to an account.");
    return user.id;
  }
  const byPerson = () => ctx.caller()?.kind === "person";
  function find(account, id2) {
    const row = sql.prepare("SELECT * FROM workstream WHERE id = ? AND owner_user_id = ?").get(id2, account);
    if (!row) throw new WorkstreamError("not_found", "Workstream not found.");
    return toWorkstream(row);
  }
  const milestonesOf = (id2) => sql.prepare("SELECT * FROM milestone WHERE workstream_id = ? ORDER BY position, rowid").all(id2).map(toMilestone);
  const linksOf = (id2) => sql.prepare("SELECT * FROM link WHERE workstream_id = ? ORDER BY created_at, rowid").all(id2).map(toLink);
  async function detail(workstream, reader) {
    const milestones = milestonesOf(workstream.id);
    const read = [];
    for (const link of linksOf(workstream.id)) read.push(await reader.work(link));
    return {
      ...workstream,
      progress: computeProgress(milestones, read),
      activity: computeActivity(read),
      milestones,
      work: read.map(({ runningWork: _, ...work }) => work)
    };
  }
  const reread = async (account, id2) => detail(find(account, id2), await readLinkedWork(ctx));
  const publish = (account, id2) => {
    ctx.realtime.publish(WORKSTREAM_CHANGED, { id: id2 }, { ownerUserId: account });
    onChange(account);
  };
  function saveMilestones(workstreamId, inputs, now) {
    for (const input of inputs) {
      const milestones = milestonesOf(workstreamId);
      const known = milestones.find((milestone) => milestone.id === input.id);
      if (input.id !== void 0 && !known) throw new WorkstreamError("not_found", `Milestone ${input.id} is not in this workstream.`);
      if (known && input.remove) {
        sql.prepare("DELETE FROM milestone WHERE id = ?").run(known.id);
        continue;
      }
      const title = input.title ?? known?.title;
      if (title === void 0) throw new WorkstreamError("invalid", "A new milestone needs a title.");
      const proof = input.proof === void 0 ? known?.proof ?? null : input.proof;
      sql.prepare(`INSERT INTO milestone (id, workstream_id, title, weight, position, validated_at, proof) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET title = excluded.title, weight = excluded.weight, position = excluded.position,
          validated_at = excluded.validated_at, proof = excluded.proof`).run(
        known?.id ?? randomUUID(),
        workstreamId,
        title,
        input.weight ?? known?.weight ?? 1,
        input.position ?? known?.position ?? (milestones.at(-1)?.position ?? -1) + 1,
        // A better proof does not move the date.
        proof === null ? null : known?.validatedAt ?? now,
        proof
      );
    }
  }
  return {
    async list({ states, project }) {
      const account = owner();
      const since = Date.now() - RECENTLY_CLOSED_MS;
      const all = sql.prepare("SELECT * FROM workstream WHERE owner_user_id = ? ORDER BY rank, created_at, rowid").all(account).map(toWorkstream);
      const shown = all.filter((item) => (!project || item.project === project) && (states ? states.includes(item.state) : item.closedAt === null || item.closedAt >= since)).sort((a, b) => WORKSTREAM_STATES.indexOf(a.state) - WORKSTREAM_STATES.indexOf(b.state) || (b.closedAt ?? 0) - (a.closedAt ?? 0));
      const links = sql.prepare("SELECT link.* FROM link JOIN workstream ON workstream.id = link.workstream_id WHERE owner_user_id = ?").all(account).map(toLink);
      const reader = await readLinkedWork(ctx);
      const workstreams = [];
      for (const item of shown) {
        const { milestones: _, work: __, ...summary } = await detail(item, reader);
        workstreams.push(summary);
      }
      return {
        workstreams,
        active: { count: all.filter((item) => item.state === "active").length },
        unlinked: await reader.unlinked(links, project)
      };
    },
    async get(id2) {
      return reread(owner(), id2);
    },
    async save(input) {
      const account = owner();
      const now = Date.now();
      const saved = sql.transaction(() => {
        const known = input.id === void 0 ? void 0 : find(account, input.id);
        if (known?.state === "delivered" && !byPerson()) {
          if (!known.closedBy) {
            throw new WorkstreamError("forbidden", "A person confirmed this delivery: only a person changes this workstream.");
          }
          if (input.state === void 0) {
            throw new WorkstreamError("conflict", "This workstream is closed: make it active before changing it.");
          }
        }
        const title = input.title ?? known?.title;
        const doneWhen = input.doneWhen ?? known?.doneWhen;
        if (title === void 0 || doneWhen === void 0) throw new WorkstreamError("invalid", "A new workstream needs title and doneWhen.");
        const state = input.state ?? known?.state ?? "queued";
        if (input.delivery && isClosed(state)) {
          throw new WorkstreamError("conflict", "This workstream is closed: make it active before proposing a delivery.");
        }
        let proposedAt = known?.deliveryProposedAt ?? null;
        let note = known?.deliveryNote ?? null;
        if (state === "dropped" || state !== "delivered" && (known?.state === "delivered" || input.delivery === null)) {
          proposedAt = null;
          note = null;
        }
        if (input.delivery) {
          proposedAt = now;
          note = input.delivery;
        }
        const last = sql.prepare("SELECT MAX(rank) AS rank FROM workstream WHERE owner_user_id = ?").get(account)?.rank;
        const rank = input.rank ?? known?.rank ?? Math.min(typeof last === "number" ? last + 1 : 0, MAX_RANK);
        const pick2 = (next, before) => (next === void 0 ? before : next) ?? null;
        const id2 = known?.id ?? randomUUID();
        sql.prepare(`INSERT INTO workstream (id, owner_user_id, project, title, done_when, state, rank, next_action, waiting_on,
            pilot_agent, last_mission_id, delivery_proposed_at, delivery_note, created_at, updated_at, closed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (id) DO UPDATE SET project = excluded.project, title = excluded.title, done_when = excluded.done_when,
            state = excluded.state, rank = excluded.rank, next_action = excluded.next_action, waiting_on = excluded.waiting_on,
            pilot_agent = excluded.pilot_agent, last_mission_id = excluded.last_mission_id,
            delivery_proposed_at = excluded.delivery_proposed_at, delivery_note = excluded.delivery_note,
            updated_at = excluded.updated_at, closed_at = excluded.closed_at,
            closed_by_agent = CASE WHEN excluded.state = 'delivered' THEN closed_by_agent END,
            closed_by_mission = CASE WHEN excluded.state = 'delivered' THEN closed_by_mission END,
            closed_request = CASE WHEN excluded.state = 'delivered' THEN closed_request END`).run(
          id2,
          account,
          pick2(input.project, known?.project),
          title,
          doneWhen,
          state,
          rank,
          pick2(input.nextAction, known?.nextAction),
          pick2(input.waitingOn, known?.waitingOn),
          pick2(input.pilotAgent, known?.pilotAgent),
          pick2(input.lastMissionId, known?.lastMissionId),
          proposedAt,
          note,
          known?.createdAt ?? now,
          now,
          !isClosed(state) ? null : known?.state === state ? known.closedAt : now
        );
        saveMilestones(id2, input.milestones ?? [], now);
        return id2;
      });
      publish(account, saved);
      return { workstream: await reread(account, saved) };
    },
    async link({ workstreamId, kind, ref, milestoneId, label, remove }) {
      const account = owner();
      find(account, workstreamId);
      const current = () => linksOf(workstreamId).find((link) => link.kind === kind && link.ref === ref);
      if (!remove && !current() && !await (await readLinkedWork(ctx)).exists({ kind, ref })) {
        throw new WorkstreamError("not_found", "This work does not exist, or you cannot see it.");
      }
      const now = Date.now();
      sql.transaction(() => {
        find(account, workstreamId);
        const known = current();
        if (remove) {
          if (!known) throw new WorkstreamError("not_found", "This work is not linked to this workstream.");
          sql.prepare("DELETE FROM link WHERE id = ?").run(known.id);
        } else {
          if (milestoneId && !milestonesOf(workstreamId).some((milestone) => milestone.id === milestoneId)) {
            throw new WorkstreamError("not_found", `Milestone ${milestoneId} is not in this workstream.`);
          }
          sql.prepare(`INSERT INTO link (id, workstream_id, milestone_id, kind, ref, label, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET milestone_id = excluded.milestone_id, label = excluded.label`).run(
            known?.id ?? randomUUID(),
            workstreamId,
            milestoneId === void 0 ? known?.milestoneId ?? null : milestoneId,
            kind,
            ref,
            label === void 0 ? known?.label ?? null : label,
            known?.createdAt ?? now
          );
        }
        sql.prepare("UPDATE workstream SET updated_at = ? WHERE id = ?").run(now, workstreamId);
      });
      publish(account, workstreamId);
      return reread(account, workstreamId);
    },
    placeMission({ ownerUserId, groupId, missionId, remove }) {
      const now = Date.now();
      sql.transaction(() => {
        find(ownerUserId, groupId);
        if (remove) sql.prepare("DELETE FROM link WHERE workstream_id = ? AND kind = 'mission' AND ref = ?").run(groupId, missionId);
        else if (!linksOf(groupId).some((link) => link.kind === "mission" && link.ref === missionId)) {
          sql.prepare("INSERT INTO link (id, workstream_id, milestone_id, kind, ref, label, created_at) VALUES (?, ?, NULL, 'mission', ?, NULL, ?)").run(randomUUID(), groupId, missionId, now);
        }
        sql.prepare("UPDATE workstream SET updated_at = ? WHERE id = ?").run(now, groupId);
      });
      publish(ownerUserId, groupId);
    },
    async decideDelivery(id2, { confirm }) {
      const account = owner();
      const now = Date.now();
      sql.transaction(() => {
        const known = find(account, id2);
        if (!byPerson()) throw new WorkstreamError("forbidden", "Only a person confirms a delivery.");
        if (known.deliveryProposedAt === null || isClosed(known.state)) {
          throw new WorkstreamError("conflict", "No delivery is waiting for an answer.");
        }
        if (confirm) sql.prepare("UPDATE workstream SET state = 'delivered', closed_at = ?, updated_at = ? WHERE id = ?").run(now, now, id2);
        else sql.prepare("UPDATE workstream SET delivery_proposed_at = NULL, delivery_note = NULL, updated_at = ? WHERE id = ?").run(now, id2);
      });
      publish(account, id2);
      return reread(account, id2);
    },
    async close({ id: id2, request, delivery }, missionId) {
      const account = owner();
      const agent = ctx.caller()?.kind === "mission" && missionId ? (await ctx.missions.lineage(missionId, { limit: 1 }))?.mission.agent : void 0;
      if (!agent) throw new WorkstreamError("forbidden", "Only an agent's mission closes a workstream this way.");
      const now = Date.now();
      sql.transaction(() => {
        const known = find(account, id2);
        if (isClosed(known.state)) throw new WorkstreamError("conflict", `This workstream is already ${known.state}.`);
        const milestones = milestonesOf(id2);
        if (!request && (!milestones.length || milestones.some((milestone) => milestone.validatedAt === null))) {
          throw new WorkstreamError(
            "conflict",
            "Not every milestone is validated with a proof: close it only if the person asked, and quote them in request."
          );
        }
        const note = delivery ?? known.deliveryNote;
        sql.prepare(`UPDATE workstream SET state = 'delivered', closed_at = ?, updated_at = ?, delivery_proposed_at = ?, delivery_note = ?,
          closed_by_agent = ?, closed_by_mission = ?, closed_request = ? WHERE id = ?`).run(
          now,
          now,
          note === null ? null : known.deliveryProposedAt ?? now,
          note,
          agent,
          missionId,
          request ?? null,
          id2
        );
      });
      publish(account, id2);
      return reread(account, id2);
    }
  };
}

// src/workstreams/tools.ts
var WORKSTREAM_INSTRUCTIONS = `Workstreams are the person's goals, shown on their screen. Nothing updates them but you:
- As soon as you create a task or start a mission for a workstream, link it with workstream_link (root task only).
- Each time linked work reports back, in the same turn as you account for it, call workstream_save: update nextAction and waitingOn, and validate the milestones actually reached, each with its proof. A finished task does not prove a milestone by itself.
- Never close a workstream on your own judgment: workstream_close says when you may.`;
var answer = (text2, isError = false) => ({ isError, content: [{ type: "text", text: text2 }] });
function tool({ name: name2, description, readOnly }, input, run) {
  return {
    definition: {
      name: name2,
      description,
      inputSchema: toJSONSchema(input, { io: "input" }),
      annotations: { readOnlyHint: readOnly }
    },
    async call(args, missionId) {
      const parsed = input.safeParse(args ?? {}, {
        error: (issue2) => issue2.code === "unrecognized_keys" ? `Unknown field: ${issue2.keys.join(", ")}` : void 0
      });
      if (!parsed.success) return answer(prettifyError(parsed.error), true);
      try {
        return answer(JSON.stringify(await run(parsed.data, missionId)));
      } catch (error) {
        if (error instanceof WorkstreamError) return answer(error.message, true);
        throw error;
      }
    }
  };
}
function workstreamTools(service) {
  return [
    // WorkstreamOverview
    tool({
      name: "workstream_list",
      description: "List the workstreams of every project in one call: progress, next step, what runs, what is blocked and what waits for a person. Also returns recent work linked to none.",
      readOnly: true
    }, listInput, (input) => service.list(input)),
    // WorkstreamDetail
    tool({
      name: "workstream_get",
      description: "Read one workstream: its milestones, what is validated or ready to be, and its linked work.",
      readOnly: true
    }, getInput, (input) => service.get(input.id)),
    // WorkstreamSaved
    tool({
      name: "workstream_save",
      description: "Create or change a workstream, validate a milestone with its proof, or propose the delivery. When linked work reports back, in the same turn: update nextAction and waitingOn, validate milestones really reached (a finished task alone proves none). Fields left out stay as they are. To close one, use workstream_close. state active reopens one an agent closed; only a person changes a delivery a person confirmed.",
      readOnly: false
    }, saveInput, (input) => service.save(input)),
    // WorkstreamDetail
    tool({
      name: "workstream_close",
      description: "Mark a workstream as delivered. Use it when the person asks you to close it (quote their words in request), or when every milestone is validated with its proof. Never close one on your own judgment otherwise. Your agent and conversation are recorded, and it can be reopened.",
      readOnly: false
    }, closeInput, (input, missionId) => service.close(input, missionId)),
    // WorkstreamDetail
    tool({
      name: "workstream_link",
      description: "Link a task, mission, series, TO DO idea or pull request to a workstream, or unlink it. Link work as soon as you create it, root task only.",
      readOnly: false
    }, linkInput, (input) => service.link(input))
  ];
}

// src/index.ts
var name = "jobs";
var server = "timon-jobs";
var workstreamServer = "timon-workstreams";
var pattern = /^(mission|task):[A-Za-z0-9_-]{1,255}$/;
var idSchema = string2().check(_regex(pattern));
var empty = strictObject({});
var toolInput = optional(strictObject({ id: optional(idSchema) }));
function reference(value) {
  return { kind: value.startsWith("task:") ? "task" : "mission", id: value.slice(value.indexOf(":") + 1) };
}
function jobStatus(ctx) {
  return {
    definition: {
      name: "job_status",
      description: "List current and recent jobs across projects, or check one request by mission:<id> or task:<id>. Returns progress, blockers and decisions waiting for a person.",
      inputSchema: { type: "object", properties: { id: { type: "string", pattern: pattern.source } }, additionalProperties: false },
      annotations: { readOnlyHint: true }
    },
    call(args) {
      const input = toolInput.safeParse(args);
      if (!input.success) return;
      const ref = input.data?.id;
      return readJobs(ctx, ref ? reference(ref) : void 0).then((result) => ({
        isError: !result,
        content: [{ type: "text", text: result ? JSON.stringify(result) : "Job not found." }]
      }));
    }
  };
}
async function apply(ctx) {
  const router = ctx.router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!ctx.user()) {
      res.status(401).json({ code: "unauthorized", error: "Sign in to view jobs." });
      return;
    }
    try {
      ctx.assertPermission("missions:read");
      ctx.assertPermission("kanban:read");
    } catch {
      res.status(403).json({ code: "forbidden", error: "You need access to missions and tasks." });
      return;
    }
    next();
  });
  router.get(["/jobs", "/jobs/:id"], async (req, res) => {
    const params = strictObject({ id: optional(idSchema) }).safeParse(req.params);
    if (!params.success || !empty.safeParse(req.query).success) {
      res.status(400).json({ code: "invalid_request", error: "Use mission:<id> or task:<id>." });
      return;
    }
    const result = await readJobs(ctx, params.data.id ? reference(params.data.id) : void 0, true);
    if (!result) res.status(404).json({ code: "not_found", error: "Job not found." });
    else res.json(result);
  });
  serveMcp(router, "/mcp", server, [jobStatus(ctx)]);
  const groups = provideMissionGroups(ctx, (request) => workstreams.placeMission(request));
  const workstreams = createWorkstreamService(ctx, (account) => groups.changed(account));
  registerWorkstreamRoutes(router, workstreams);
  serveMcp(router, "/mcp/workstreams", workstreamServer, workstreamTools(workstreams), WORKSTREAM_INSTRUCTIONS);
  await ctx.mcpServers.put(server, { name: "timon_jobs", transport: { type: "plugin", path: "/mcp" } });
  ctx.effect(() => async () => {
    await ctx.mcpServers.rm(server);
  });
  await ctx.mcpServers.put(workstreamServer, { name: "timon_workstreams", transport: { type: "plugin", path: "/mcp/workstreams" } });
  ctx.effect(() => async () => {
    await ctx.mcpServers.rm(workstreamServer);
  });
}
export {
  apply,
  name
};
/*! Licences of the bundled libraries

zod

MIT License

Copyright (c) 2025 Colin McDonnell

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
