import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import {
  buildCartQuote,
  buildCartQuoteErrorResponse,
} from '@/lib/cart-checkout';
import type { SummerMountainPackage } from '@/lib/summer-mountain-packages';

type CartItem = {
  activityId: string;
  target?: string;
  targetLabel?: string;
  groupId?: string;
  activityDayId?: string;
  activityDayLabel?: string;
  activityDayIds?: string[];
  packageType?: SummerMountainPackage;
  packageMonth?: number;
  packageWeekStarts?: string[];
  packageLabel?: string;
};

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  const items = Array.isArray((payload as { items?: unknown } | null)?.items)
    ? ((payload as { items: CartItem[] }).items ?? [])
    : [];
  const socialFeeOnly =
    (payload as { socialFeeOnly?: unknown } | null)?.socialFeeOnly === true;
  const socialFeeMonths = Number(
    (payload as { socialFeeMonths?: unknown } | null)?.socialFeeMonths ?? 1
  );

  try {
    const quote = await buildCartQuote({
      userId: (session.user as { id: string }).id,
      items,
      ...(socialFeeOnly ? { socialFeeOnly } : {}),
      ...(socialFeeOnly ? { socialFeeMonths } : {}),
    });

    return NextResponse.json({
      activityLines: quote.activityLines,
      activityMonthlyPaymentLines: quote.activityMonthlyPaymentLines,
      discountLines: quote.discountLines,
      socialFeeLines: quote.socialFeeLines,
      mercadoPagoFeeLines: quote.mercadoPagoFeeLines,
      totalActivityAmount: quote.totalActivityAmount,
      totalActivityMonthlyPaymentAmount:
        quote.totalActivityMonthlyPaymentAmount,
      totalDiscountAmount: quote.totalDiscountAmount,
      totalSocialFeeAmount: quote.totalSocialFeeAmount,
      totalMercadoPagoFeeAmount: quote.totalMercadoPagoFeeAmount,
      totalAmount: quote.totalAmount,
      totalAmountWithMercadoPagoFee: quote.totalAmountWithMercadoPagoFee,
      socialFeeAmount: quote.socialFeeAmount,
      socialFeeMonths: quote.socialFeeMonths,
    });
  } catch (error) {
    const response = buildCartQuoteErrorResponse(error);
    if (response) {
      return NextResponse.json(
        { error: response.message },
        { status: response.status }
      );
    }
    throw error;
  }
}
