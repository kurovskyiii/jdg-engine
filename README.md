# jdg-engine

Google Apps Script that keeps the primary documents of a Polish sole proprietorship (JDG) in order on Google Drive
and checks them every month and every year.

- **Files.** Drop a PDF, XML, zip or a picture of a payment into `JDG/_Inbox`. It is read (Drive OCR for PDFs), recognised, renamed
  `<date>_<party>_<type>[_<number>][_for-<period>][_<variant>]` and moved to the folder of the period it settles:
  `Periods/<year>/<month>/<Income|Expenses|ZUS|PIT>`, `Periods/<year>/Annual`, `Company/…` or `Contracts/<party>`.
  Confirmations (UPP, UPO), XML twins and copies take the name of their declaration. Unrecognised files wait in `_Unsorted`.
  Any file moved back to `_Inbox`, from there or from its folder, is read and filed again, and so is one whose `status` in
  the `Index` is set to `again`.
- **Type folders.** Once a folder of `Contracts` or `Company` holds more than 5 documents of one type, they move to a
  folder named after it, such as `Contracts/<party>/Acts`, and later ones go straight there.
- **To check.** A field is either read or doubted, never guessed in silence: a document whose date, amount, period or
  party was not read is filed with the status `check`, its `notes` say what is missing, and its month turns yellow.
  Correct the cell in the `Index` and set the status to `filed`; the Checklist follows within 15 minutes, and so do
  the name and the month of an invoice or a payment.
- **Index.** Every file gets a row in the `Index` sheet of `JDG/_System/JDG Index`, with its checksum.
- **Income.** A client is whoever an invoice was written to, and there may be any number of them. Every invoice looks for
  its payment: in full, short, in parts or together with others. It is late five days after its payment term, or on the
  21st of the next month without one. A payment that differs from its invoice is reported
  until the `Adjustments` explain it.
- **Monthly check** (21st). Your invoices and their payments, your own monthly documents, DRA and its UPP, ZUS payment against the DRA, PIT-5
  and its payment, the invoice and the payment of every expense, the health-contribution base against last month's
  income, and the integrity of every archived file.
  Result in the `Checklist` and `Summary` sheets and by e-mail.
- **Checklist.** The `Checklist` sheet is redrawn after every inbox run that filed something, after an edit of
  the `Index`, the `Adjustments` or the `Documents` and once a day, the month under way included: a value opens its file, ⏳ marks a document not due yet (the 20th; your own
  monthly documents by the 20th of the next month).
- **Annual check** (22nd). KPiR printout, PIT-36, the April DRA with the annual health settlement and your own
  yearly documents, each after its deadline. Result in the year rows of the
  `Checklist` sheet; e-mail only when something is overdue.

Known differences go into the `Adjustments` sheet, so that nothing is taken for granted because it happened before:

| period | party | type | amount |
|---|---|---|---|
| `2026-08` | `Acme` | `Bank fee` | `20.00` |
| `2026-06` | `ZUS` | `Overpayment offset` | `944.88` |
| `from 2025-11` | `Acme` | `Tax withheld abroad` | `11%` |

The amount is what was not received or not paid: a sum, or a share of the invoice with `%`. A period with `from` holds
for every later month, until another row with `from` replaces it.

Recognised documents:

- **State forms**, the same for every JDG: ZUS DRA (PDF, KEDU XML, UPP), ZUA, ZZA, ZWUA and the other ZUS forms,
  contribution holiday (RWS), ZUS letters, the annual health settlement, PIT-36 with its UPO, PIT-11, CFR-1,
  certificates of no arrears, CEIDG applications, UPOs and extracts.
- **KSeF invoices**, bought and sold: the XML, the printout of KSeF itself and the PDF of any program that shows the
  KSeF number or the link of its QR code. The NIP inside them tells a sale from a purchase.
- **ZUS and tax payments** from any bank or payment service, by the account they go to: the ZUS contribution account and
  the mikrorachunek podatkowy are built the same way for everyone. The period is the one the tax transfer names, or the
  declaration of the same amount that is still unpaid, or the month before.
- **Printouts** of PIT-5 calculations and KPiR.
- **Other invoices and payments** of any seller and any bank, in Polish, English or German, in złoty or another currency;
  a transfer between the owner's own accounts is filed and counts for nothing.
