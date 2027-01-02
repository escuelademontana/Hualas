# Hualas Route Map

This file maps the current Next.js App Router surface.

Last audited: 2026-12-17.

Use this before changing pages or API routes. If you add, move, or delete a
route, update this file in the same change.

---

## Frontend Routes

### Public

- `/` -> `src/app/page.tsx`
  - Public home. Shows public content plus role-aware member/professor context
    when logged in. The member dashboard includes a direct transport booking
    card.
  - Family activity visibility is controlled by
    `src/lib/family-activity-visibility.ts`. Middleware redirects hidden family
    activity and payment pages to transport. Staff access remains available.
- `/android` -> `src/app/android/page.tsx`
  - Browser shortcut instructions for Android. The page does not offer APK downloads.
  - The entry prompt lives in `src/components/pwa/install-prompt.tsx` and is
    mounted by `src/components/providers.tsx`.
- `/contact` -> `src/app/contact/page.tsx`
  - Related component: `src/app/contact/contact-form.tsx`.
- `/documental-pequenos-habitantes` -> `src/app/documental-pequenos-habitantes/page.tsx`
  - Documentary detail page and book/PDF viewer.
- `/faq` -> `src/app/faq/page.tsx`
  - Public/help page with role, activity, and payment flow guidance.
- `/privacy-policy` -> `src/app/privacy-policy/page.tsx`
  - Privacy policy page.
- `/public-activities` -> `src/app/public-activities/page.tsx`
  - Public activity catalog; only activities with a cover image are shown.
    Cards and search are rendered by `src/app/public-activities/public-activities-feed.tsx`.
- `/professors/[id]` -> `src/app/professors/[id]/page.tsx`
  - Public professor profile.
- `/transporte` -> `src/app/transporte/page.tsx`
  - Summer transport booking. Families use their standard Hualas account;
    the member dashboard and navigation menu link to this page.
    unauthenticated families can create one at `/register?returnTo=%2Ftransporte`
    or sign in at `/login?returnTo=%2Ftransporte`. Both flows return them to
    transport after authentication. The retired transport-only signup API does
    not create separate accounts.
    Families enter each child's name, surname, and birth date once; the 2027
    group is suggested by date and changing it requires a confirmation dialog.
    Booking is a three-step flow: choose participating children, tap a day card
    to reserve for everyone, then review. Each participating child has one row
    with a reserve toggle and a button that cycles among ida y vuelta, solo ida,
    and solo vuelta. A whole-week shortcut remains available. The booking
    screen shows only
    destinations for participating children's assigned groups and links the
    Plaza San Martín meeting point to the Eco Taxi map pin. The fixed fare is $8,000 per child
    per day for either direction or both; all four days cost $25,000 per child
    as one payment, with no daily installments of the weekly price.
    The three progress indicators are buttons for navigating between steps.
    Adult contact details appear only in the final review step. The header says
    “🚌 Transporte” and shows both fares in a bordered card; it omits the adult
    email and service schedule. Each service-day card shows the weekday, full
    date, 9:00 departure, and 13:45 return without repeating the price. One
    clock-marked note gives the 19:00 prior-day cutoff. Child name/group has a
    compact “Editar” action.
    The add-child form opens only when requested and closes after a successful
    save.
- `/transporte/mis-reservas` -> `src/app/transporte/mis-reservas/page.tsx`
  - Own reservations split into upcoming and previous trips, with family totals
    reserved, paid, and pending. Fare status is summarized by day or full week
    without showing internal per-leg allocations. Families can remove a future
    unpaid leg or round trip until 19:00 Argentina time on the previous day.
- `/transporte/admin` -> `src/app/transporte/admin/page.tsx`
  - Active ADMINs manage weeks, fixed prices, destinations, passengers, attendance,
    and payments. Professors with explicit transport grants see only the
    operation controls and data allowed by their attendance/payment scopes.
    ADMINs also see a “Permisos” tab for managing professor grants; it reuses
    `src/app/admin/transport-admins/transport-admin-grants.tsx`.
    Group labels show only the animal name. The panel calculates 15/19-seat
    van requirements from each day's bookings. Service-day headings show the
    enrolled total. A weekday/date selector opens its roster immediately, with
    group cards showing each group's destination and count. Passengers appear
    by child name without a responsible-adult heading. One attendance button
    cycles unmarked → ida → ida y vuelta → unmarked and updates per-leg boarding.
    Payments stay grouped by booking family. A compact daily payment button
    cycles DEBE → MP → EFT → DEBE; full-week bookings use a separate
    “Paga semana completa” action with MP/EFT selection and a reversible paid
    state. Staff record daily charges of $8,000 per
    child or one $25,000 payment per child's full four-day week by Mercado Pago
    or EFT, and reverse a mistaken payment. Weekly bookings are excluded from
    daily payment actions. Reversals
    are retained in `DbAuditLog`. The same day view contains the close-trip
    manifest grouped by transport group, destination, participant, and boarded
    direction. Saved manifests start collapsed so the roster stays visible on
    mobile. Active ADMINs also have an Araucana tab with the official widget,
    trip and passenger-count sync, a reviewed roster upload, an explicit close
    action, and webhook setup. The report link is visible only to active ADMINs.
- `/transporte/admin/informe` -> `src/app/transporte/admin/informe/page.tsx`
  - Active ADMIN only. `transport-report.tsx` summarizes weekly collections by
    Mercado Pago, cash, and legacy transfers, lists boarded passengers by date,
    group, and destination, and shows outstanding balances grouped by booking
    adult account.
- `/demo-transporte` -> `src/app/demo-transporte/page.tsx`
  - Public visual preview with fictional data; has no database or API writes.

### Auth

- `/login` -> `src/app/login/page.tsx`
  - Handles a validated `returnTo` query after client mount so protected pages
    such as transport staff screens can redirect through sign-in without a
    server-rendering browser-global error. Email/password and Google sign-in
    are both available and preserve the return path.
