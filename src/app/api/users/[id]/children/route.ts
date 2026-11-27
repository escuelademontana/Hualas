import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { childCreateSchema } from '@/lib/validations/child';
import { getAccessibleChildrenWhere } from '@/lib/family-access';
import { resolveCycle2027Group } from '@/lib/cycle-2027-groups';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (
    !session ||
    (session.user.role !== 'ADMIN' && session.user.role !== 'SUPER_ADMIN')
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const children = await prisma.child.findMany({
    where: await getAccessibleChildrenWhere(params.id),
    select: {
      id: true,
      name: true,
      lastName: true,
      documentType: true,
      documentNumber: true,
      documentFrontPhoto: true,
      documentBackPhoto: true,
      birthDate: true,
      cycle2027Group: true,
      cycle2027GroupManual: true,
      address: true,
      gender: true,
      nationality: true,
      maritalStatus: true,
      allergies: true,
      regularMedication: true,
      relevantDiseases: true,
      previousInjuries: true,
      physicalRestrictions: true,
      bloodGroup: true,
      primaryDoctor: true,
      doctorPhone: true,
      observations: true,
    },
  });
  return NextResponse.json(children);
}

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (
    !session ||
    (session.user.role !== 'ADMIN' && session.user.role !== 'SUPER_ADMIN')
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const data = childCreateSchema.parse(await req.json());
  const group = resolveCycle2027Group({
    birthDate: data.birthDate,
    selectedGroup: data.cycle2027Group,
    confirmation: data.cycle2027GroupConfirmed,
  });
  if (!group)
    return NextResponse.json(
      { error: 'Elegí y confirmá un grupo válido para el ciclo 2027.' },
      { status: 400 }
    );
  const child = await prisma.child.create({
    data: {
      userId: params.id,
      name: data.name,
      lastName: data.lastName,
      documentType: data.documentType,
      documentNumber: data.documentNumber,
      documentFrontPhoto: data.documentFrontPhoto,
      documentBackPhoto: data.documentBackPhoto,
      birthDate: data.birthDate ? new Date(data.birthDate) : null,
      cycle2027Group: group.group,
      cycle2027GroupManual: group.manual,
      address: data.address,
      gender: data.gender,
      nationality: data.nationality,
      maritalStatus: data.maritalStatus,
      allergies: data.allergies,
      regularMedication: data.regularMedication,
      relevantDiseases: data.relevantDiseases,
      previousInjuries: data.previousInjuries,
      physicalRestrictions: data.physicalRestrictions,
      bloodGroup: data.bloodGroup,
      primaryDoctor: data.primaryDoctor,
      doctorPhone: data.doctorPhone,
      observations: data.observations,
    },
    select: {
      id: true,
      name: true,
      lastName: true,
      documentType: true,
      documentNumber: true,
      documentFrontPhoto: true,
      documentBackPhoto: true,
      birthDate: true,
      cycle2027Group: true,
      cycle2027GroupManual: true,
      address: true,
      gender: true,
      nationality: true,
      maritalStatus: true,
      allergies: true,
      regularMedication: true,
      relevantDiseases: true,
      previousInjuries: true,
      physicalRestrictions: true,
      bloodGroup: true,
      primaryDoctor: true,
      doctorPhone: true,
      observations: true,
    },
  });
  return NextResponse.json(child);
}
