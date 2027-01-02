import { randomUUID } from 'node:crypto';
import { del, put } from '@vercel/blob';
import {
  ActivityType,
  BillableConceptCode,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { basePrisma, prisma } from '@/lib/prisma';
import { registerActivityParticipantPayment } from '@/lib/activity-payments';
import { getActivityParticipantKey } from '@/lib/activity-participants';
import { registerSocialFeePayment } from '@/lib/social-fee';
import { familyGroupService } from '@/lib/services/family-group-service';
import { finalizePaidActivityEnrollment } from '@/lib/services/activity-enrollment-finalization';
import {
  appendManualPaymentReview,
  createManualPaymentRawData,
  getManualPaymentReviews,
  getManualPaymentRawData,
  paymentStatusClass,
  paymentStatusLabel,
  validateManualPaymentFileContent,
  type ManualPaymentReviewEntry,
} from '@/lib/manual-payments';
import type { CartQuote } from '@/lib/cart-checkout';
import { buildManualPaymentReceiptUrl } from '@/lib/blob-urls';
import { buildAccountingSimilarityCondition } from '@/lib/accounting-search';
import {
  isSummerMountainPackage,
  SUMMER_MOUNTAIN_PACKAGES,
} from '@/lib/summer-mountain-packages';
import {
  notifyManualPaymentApproved,
  notifyManualPaymentRejected,
} from '@/lib/notifications/notification-service';

type CurrentUser = {
  id: string;
  email?: string | null;
  name?: string | null;
  lastName?: string | null;
};

type ManualPaymentListQuery = {
  status?: PaymentStatus | null;
  q?: string;
  limit: number;
  offset: number;
};

export type ManualPaymentSummary = {
  id: string;
  orderId: string;
  responsibleUserId: string | null;
  status: PaymentStatus;
  amount: number;
  currency: string;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  payerName: string | null;
  payerEmail: string | null;
  receiptUrl: string | null;
  accountantComments: string | null;
  previousRejections: number;
  proofContentType: string | null;
  proofFileName: string | null;
  customerName: string;
  customerEmail: string;
  activities: Array<{
    id: string;
    name: string;
    description: string | null;
    targetId: string | null;
    targetLabel: string | null;
    participantName: string;
  }>;
  reviews: ManualPaymentReviewEntry[];
  rawData: ReturnType<typeof getManualPaymentRawData>;
};

type ManualPaymentListResponse = {
  total: number;
  items: ManualPaymentSummary[];
};

type PaymentIdRow = {
  id: string;
};

type CountRow = {
  count: number;
};

class ManualPaymentApprovalBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ManualPaymentApprovalBlockedError';
  }
}

function currentPeriod() {
  const now = new Date();
  return {
    month: now.getUTCMonth() + 1,
    year: now.getUTCFullYear(),
  };
}

function normalizeName(
  name?: string | null,
  lastName?: string | null,
  fallback = 'Sin nombre'
) {
  return `${name ?? ''} ${lastName ?? ''}`.trim() || fallback;
}

function sanitizeFileName(name: string) {
  const trimmed = name.trim().replace(/\s+/g, '-');
  return trimmed.replace(/[^a-zA-Z0-9._-]/g, '');
}

async function getBillableConceptIds() {
  const [activityFeeConcept, socialFeeConcept, discountConcept] =
    await prisma.$transaction([
      prisma.billableConcept.upsert({
        where: { code: BillableConceptCode.ACTIVITY_FEE },
        create: {
          code: BillableConceptCode.ACTIVITY_FEE,
          name: 'Cuota de actividad',
          active: true,
        },
        update: {
          active: true,
        },
        select: { id: true },
      }),
      prisma.billableConcept.upsert({
        where: { code: BillableConceptCode.SOCIAL_FEE },
        create: {
          code: BillableConceptCode.SOCIAL_FEE,
          name: 'Cuota social',
          active: true,
        },
        update: {
          active: true,
        },
        select: { id: true },
      }),
      prisma.billableConcept.upsert({
        where: { code: BillableConceptCode.DISCOUNT },
        create: {
          code: BillableConceptCode.DISCOUNT,
          name: 'Descuento familiar',
          active: true,
        },
        update: {
          name: 'Descuento familiar',
          active: true,
        },
        select: { id: true },
      }),
    ]);

  return {
    activityFeeConceptId: activityFeeConcept.id,
    socialFeeConceptId: socialFeeConcept.id,
    discountConceptId: discountConcept.id,
  };
}