- `/register` -> `src/app/register/page.tsx`
  - Uses the shared Hualas account flow, accepts a validated `returnTo`, and
    requires matching password confirmation for email signups, and offers a
    login link when the email already has an account. Google signup skips the
    password fields and also preserves the return path.
- `/forgot-password` -> `src/app/forgot-password/page.tsx`
- `/reset-password` -> `src/app/reset-password/page.tsx`
- `/post-login` -> `src/app/post-login/page.tsx`
  - Role-aware landing redirect after login.

### Activities

- `/activities/join` -> `src/app/activities/join/page.tsx`
  - Public/member registration chooser; lists all activities, including those
    without a cover image. Uses the shared public activity feed component.
- `/activities` -> `src/app/activities/page.tsx`
  - Admin activity list.
- `/activities/new` -> `src/app/activities/new/page.tsx`
  - Admin create activity form.
- `/activities/[id]` -> `src/app/activities/[id]/page.tsx`
  - Activity detail used from admin/professor/member contexts.
- `/activities/[id]/edit` -> `src/app/activities/[id]/edit/page.tsx`
  - Admin edit activity form.
- `/activities/join/[id]` -> `src/app/activities/join/[id]/page.tsx`
  - Public/member join landing page. Escuela de Montaña Verano uses the
    package and class-date selector in `summer-package-picker.tsx`; package
    prices and date rules are shared with server quote/checkout validation in
    `src/lib/summer-mountain-packages.ts` and `src/lib/cart-checkout.ts`.
- `/activities/cart` -> `src/app/activities/cart/page.tsx`
  - Payment options use `src/components/checkout/payment-method-selector.tsx`.
    Mercado Pago displays on two lines by word, and Transferencia manual stays
    together. Cards stack on smaller screens, including in the social-fee-only
    checkout.
  - Member activity inscription cart. The optional `socialFeeOnly=1` query
    parameter opens the pending-payment view with only social fee lines,
    preserving any saved activity selections for later.
  - Families can combine a different Escuela de Montaña Verano package for
    each child in one cart. Mercado Pago and manual approval register every
    included class date through `activityDayIds`.
  - The summer package picker asks for the period, group, and applicable
    dates. Server validation checks selected days and weeks, including
    consecutive weeks for the two-week package.
  - Activity and join pages show the summer prices, included social fee,
    and sibling discount.
- `/escuela-de-montana/vincular` lets signed-in families verify their
  registration email and link imported children to their account. The
  transport page and summer join page link to it.
  - `POST /api/activities/mountain-roster` sends a 30-minute verification
    link using Resend, previews matching rows, and links selected children
    and groups transactionally. It reuses accessible child profiles by DNI
    and sends conflicting records to club review. Legacy transport-only
    accounts gain Hualas access only after a successful verified link.
  - Requires `RESEND_API_KEY`, `NEXTAUTH_SECRET`, and
    `APP_BASE_URL` or `NEXTAUTH_URL`. Reported amounts remain available
    to admins for reconciliation and do not create payment receipts.
- `/activities/[id]/groups/[groupId]` -> `src/app/activities/[id]/groups/[groupId]/page.tsx`
  - Activity group detail and member management.
- `/activities/[id]/groups/[groupId]/edit` -> `src/app/activities/[id]/groups/[groupId]/edit/page.tsx`
  - Edit activity group.
- `/activities/[id]/participants/[participantId]` -> `src/app/activities/[id]/participants/[participantId]/page.tsx`
  - Participant detail.
- `/activities/[id]/days/[dayId]` -> `src/app/activities/[id]/days/[dayId]/page.tsx`
  - Activity day/session detail.
- `/activities/[id]/days/[dayId]/attendance` -> `src/app/activities/[id]/days/[dayId]/attendance/page.tsx`
  - Attendance view.
- `/activities/[id]/days/[dayId]/descripcion` -> `src/app/activities/[id]/days/[dayId]/descripcion/page.tsx`
  - Activity day description.
- `/activities/[id]/days/[dayId]/edit` -> `src/app/activities/[id]/days/[dayId]/edit/page.tsx`
  - Admin edit activity day.
- `/activities/[id]/days/[dayId]/informacion` -> `src/app/activities/[id]/days/[dayId]/informacion/page.tsx`
  - Activity day information.
- `/activities/[id]/days/[dayId]/observaciones` -> `src/app/activities/[id]/days/[dayId]/observaciones/page.tsx`
  - Activity day observations/returns.

### News

- `/news` -> `src/app/news/page.tsx`
  - Institutional news feed for members, professors, and admins.
  - Related components:
    - `src/app/news/create-news-form.tsx`
    - `src/app/news/news-list.tsx`

### Member / User

- `/profile` -> `src/app/profile/page.tsx`
  - Related components:
    - `src/app/profile/form.tsx`
    - `src/app/profile/profile-photo-upload.tsx`
    - `src/app/profile/social-fee-status-notice.tsx` (per-person arrears, recorded intimation, deadline, or recorded discharge)
    - `src/components/country-combobox.tsx` (searchable country selector with flags)
  - The profile form limits marital status to Soltera/o, Casada/o,
    Divorciada/o, and Viuda/o.
- `/profile/children` -> `src/app/profile/children/page.tsx`
- `/profile/children/new` -> `src/app/profile/children/new/page.tsx`
  - Shows the suggested 2027 group from date of birth and confirms any manual
    exception using the shared `Cycle2027GroupField` component.
- `/profile/children/[childId]` -> `src/app/profile/children/[childId]/page.tsx`
- `/profile/children/[childId]/edit` -> `src/app/profile/children/[childId]/edit/page.tsx`
- `/profile/children/add-tutor` -> `src/app/profile/children/add-tutor/page.tsx`
- `/profile/payments` -> `src/app/profile/payments/page.tsx`
  - Member payment history.
