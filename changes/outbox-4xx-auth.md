---
type: fixed
---
When a service refuses a message sent by a plugin, the plugin's next message in the same thread now leaves right away instead of up to 30 seconds later. A plugin that sets its own API key header no longer sends that header with two values.
