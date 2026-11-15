# Audit repository identity before publication

Type: feedback

Rule: an identity check covers source comments, author tags, package metadata, file names, links and public notice pages, not only visible UI strings.

Why: the wrong name tends to survive in the files nobody looks at after the app and README are right.

How to apply: scan the exact publication manifest for wrong project names, owner names and account handles; inspect authorship markers such as `@author`, `author`, `authors`, `maintainer` and creation headers. Use the Métis project and maintainer identity where appropriate. Leave book authors, test identities and third-party component licenses alone. Recheck generated resources before committing.
