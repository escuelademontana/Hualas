import {
  hideFamilyActivitiesForRole,
  isFamilyActivityPage,
} from '../family-activity-visibility';
import { isNotificationVisibleForActiveRole } from '../notifications/visibility';

describe('temporary family activity visibility', () => {
  it('hides family activities by default while retaining staff access', () => {
    expect(hideFamilyActivitiesForRole('MEMBER')).toBe(true);
    expect(hideFamilyActivitiesForRole(null)).toBe(true);
    expect(hideFamilyActivitiesForRole('ADMIN')).toBe(false);
    expect(hideFamilyActivitiesForRole('PROFESSOR')).toBe(false);
    expect(hideFamilyActivitiesForRole('COUNTER')).toBe(false);
  });

  it('matches activity and payment pages without blocking transport', () => {
    expect(isFamilyActivityPage('/activities/cart')).toBe(true);
    expect(isFamilyActivityPage('/my-activities')).toBe(true);
    expect(isFamilyActivityPage('/profile/payments')).toBe(true);
    expect(isFamilyActivityPage('/transporte/mis-reservas')).toBe(false);
    expect(isFamilyActivityPage('/activities-other')).toBe(false);
  });

  it('hides activity notifications from members while preserving transport and staff notifications', () => {
    const activity = {
      type: 'ACTIVITY_DAY_NEW' as const,
      url: '/activities/example',
    };
    expect(isNotificationVisibleForActiveRole(activity, 'MEMBER')).toBe(false);
    expect(isNotificationVisibleForActiveRole(activity, 'PROFESSOR')).toBe(
      true
    );
    expect(
      isNotificationVisibleForActiveRole(
        {
          type: 'PAYMENT_APPROVED',
          url: '/transporte/mis-reservas',
        },
        'MEMBER'
      )
    ).toBe(true);
  });
});
