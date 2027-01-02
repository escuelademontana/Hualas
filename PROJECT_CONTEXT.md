# Hualas Project Context

Hualas is a full-stack club management system for Club Hualas, a mountain/outdoor club in San Martin de los Andes, Patagonia.

## Purpose

The application helps club operators manage:

- members / socios / parents
- children linked to adult members
- family groups and tutors
- activities and registrations
- payments through Mercado Pago
- manual transfer payments and accounting review
- admin forms and responses
- member profiles and profile photos
- activity days, groups, attendance, observations, and pickup notices
- internal messages / chat
- notifications and mobile push devices
- professor banking data, invoices, and payments
- site branding and public information
- public visual story content, including the local PDF/book viewer for
  `Pequeños habitantes de la tierra` at `/habitantes-de-la-tierra`

## Stack

- Next.js 14 App Router
- React 18
- TypeScript
- Tailwind CSS
- Prisma
- PostgreSQL
- NextAuth
- Mercado Pago
- Vercel Blob
- Pinata/IPFS for site assets
- native iPhone app in `iphone/HualasMobile`
- native Android app in `android`
- pnpm

## Important Commands

The project pins pnpm 8.15.4 and uses a v6 lockfile. The `bcrypt` package
alias resolves to `bcryptjs` to avoid platform-specific native binaries while
preserving bcrypt password hashes.

```bash
pnpm install
pnpm prisma:generate
pnpm dev
pnpm build
pnpm lint
pnpm format:check
pnpm test
```

## Main Data Models

See `prisma/schema.prisma`.

Important models:

- `User`: adult member / parent account. Roles: `MEMBER`, `PROFESSOR`, `COUNTER`, `ADMIN`, `SUPER_ADMIN`.
- `UserRoleAssignment`: extra role capabilities available to a user.
- `User.accessScope` defaults to `HUALAS`. New transport families create their
  account through the standard `/register` flow and use the same Hualas login.
  Existing legacy `TRANSPORT_ONLY` accounts remain restricted by middleware to
  transport and authentication pages and APIs.
- Summer transport uses `TransportWeek`, `TransportServiceDay`,
  `TransportGroupDestination`, `TransportReservation`,
  `TransportReservationLeg`, `TransportPayment`, `TransportPaymentPart`, and
  `TransportAdminGrant`, plus `TransportAraucanaConfig` for the encrypted
  webhook signing secret. Reservations reuse existing `User` and `Child` IDs.
  Transport admin grants record who granted or revoked the permission without
  assigning the global `ADMIN` role.
- `Child`: child profile linked to a `User`.
- `FamilyGroup`, `FamilyGroupMember`: family/tutor grouping and payment responsibility.
- `Activity`: club activity, course, outing, or subscription.
- `ActivityMedia`: images/videos attached to an activity.
- `ActivityParticipant`: user or child registered to an activity.
- `ActivityParticipantPayment`: monthly/session payments tied to activity participants.
- `ActivityProfessor`: professor assignments for activities.
- `ActivityGroup`: group definitions within an activity.
- `ActivityGroupProfessor`: professor assignments for groups.
- `ActivityGroupMember`: participant membership in an activity group.
- `ActivityEnrollmentRoster`: imported enrollment roster awaiting family
  linking. Each row identifies one child by activity and document number.
  Adult email and name are stored when the source matches the child. A shared
  family match key groups possible siblings for review using the adult email,
  adult name, and child surname. It does not merge accounts or profiles.
  Roster rows do not record payments or create active enrollments.
  Verified family linking creates or reuses a child profile and an active
  group membership. Reported package and amount are retained for
  reconciliation and do not constitute a confirmed payment.
- Transport registration alone does not generate club social-fee debts.
  Checkout considers active club activities and explicit social-fee membership;
  summer-only participants have the fee included in their package.
- Family web activity screens and payment/debt prompts are temporarily hidden
  by default. Set `NEXT_PUBLIC_SHOW_FAMILY_ACTIVITIES=true` and rebuild to
  restore them. Staff profiles retain activity and accounting access. Transport
  bookings and their payments remain available.