- `/profile/notifications` -> `src/app/profile/notifications/page.tsx`
  - Notification preferences.
- `/profile/pickup-notices` -> `src/app/profile/pickup-notices/page.tsx`
- `/profile/pickup-notices/new` -> `src/app/profile/pickup-notices/new/page.tsx`
- `/profile/pickup-notices/[noticeId]/edit` -> `src/app/profile/pickup-notices/[noticeId]/edit/page.tsx`
- `/my-activities` -> `src/app/my-activities/page.tsx`
  - Member and professor activity view.
- `/my-payments` -> `src/app/my-payments/page.tsx`
  - Professor self-view for banking data, invoice upload/status, and payment history.
- `/chat` -> `src/app/chat/page.tsx`
  - Related client: `src/app/chat/chat-client.tsx`.
- `/notifications` -> `src/app/notifications/page.tsx`
  - Full in-app notification inbox.

### Professor

- `/professor/students` -> `src/app/professor/students/page.tsx`
  - Professor group/student overview. Admin can also inspect this view.
- `/professor/students/child/[childId]` -> `src/app/professor/students/child/[childId]/page.tsx`
  - Professor child/student detail.
- `/professor/students/parent/[userId]` -> `src/app/professor/students/parent/[userId]/page.tsx`
  - Professor parent/tutor detail.

### Accounting

All `/accounting/*` pages are guarded by `src/app/accounting/layout.tsx` and
require active `COUNTER` or `ADMIN`.
After login or switching into the `COUNTER` profile, the default landing page
is `/accounting`, the club financial overview.
The operator procedure manual for the current accounting routes and cashbox
rules is `docs/manuales/MANUAL_PROCEDIMIENTOS_CONTADURIA.md`.

- `/accounting` -> `src/app/accounting/page.tsx`
  - Shows the accounting dashboard. Income comes from approved payment transactions plus unmatched legacy social-fee/activity payment records through `src/lib/accounting-income-service.ts`, with linked duplicates excluded. Income sources are labeled as club collections (transfer and Mercado Pago); professor payments are expenses. Summary cards link to period- and source-filtered details in `/accounting/reports`, while transfer proofs awaiting review open the incoming-transfer review queue. If professor payment or month-close
    migrations are pending in the connected database, the page still renders
    with a warning and omits the unavailable totals.
- `/accounting/income/[paymentId]` -> `src/app/accounting/income/[paymentId]/page.tsx`
  - Shows the exact details for an approved manual-transfer or Mercado Pago transaction linked from the accounting dashboard. Manual transfers reuse the payment review detail, including its proof zoom and audit trail.
- `/accounting/social-fee` -> `src/app/accounting/social-fee/page.tsx`
  - Shows person-level social fee status and the club cashbox. Paid status reconciles legacy `SocialFeePayment` rows with approved, paid order lines in `Payment.rawData.socialFeePaymentLines`, deduplicated by person and fee period; unpaid rows identify the selected month. The `Caja del club` card links to `/accounting/social-fee/cashbox` for the transaction ledger and cumulative income/expense composition. Activity-linked movements stay in their activity cashbox.
- `/accounting/social-fee/cashbox` -> `src/app/accounting/social-fee/cashbox/page.tsx`
  - Shows the club cashbox ledger through the selected month: social fee transactions with both collection date and fee period, unassigned club income, and unassigned club expenses. Approved order payments and legacy social-fee rows are reconciled to avoid counting the same person-period twice. The calculated balance is explicitly marked as based on recorded operations because there is no independent opening balance.
- `/accounting/social-fee/intimations` -> `src/app/accounting/social-fee/intimations/page.tsx`
  - Lists people without recorded payments for the three most recent completed social-fee periods (not before their account/child record date), records an already delivered statutory intimation with method/evidence and calculates 30 calendar days, and records a post-deadline Commission Directiva decision plus communication to the declared domicile. A recorded discharge stops future social-fee billing for that individual but does not deactivate their web account. It does not send legal notices. Shared arrears calculation: `src/lib/social-fee-arrears.ts`; client forms: `social-fee-intimation-actions.tsx`; member alert: `src/app/profile/social-fee-status-notice.tsx`.
- `/accounting/debt-by-family` -> `src/app/accounting/debt-by-family/page.tsx`
  - The consolidated family-debt table searches responsible people and family members by name, email, accent-insensitive fuzzy matching, and common typos.
- `/accounting/manual-payments` -> `src/app/accounting/manual-payments/page.tsx`
  - Labeled “Transferencias informadas por socios”; review actions approve or reject an incoming transfer claim. Approval records a collection as income. Client state updates immediately; image proofs open in a zoomable overlay from `src/components/accounting/manual-payment-detail.tsx`.
- `/accounting/movements` -> `src/app/accounting/movements/page.tsx`
  - Shows the movement history; this is the only history route and is reached from the Contaduría “Movimientos” navigation item.
- `/accounting/movements/new` -> `src/app/accounting/movements/new/page.tsx`
- `/accounting/movements/[id]/edit` -> `src/app/accounting/movements/[id]/edit/page.tsx`
- `/accounting/movements/activities` -> `src/app/accounting/movements/activities/page.tsx`
  - Shows activity cashboxes only and is reached from the Contaduría “Actividades” navigation item. History is shown under `/accounting/movements`.
  - Activity cashbox reconciles detailed monthly/session payments with unmatched traditional participant receipts; legacy receipt amounts use the activity price because their records store no amount. The “Elegí una actividad” selector includes each activity's registered participant count beside its name.
- `/accounting/payments` -> `src/app/accounting/payments/page.tsx`
  - Lists income recorded through Mercado Pago as cobros received by the club.
