// Re-enable the family web activity area by setting this to "true" and rebuilding.
export const showFamilyActivities =
  process.env.NEXT_PUBLIC_SHOW_FAMILY_ACTIVITIES === 'true';

export function hideFamilyActivitiesForRole(role?: string | null) {
  return !showFamilyActivities && (!role || role === 'MEMBER');
}

export function isFamilyActivityPage(pathname: string) {
  return [
    '/activities',
    '/my-activities',
    '/public-activities',
    '/profile/payments',
    '/escuela-de-montana',
  ].some((path) => pathname === path || pathname.startsWith(`${path}/`));
}
