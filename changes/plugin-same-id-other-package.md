---
type: fixed
---
Installing a plugin published under another package name with the same id as an installed one now says that it replaces it and what will be withdrawn, instead of silently taking over at the next reload; `timon plugin add` refuses the second package.
