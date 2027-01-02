# Database access and Supabase Data API security

Last audited: 2026-11-26.

## Findings

- Hualas uses Next.js 14, Prisma, PostgreSQL on Supabase, and NextAuth JWT
  sessions. The web app and native mobile APIs access data through server-side
  Prisma. Mobile requests use bearer tokens validated by `src/lib/mobile-auth.ts`.
- No Supabase client library, Data API URL/API-key variable, or direct
  Supabase Data API call was found in `src`, `scripts`, or `.env.example`.
  `.env.local` has a `SUPABASE_DB_PASSWORD` helper name; its value was not
  displayed, and `README.md` documents it as local-only rather than a browser
  credential. No `SUPABASE_SERVICE_ROLE_KEY` or `NEXT_PUBLIC_SUPABASE_*` name
  was found in that environment file.
- The connected Supabase project reported 46 public tables. All 46 had RLS off,
  and `anon`, `authenticated`, and `service_role` had SELECT/INSERT/UPDATE/
  DELETE (as well as other table privileges) on all 46. This included
  `User`, `Child`, payment, credential/reset-token, mobile-token, medical, and
  audit tables.
- The `public` schema had no views or materialized views. Its functions were
  `pg_trgm` and `unaccent` extension utilities; none were `SECURITY DEFINER`.
  Hualas' accounting search calls `unaccent`, `similarity`, and
  `word_similarity` through Prisma. Their execute grants remain unchanged so
  those searches keep working; they do not read or modify Hualas records.
- The application `DATABASE_URL` points to this project's Supavisor pooler as
  the `postgres` database role. That role bypasses RLS and retains its table
  grants, allowing the current server-side Prisma access to continue.
- Hualas does not use Supabase Auth. A NextAuth user ID is not a trusted
  `auth.uid()` claim, so family ownership policies based on `auth.uid()` would
  be incorrect. No app table needs to be exposed through the Supabase Data API.

## Access matrix

| Actor                                 | Supabase Data API (`anon` / `authenticated`)                                                           | Hualas server routes / Prisma                                                                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visitor without a session             | No table access. RLS is enabled, a restrictive deny policy is installed, and table grants are revoked. | Public content only. Private family and account APIs return 401 before querying private rows.                                                                    |
| Signed-in user                        | No direct table access; Supabase Auth is not Hualas login.                                             | NextAuth APIs check the session and scope each query to the caller or permitted records.                                                                         |
| Data owner / authorized family member | No direct table access.                                                                                | May read/update own profile and authorized children. Child lists are scoped through `getAccessibleChildrenWhere`; child updates also check authorized owner IDs. |
| Another family                        | No direct table access.                                                                                | Family/child routes filter by membership/owner. A non-member cannot read another family group or child.                                                          |
| Professor                             | No direct table access.                                                                                | Professor routes apply activity/group assignment checks and role checks.                                                                                         |
| Counter / administrator               | No direct table access.                                                                                | Accounting/admin endpoints check role capabilities and use server-side Prisma.                                                                                   |
| Internal application services         | Not used. No Supabase `service_role` key was found in app configuration.                               | Prisma uses the server-only `DATABASE_URL` as `postgres`; NextAuth, webhooks, scheduled/manual scripts run only on trusted server processes.                     |

The database role `postgres` is privileged and must never be used in browser
code or returned by an API. `service_role` bypasses RLS, so it is not a
replacement for family-aware authorization. Neither role is an end-user role.
RLS on the public tables will not constrain this server connection: the
connected `postgres` role has `BYPASSRLS` and remains the shared Prisma role.
That is why the restrictive policy closes the Data API, while per-family and
admin checks remain the responsibility of the NextAuth/mobile route guards.
The database itself does not distinguish a parent from an administrator on
requests made through Prisma. Keep that connection server-only and preserve the
route-level checks; the new API tests cover child-list and child-update cases,
not every Hualas route.

## Tables covered by the lock-down

The migration applies to every current ordinary or partitioned table in
`public`, including the 45 application models and Prisma's `_prisma_migrations`
table. The connected project listed these 46 tables:

`AccountingMonthClose`, `AccountingMovement`, `Activity`, `ActivityDay`,
`ActivityDayAttendance`, `ActivityGroup`, `ActivityGroupMember`,
`ActivityGroupProfessor`, `ActivityMedia`, `ActivityParticipant`,
`ActivityParticipantPayment`, `ActivityParticipantReport`, `ActivityProfessor`,
`BillableConcept`, `Child`, `Conversation`, `ConversationParticipant`,
`DbAuditLog`, `FamilyGroup`, `FamilyGroupMember`, `Form`, `FormField`,
`FormResponse`, `MercadoPagoNotification`, `Message`, `MobileDeviceToken`,
`MobileSession`, `News`, `NewsMedia`, `NewsReadReceipt`, `Notification`,
`NotificationPreference`, `Order`, `OrderItem`, `PasswordResetToken`, `Payment`,
`PickupNotice`, `PickupNoticeAcknowledgment`, `ProfessorInvoice`,
`ProfessorPayment`, `ProfessorProfile`, `PushAlertSubscription`,
`SocialFeePayment`, `User`, `UserRoleAssignment`, `_prisma_migrations`.

