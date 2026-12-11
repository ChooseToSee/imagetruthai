# Tasks
- [x] Confirm and fix the account-plan/scan-counter bypass and protected profile insertion; actual trigger tests passed with temporary records and ordinary/trusted roles, and live column permissions verified.
- [x] Review the completed deep security scan: reported account-plan bypass was already fixed after the scanned snapshot; remaining findings concern paid history/PDF access, persistent public image links, payment return destinations, upload types, and email logging. Other fixes require a separate request beyond the reported account-protection issue.
- [x] Connect signed-out uploads to anonymous server allowance, preserving consent and signed-in behavior; browser verified request and friendly 24-hour-limit message without login redirect; seven tests passed.
- [x] Add server-only anonymous single-scan access and atomic rolling quotas; verified live success, repeat/IP rejection, batch rejection, private storage, 24-hour expiry, and 150 cap; signed-in tests passed and UI unchanged.
- [x] Add completed-analysis-shown tracking for real single and batch analyses.
- [ ] Add secure Visitor Stats to admin — blocked on a Lovable account analytics connection; connection card was cancelled by the user's question.
- [x] Explain why the published app needs separate permission to read Lovable analytics.
- [x] Validate event schema and four tracking tests; signed-in real single analysis displayed results and emitted one event.
- [x] Update email sending, preserve templates and audit outcomes, replace legacy senders, deploy and verify without publishing; six tests and function checks passed, real contact notifications sent, test-address confirmation suppressed.
