---
type: added
---
`timon upgrade` updates the machine it runs on in one command, a headless Linux server or a Mac used as a server included: it downloads and verifies the new package, installs it with your administrator password, moves the service onto it and approves the data migration. On Windows, it runs the setup program in the background, even over SSH, and a second `timon upgrade` starts the service and approves the update.
