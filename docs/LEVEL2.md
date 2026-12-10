# Scheduled delivery: the report that arrives by itself (design, not built)

## What the client gets
Every Monday morning an email with the week's report: the key numbers in the body and the Excel attached, plus a link
to the report page. Nobody uploads anything.

## How it would work
1. **Data arrives.** Agreed per client: the client forwards the weekly export to a dedicated mailbox, or drops it in a
   shared folder that the job reads. (Direct connection to their system is a separate project.)
2. **A scheduled job runs** on a small host. It uses the same modules
   as the browser app (`src/columns.js`, `src/prepare.js`, `src/report.js`, `src/excel.js`) on Node, so numbers match
   exactly what the page shows.
3. **The email is sent** with the summary and the attached workbook (`workbookBytes` already builds it).
4. **Failures are visible:** if the expected file does not arrive by the deadline, the owner gets a note instead of a
   silent gap.

## Costs and duties
- Hosting for the job and a sender mailbox.
- The client's sales data now sits on a server: needs a privacy notice, access control, encryption at rest and a
  retention rule (delete after the report is sent unless the client asks otherwise).
- Send limits of a normal mailbox are fine for one report per client; larger volumes need a proper mail service.

## Open decisions (per deployment)
- Intake channel (email or shared folder), delivery day and time, who receives the report.
- Whether the data is kept for history or deleted after sending.