- `/accounting/professors` -> `src/app/accounting/professors/page.tsx`
- `/accounting/professors/[id]` -> `src/app/accounting/professors/[id]/page.tsx`
  - Professor banking profile, invoice approval, and transfer tracking.
  - Renders banking/profile data even if professor invoice migrations are still
    pending; invoice actions show a migration warning until the DB is updated.
- `/accounting/reports` -> `src/app/accounting/reports/page.tsx`
  - Uses treasury perspective: incoming member transactions appear as cobros;
    professor payments and other club outflows appear as egresos/pagos. Filters
    and CSV/PDF exports use the same source labels.
  - Uses the same reconciled income source as the dashboard and month-close snapshot. It reports income and expenses by cashbox and concept; payment/order differences are listed as unassigned reconciliation rows. Date, activity cashbox, movement type, and source filters scope summary totals, timeline, detail, and CSV/PDF exports. The route accepts `from`, `to`, `type`, and `source` query parameters from dashboard summary cards.

### Admin

Most `/admin/*` pages are guarded by `src/app/admin/layout.tsx` and require
active `ADMIN`. `SUPER_ADMIN` is a capability boost inside the admin profile.

- `/admin/users` -> `src/app/admin/users/page.tsx`
- `/admin/users/new` -> `src/app/admin/users/new/page.tsx`
- `/admin/users/[id]` -> `src/app/admin/users/[id]/page.tsx`
- `/admin/users/[id]/view` -> `src/app/admin/users/[id]/view/page.tsx`
- `/admin/users/[id]/add-tutor` -> `src/app/admin/users/[id]/add-tutor/page.tsx`
- `/admin/users/[id]/child-enrollment` -> `src/app/admin/users/[id]/child-enrollment/page.tsx`
  - Adds child profiles and applies the suggested 2027 group or confirmed
    exception using `Cycle2027GroupField`.
- `/admin/users/[id]/children/[childId]/view` -> `src/app/admin/users/[id]/children/[childId]/view/page.tsx`
- `/admin/users/[id]/children/[childId]/edit` -> `src/app/admin/users/[id]/children/[childId]/edit/page.tsx`
- `/admin/users/[id]/merge-children` -> `src/app/admin/users/[id]/merge-children/page.tsx`
- `/admin/forms` -> `src/app/admin/forms/page.tsx`
- `/admin/forms/new` -> `src/app/admin/forms/new/page.tsx`
- `/admin/forms/[id]` -> `src/app/admin/forms/[id]/page.tsx`
- `/admin/forms/[id]/edit` -> `src/app/admin/forms/[id]/edit/page.tsx`
- `/admin/notifications` -> `src/app/admin/notifications/page.tsx`
  - `SUPER_ADMIN` capability only.
- `/admin/audit-log` -> `src/app/admin/audit-log/page.tsx`
  - `SUPER_ADMIN` capability only.
- `/admin/transport-admins` -> `src/app/admin/transport-admins/page.tsx`
  - Redirects to the “Permisos” tab in `/transporte/admin`.

### Forms

- `/forms/[id]` -> `src/app/forms/[id]/page.tsx`
  - Admin-guarded form display and response submission UI.

---

## API Routes

Methods below come from the current `route.ts` exports.

### Auth API

- `GET, POST` `/api/auth/[...nextauth]` -> `src/app/api/auth/[...nextauth]/route.ts`
- `GET` `/api/auth/post-login-redirect` -> `src/app/api/auth/post-login-redirect/route.ts`
- `POST` `/api/auth/request-password-reset` -> `src/app/api/auth/request-password-reset/route.ts`
- `POST` `/api/auth/reset-password` -> `src/app/api/auth/reset-password/route.ts`
- `POST` `/api/register` -> `src/app/api/register/route.ts`
- `POST` `/api/transporte/register` -> `src/app/api/transporte/register/route.ts`
  - Retired endpoint. Returns `410` with the standard Hualas registration URL;
    families now create accounts through `/api/register`.
- `GET` `/api/transporte/access` -> `src/app/api/transporte/access/route.ts`
  - Returns only whether the signed-in user can open the transport staff panel.
- `GET, POST` `/api/transporte/children` -> `src/app/api/transporte/children/route.ts`
  - Reads or creates minimal child data owned by the current account.
- `PATCH` `/api/transporte/children/[childId]` -> `src/app/api/transporte/children/[childId]/route.ts`
  - Updates only the transport group for an authorized child.
- `PATCH` `/api/transporte/contact` -> `src/app/api/transporte/contact/route.ts`
  - Saves only the signed-in user's contact phone.
- `GET` `/api/transporte/schedule` -> `src/app/api/transporte/schedule/route.ts`
  - Publishes Monday–Thursday service days with 9:00 departure and the
    previous-day 19:00 Argentina-time booking deadline. Weekly and day destinations are filtered to
    transport groups of children accessible to the signed-in family account.
- `GET, POST` `/api/transporte/reservations` -> `src/app/api/transporte/reservations/route.ts`
  - GET lists the signed-in family's active reservations across past and future
    dates, includes each week’s service-day IDs for the reservation summary, and
    excludes reversed payments from balances. POST transactionally adds
    individual outbound and/or return
    legs, with family ownership, group, deadline, and capacity checks. A single
    direction costs the same daily fare as a round trip; each four-day week
    costs $25,000 when every day has at least one selected direction. Family
    ownership is resolved before the
    transaction to avoid exhausting production's single-connection pool.
    Fleet sizing scales automatically by booking count using 15- or 19-seat
    vans.
- `DELETE` `/api/transporte/reservations/[legId]` -> `src/app/api/transporte/reservations/[legId]/route.ts`
  - Removes an owned future one-way leg or both legs of a round trip only when
    neither has payment recorded and the 12-hour deadline is open.
