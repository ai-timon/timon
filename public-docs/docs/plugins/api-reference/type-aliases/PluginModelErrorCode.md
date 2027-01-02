
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: PluginModelErrorCode

> **PluginModelErrorCode** = `"invalid"` \| `"not_found"` \| `"forbidden"` \| `"backend_exhausted"` \| `"unavailable"` \| `"timeout"` \| `"bad_answer"` \| `"busy"` \| `"failed"`

- `invalid`: the question breaks a bound of `PluginModelQuestion`;
- `not_found`: no such mission for the caller;
- `forbidden`: the caller's account may not start work (`missions:spawn`);
- `backend_exhausted`: no quota left, on the whole chain with `fallback: 'auto'`;
- `unavailable`: no backend can answer, for another reason than a quota;
- `timeout`: no answer in `timeoutMs`;
- `bad_answer`: the answer is not JSON, or `schema` refused it;
- `busy`: this plugin already has 4 questions running;
- `failed`: the backend failed.
