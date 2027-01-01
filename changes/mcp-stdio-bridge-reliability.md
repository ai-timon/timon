---
type: fixed
---
A tool call to an MCP server that has environment variables no longer hangs forever when that server stops or closes its input: the agent gets an error at once, and the server starts again at the next call.