- `GET, POST` `/api/transporte/admin` -> `src/app/api/transporte/admin/route.ts`
  - ADMINs configure schedules and destinations. Explicit staff scopes gate
    schedule, destination, attendance, and payment mutations separately. Staff
    payment actions charge one family's outstanding day or week balance using
    Mercado Pago (`MERCADO_PAGO_IN_PERSON`) or EFT. `undoPayment` records an
    auditable reversal in `DbAuditLog` without deleting the original receipt.
    `closeTrip` writes a boarded-passenger manifest to `DbAuditLog`; GET returns
    the latest closure per day to attendance staff. GET omits guardian and
    payment data unless the caller has the matching grant. Reports use this
    endpoint only after the active ADMIN page guard succeeds.
- `GET, POST, DELETE` `/api/transporte/araucana` -> `src/app/api/transporte/araucana/route.ts`
  - Active ADMIN only. Creates widget sessions, creates or recovers trips under
    stable Hualas service-day references, updates passenger count or itinerary,
    sends a reviewed roster, closes trips, and manages the agency webhook.
    `ARAUCANA_TOKEN` stays server-side; roster transfer is a separate action
    with explicit confirmation in the panel.
- `POST` `/api/integrations/araucana/webhook` -> `src/app/api/integrations/araucana/webhook/route.ts`
  - Verifies timestamped HMAC-SHA256 signatures and stores webhook event
    metadata in `DbAuditLog` without passenger documents.
- `GET, POST, PATCH, DELETE` `/api/admin/transport-admins` -> `src/app/api/admin/transport-admins/route.ts`
  - Active ADMINs grant, edit, and revoke four scoped transport capabilities
    for active professors, with audit records.

### Users / Profile / Family API

- `GET, POST` `/api/users` -> `src/app/api/users/route.ts`
- `PATCH, DELETE` `/api/users/[id]` -> `src/app/api/users/[id]/route.ts`
- `GET, POST` `/api/users/[id]/children` -> `src/app/api/users/[id]/children/route.ts`
- `PUT, DELETE` `/api/users/[id]/children/[childId]` -> `src/app/api/users/[id]/children/[childId]/route.ts`
  - Child create/update APIs store the 2027 cycle group; update APIs recalculate
    on birth date changes and require confirmation for exceptions.
- `GET` `/api/users/[id]/photo` -> `src/app/api/users/[id]/photo/route.ts`
- `POST` `/api/users/[id]/reset-password` -> `src/app/api/users/[id]/reset-password/route.ts`
- `PATCH` `/api/profile` -> `src/app/api/profile/route.ts`
- `POST` `/api/profile/active-role` -> `src/app/api/profile/active-role/route.ts`
- `GET, POST` `/api/profile/photo` -> `src/app/api/profile/photo/route.ts`
- `GET, POST` `/api/children` -> `src/app/api/children/route.ts`
- `PUT, DELETE` `/api/children/[id]` -> `src/app/api/children/[id]/route.ts`
- `GET, POST` `/api/children/[id]/photo` -> `src/app/api/children/[id]/photo/route.ts`
- `GET` `/api/family-groups/[id]` -> `src/app/api/family-groups/[id]/route.ts`
- `GET, POST, DELETE` `/api/family-groups/[id]/members` -> `src/app/api/family-groups/[id]/members/route.ts`

### Activities API

- `POST` `/api/activities` -> `src/app/api/activities/route.ts`
- `PUT, DELETE` `/api/activities/[id]` -> `src/app/api/activities/[id]/route.ts`
- `GET, POST` `/api/activities/[id]/checkout` -> `src/app/api/activities/[id]/checkout/route.ts`
- `POST` `/api/activities/[id]/payment` -> `src/app/api/activities/[id]/payment/route.ts`
- `POST` `/api/activities/[id]/withdraw` -> `src/app/api/activities/[id]/withdraw/route.ts`
  - Requires an owned active registration, a withdrawal note of at least 50
    characters, and a rating from 0 to 5; payment status does not block the
    withdrawal.
- `GET, POST, DELETE` `/api/activities/[id]/image` -> `src/app/api/activities/[id]/image/route.ts`
- `GET, POST` `/api/activities/[id]/media` -> `src/app/api/activities/[id]/media/route.ts`
- `GET, DELETE` `/api/activities/[id]/media/[mediaId]` -> `src/app/api/activities/[id]/media/[mediaId]/route.ts`
- `POST` `/api/activities/[id]/days` -> `src/app/api/activities/[id]/days/route.ts`
- `POST` `/api/activities/[id]/days/[dayId]/reports` -> `src/app/api/activities/[id]/days/[dayId]/reports/route.ts`
- `POST` `/api/activities/[id]/groups` -> `src/app/api/activities/[id]/groups/route.ts`
- `POST` `/api/activities/cart/available` -> `src/app/api/activities/cart/available/route.ts`
- `POST` `/api/activities/cart/quote` -> `src/app/api/activities/cart/quote/route.ts`
- `POST` `/api/activities/cart/checkout` -> `src/app/api/activities/cart/checkout/route.ts`
  - The quote and checkout routes accept `socialFeeOnly: true` with an empty
    `items` array for a standalone social fee quote or checkout.
- `GET, POST` `/api/saved-locations` -> `src/app/api/saved-locations/route.ts`
- `PUT, PATCH, DELETE` `/api/activity-days/[dayId]` -> `src/app/api/activity-days/[dayId]/route.ts`
- `PATCH` `/api/activity-days/[dayId]/attendance` -> `src/app/api/activity-days/[dayId]/attendance/route.ts`
- `PATCH` `/api/activity-days/[dayId]/cancel` -> `src/app/api/activity-days/[dayId]/cancel/route.ts`
- `GET, POST` `/api/activity-days/[dayId]/pickup-notices` -> `src/app/api/activity-days/[dayId]/pickup-notices/route.ts`
- `PATCH, DELETE` `/api/activity-groups/[groupId]` -> `src/app/api/activity-groups/[groupId]/route.ts`
- `POST, DELETE` `/api/activity-groups/[groupId]/members` -> `src/app/api/activity-groups/[groupId]/members/route.ts`