- Mercado Pago approved-payment webhooks record social-fee allocations by
  participant and period and retain them with the accounting payment. Charged
  social fees are distinguished from fees included in an activity package.
  Processing failures return a retryable response and are logged.
- `ActivityDay`: scheduled day for an activity with location, description, and schedule.
- `ActivityDayAttendance`: per-day confirmation record for registered participants.
- `ActivityParticipantReport`: per-day participant notes/reports.
- `PickupNotice`, `PickupNoticeAcknowledgment`: alternate pickup notices and professor acknowledgment.
- `Form`, `FormField`, `FormResponse`: custom admin forms.
  - Admin form deletion removes the form together with its fields and
    responses through the `/api/forms/[id]` delete flow.
  - Admin form create and edit flows revalidate `/admin/forms` so the listing
    reflects saved values immediately after navigation, and both submit flows
    use a full navigation back to the list so the latest data appears without
    a manual reload.
- `Conversation`, `Message`: internal chat.
- `News`, `NewsMedia`, `NewsReadReceipt`: institutional news, media, and read state.
- `Notification`, `NotificationPreference`, `PushAlertSubscription`: in-app and web push notifications.
- `MobileSession`, `MobileDeviceToken`: native app auth and device push tokens.
- `AccountingMovement`, `AccountingMonthClose`: accounting ledger and month-end snapshots.
- `BillableConcept`, `Order`, `OrderItem`, `Payment`, `SocialFeePayment`: billing and payment records.
- `SocialFeeIntimation`: per-person arrears notice record with unpaid periods, delivery evidence, 30-day window, and Commission Directiva discharge/communication record.
- `ProfessorProfile`, `ProfessorPayment`, `ProfessorInvoice`: professor accounting.
- `MercadoPagoNotification`: stored webhook notifications.
- `DbAuditLog`: audit trail rows.

Database integrity notes:

- Production uses Supavisor with `connection_limit=1`; the activity withdrawal
  transaction uses the unextended Prisma client so the audit extension cannot
  open a second connection while that transaction is active. The interactive
  transaction allows up to 10 seconds to acquire a connection and 15 seconds
  to finish both writes during cold starts. Transport reservations resolve
  family-group ownership before opening their transaction because that helper
  performs its own Prisma query.

- Professor access for grouped activity days uses `ActivityGroupProfessor`; ungrouped activity days fall back to `ActivityProfessor`. The retired `ActivityDayProfessor` table only exists in historical migrations.
- Some database-only guards are implemented as SQL partial unique indexes because Prisma schema cannot represent them: adult `SocialFeePayment` rows are unique per user/month/year when `childId IS NULL`, and non-null `Payment.providerPaymentId` values are unique per provider.
- `ActivityParticipantPayment` has database check constraints requiring monthly payments to carry `periodMonth`/`periodYear` and session payments to carry `activityDayId`.

## Product Rules

- This is not a rental platform.
- Treat Hualas as a club/member/activity administration system.
- Prefer admin-first UX: clear tables, forms, status labels, and direct workflows.
- Public pages should feel local, outdoor, Patagonia/mountain oriented.
- Keep Spanish user-facing text natural for Argentina.
- Keep code, variable names, and component names in English.
- Avoid browser `alert()`; use inline states, toasts, dialogs, or proper UI feedback.

## Access Rules

- Public users can see the home/contact pages, the public activity catalog at
  `/public-activities`, and auth pages.
- The home page's "Agenda del club / Próximas actividades" header links to the
  public activity catalog so visitors can browse activities with a cover image
  without logging in first. Activities without a cover image are omitted from
  `/public-activities`; the separate `/activities/join` registration chooser
  continues to list all activities.
- The public catalog routes visitors to `/activities/join` as the no-ID join
  entrypoint; that page then lets them choose a specific activity to continue
  with the ID-specific inscription flow.
- Public users can open `/habitantes-de-la-tierra` from the home page to read
  the local `Pequeños habitantes de la tierra` PDF as a one-page-at-a-time
  book viewer. The viewer loads all PDF pages into its cache when the document
  opens and supports page turns from the arrow buttons, keyboard arrows, and
  clicks on the right or left half of the visible page.