function buildManualPaymentUploadPath(paymentId: string, fileName: string) {
  const now = new Date();
  const dateSegment = now.toISOString().slice(0, 10);
  return `manual-payments/${dateSegment}/${paymentId}/${sanitizeFileName(fileName)}`;
}

function mapPaymentToReview(
  payment: {
    id: string;
    orderId: string;
    status: PaymentStatus;
    amount: number;
    currency: string;
    paidAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    payerName: string | null;
    payerEmail: string | null;
    receiptUrl: string | null;
    rawData: Prisma.JsonValue | null;
    order: {
      responsibleUserId: string | null;
      responsibleName: string;
      responsibleEmail: string;
      items: Array<{
        billableConcept: { code: string };
        activity: {
          id: string;
          name: string;
          description: string | null;
        } | null;
        description: string;
      }>;
    };
  },
  childNameById: Map<string, string>
): ManualPaymentSummary {
  const rawData = getManualPaymentRawData(payment.rawData);
  const reviews = getManualPaymentReviews(payment.rawData);
  const validatedItems = rawData.validatedItems ?? [];
  const activitySources = [
    ...validatedItems.map((item) => ({
      target: item.target,
      targetLabel: item.targetLabel,
    })),
    ...(rawData.activityMonthlyPaymentLines ?? []).map((line) => ({
      target: line.childId ?? 'self',
      targetLabel: line.targetLabel,
    })),
  ];
  const activities = payment.order.items
    .filter((item) => item.billableConcept.code === 'ACTIVITY_FEE')
    .map((item, index) => {
      const activity = item.activity;
      const fallbackName = item.description?.trim() || 'Sin actividad';
      const source = activitySources[index];
      const targetId =
        source?.target && source.target !== 'self' ? source.target : null;
      const participantName = targetId
        ? (childNameById.get(targetId) ?? source?.targetLabel ?? 'Menor')
        : (source?.targetLabel ?? 'Titular');

      return {
        id: activity?.id ?? `${payment.id}:${index}`,
        name: activity?.name ?? fallbackName,
        description: activity?.description ?? item.description ?? null,
        targetId,
        targetLabel: source?.targetLabel ?? null,
        participantName,
      };
    })
    .filter((activity, index, array) => {
      if (activity.name !== 'Sin actividad') return true;
      return array.length === 1 || index === 0;
    });

  return {
    id: payment.id,
    orderId: payment.orderId,
    responsibleUserId: payment.order.responsibleUserId,
    status: payment.status,
    amount: payment.amount,
    currency: payment.currency,
    paidAt: payment.paidAt,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
    payerName: payment.payerName,
    payerEmail: payment.payerEmail,
    receiptUrl: buildManualPaymentReceiptUrl(payment.id),
    accountantComments: rawData.accountantComments ?? null,
    previousRejections: rawData.previousRejections ?? 0,
    proofContentType: rawData.proofContentType ?? null,
    proofFileName: rawData.proofFileName ?? null,
    customerName:
      payment.payerName ?? normalizeName(payment.order.responsibleName, null),
    customerEmail: payment.payerEmail ?? payment.order.responsibleEmail,
    activities,
    reviews,
    rawData,
  };
}