All use the same direct-API deny policy because no table currently needs to be
exposed. This protects medical fields, documents, password hashes, reset and
mobile tokens, payment/webhook payloads, banking information, conversations,
notifications, and audit data. Public pages continue to read through
purpose-built Next.js routes/server rendering, not direct table grants.

The Araucana integration adds `TransportAraucanaConfig` in migration
`20261217120000_transport_araucana_integration`. It enables RLS, revokes
Data API grants, and installs the same restrictive deny policy. Prisma stores
the webhook signing secret there only as AES-GCM ciphertext derived from the
server-only `NEXTAUTH_SECRET`; the table is never exposed to client queries.
If `NEXTAUTH_SECRET` is rotated, re-register the Araucana webhook so Hualas can
decrypt the new signing secret.
This migration was applied to production through Prisma on 2026-12-17, and the
Vercel Production environment now holds `ARAUCANA_TOKEN` as a Secret.

## Migration and operation

`prisma/migrations/20261126120000_lock_down_supabase_data_api/migration.sql`
enables RLS on every public table, revokes all table rights from `PUBLIC`,
`anon`, `authenticated`, and `service_role`, and installs a restrictive
`false` policy for every database role. It revokes those roles' current
sequence rights and changes
`postgres` default privileges so new tables/sequences are not exposed. It does
not grant public access or change the `postgres` grants used by Prisma.

No family-specific SQL policy is created: there is no Supabase Auth identity to
bind to a Hualas family. Family authorization stays in the NextAuth-protected
server APIs. If direct Data API access is ever required, first introduce and
verify a trusted identity bridge, then define per-table policies and grants;
remove the restrictive deny policy only as part of that reviewed migration.

The migration is not applied to production from this task. Apply it first to a
disposable database or Supabase staging branch, run
`prisma/security-tests/data-api-lockdown.sql`, and verify registration, login,
activities, payments, attendance, and administration through the app. Then
schedule production deployment; expected impact is that all existing direct
Data API requests as `anon`, `authenticated`, or `service_role` will fail with
permission denied. The migration uses metadata DDL over each public table and
may briefly block concurrent queries while it obtains table locks; it does
not rewrite table data. Prisma through `postgres` should remain unaffected.

## Verification

- `src/lib/__tests__/family-access.test.ts` checks that a family query contains
  only the signed-in user and the responsible users from their own family
  groups, and excludes archived children.
- `src/app/api/children/__tests__/route.test.ts` checks that a visitor is
  rejected before the database query, an authorized family can update its
  child, another family's child cannot be updated, and list queries exclude
  unrelated/archived children.
- `src/app/api/transporte/reservations/__tests__/route.test.ts` checks that a
  family cannot reserve a child outside its authorized family scope.
- `src/app/api/transporte/children/__tests__/route.test.ts` checks duplicate
  child data is rejected instead of silently linking on matching names.
- `prisma/security-tests/data-api-lockdown.sql` checks that every public table
  has RLS, the deny policy applies to all three API roles, those roles lack
  table rights, and Prisma's `postgres` role keeps access.

The connected project had no deployed migration history visible to the
Supabase migration listing. Its schema instead reported 71 Prisma migration
records, so deployment must continue through the repository's Prisma migration
workflow after staging validation.

## Transport rollout status (2026-11-26)

A fresh read-only check of project `hualas` confirmed that the critical finding
is still active: 46 of 46 current public tables have RLS disabled, and
`anon`, `authenticated`, and `service_role` each have table privileges on all 46. No migration was applied to the connected project in this task. The
`/transporte` family registration APIs are gated off unless
`TRANSPORT_REGISTRATION_ENABLED=true`; leave it unset/false until both RLS SQL
checks pass on staging and family/API isolation tests pass there.

The transport migration adds eight transport tables. It enables RLS, revokes
Data API rights, and applies the same restrictive deny policy to those tables
and `Child`. The subsequent all-public-table lock-down migration covers the
remaining exposed-schema tables. Hualas does not use Supabase Auth, so the
database does not contain a trusted `auth.uid()` bridge for NextAuth families.
Transport family ownership is enforced in server routes through the signed-in
account's existing `User` and `Child` IDs. Do not expose direct database access
to families as a shortcut.

`prisma/security-tests/transport-security.sql` checks RLS, deny policies,
Data API grants, and Prisma's server-role access for the transport tables.
`src/__tests__/transport-isolation.test.ts` checks the account-scope route
boundary, and the transport reservation API test checks that another family's
child ID cannot be reserved. These checks are included in code but have not
yet been run against a staged Supabase database.