- Logged-in users can access profile, chat, notifications, children/family data, activity checkout, payments, pickup notices, and personal registration flows.
- The web entry prompt offers a browser shortcut to visitors outside standalone
  mode. It uses the browser installation prompt when available and otherwise
  shows instructions. Dismissing it suppresses it for seven days. The
  `/android` page also provides shortcut instructions without an APK download.
- The member profile stores nationality from the searchable country picker in
  `src/components/country-combobox.tsx`, including a country flag. Marital
  status is limited to Soltera/o, Casada/o, Divorciada/o, and Viuda/o.
- Pickup notice creation at `/profile/pickup-notices/new` now uses a
  4-step wizard: choose the child first, then an enabled activity for that
  child, then an enabled day/schedule, and finally the pickup person name.
- Child registration at `/profile/children/new` requires the full profile
  payload, but inside `Ficha médica` only the medical certificate upload is
  required. Child detail pages show the full captured profile, including
  empty-state placeholders for fields that were not filled and the uploaded
  certificate image when available.
- Child editing at `/profile/children/[childId]/edit` mirrors the creation
  fields for the captured profile, including the DNI front/back photos and the
  medical certificate, so parents can review or replace the complete record.
- Logged-in professors can access `my-activities`, manage activity days for assigned activities, and see their assigned activities alongside enrollments.
- Professor access to students, participants, attendance, pickup notices, and
  activity days is scoped through `ActivityGroupProfessor` for grouped days and
  falls back to `ActivityProfessor` only for ungrouped activity/day records.
- Logged-in professors and admins assign registered users to activity groups.
- Logged-in professors and admins can open a group detail view to review members and add or remove participants from that group.
- Activity days can be restricted to a single group; attendance confirmation is blocked for participants outside that group.
- `COUNTER` and active `ADMIN` can access accounting.
  - `/accounting` is the default landing page after login or when switching
    into the `COUNTER` profile.
- `ADMIN` and `SUPER_ADMIN` capabilities can manage activities, users, and forms through the active `ADMIN` profile.
- The admin user list searches by first name, last name, full name, email, and
  fuzzy similarity, and it can be filtered by activity.
- `SUPER_ADMIN` capability gates audit log and admin notification pages.
- Super Admins can open `/admin/audit-log/user/<ID>` from the admin user list
  to inspect a single user's audit trail.
- The audit log table prefers human-readable summaries for common actions and
  keeps the raw JSON payload in the expandable detail panel.
- Editing, deleting, or resetting a `SUPER_ADMIN` account requires an active
  `SUPER_ADMIN` capability; regular admins cannot mutate those accounts.
- Users can have multiple capabilities; page visibility follows `activeRole` and role switching.
- Transport access is at `/transporte`; returning families use
  `/transporte/mis-reservas`. New families create accounts at `/register` and
  use the same Hualas email and password; the email signup form asks families
  to repeat the password, while Google signup uses Google directly. Both
  `/register` and `/login` preserve the validated `returnTo`, including
  `/transporte`. `/api/transporte/register` is retired and cannot create a
  separate transport account. Existing transport-only accounts can use only
  transport and authentication routes, and transport
  APIs scope children and trips to the signed-in account. The family schedule
  API includes destinations only for groups assigned to children accessible to
  that account. Active MEMBER profiles can open transport from the main family
  dashboard and the navigation menu. The staff
  panel and its API require an active ADMIN profile or an active PROFESSOR
  profile with a transport grant; changing to MEMBER removes staff access even
  if the account also has professor capability.
  Families enter each child's name, surname, and birth date once. The 2027
  cycle group is suggested from the date; a different choice requires an extra
  confirmation and is recorded as a manual assignment. Booking is a three-step
  flow: choose participating children, select travel from per-day cards, and
  review the family reservation before confirming. The three progress buttons
  navigate among steps. Each day card can reserve the day for everyone; each
  selected child has one row with a reserve toggle and a button that cycles
  between ida y vuelta, solo ida, and solo vuelta. A whole-week shortcut is
  also available. One clock-marked note gives the 19:00 previous-day cutoff.
  The fare is
  fixed at $8,000 per child per day,
  regardless of direction, or $25,000 per child for all four service days as
  one weekly payment. The weekly fare is never presented or collected as daily
  installments; daily and full-week bookings are collected separately for each
  child in a family account.
  The booking screen shows only the destination for each
  participating child's assigned group behind the day information control and
  links the meeting point to the Eco Taxi pin at Plaza San Martín. The family
  summary keeps each child's name/group visible, with edits opened only from
  “Editar”. Adult contact details appear at final review and are not required
  to browse days. The header shows “🚌 Transporte” and a bordered fare card for
  $8,000 per day and $25,000 per full week. Day cards show the weekday, full
  date, 9:00 departure, and 13:45 return without repeating the price. The
  add-child form stays closed
  until a family opens it with the “Agregar hija/o” button and closes after a
  successful save.
  `/transporte/mis-reservas` groups fares by day or full week, does not expose
  per-leg payment allocations, and shows attendance plus paid/pending status.
  It lists upcoming and previous trips plus family totals reserved, paid, and
  pending. Its API returns service days for each week and filters reversed
  transport payments before calculating family balances. Full-week families
  see a single $25,000 charge per child for the four days.
