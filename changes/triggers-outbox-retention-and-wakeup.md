---
type: fixed
---
A webhook sent by a trigger while another one is still being delivered now leaves right after it, instead of waiting up to 30 seconds. Webhooks that Timon gave up on are now cleared from its database after 7 days, like delivered ones.
