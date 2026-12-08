import {
  CYCLE_2027_GROUPS,
  getCycle2027GroupLabel,
  resolveCycle2027Group,
  suggestCycle2027Group,
} from '@/lib/cycle-2027-groups';

describe('grupos del ciclo 2027', () => {
  it('muestra solo el nombre del animal y conserva la misma etiqueta para Lanin', () => {
    expect(CYCLE_2027_GROUPS.map(({ label }) => label)).toEqual([
      'Monitos del monte',
      'Cáchañas',
      'Gatitos huiña',
      'Huillín',
      'Zorro',
      'Huemul',
      'Águila mora',
      'Pumas',
      'Choique',
      'Cóndor',
      'Lanin',
      'Lanin',
    ]);
    expect(getCycle2027GroupLabel('Sala de 3 — Monitos del monte')).toBe(
      'Monitos del monte'
    );
    expect(getCycle2027GroupLabel('6.º grado — Caballito del diablo')).toBe(
      'Choique'
    );
  });

  it.each(
    CYCLE_2027_GROUPS.flatMap(({ name, from, to }) => [
      [from, name],
      [to, name],
    ])
  )('asigna correctamente en la fecha límite %s', (date, expected) => {
    expect(suggestCycle2027Group(date as string)).toBe(expected);
  });

  it('no sugiere un grupo fuera de rango', () => {
    expect(suggestCycle2027Group('2012-06-30')).toBeNull();
    expect(suggestCycle2027Group('2024-07-01')).toBeNull();
  });

  it('usa la sugerencia por defecto y no marca cambio manual', () => {
    expect(resolveCycle2027Group({ birthDate: '2020-07-01' })).toEqual({
      group: '1.º grado — Huillín',
      manual: false,
    });
  });

  it('rechaza una excepción sin confirmación y la registra con confirmación', () => {
    expect(
      resolveCycle2027Group({
        birthDate: '2020-07-01',
        selectedGroup: '2.º grado — Zorro',
      })
    ).toBeNull();
    expect(
      resolveCycle2027Group({
        birthDate: '2020-07-01',
        selectedGroup: '2.º grado — Zorro',
        confirmation: true,
      })
    ).toEqual({
      group: '2.º grado — Zorro',
      manual: true,
    });
  });

  it('exige elegir y confirmar cuando la fecha está fuera de rango', () => {
    expect(resolveCycle2027Group({ birthDate: '2012-06-30' })).toBeNull();
    expect(
      resolveCycle2027Group({ birthDate: '2012-06-30', selectedGroup: 'Lanin' })
    ).toBeNull();
    expect(
      resolveCycle2027Group({
        birthDate: '2012-06-30',
        selectedGroup: '2.º año de secundaria — Lanin',
        confirmation: true,
      })
    ).toEqual({
      group: '2.º año de secundaria — Lanin',
      manual: true,
    });
  });

  it('rechaza grupos inventados y conserva una excepción sin modificación', () => {
    expect(
      resolveCycle2027Group({
        birthDate: '2020-07-01',
        selectedGroup: 'Grupo libre',
        confirmation: true,
      })
    ).toBeNull();
    expect(
      resolveCycle2027Group({
        birthDate: '2020-07-01',
        selectedGroup: '2.º grado — Zorro',
        currentGroup: '2.º grado — Zorro',
        currentManual: true,
      })
    ).toEqual({
      group: '2.º grado — Zorro',
      manual: true,
    });
  });

  it('actualiza una asignación histórica al nombre vigente del grupo', () => {
    expect(
      resolveCycle2027Group({
        birthDate: '2015-07-01',
        selectedGroup: '6.º grado — Caballito del diablo',
        currentGroup: '6.º grado — Caballito del diablo',
      })
    ).toEqual({ group: '6.º grado — Choique', manual: false });
  });

  it('recalcula la sugerencia si cambia la fecha aunque la selección enviada sea obsoleta', () => {
    expect(
      resolveCycle2027Group({
        birthDate: '2019-07-01',
        currentBirthDate: '2020-07-01',
        selectedGroup: '1.º grado — Huillín',
        currentGroup: '1.º grado — Huillín',
        currentManual: true,
      })
    ).toEqual({ group: '2.º grado — Zorro', manual: false });
  });

  it('requiere confirmación al cambiar a una fecha fuera de rango', () => {
    expect(
      resolveCycle2027Group({
        birthDate: '2012-06-30',
        currentBirthDate: '2013-07-01',
        selectedGroup: '1.º año de secundaria — Lanin',
        currentGroup: '1.º año de secundaria — Lanin',
        currentManual: true,
      })
    ).toBeNull();
  });
});