export async function listManualPayments({
  status,
  q,
  limit,
  offset,
}: ManualPaymentListQuery): Promise<ManualPaymentListResponse> {
  const filters: Prisma.Sql[] = [
    Prisma.sql`p."provider"::text = 'MANUAL_TRANSFER'`,
  ];

  if (status) {
    filters.push(Prisma.sql`p."status"::text = ${status}`);
  }

  if (q) {
    filters.push(
      buildAccountingSimilarityCondition(q, [
        Prisma.sql`p."payerName"`,
        Prisma.sql`p."payerEmail"`,
        Prisma.sql`o."responsibleName"`,
        Prisma.sql`o."responsibleEmail"`,
        Prisma.sql`a."name"`,
        Prisma.sql`oi."description"`,
      ])
    );
  }

  const [countRows, paymentIdRows] = await Promise.all([
    prisma.$queryRaw<CountRow[]>`
      SELECT COUNT(DISTINCT p."id")::int AS "count"
      FROM "Payment" p
      JOIN "Order" o ON o."id" = p."orderId"
      LEFT JOIN "OrderItem" oi ON oi."orderId" = o."id"
      LEFT JOIN "Activity" a ON a."id" = oi."activityId"
      WHERE ${Prisma.join(filters, ' AND ')}
    `,
    prisma.$queryRaw<PaymentIdRow[]>`
      SELECT p."id"
      FROM "Payment" p
      JOIN "Order" o ON o."id" = p."orderId"
      LEFT JOIN "OrderItem" oi ON oi."orderId" = o."id"
      LEFT JOIN "Activity" a ON a."id" = oi."activityId"
      WHERE ${Prisma.join(filters, ' AND ')}
      GROUP BY p."id", p."createdAt"
      ORDER BY p."createdAt" DESC
      OFFSET ${offset}
      LIMIT ${limit}
    `,
  ]);
  const paymentIds = paymentIdRows.map((row) => row.id);
  const paymentOrder = new Map(paymentIds.map((id, index) => [id, index]));
  const payments =
    paymentIds.length > 0
      ? (
          await prisma.payment.findMany({
            where: { id: { in: paymentIds } },
            include: {
              order: {
                select: {
                  responsibleUserId: true,
                  responsibleName: true,
                  responsibleEmail: true,
                  items: {
                    orderBy: { createdAt: 'asc' },
                    select: {
                      description: true,
                      billableConcept: {
                        select: {
                          code: true,
                        },
                      },
                      activity: {
                        select: {
                          id: true,
                          name: true,
                          description: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          })
        ).sort(
          (left, right) =>
            (paymentOrder.get(left.id) ?? 0) - (paymentOrder.get(right.id) ?? 0)
        )
      : [];
  const childIds = Array.from(
    new Set(
      payments.flatMap((payment) => {
        const rawData = getManualPaymentRawData(payment.rawData);
        return [
          ...(rawData.validatedItems ?? [])
            .map((item) =>
              item.target && item.target !== 'self' ? item.target : null
            )
            .filter((target): target is string => Boolean(target)),
          ...(rawData.activityMonthlyPaymentLines ?? [])
            .map((line) => line.childId)
            .filter((target): target is string => Boolean(target)),
        ];
      })
    )
  );
  const childNameById = new Map<string, string>();
  if (childIds.length > 0) {
    const children = await prisma.child.findMany({
      where: { id: { in: childIds } },
      select: {
        id: true,
        name: true,
        lastName: true,
      },
    });

    for (const child of children) {
      childNameById.set(child.id, normalizeName(child.name, child.lastName));
    }
  }

  return {
    total: countRows[0]?.count ?? 0,
    items: payments.map((payment) =>
      mapPaymentToReview(payment, childNameById)
    ),
  };
}

export async function getManualPaymentById(id: string) {
  const payment = await prisma.payment.findFirst({
    where: {
      id,
      provider: 'MANUAL_TRANSFER',
    },
    include: {
      order: {
        select: {
          responsibleUserId: true,
          responsibleName: true,
          responsibleEmail: true,
          items: {
            orderBy: { createdAt: 'asc' },
            select: {
              description: true,
              billableConcept: {
                select: {
                  code: true,
                },
              },
              activity: {
                select: {
                  id: true,
                  name: true,
                  description: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!payment) {
    return null;
  }

  const rawData = getManualPaymentRawData(payment.rawData);
  const childIds = [
    ...(rawData.validatedItems ?? [])
      .map((item) =>
        item.target && item.target !== 'self' ? item.target : null
      )
      .filter((target): target is string => Boolean(target)),
    ...(rawData.activityMonthlyPaymentLines ?? [])
      .map((line) => line.childId)
      .filter((target): target is string => Boolean(target)),
  ];
  const childNameById = new Map<string, string>();
  if (childIds.length > 0) {
    const children = await prisma.child.findMany({
      where: { id: { in: childIds } },
      select: {
        id: true,
        name: true,
        lastName: true,
      },
    });

    for (const child of children) {
      childNameById.set(child.id, normalizeName(child.name, child.lastName));
    }
  }

  return mapPaymentToReview(payment, childNameById);
}

export async function createManualPaymentCheckout(input: {
  user: CurrentUser;
  quote: CartQuote;
  proofFile: File;
}) {
  const validation = await validateManualPaymentFileContent(input.proofFile);
  if (!validation.ok) {
    return { error: validation.error, status: 400 as const };
  }

  const paymentId = randomUUID();
  const uploadPath = buildManualPaymentUploadPath(
    paymentId,
    input.proofFile.name || 'proof.pdf'
  );
  const uploadedFile = await put(uploadPath, input.proofFile, {
    access: 'private',
    contentType: validation.file.contentType,
  });

  try {
    const { activityFeeConceptId, socialFeeConceptId, discountConceptId } =
      await getBillableConceptIds();
    const familyGroup =
      await familyGroupService.getOrCreateFamilyGroupByResponsible({
        id: input.user.id,
        name: input.user.name ?? null,
        lastName: input.user.lastName ?? null,
        email: input.user.email?.trim() || 'sin-email@hualas.local',
        phone: null,
      });
    const payment = await prisma.$transaction(
      async (tx) => {
        const now = new Date();
        const period = currentPeriod();
        const subtotal =
          input.quote.totalActivityAmount +
          input.quote.totalActivityMonthlyPaymentAmount +
          input.quote.totalSocialFeeAmount;
        const order = await tx.order.create({
          data: {
            familyGroupId: familyGroup.id,
            responsibleUserId: input.user.id,
            responsibleName:
              input.user.name?.trim() ||
              `${input.user.name ?? ''} ${input.user.lastName ?? ''}`.trim() ||
              input.user.email?.trim() ||
              'Sin nombre',
            responsibleEmail:
              input.user.email?.trim() || 'sin-email@hualas.local',
            periodMonth: period.month,
            periodYear: period.year,
            status: 'PENDING_PAYMENT',
            subtotal,
            discountTotal: input.quote.totalDiscountAmount,
            surchargeTotal: 0,
            total: input.quote.totalAmount,
          },
        });

        for (const [index, item] of input.quote.activityLines.entries()) {
          const source = input.quote.validatedItems[index];
          const isChildTarget = source?.target && source.target !== 'self';
          await tx.orderItem.create({
            data: {
              orderId: order.id,
              // null for child registrations — PostgreSQL treats NULL != NULL in
              // unique constraints, so multiple child items never conflict.
              memberId: isChildTarget ? null : input.user.id,
              activityId: item.id,
              billableConceptId: activityFeeConceptId,
              description: source?.packageLabel
                ? `${item.name} · ${source.targetLabel ?? 'Participante'} · ${source.packageLabel}`
                : item.name,
              quantity: 1,
              unitPrice: item.amount,
              total: item.amount,
              periodMonth: period.month,
              periodYear: period.year,
            },
          });
        }

        for (const line of input.quote.activityMonthlyPaymentLines) {
          await tx.orderItem.create({
            data: {
              orderId: order.id,
              memberId: line.childId ? null : line.userId,
              activityId: line.activityId,
              billableConceptId: activityFeeConceptId,
              description: line.activityName,
              quantity: 1,
              unitPrice: line.amount,
              total: line.amount,
              periodMonth: line.periodMonth,
              periodYear: line.periodYear,
            },
          });
        }

        if (input.quote.totalDiscountAmount > 0) {
          await tx.orderItem.create({
            data: {
              orderId: order.id,
              memberId: input.user.id,
              billableConceptId: discountConceptId,
              description: 'Descuento familiar',
              quantity: 1,
              unitPrice: -input.quote.totalDiscountAmount,
              total: -input.quote.totalDiscountAmount,
              periodMonth: period.month,
              periodYear: period.year,
            },
          });
        }

        if (input.quote.socialFeeLines.length > 0) {
          const totalSocialFee = input.quote.socialFeeLines.reduce(
            (sum, line) => sum + line.amount,
            0
          );
          const socialFeeDescription =
            input.quote.socialFeeLines.length === 1
              ? input.quote.socialFeeLines[0].label
              : `Cuota social (${input.quote.socialFeeLines.length} cuotas)`;

          await tx.orderItem.create({
            data: {
              orderId: order.id,
              memberId: input.user.id,
              billableConceptId: socialFeeConceptId,
              description: socialFeeDescription,
              quantity: input.quote.socialFeeLines.length,
              unitPrice: input.quote.socialFeeAmount,
              total: totalSocialFee,
              periodMonth: period.month,
              periodYear: period.year,
            },
          });
        }

        const payment = await tx.payment.create({
          data: {
            id: paymentId,
            orderId: order.id,
            provider: 'MANUAL_TRANSFER',
            providerPaymentId: null,
            amount: input.quote.totalAmount,
            currency: 'ARS',
            status: 'PENDING',
            payerName:
              input.user.name?.trim() ||
              `${input.user.name ?? ''} ${input.user.lastName ?? ''}`.trim() ||
              input.user.email?.trim() ||
              'Sin nombre',
            payerEmail: input.user.email?.trim() || null,
            receiptUrl: uploadedFile.url,
            rawData: createManualPaymentRawData({
              uploadedBy: input.user.email?.trim() || 'unknown',
              uploadedAt: now,
              proofFileName: input.proofFile.name || 'proof',
              proofContentType: validation.file.contentType,
              socialFeeAmount: input.quote.socialFeeAmount,
              familyDiscountAmount: input.quote.totalDiscountAmount,
              socialFeeParticipants: input.quote.socialFeeParticipants,
              socialFeePaymentLines: input.quote.socialFeePaymentLines,
              activityMonthlyPaymentLines:
                input.quote.activityMonthlyPaymentLines,
              validatedItems: input.quote.validatedItems,
            }),
          },
        });

        return payment;
      },
      {
        maxWait: 10_000,
        timeout: 30_000,
      }
    );

    return { payment };
  } catch (error) {
    await del(uploadedFile.url).catch(() => undefined);
    throw error;
  }
}

export async function approveManualPayment({
  id,
  reviewer,
}: {
  id: string;
  reviewer: CurrentUser;
}) {
  const payment = await prisma.payment.findFirst({
    where: {
      id,
      provider: 'MANUAL_TRANSFER',
    },
    include: {
      order: {
        select: {
          id: true,
          responsibleUserId: true,
          status: true,
          paidAt: true,
        },
      },
    },
  });

  if (!payment) {
    return { error: 'Payment record not found', status: 404 as const };
  }

  if (payment.status !== 'PENDING') {
    return {
      error: 'This payment was already processed',
      status: 409 as const,
    };
  }

  const now = new Date();
  const pendingRawData = getManualPaymentRawData(payment.rawData);
  const pendingValidatedItems = pendingRawData.validatedItems ?? [];
  let updatedPayment;
  try {
    // Use the unextended client: the audit Prisma extension opens another
    // connection for writes, which can deadlock production's single-connection
    // Supavisor pool while this transaction is active. Write audit rows using
    // this transaction so approval remains atomic.
    updatedPayment = await basePrisma.$transaction(
      async (tx) => {
        const audit = async (
          model: string,
          recordId: string | null,
          before: Prisma.InputJsonValue,
          after: Prisma.InputJsonValue,
          action = 'update'
        ) =>
          tx.dbAuditLog.create({
            data: {
              id: randomUUID(),
              model,
              action,
              recordId,
              before,
              after,
              userId: reviewer.id,
            },
          });

        const orderBefore = {
          status: payment.order.status,
          paidAt: payment.order.paidAt?.toISOString() ?? null,
        };
        const updatedOrder = await tx.order.update({
          where: { id: payment.orderId },
          data: { status: 'PAID', paidAt: now },
          select: { status: true, paidAt: true },
        });
        await audit('Order', payment.order.id, orderBefore, {
          status: updatedOrder.status,
          paidAt: updatedOrder.paidAt?.toISOString() ?? null,
        });

        const orderItemsBefore = await tx.orderItem.findMany({
          where: { orderId: payment.orderId },
          select: { id: true, status: true },
        });
        await tx.orderItem.updateMany({
          where: { orderId: payment.orderId },
          data: { status: 'PAID' },
        });
        await audit('OrderItem', null, orderItemsBefore, {
          status: 'PAID',
          count: orderItemsBefore.length,
        });

        const approvedPayment = await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: 'APPROVED',
            paidAt: now,
            rawData: appendManualPaymentReview(payment.rawData, {
              action: 'approved',
              by: reviewer.email ?? reviewer.name ?? 'admin',
              at: now.toISOString(),
              result: 'approved',
            }),
          },
        });
        await audit(
          'Payment',
          approvedPayment.id,
          {
            status: payment.status,
            paidAt: payment.paidAt?.toISOString() ?? null,
          },
          {
            status: approvedPayment.status,
            paidAt: approvedPayment.paidAt?.toISOString() ?? null,
          }
        );

        for (const item of pendingValidatedItems) {
          const childId =
            item.target && item.target !== 'self' ? item.target : null;
          const participantKey = getActivityParticipantKey(
            item.activityId,
            payment.order.responsibleUserId ?? reviewer.id,
            childId
          );
          const previousParticipant = await tx.activityParticipant.findUnique({
            where: { participantKey },
            select: {
              id: true,
              status: true,
              receipt: true,
              receiptDate: true,
            },
          });
          const previousGroupMember = previousParticipant
            ? await tx.activityGroupMember.findUnique({
                where: {
                  activityParticipantId: previousParticipant.id,
                },
                select: { id: true, activityGroupId: true },
              })
            : null;
          const activityForPayment = await tx.activity.findUnique({
            where: { id: item.activityId },
            select: { activityType: true },
          });
          let previousActivityPayment = null;
          if (
            previousParticipant &&
            activityForPayment?.activityType === ActivityType.ANNUAL
          ) {
            const paidAt = approvedPayment.paidAt ?? now;
            previousActivityPayment =
              await tx.activityParticipantPayment.findUnique({
                where: {
                  activityParticipantId_periodMonth_periodYear: {
                    activityParticipantId: previousParticipant.id,
                    periodMonth: paidAt.getUTCMonth() + 1,
                    periodYear: paidAt.getUTCFullYear(),
                  },
                },
                select: {
                  id: true,
                  paymentType: true,
                  periodMonth: true,
                  periodYear: true,
                  activityDayId: true,
                  amount: true,
                  paymentReference: true,
                  paidAt: true,
                },
              });
          } else if (previousParticipant) {
            const day = item.activityDayId
              ? await tx.activityDay.findFirst({
                  where: {
                    id: item.activityDayId,
                    activityId: item.activityId,
                    cancelled: false,
                  },
                  select: { id: true },
                })
              : null;
            let activityDayId = day?.id ?? null;
            if (!item.activityDayId) {
              const candidates = await tx.activityDay.findMany({
                where: {
                  activityId: item.activityId,
                  cancelled: false,
                  ...(item.groupId ? { activityGroupId: item.groupId } : {}),
                },
                select: { id: true },
                orderBy: { date: 'asc' },
                take: 2,
              });
              activityDayId = candidates.length === 1 ? candidates[0].id : null;
            }
            if (activityDayId) {
              previousActivityPayment =
                await tx.activityParticipantPayment.findUnique({
                  where: {
                    activityParticipantId_activityDayId: {
                      activityParticipantId: previousParticipant.id,
                      activityDayId,
                    },
                  },
                  select: {
                    id: true,
                    paymentType: true,
                    periodMonth: true,
                    periodYear: true,
                    activityDayId: true,
                    amount: true,
                    paymentReference: true,
                    paidAt: true,
                  },
                });
            }
          }
          const result = await finalizePaidActivityEnrollment(
            {
              activityId: item.activityId,
              userId: payment.order.responsibleUserId ?? reviewer.id,
              childId,
              groupId: item.groupId,
              activityDayId: item.activityDayId,
              activityDayIds: item.activityDayIds,
              amount: isSummerMountainPackage(item.packageType)
                ? SUMMER_MOUNTAIN_PACKAGES[item.packageType].amount
                : undefined,
              paymentReference: approvedPayment.id,
              paidAt: approvedPayment.paidAt ?? now,
              receipt: approvedPayment.id,
              receiptDate: approvedPayment.paidAt ?? now,
            },
            tx
          );

          if (result.status !== 'enrolled') {
            throw new ManualPaymentApprovalBlockedError(
              result.reason === 'group_full'
                ? 'El grupo ya no tiene cupo disponible.'
                : 'La actividad ya no tiene cupo disponible.'
            );
          }

          await audit(
            'ActivityParticipant',
            result.participant.id,
            previousParticipant
              ? {
                  status: previousParticipant.status,
                  receipt: previousParticipant.receipt,
                  receiptDate:
                    previousParticipant.receiptDate?.toISOString() ?? null,
                }
              : {},
            {
              status: 'ACTIVE',
              paymentReference: approvedPayment.id,
              activityId: item.activityId,
              created: result.created,
            },
            'upsert'
          );

          if (item.groupId) {
            const currentGroupMember = await tx.activityGroupMember.findUnique({
              where: {
                activityParticipantId: result.participant.id,
              },
              select: { id: true, activityGroupId: true },
            });
            await audit(
              'ActivityGroupMember',
              currentGroupMember?.id ?? previousGroupMember?.id ?? null,
              previousGroupMember ?? {},
              currentGroupMember ?? {
                activityGroupId: item.groupId,
                activityParticipantId: result.participant.id,
              },
              'upsert'
            );
          }

          const participantPayments =
            await tx.activityParticipantPayment.findMany({
              where: {
                activityParticipantId: result.participant.id,
                paymentReference: approvedPayment.id,
              },
              select: {
                id: true,
                paymentType: true,
                periodMonth: true,
                periodYear: true,
                activityDayId: true,
                amount: true,
                paymentReference: true,
                paidAt: true,
              },
            });
          for (const participantPayment of participantPayments) {
            await audit(
              'ActivityParticipantPayment',
              participantPayment.id,
              previousActivityPayment
                ? {
                    paymentType: previousActivityPayment.paymentType,
                    periodMonth: previousActivityPayment.periodMonth,
                    periodYear: previousActivityPayment.periodYear,
                    activityDayId: previousActivityPayment.activityDayId,
                    amount: previousActivityPayment.amount,
                    paymentReference: previousActivityPayment.paymentReference,
                    paidAt: previousActivityPayment.paidAt.toISOString(),
                  }
                : {},
              {
                paymentType: participantPayment.paymentType,
                periodMonth: participantPayment.periodMonth,
                periodYear: participantPayment.periodYear,
                activityDayId: participantPayment.activityDayId,
                amount: participantPayment.amount,
                paymentReference: participantPayment.paymentReference,
                paidAt: participantPayment.paidAt.toISOString(),
              },
              'upsert'
            );
          }
        }

        return approvedPayment;
      },
      { maxWait: 10_000, timeout: 30_000 }
    );
  } catch (error) {
    if (error instanceof ManualPaymentApprovalBlockedError) {
      return { error: error.message, status: 409 as const };
    }
    throw error;
  }

  const rawData = getManualPaymentRawData(updatedPayment.rawData);
  const socialFeeParticipants = rawData.socialFeeParticipants ?? [];
  const socialFeeAmount = rawData.socialFeeAmount ?? 0;
  const socialFeePaymentLines = rawData.socialFeePaymentLines ?? [];
  const activityMonthlyPaymentLines = rawData.activityMonthlyPaymentLines ?? [];

  if (socialFeePaymentLines.length > 0) {
    for (const line of socialFeePaymentLines) {
      await registerSocialFeePayment({
        userId: line.userId,
        childId: line.childId,
        amount: line.amount,
        mercadoPagoPaymentId: updatedPayment.id,
        periodMonth: line.month,
        periodYear: line.year,
      });
    }
  } else if (socialFeeParticipants.length > 0 && socialFeeAmount > 0) {
    const uniqueParticipants = new Map(
      socialFeeParticipants.map((participant) => [
        `${participant.userId}:${participant.childId ?? 'self'}`,
        participant,
      ])
    );

    for (const participant of uniqueParticipants.values()) {
      await registerSocialFeePayment({
        userId: participant.userId,
        childId: participant.childId,
        amount: socialFeeAmount,
        mercadoPagoPaymentId: updatedPayment.id,
      });
    }
  }

  for (const line of activityMonthlyPaymentLines) {
    await registerActivityParticipantPayment({
      activityParticipantId: line.activityParticipantId,
      activityId: line.activityId,
      userId: line.userId,
      childId: line.childId,
      amount: line.amount,
      paymentReference: updatedPayment.id,
      paidAt: updatedPayment.paidAt ?? now,
      periodMonth: line.periodMonth,
      periodYear: line.periodYear,
    });
  }

  notifyManualPaymentApproved(updatedPayment.id);

  return { payment: updatedPayment };
}

export async function rejectManualPayment({
  id,
  reviewer,
  comment,
}: {
  id: string;
  reviewer: CurrentUser;
  comment?: string | null;
}) {
  const payment = await prisma.payment.findFirst({
    where: {
      id,
      provider: 'MANUAL_TRANSFER',
    },
  });

  if (!payment) {
    return { error: 'Payment record not found', status: 404 as const };
  }

  if (payment.status !== 'PENDING') {
    return {
      error: 'This payment was already processed',
      status: 409 as const,
    };
  }

  const now = new Date();
  const updatedPayment = await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: payment.orderId },
      data: { status: 'CANCELLED' },
    });

    await tx.orderItem.updateMany({
      where: { orderId: payment.orderId },
      data: { status: 'CANCELLED' },
    });

    return tx.payment.update({
      where: { id: payment.id },
      data: {
        status: 'REJECTED',
        rawData: appendManualPaymentReview(payment.rawData, {
          action: 'rejected',
          by: reviewer.email ?? reviewer.name ?? 'admin',
          at: now.toISOString(),
          result: 'rejected',
          comment: comment?.trim() || undefined,
        }),
      },
    });
  });

  notifyManualPaymentRejected(updatedPayment.id);

  return { payment: updatedPayment };
}

export function formatManualPaymentStatus(status: PaymentStatus) {
  return {
    label: paymentStatusLabel(status),
    className: paymentStatusClass(status),
  };
}