- `/transporte/admin` shows transport operation to authorized staff. Active
  ADMINs have an additional “Permisos” tab there to grant, edit, or revoke staff
  capabilities; the old `/admin/transport-admins` URL redirects to that tab.
  ADMINs configure schedules, service days, prices, and group/day destinations.
  Trafics are calculated automatically from daily reservations using 15 or 19
  seats per vehicle. The tab lets ADMINs find active professor accounts and
  grant or revoke separate transport permissions. New grants default to
  attendance and payment entry; schedule
  and destination permissions start disabled. A teacher's API response only
  includes information needed by their grants: attendance grants expose
  passenger names and boarding state; payment grants expose passenger names,
  fares, and payment status, without guardian contact data. In
  `/transporte/admin`, staff choose the service day by weekday and date and see
  its enrolled total and group cards immediately; each card shows that group's
  destination and enrolled count. Each child is shown by name without an adult
  family heading. One attendance button cycles through unmarked, ida, ida y
  vuelta, and unmarked, updating the existing boarding state for each leg.
  Payments stay grouped by the adult account that booked them. A compact daily
  payment button cycles DEBE, MP, EFT, and DEBE. Full-week bookings use a
  separate “Paga semana completa” action; staff choose MP or EFT when recording
  it, and can reverse the whole weekly payment by toggling it off. Staff can
  record daily charges of $8,000 per child or one weekly charge of $25,000 per
  full-week child under that family account, using
  Mercado Pago (`MERCADO_PAGO_IN_PERSON`) or EFT. Weekly bookings are excluded
  from daily payment actions, and partial-week bookings are excluded from the
  weekly action. Undoing a mistaken payment keeps the original payment and writes a
  `void_payment` event to `DbAuditLog`; balances and reports ignore reversed
  payments. Historical cash and EFT payments remain readable. The selected-day
  view also contains the close-trip manifest, grouped by transport group,
  destination, participant, and boarded direction; a saved manifest starts
  collapsed so it does not displace the active roster on mobile.
  `/transporte/admin/informe` is restricted
  to the active ADMIN profile and reports passengers who boarded, collections
  by Mercado Pago, cash, and legacy transfer, and outstanding balances grouped
  by booking adult account. Outstanding balances are calculated from active
  reserved legs whether or not the child boarded.
  Transport reuses `CYCLE_2027_GROUPS`; families see animal-only group labels.
  The 6th grade group is “Choique”; legacy “Caballito del diablo” assignments
  normalize to that name when displayed or edited. Families select from those
  groups for transport-only children, while linked Hualas children use their
  assigned cycle group.
  Service runs Monday through Thursday at 9:00 Argentina time. A day costs
  $8,000 per child for one or both directions; reserving all four days of a
  week costs $25,000. Families can reserve or cancel an unpaid
  leg or round trip until 19:00 Argentina time on the previous day; at 19:00,
  reservations for the following service day close. General admins assign or
  revoke transport admin access from the “Permisos” tab at `/transporte/admin`;
  each permission grant, edit, and revocation is
  logged in `DbAuditLog`. `TransportAdminGrant` stores its four separate
  capability flags; historical grants keep their prior full access during the
  additive migration.
  The active ADMIN-only “Araucana” tab integrates the official agency widget
  and trip API. It creates or recovers a trip with a stable Hualas service-day
  reference, updates its passenger count and route, and closes the trip only
  when staff request those actions. Passenger names and documents are uploaded
  separately after the roster is previewed and an admin confirms the transfer.
  The signed webhook records event metadata in `DbAuditLog` without passenger
  documents. `ARAUCANA_TOKEN` is a server-only environment variable; the
  one-time webhook secret is encrypted in `TransportAraucanaConfig`. The widget
  session URL is short-lived and generated on demand by the server.
  Production now has `20261217120000_transport_araucana_integration` applied;
  the Araucana token is configured as a Vercel Production Secret.