### Mobile API

Native iPhone and Android clients use bearer-token auth through these
`/api/mobile/*` routes.

- `POST` `/api/mobile/auth/login` -> `src/app/api/mobile/auth/login/route.ts`
- `POST` `/api/mobile/auth/logout` -> `src/app/api/mobile/auth/logout/route.ts`
- `POST` `/api/mobile/auth/switch-role` -> `src/app/api/mobile/auth/switch-role/route.ts`
- `GET` `/api/mobile/me` -> `src/app/api/mobile/me/route.ts`
- `GET` `/api/mobile/home` -> `src/app/api/mobile/home/route.ts`
- `GET, PATCH` `/api/mobile/profile` -> `src/app/api/mobile/profile/route.ts`
- `GET, POST` `/api/mobile/profile/photo` -> `src/app/api/mobile/profile/photo/route.ts`
- `GET, POST` `/api/mobile/children` -> `src/app/api/mobile/children/route.ts`
- `GET, PUT` `/api/mobile/children/[id]` -> `src/app/api/mobile/children/[id]/route.ts`
- `GET, POST` `/api/mobile/children/[id]/photo` -> `src/app/api/mobile/children/[id]/photo/route.ts`
- `GET, POST, DELETE` `/api/mobile/family-groups/current/members` -> `src/app/api/mobile/family-groups/current/members/route.ts`
- `GET` `/api/mobile/activities` -> `src/app/api/mobile/activities/route.ts`
- `GET` `/api/mobile/activities/[dayId]` -> `src/app/api/mobile/activities/[dayId]/route.ts`
- `GET` `/api/mobile/activities/available` -> `src/app/api/mobile/activities/available/route.ts`
- `POST` `/api/mobile/activities/cart/quote` -> `src/app/api/mobile/activities/cart/quote/route.ts`
- `POST` `/api/mobile/activities/cart/checkout` -> `src/app/api/mobile/activities/cart/checkout/route.ts`
- `GET` `/api/mobile/news` -> `src/app/api/mobile/news/route.ts`
- `POST` `/api/mobile/news/read` -> `src/app/api/mobile/news/read/route.ts`
- `GET` `/api/mobile/messages` -> `src/app/api/mobile/messages/route.ts`
- `GET, POST` `/api/mobile/messages/[userId]` -> `src/app/api/mobile/messages/[userId]/route.ts`
- `GET` `/api/mobile/chat/contacts` -> `src/app/api/mobile/chat/contacts/route.ts`
- `GET, PATCH` `/api/mobile/notifications` -> `src/app/api/mobile/notifications/route.ts`
- `PATCH` `/api/mobile/notifications/[id]` -> `src/app/api/mobile/notifications/[id]/route.ts`
- `POST` `/api/mobile/devices` -> `src/app/api/mobile/devices/route.ts`
- `GET` `/api/mobile/payments` -> `src/app/api/mobile/payments/route.ts`
- `GET, POST` `/api/mobile/pickup-notices` -> `src/app/api/mobile/pickup-notices/route.ts`
- `GET` `/api/mobile/pickup-notices/options` -> `src/app/api/mobile/pickup-notices/options/route.ts`
- `PUT, DELETE` `/api/mobile/pickup-notices/[noticeId]` -> `src/app/api/mobile/pickup-notices/[noticeId]/route.ts`
- `GET` `/api/mobile/professor/attendance` -> `src/app/api/mobile/professor/attendance/route.ts`
- `GET, PATCH` `/api/mobile/professor/attendance/[dayId]` -> `src/app/api/mobile/professor/attendance/[dayId]/route.ts`
- `GET` `/api/mobile/professor/groups` -> `src/app/api/mobile/professor/groups/route.ts`
- `GET` `/api/mobile/professor/groups/[groupId]` -> `src/app/api/mobile/professor/groups/[groupId]/route.ts`
- `GET` `/api/mobile/professor/students` -> `src/app/api/mobile/professor/students/route.ts`

### Messaging API

- `GET` `/api/messages` -> `src/app/api/messages/route.ts`
- `GET, POST` `/api/messages/[userId]` -> `src/app/api/messages/[userId]/route.ts`
- `POST` `/api/messages/groups/[groupId]` -> `src/app/api/messages/groups/[groupId]/route.ts`
- `GET` `/api/chat` -> `src/app/api/chat/route.ts`

### News API

- `POST` `/api/news` -> `src/app/api/news/route.ts`
- `PUT` `/api/news/[id]` -> `src/app/api/news/[id]/route.ts`
- `GET` `/api/news/[id]/media` -> `src/app/api/news/[id]/media/route.ts`
- `POST` `/api/news/read` -> `src/app/api/news/read/route.ts`

### Notifications API

- `GET, PATCH` `/api/notifications` -> `src/app/api/notifications/route.ts`
- `PATCH` `/api/notifications/[id]` -> `src/app/api/notifications/[id]/route.ts`
- `GET, PUT` `/api/notifications/preferences` -> `src/app/api/notifications/preferences/route.ts`
- `POST` `/api/notifications/subscriptions` -> `src/app/api/notifications/subscriptions/route.ts`
- `DELETE` `/api/notifications/subscriptions/[id]` -> `src/app/api/notifications/subscriptions/[id]/route.ts`

### Forms API

- `GET, POST` `/api/forms` -> `src/app/api/forms/route.ts`
- `GET, PUT, DELETE` `/api/forms/[id]` -> `src/app/api/forms/[id]/route.ts`
- `GET, POST` `/api/forms/[id]/responses` -> `src/app/api/forms/[id]/responses/route.ts`

