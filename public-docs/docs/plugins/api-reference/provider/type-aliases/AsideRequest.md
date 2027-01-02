
<!-- Generated file. Do not edit by hand. Run npm run gen:sdk. -->

# Type Alias: AsideRequest

> **AsideRequest** = `object`

A side question on a live session (`SessionStrategy.aside`).

## Properties

### history

> `readonly` **history**: readonly `object`[]

Earlier side exchanges on the same conversation, oldest first. The session does not hold them.

***

### profileId

> `readonly` **profileId**: `string`

The profile the process runs: a CLI that serves several endpoints may answer on some of them only.

***

### question

> `readonly` **question**: `string`

***

### signal

> `readonly` **signal**: `AbortSignal`

Aborted when nobody waits any more (time limit, process gone): give the request up and resolve `null`.