- Mobile bearer login and session validation also reject
  `TRANSPORT_ONLY` accounts.
- Cookie-authenticated API mutations require a same-origin `Origin` header.
  `/api/mobile/*` continues to use bearer tokens and is not subject to the
  cookie CSRF check.
- Public professor profiles intentionally omit private banking data and private
  notes. User profile photos are served through authorized proxy routes only.

## Database Security

- The web/native application authenticates through NextAuth or mobile bearer
  sessions and accesses PostgreSQL through server-side Prisma. It does not use
  Supabase Auth or the Supabase Data API directly.
- `docs/security/database-access.md` records the access matrix and rollout
  plan. The migration `20261126120000_lock_down_supabase_data_api`
  enables RLS on every public table, denies Data API roles by revoking their
  grants and adding restrictive deny policies, and keeps Prisma's server-only
  `postgres` database role operational.
- Production applied the Data API lock-down and schema migrations on
  2026-11-29. `SavedLocation` is protected by
  `20261129130000_saved_location_data_api_lockdown`, applied after the
  migration that creates it.
- Do not create `auth.uid()` family policies while Hualas continues to use
  NextAuth. Family and child access must stay scoped in NextAuth/mobile APIs
  until a trusted identity bridge is designed.
- Do not expose `DATABASE_URL`, the `postgres` role, or any `service_role` key
  to browser code or API responses. The live post-migration catalog check found
  RLS on all 55 public tables, no SELECT grants for Data API roles, and a deny
  policy on every table; both SQL lock-down checks passed. New public tables must
  receive RLS and the restrictive deny policy in their creation or follow-up
  migration. `TRANSPORT_REGISTRATION_ENABLED` gates transport family schedule,
  child, contact, and reservation APIs; keep it enabled only when the current
  production transport access checks pass. It no longer controls account
  creation, which uses the standard Hualas registration route.

## Payment Rules

- Activity checkout uses Mercado Pago.
- Activity checkout also supports manual transfer proof flows for review, but
  pending manual transfers do not create active activity access.
- In member-facing pages, transfers submitted for review are called payments.
  In accounting and treasury screens, these same records are incoming transfer
  claims; only approved transfers are labeled as club collections/income.
  Club outflows such as professor honoraria and materials remain payments or
  expenses. Use treasury perspective consistently in accounting labels, report
  sources, categories, summaries, and exports.
- The activity cart quotes pending monthly payments for active `ANNUAL`
  activity participants in the current month, alongside pending social fee
  lines. The yellow member notices on home and `/my-activities` link to the
  cart and list both kinds of monthly debt. The home notice uses
  `/activities/cart?socialFeeOnly=1` to let a member pay the social fee alone;
  this mode temporarily ignores saved activity selections without deleting
  them from local storage.
- Approved Mercado Pago payments and approved manual payments create or update
  `ActivityParticipant` records through the shared transactional finalization
  helper in `src/lib/services/activity-enrollment-finalization.ts`.