### Accounting / Payment API

- `GET, POST` `/api/accounting/movements` -> `src/app/api/accounting/movements/route.ts`
- `PUT, DELETE` `/api/accounting/movements/[id]` -> `src/app/api/accounting/movements/[id]/route.ts`
- `GET, POST` `/api/accounting/movements/[id]/receipt` -> `src/app/api/accounting/movements/[id]/receipt/route.ts`
- `GET` `/api/accounting/reports` -> `src/app/api/accounting/reports/route.ts`
- `GET, PATCH` `/api/accounting/social-fee` -> `src/app/api/accounting/social-fee/route.ts`
- `POST` `/api/accounting/social-fee/intimations` -> `src/app/api/accounting/social-fee/intimations/route.ts`
  - Records an already delivered intimation only after checking that the person still has three unpaid periods.
- `PATCH` `/api/accounting/social-fee/intimations/[id]` -> `src/app/api/accounting/social-fee/intimations/[id]/route.ts`
  - After the 30-day deadline, records discharge and the date/reference for fehaciente communication.
- `GET, POST` `/api/accounting/month-close` -> `src/app/api/accounting/month-close/route.ts`
- `GET` `/api/accounting/manual-payments` -> `src/app/api/accounting/manual-payments/route.ts`
- `POST` `/api/accounting/manual-payments/[id]/approve` -> `src/app/api/accounting/manual-payments/[id]/approve/route.ts`
  - Approval writes the linked order, payment, and enrollment updates in one transaction using the unextended Prisma client; audit rows share that transaction to avoid opening a second Supavisor connection.
- `POST` `/api/accounting/manual-payments/[id]/reject` -> `src/app/api/accounting/manual-payments/[id]/reject/route.ts`
- `GET` `/api/accounting/manual-payments/[id]/receipt` -> `src/app/api/accounting/manual-payments/[id]/receipt/route.ts`
- `GET` `/api/billing/concepts` -> `src/app/api/billing/concepts/route.ts`
- `POST` `/api/orders/draft` -> `src/app/api/orders/draft/route.ts`
- `POST` `/api/orders/[id]/items` -> `src/app/api/orders/[id]/items/route.ts`
- `POST` `/api/orders/[id]/confirm` -> `src/app/api/orders/[id]/confirm/route.ts`
- `POST` `/api/orders/[id]/cancel` -> `src/app/api/orders/[id]/cancel/route.ts`
- `POST` `/api/orders/[id]/payments` -> `src/app/api/orders/[id]/payments/route.ts`
- `POST` `/api/payments/[id]/approve` -> `src/app/api/payments/[id]/approve/route.ts`
- `POST` `/api/payments/[id]/reject` -> `src/app/api/payments/[id]/reject/route.ts`

### Professor Payments API

- `GET, PUT` `/api/professors/[id]/profile` -> `src/app/api/professors/[id]/profile/route.ts`
- `GET, POST` `/api/professors/[id]/payments` -> `src/app/api/professors/[id]/payments/route.ts`
  - `POST` approves a pending professor invoice and creates the linked payment record.
- `GET, POST` `/api/professors/[id]/invoices` -> `src/app/api/professors/[id]/invoices/route.ts`
- `PATCH, DELETE` `/api/professor-payments/[paymentId]` -> `src/app/api/professor-payments/[paymentId]/route.ts`
  - `PATCH` marks an approved professor payment as transferred and syncs the invoice status.
- `DELETE` `/api/professor-invoices/[invoiceId]` -> `src/app/api/professor-invoices/[invoiceId]/route.ts`
- `GET` `/api/professor-invoices/[invoiceId]/file` -> `src/app/api/professor-invoices/[invoiceId]/file/route.ts`

### Pickup Notices API

- `PUT, DELETE` `/api/pickup-notices/[noticeId]` -> `src/app/api/pickup-notices/[noticeId]/route.ts`
- `POST` `/api/pickup-notices/[noticeId]/acknowledgments` -> `src/app/api/pickup-notices/[noticeId]/acknowledgments/route.ts`

### Admin API

- `GET` `/api/admin/audit-log` -> `src/app/api/admin/audit-log/route.ts`
- `POST` `/api/admin/users/[id]/tutors` -> `src/app/api/admin/users/[id]/tutors/route.ts`
- `POST` `/api/admin/users/[id]/merge-children` -> `src/app/api/admin/users/[id]/merge-children/route.ts`

### Mercado Pago API

- `GET, POST` `/api/mercadopago/notifications` -> `src/app/api/mercadopago/notifications/route.ts`
  - Verifies webhook signatures and processes approved payments through
    `src/lib/services/mercado-pago-accounting-service.ts`. Metadata normalization
    lives in `src/lib/mercadopago-metadata.ts`. Processing failures return 503
    for retry. Web and mobile checkout routes provide charged social-fee lines
    separately from included fees.

### Public / Content API

- `GET` `/api/documental-pequenos-habitantes/pdf` -> `src/app/api/documental-pequenos-habitantes/pdf/route.ts`

---

## Native App Code

- iPhone app: `iphone/HualasMobile/`
  - Setup and workflow: `iphone/README.md`
  - Uses `/api/mobile/*`.
- Android app: `android/`
  - Setup and workflow: `android/README.md`
  - Backend contract: `android/API_CONTRACT.md`
  - Uses `/api/mobile/*`.

---

## Shared Files

- Root layout: `src/app/layout.tsx`
- Navbar: `src/components/navbar.tsx`
- Footer: `src/components/footer.tsx`
- Providers: `src/components/providers.tsx`
- Global styles: `src/app/globals.css`
- Prisma schema: `prisma/schema.prisma`
- Prisma client: `src/lib/prisma.ts`
- 2027 cycle group assignment: `src/lib/cycle-2027-groups.ts` and
  `src/components/cycle-2027-group-field.tsx`; child create/update APIs validate
  the suggested or explicitly confirmed group. Legacy 6th-grade “Caballito del
  diablo” values normalize to the current “Choique” group.
