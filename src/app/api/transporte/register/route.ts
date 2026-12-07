import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    {
      error: 'transport_registration_retired',
      next: '/register?returnTo=%2Ftransporte',
    },
    { status: 410 }
  );
}
