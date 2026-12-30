
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: UsageProbeOptions

> **UsageProbeOptions** = `object`

How a usage probe is asked. `force` is a person's explicit refresh (the ↻ of
a gauge): the probe skips its own cache, a cached failure included, and asks
the provider again. Polling never sets it — the cache is what keeps a
provider's usage endpoint from answering 429. A probe that ignores the
option stays correct, only slower to show a fresh figure.

`notBefore` (ms epoch) is the daemon's own re-check of a sidelined account:
a cached reading taken before that instant must not answer, since the account
hit its limit after it. Unlike `force`, nobody is there to act: a cached
failure still answers, one held until a person retries above all. A probe
that caches for two minutes or less may ignore it.

## Properties

### force?

> `optional` **force?**: `boolean`

***

### notBefore?

> `optional` **notBefore?**: `number`