- Manual payment rejection cancels the linked order and order items.
- The `/accounting/manual-payments` route is labeled “Transferencias informadas por socios” in accounting. It reviews incoming transfer proofs; approval records the cobro as income, while pending proofs remain outside income totals. The review dashboard updates approved or rejected transfers from the successful API response without a full page refresh. Under the pending filter, reviewed transfers leave the list and the visible count updates immediately; other status filters keep the item with its new status.
- “Ver” on an approved manual transfer or Mercado Pago income in the `/accounting` dashboard opens `/accounting/income/[paymentId]`, which shows the exact transaction, payer, amount, date, and charged concepts. Manual transfers reuse the zoomable proof and audit detail.
- The `/accounting` summary cards link to month-filtered detail in `/accounting/reports`: income, expense, net balance, approved transfer collections, Mercado Pago collections, and additional income. The report accepts initial `from`, `to`, `type`, and `source` query filters, and its summary, category/cashbox totals, chart, export, and detail table follow those filters. The pending-transfer card opens the transfer review list. Accountants see income sources as collections; member payment wording stays in member-facing pages.
- Manual payment proof images on `/accounting/manual-payments` open in an accessible overlay with zoom controls; the consolidated `/accounting` recent entries table leaves proof viewing to the manual-payment review screen.
- Manual payment approval uses the unextended Prisma client and writes its order, payment, and enrollment audit rows through the same transaction. This avoids a second connection while production Supavisor runs with `connection_limit=1`.
- Capacity must be re-checked inside the enrollment finalization transaction
  before registering a participant.
- Activity registration may be for the logged-in user or one of their children.
- Escuela de Montaña Verano offers fixed 2027 packages: one day ($100,000), one week ($250,000), two consecutive weeks ($420,000), one calendar month ($650,000), one full month plus two selected weeks in the other month ($900,000), or January and February ($1,000,000). The package picker selects the matching regular class days and excludes camp days. Each child can select their own package in the same family cart; server quote and checkout recalculate package prices. Prices include social fees, and approving the package marks its covered January/February social-fee periods as paid without adding another fee. A 10% family discount applies to package amounts when at least two children enroll. Package and date rules live in `src/lib/summer-mountain-packages.ts`; the join selector is `src/app/activities/join/[id]/summer-package-picker.tsx`.
- Mercado Pago return and notification URLs come from canonical configured
  origins (`APP_BASE_URL`, `MP_RETURN_URL_BASE`, `MP_NOTIFICATION_URL`) rather
  than request `Host` headers.
