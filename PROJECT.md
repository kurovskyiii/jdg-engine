# jdg-engine

Keeps the primary documents of one Polish sole proprietorship (JDG) in order on its owner's Google Drive.

## Users

- **The owner** drops documents into `JDG/_Inbox`, reads the reports and fixes what they name.

## Entities

- **Document**: a file a party issued: a declaration, a confirmation, an invoice, a payment, a letter, a contract.
- **Kind**: one sort of document in the catalogue: the forms it arrives in, the fields it must have, where it is filed,
  what its amount means in the books and when it is expected.
- **Extension**: a bank, a program or an office: the kinds it adds and the readers of its forms.
- **Own document**: one only this owner gets, described by him in the `Documents` sheet.
- **Settlement**: an invoice of the owner with the payments that settled it.
- **Form**: one shape a kind arrives in, such as an XML, a printout or the confirmation of a bank.
- **Group**: a declaration with its confirmations and copies, filed under one base name.
- **Doubt**: a field a document must have that was not read; its file waits with the status `check`.
- **Index row**: one archived file with its checksum and the figures read from it.
- **Month record** and **year record**: what the checks found for a month and for a year.
- **Adjustment**: a known difference the owner explains: a bank fee, a ZUS offset.

## Boundaries

- Runs only inside Google Apps Script, on the owner's Drive; it keeps no data elsewhere.
- Files and checks documents; it does not file declarations, pay or keep the books.
