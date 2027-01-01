---
type: fixed
---
In a workflow, an **HTTP request** node whose body is left empty no longer announces a JSON body, so services that refuse an empty one stop answering `400 Bad Request` to a `DELETE` or a `POST` without a body.