- Accounting includes social fees, draft orders, order items, manual movements, Mercado Pago payments, manual payment approval/rejection, professor invoices/payments, transferred professor invoice movements in the accounting dashboard, activity cashbox receipt links, and month-close snapshots.
- Accounting cashboxes are kept separate by `AccountingMovement.activityId`: movements linked to an activity affect only that activity's cashbox; movements without an activity are club cashbox movements. `/accounting/social-fee` reconciles legacy `SocialFeePayment` rows with approved paid order lines from `Payment.rawData.socialFeePaymentLines` by person and fee period, so fees saved through either flow count as paid and do not create false arrears. `/accounting/social-fee/cashbox` shows the club's accumulated composition using actual collection dates for approved orders, `SocialFeePayment.createdAt` as the legacy collection-date fallback, and unassigned income/expenses. The screen says the balance is calculated from available records because the system has no independent opening cash balance. It must not use the general month-close balance as the club's carry-forward.
- Statutory social-fee arrears are evaluated per person in `src/lib/social-fee-arrears.ts` from the three most recent completed months, starting no earlier than the person's web account/child record. `/accounting/social-fee/intimations` displays three-period arrears and records an already delivered intimation, its delivery date/method/evidence, and the 30-calendar-day deadline; it does not send the intimation. After the deadline, ADMIN can record the Commission Directiva decision and the fehaciente communication to the real domicile, with address and evidence references. A recorded discharge ends future social-fee billing for that individual but does not disable login or modify `User.isActive` or `User.socialFeeActive`. Profile and FAQ copy distinguish the technical quota flag from associate status. The existing pending-payment display remains intact.
- The consolidated family-debt table at `/accounting/debt-by-family` searches family names, responsible people, member names, and emails with `matchesAccountingSearch` from `src/lib/accounting-search.ts`, including accent-insensitive and fuzzy matching.
- The general accounting balance, reports, and month-close snapshot share `src/lib/accounting-income-service.ts`. Approved `Payment` records are the primary source; matching `SocialFeePayment`, `ActivityParticipantPayment`, and legacy `ActivityParticipant.receipt` rows are counted only as fallback when no payment transaction is linked, preventing the same collection from being counted more than once.
- The activity cashbox at `/accounting/movements/activities` includes detailed `ActivityParticipantPayment` income and unmatched traditional `ActivityParticipant.receipt` records. Its activity selector shows the registered `ActivityParticipant` count beside each activity name. A receipt is excluded when that same participant has a detailed payment with the same reference; because legacy receipts do not store an amount, their recorded amount is the activity's current price.
- `/accounting/reports` has a general view and an activity cashbox filter. The selected activity scopes summary cards, category and cashbox totals, timeline, movement detail, and CSV/PDF export to report entries assigned to that activity ID; club social fees and unassigned reconciliation amounts stay outside activity cashboxes.
- `/accounting/reports` classifies each order item by cashbox and concept, links manual movements and professor payments to their activity when present, and includes a cashbox summary plus full detail in the screen and CSV/PDF exports. Payment/order differences remain visible as unassigned reconciliation rows instead of being silently allocated.
- Professor payment workflow starts from a professor-uploaded invoice tied to one of the professor's assigned activities. Invoice upload accepts PDF and common mobile gallery image formats including JPG, PNG, WebP, HEIC, and HEIF. Android/Samsung JPEG uploads are accepted even when the browser reports `image/jpg` or a generic file content type with a `.jpg`/`.jpeg` filename. Accounting approves the invoice with period and amount from the pending invoice status in `/accounting/professors/[id]`, then treasury marks the linked payment as transferred. A professor can have multiple approved invoices/payments for the same month. Professor payments copy the invoice activity so transferred honorarios appear as activity cashbox expenses in `/accounting/movements/activities`. Professors see invoice states as pending, approved, or transferred in `/my-payments`.
- Private file uploads, including profile photos, child photos, manual payment
  proofs, accounting receipts, activity images/media, news media, and professor
  invoices, require Vercel Blob storage through `BLOB_READ_WRITE_TOKEN`.
- Server upload handlers validate file magic bytes for images/PDFs before
  writing to Blob and apply best-effort in-memory rate limiting to sensitive
  auth, checkout, and upload routes.
- The parent menu surfaces `/profile/payments` as "Mis Pagos" and keeps the
  pickup notices link visually separated from the profile/family/payment items.
- `DbAuditLog` redacts passwords, tokens, medical fields, payment raw data,
  mobile tokens, and message bodies before storing before/after/args JSON.

## Development Rules

- Inspect `ROUTE_MAP.md` before changing pages or API routes.
- Inspect `prisma/schema.prisma` before changing data logic.
- Every new or changed feature must update the relevant agent-facing docs in the same task, especially `PROJECT_CONTEXT.md`, `ROUTE_MAP.md`, `.agent-registry.yaml`, platform READMEs/contracts, and README setup notes.
- Do not leave new functionality discoverable only by reading the source tree; future agents should be able to find it from the context and route map first.
- Before finishing a task, run `pnpm format:check` and attempt `pnpm build`; if repo-wide Prettier reports unrelated existing files, ensure touched files pass and report the remaining debt. If either cannot run or fails because of environment constraints, report the exact command and reason.
- For native mobile clients, use `/api/mobile/*` and bearer-token auth, not NextAuth cookie routes.
- iPhone code lives under `iphone/HualasMobile`; Android code lives under `android`.
- Reuse existing components and patterns before creating new ones.
- Do not introduce large dependencies unless clearly justified.
- Never commit secrets or `.env` files.
- Do not invent environment variables without documenting them in README or relevant docs.

## Final Task Output

When finishing a task, include:

- what changed
- files touched
- tests or verification run
- unresolved risks
