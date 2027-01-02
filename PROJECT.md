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
- **Party**: a client, a shop, ZUS or the tax office; the `Parties` sheet holds what is always true of it, such as a tax
  it keeps back.
- **Debt**: a sum one side owes the other by a day. An invoice, a DRA or a PIT-5 makes it, and a correction changes it.
- **Payment**: money that moved, with its confirmation.
- **Settlement**: a debt with the payments that settled it; the same rules serve every party. It is the only place that
  says whose a payment is and for which month, so the name of a file and the Checklist never disagree.
- **Expectation**: a document a month or a year has to have, with one deadline, asked for by the law or by the owner.
- **Form**: one shape a kind arrives in, such as an XML, a printout or the confirmation of a bank.
- **Group**: a declaration with its confirmations and copies, filed under one base name.
- **Doubt**: a field a document must have that was not read; its file waits with the status `check`.
- **Index row**: one archived file with its checksum and the figures read from it.
- **Adjustment**: a difference that happened once and the owner explains: a bank fee, a ZUS offset.
- **Month record** and **year record**: a view of the debts and the expectations of a month or a year, with no rule of
  its own.

## Boundaries

- Runs only inside Google Apps Script, on the owner's Drive; it keeps no data elsewhere.
- Files and checks documents; it does not file declarations, pay or keep the books.