- **Contracts**, terms and privacy policies of anyone.
- **Your own documents**: whatever the [`Documents` sheet](#documents-of-your-own) describes.

The engine is a core with extensions. The core keeps the books and knows no bank, program or office: it says what a sale,
a purchase, a payment, a refund or a proforma means, and reads any invoice and any transfer by the labels in common use.
Everything that has a form of its own is an extension in [`src/extensions`](src/extensions), and
[`build-catalog.ts`](src/catalog/build-catalog.ts) lists them:

| Extension | Adds |
|---|---|
| `zus`, `tax`, `ceidg` | the forms and the letters the state prescribes |
| `ksef` | the XML of an invoice and any page that shows its KSeF number |
| `infakt` | the bilingual invoice and the DRA draft of InFakt |
| `erste` | the two confirmations of Erste Bank Polska |
| `contracts` | contracts, terms and privacy policies of anyone, told by their headings |
| `own-documents` | the documents the owner describes in the `Documents` sheet |

To add one, write a reader that only tells what the document says, or a kind of document with its forms, its required
fields, its folder, what its amount means and when it is expected, and put it in the list. An extension imports nothing
from another.

## Documents of your own

Nothing has to be filled in: clients, vendors, contracts, invoices, payments and everything the state prescribes are
recognised without it. The `Documents` sheet of `JDG Index` is for what nobody else has, one row per document, and a grey
row under its header tells what goes where:

| Document | Party | Written as | Must contain | Number after | Expected | Folder |
|---|---|---|---|---|---|---|
| `Invoice` | `Acme` | `Acme Ltd, ACME HOLDING` | | | `Every month by 20` | |
| `Contract` | `Office` | `Virtual Office` | | | | |
| `Act` | `Acme` | | `7/2025` | `ACT No., АКТ №` | `Every month, optional` | |
| `Tax-Certificate` | `Tax-Abroad` | | `CERTIFICATE + tax withheld` | | `Every year by 1 April` | |
| `Policy` | `Umbrella` | | `Polisa + Blue Umbrella` | | | `Company/Insurance` |

- A comma means or, a plus means and. Words in capitals are looked for in capitals only, as a title is written. Letters
  that look alike in Latin and Cyrillic, lost Polish marks and extra spaces of a scan do not matter.
- **Written as** gives a party a short name for files and folders; without it the name on its documents is used.
- **Number after** holds the words before the number of such documents: `Act` with the number 3 is filed as `Act-03`.
- **Expected** documents are waited for from the first one that came. A missing one turns its month or year yellow, and
  an optional one is only shown.
- **Status** is written by the engine within 15 minutes: `✓` with the folder, or what to correct. A wrong row is left out.

An invoice or a bank confirmation is never taken for a document of your own. When the sheet changes, the files in
`_Unsorted` are read again.

## Settings

Copy [`.env.example`](.env.example) to `.env`. The build puts these values into the script. In GitHub Actions the
public ones are repository variables and the private ones are the `JDG_ENV` secret (see [Releases](#releases)).

| Variable | Default | In CI | Meaning |
|---|---|---|---|
| `JDG_OWNER_NIP` | required | secret | NIP of the JDG |
| `JDG_OWNER_SURNAME` | required | secret | Owner's surname as on documents (recognises the buyer and incoming transfers) |
| `JDG_FIRST_MONTH` | required | variable | First month of the monthly check, `yyyy-MM` |
| `JDG_ROOT_FOLDER` | `JDG` | variable | Archive folder in My Drive |
| `JDG_TIME_ZONE` | `Europe/Warsaw` | variable | Time zone of the script and the reports |
| `JDG_EMAIL_REPORTS` | `true` | variable | Send the check reports to the script owner |
| `JDG_SCRIPT_ID` | deploy | variable | Apps Script project id (Project Settings → IDs) |

## Install

1. Create an Apps Script project at [script.google.com](https://script.google.com) and turn on the Apps Script API
   at [script.google.com/home/usersettings](https://script.google.com/home/usersettings).
2. Clone this repository and run `mise install`.
3. Fill in `.env`, including `JDG_SCRIPT_ID`.
4. `bunx clasp login`, then `bun run deploy`.
5. In the Apps Script editor run `setup` once and accept the permissions. It creates the folders, the `JDG Index`
   spreadsheet and the triggers.

| Function | Runs | Does |
|---|---|---|
| `setup` | once, by hand | folders, sheets, triggers, and the permissions Google asks for |
| `processInbox` | every 15 minutes | files the inbox |
| `monthlyCheck` | 21st, 9:00 | Checklist and Summary sheets, integrity, e-mail |
| `annualCheck` | 22nd, 9:00 | e-mail if a year-end document is overdue |
| `syncTriggers` | every hour | rebuilds the triggers when they differ from the schedule in the code |
| `forgetTrashed` | by hand | stops reporting files you deleted on purpose |

## Releases

Every push to `main` is checked. When the commits since the last tag include a `feat`, `fix`/`perf` or breaking change
([Conventional Commits](https://www.conventionalcommits.org)), the version in `package.json` is bumped, the commit is
tagged `v<version>` and deployed to Apps Script: the code is pushed, recorded as a script version and as a GitHub release.
A `v*` tag pushed by hand on a commit of `main` is deployed the same way.

The deployment needs two repository secrets and the public settings as repository variables
(Settings → Secrets and variables → Actions). A variable wins over the same name in `JDG_ENV`.

| Secret | Value |
|---|---|
| `JDG_ENV` | the private settings, in `.env` format |
| `CLASPRC_JSON` | `~/.clasprc.json` after `bunx clasp login` |

From a filled-in `.env`:

```sh
PUBLIC='^(JDG_SCRIPT_ID|JDG_FIRST_MONTH|JDG_ROOT_FOLDER|JDG_TIME_ZONE|JDG_EMAIL_REPORTS)='
gh variable set -f <(grep -E "$PUBLIC" .env)
grep -E '^JDG_' .env | grep -vE "$PUBLIC" | gh secret set JDG_ENV
gh secret set CLASPRC_JSON < ~/.clasprc.json
```

## Development

TypeScript, built for Apps Script by `bun run build`: the engine and its settings become one `dist/Code.gs`, where
`setup`, `processInbox`, `monthlyCheck`, `annualCheck`, `syncTriggers` and `forgetTrashed` are the only top-level
functions.

| Folder | Holds |
|---|---|
| `src/calendar`, `src/text` | dates, months, amounts, file names |
| `src/schedule` | when each entry point runs |
| `src/settings` | the JDG_* settings and the rules of the owner |
| `src/archive` | the archive itself: folders, sheets, sections, the rows of the Index, statuses, variants in file names |
| `src/documents` | what a kind of document is and how one is recognised |
| `src/reading` | amounts, dates, parties and numbers by the labels in common use |
| `src/books` | what an invoice and a transfer mean in the books, whoever issued them |
| `src/extensions` | banks, programs and offices, each in a folder of its own |
| `src/catalog` | the core and the extensions put together |
| `src/planning` | a batch: one date per group, confirmations to their declaration, unique names, duplicates |
| `src/checks` | monthly, annual and integrity checks, report texts |
| `src/integrations` | Drive, Sheets, OCR, mail and triggers: everything that calls Apps Script |
| `src/entrypoints`, `src/main.ts` | the runs the triggers start |

A folder imports only from those above it, and neither `planning` and `checks` nor two extensions from each other; a
test keeps it so.

The code follows [droneey/constitution](https://github.com/droneey/constitution), as `constitution.yaml` declares.
Its presets in `.droneey/constitution/presets.gen` configure TypeScript, Biome, bun test, rumdl, yamllint, tombi,
lefthook and betterleaks; `bun run check` runs them all, and the tests. To write or check the presets against a working
tree of the constitution, set `CONSTITUTION_HOME` to it in `mise.local.toml` and run `mise install`, then
`bun run presets:write` or `bun run presets:check`.

Tests run with `bun test`:

- `src/**/__tests__` — the rules, the planner and the checks, covered in full, with their fixtures beside the code they
  prove.
- `tests/e2e` — the built `Code.gs` in an in-memory Apps Script (`tests/support`), from `setup` on an empty Drive to
  the reports.
- `tests/fixtures` — the same on a copy of a real archive, run by `bun run fixtures` with `JDG_FIXTURES` naming a
  folder with `corpus.json`, `audit.json`, `plan.csv`, `book.json`, `engine.json`, `rules.json` and `jdg.env`. Such data stays out
  of the repository. After an intended change of output, record it again with `JDG_RECORD=1`.

## License

[MIT](LICENSE.md)
