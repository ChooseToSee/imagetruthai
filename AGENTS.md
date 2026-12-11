# Project conventions
- Signed-out single uploads send a persistent random browser UUID to the anonymous quota path; retain consent, omit history writes, and display server-provided trial errors without redirecting to login.
- Keep anonymous quotas in a service-role-only atomic database RPC, checking before model work and committing only after success; buffer anonymous SSE results until commit to prevent concurrency bypasses without changing signed-in scans.
- Emit completed-analysis analytics directly from existing successful single and batch handlers after results are committed; exclude demos and restored results, and count only successfully displayed images.
- Admin traffic data must come from the supported Lovable analytics API through a server-authorized connector; never expose development query credentials or present visits as unique people.
- Feature-specific email functions validate input and derive fixed templates and recipients server-side; managed email sends own retries/suppression, while retained audit tables are informational only.
- Email outcome events preserve legacy status/reason strings and deduplicate audit writes by event ID, so webhook retries remain safe without changing send authority.
- Already-sent unsubscribe links resolve their stored token to a recipient server-side and update managed unsubscribe state; new emails use the hosted preference page.
- Profile billing and usage writes are service-role-only: grant clients only display-name/avatar updates and safe insert columns, and enforce protected defaults on inserts plus immutable protected fields on updates. Use the effective role setting, never the shared authenticator session or definer identity, to recognize server writes.