- Transport schedule and reservation timing: `src/lib/transport/schedule.ts`;
  it defines Buenos Aires 9:00 departure, the previous-day 19:00 cutoff, and Monday to
  Thursday week validation. Transport child and destination forms reuse
  `CYCLE_2027_GROUPS` from `src/lib/cycle-2027-groups.ts`.
- Araucana integration credential storage: `TransportAraucanaConfig` in
  `prisma/schema.prisma`, with RLS and Data API denial in
  `prisma/migrations/20261217120000_transport_araucana_integration/`.
- Family child creation and group assignment APIs: `/api/transporte/children`
  and `/api/transporte/children/[childId]`; reads and changes are scoped to
  children accessible to the signed-in family account.
- Transport staff permissions are stored on `TransportAdminGrant` and resolved
  in `src/lib/transport/access.ts`. Migration
  `prisma/migrations/20261129150000_transport_scoped_staff_permissions/`
  adds schedule, destinations, attendance, and payment flags while retaining
  previous grant behavior.
- Database security design and access matrix: `docs/security/database-access.md`
- Applied Supabase Data API lock-down: `prisma/migrations/20261126120000_lock_down_supabase_data_api/migration.sql`
- SavedLocation Data API lock-down: `prisma/migrations/20261129130000_saved_location_data_api_lockdown/migration.sql`
- Summer transport schema: `prisma/migrations/20261126110000_transport_summer/migration.sql`
- Summer transport SQL checks: `prisma/security-tests/transport-security.sql`
- Transport access and pricing helpers: `src/lib/transport/`
- Transport operations UI: `src/app/transporte/admin/transport-admin-panel.tsx`;
  daily attendance, family payments, payment reversals, and saved day-close
  manifests are handled by `src/app/api/transporte/admin/route.ts`; reversals
  and manifests are recorded in `DbAuditLog`. Admin-only reports live at
  `src/app/transporte/admin/informe/` and use the permission-scoped admin API.
- Araucana integration UI: `src/app/transporte/admin/araucana-integration.tsx`;
  API signing and server-only requests: `src/lib/transport/araucana.ts`.
  Configure `ARAUCANA_TOKEN` on the server. The one-time webhook secret is
  encrypted in `TransportAraucanaConfig` after registration.
- EFT transport payment method schema change:
  `prisma/migrations/20261206120000_transport_eft_payment_method/`.
- Staging SQL assertions for RLS/grants: `prisma/security-tests/data-api-lockdown.sql`
- Family child access scope: `src/lib/family-access.ts`
- Auth options: `src/lib/auth.ts`
- Role helpers: `src/lib/roles.ts`
- Route/page guards: `src/lib/role-guards.tsx`
- Mercado Pago helpers: `src/lib/mercadopago.ts`
- Mercado Pago webhook logic: `src/lib/mercadopago-webhooks.ts`
- Mobile auth helpers: `src/lib/mobile-auth.ts`
- Notifications: `src/lib/notifications/`
- Shared UI components: `src/components/ui/`

---

## Access Notes

- Public users can use public pages and auth flows.
- Logged-in `MEMBER` users can access profile, children/family tools,
  notifications, chat, activity cart/checkout, payments, pickup notices, news,
  and `/my-activities`.
- Logged-in `PROFESSOR` users can access `/my-activities`,
  `/professor/students`, assigned groups, attendance-related activity day
  views, professor payments, chat, news, and notifications.
- `COUNTER` and active `ADMIN` users can access `/accounting/*`.
- Active `ADMIN` users can access `/admin/*`, activities management, forms, and
  users.
- `SUPER_ADMIN` is a capability used inside active `ADMIN`; it gates admin
  notifications and audit log.
- Role switching uses `User.activeRole` plus `UserRoleAssignment` capabilities.
- `TRANSPORT_ONLY` accounts are restricted by middleware to `/transporte/*`,
  login/password-recovery pages, NextAuth endpoints, and `/api/transporte/*`;
  other APIs return 403 and other pages redirect to the transport entry.
  Mobile login and bearer-session validation also reject transport-only users.
  Transport grants are independent from global `ADMIN`.
- In `/transporte/admin`, professors need explicit `TransportAdminGrant`
  permissions and must be using the active `PROFESSOR` profile. Active
  `ADMIN` has full access. Each action is checked separately, and GET selects
  only the passenger, attendance, and payment fields required by those
  permissions. A member profile cannot reuse a professor's transport grant.

## Maintenance

- `scripts/import-mountain-roster.cjs` previews or imports the reviewed
  Escuela de Montaña Verano group sheets into `ActivityEnrollmentRoster`.
  Run with an XLSX path and activity ID. Add `--apply` to insert rows.
  Duplicate or invalid document numbers are excluded. Family match keys
  identify possible siblings for review. The import does not create
  enrollments, link accounts, or record payments.
- `src/lib/activities/enrollment-roster.ts` supplies imported roster rows
  to activity and group pages. Active admins see all groups and professors
  see their assigned groups. The display omits family contact and document
  data. Imported rows remain separate from active enrollments and attendance.

This map is part of the implementation contract. Whenever a task adds or
changes a page, API endpoint, role-specific flow, native app surface, guard,
shared feature area, or important integration, update this file in the same
change.

Future agents should be able to discover that functionality exists from this
map without scanning the whole app first.

To check this map against the filesystem, compare:

- frontend pages: `find src/app -type f -name page.tsx | sort`
- API routes: `find src/app/api -type f -name route.ts | sort`
- exported methods: inspect `export function GET/POST/PUT/PATCH/DELETE` in each
  route file.
