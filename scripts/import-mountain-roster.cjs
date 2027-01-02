const { randomUUID, createHash } = require('node:crypto');
const { PrismaClient, Prisma } = require('@prisma/client');
const XLSX = require('xlsx');

const [source, activityId, mode] = process.argv.slice(2);
if (!source || !activityId || (mode && mode !== '--apply')) {
  throw new Error(
    'Uso: node scripts/import-mountain-roster.cjs archivo.xlsx activityId [--apply]'
  );
}

const normalize = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
const document = (value) => String(value || '').replace(/\D/g, '');
const groupNames = {
  Monitos: 'Monitos del monte',
  Cachañas: 'Cachañas',
  Huiñas: 'Gatos Huiña',
  Huillines: 'Huillines',
  Zorros: 'Zorros',
  Huemules: 'Huemules',
  Aguilas: 'Aguilas Mora',
  Pumas: 'Pumas',
  Choiques: 'Choique',
  Condores: 'Condores',
  Lanin: 'Lanin',
};

function parseDate(value) {
  const match = String(value || '')
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return date.getUTCDate() === Number(day) &&
    date.getUTCMonth() === Number(month) - 1
    ? date
    : null;
}

async function main() {
  const db = new PrismaClient();
  try {
    const activity = await db.activity.findUnique({
      where: { id: activityId },
      select: { name: true, groups: { select: { id: true, name: true } } },
    });
    if (!activity || activity.name !== 'Escuela de Montaña Verano') {
      throw new Error('La actividad indicada no es Escuela de Montaña Verano.');
    }
    const workbook = XLSX.readFile(source);
    const rowsFor = (sheet) => {
      if (!workbook.Sheets[sheet]) throw new Error('Falta la pestaña ' + sheet);
      return XLSX.utils.sheet_to_json(workbook.Sheets[sheet], {
        header: 1,
        defval: '',
        raw: false,
      });
    };
    const form = rowsFor('VERANO 2027');
    const header = form[0].map(normalize);
    const column = (name) => {
      const index = header.indexOf(normalize(name));
      if (index < 0) throw new Error('Falta la columna ' + name);
      return index;
    };
    const cols = {
      dni: column('DNI'),
      name: column('Nombre'),
      last: column('Apellido'),
      email: column('Mail'),
      adult: column('Nombre y Apellido'),
    };
    const forms = new Map();
    for (const row of form.slice(1)) {
      const dni = document(row[cols.dni]);
      if (dni) forms.set(dni, [...(forms.get(dni) || []), row]);
    }
    const candidates = [];
    for (const [sheet, groupName] of Object.entries(groupNames)) {
      const group = activity.groups.find(
        (item) => normalize(item.name) === normalize(groupName)
      );
      if (!group) throw new Error('Grupo inexistente: ' + groupName);
      for (const row of rowsFor(sheet).slice(3)) {
        if (!row[1] || !row[2]) continue;
        if (
          !/^\d+$/.test(String(row[0]).trim()) &&
          !/^\d{7,9}$/.test(document(row[3]))
        )
          continue;
        candidates.push({
          groupId: group.id,
          name: String(row[1]).trim(),
          lastName: String(row[2]).trim(),
          documentNumber: document(row[3]),
          birthDate: parseDate(row[4]),
        });
      }
    }
    const frequency = new Map();
    for (const row of candidates) {
      frequency.set(
        row.documentNumber,
        (frequency.get(row.documentNumber) || 0) + 1
      );
    }
    const ready = [];
    let excluded = 0;
    for (const row of candidates) {
      if (
        !/^\d{7,9}$/.test(row.documentNumber) ||
        frequency.get(row.documentNumber) !== 1
      ) {
        excluded++;
        continue;
      }
      const matches = forms.get(row.documentNumber) || [];
      const formRow = matches.length === 1 ? matches[0] : null;
      const nameMatches =
        formRow &&
        normalize(formRow[cols.name]) === normalize(row.name) &&
        normalize(formRow[cols.last]) === normalize(row.lastName);
      const email = nameMatches ? normalize(formRow[cols.email]) : '';
      const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ? email
        : null;
      const adult = nameMatches
        ? String(formRow[cols.adult] || '').trim() || null
        : null;
      // Shared adult and surname identify a possible sibling group for review.
      const familyMatchKey =
        validEmail && adult
          ? createHash('sha256')
              .update(
                [validEmail, normalize(adult), normalize(row.lastName)].join(
                  '|'
                )
              )
              .digest('hex')
          : null;
      ready.push({
        ...row,
        familyEmail: validEmail,
        responsibleName: adult,
        familyMatchKey,
        reviewReason: validEmail
          ? null
          : 'Verificar datos del adulto responsable',
      });
    }
    let inserted = 0;
    if (mode === '--apply') {
      await db.$transaction(
        async (tx) => {
          for (let i = 0; i < ready.length; i += 50) {
            const batch = ready.slice(i, i + 50);
            const values = batch.map(
              (row) => Prisma.sql`(
              ${randomUUID()}, ${activityId}, ${row.groupId}, ${row.name},
              ${row.lastName}, ${row.documentNumber}, ${row.birthDate},
              ${row.familyEmail}, ${row.responsibleName}, ${row.familyMatchKey},
              ${row.reviewReason}, NOW()
            )`
            );
            inserted += await tx.$executeRaw(Prisma.sql`
              INSERT INTO "ActivityEnrollmentRoster"
                ("id","activityId","groupId","name","lastName","documentNumber",
                 "birthDate","familyEmail","responsibleName","familyMatchKey",
                 "reviewReason","updatedAt")
              VALUES ${Prisma.join(values)}
              ON CONFLICT ("activityId","documentNumber") DO NOTHING
            `);
          }
        },
        { timeout: 60000 }
      );
    }
    console.log(
      JSON.stringify({
        candidates: candidates.length,
        ready: ready.length,
        excluded,
        needsReview: ready.filter((row) => row.reviewReason).length,
        inserted,
        mode: mode || 'preview',
      })
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
