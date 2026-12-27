import { describe, test, expect } from 'vitest';
import {
  assignmentMatchesStudent,
  isStudentAssignedToTask,
} from '../../src/utils/task-assignments.js';

describe('assignmentMatchesStudent', () => {
  const assignment = {
    student_id: '42',
    student_first_name: 'Léa',
    student_last_name: 'Martin',
  };

  test('match par student_id', () => {
    expect(assignmentMatchesStudent(assignment, { id: '42' })).toBe(true);
    expect(assignmentMatchesStudent(assignment, { id: 42 })).toBe(true);
  });

  test('ligne sans identifiant : prénom + nom (casse et espaces ignorés)', () => {
    const heritee = { student_id: null, student_first_name: 'Léa', student_last_name: 'Martin' };
    expect(
      assignmentMatchesStudent(heritee, { id: '99', first_name: ' léa ', last_name: 'MARTIN' }),
    ).toBe(true);
  });

  test('homonyme : la ligne d’un autre compte n’est pas la sienne', () => {
    const homonyme = { id: '99', first_name: 'Léa', last_name: 'Martin' };
    expect(assignmentMatchesStudent(assignment, homonyme)).toBe(false);
  });

  test('identifiant tu par le serveur : `is_mine` décide', () => {
    const lea = { id: '99', first_name: 'Léa', last_name: 'Martin' };
    const { student_id: _tu, ...sansId } = assignment;
    expect(assignmentMatchesStudent({ ...sansId, is_mine: false }, lea)).toBe(false);
    expect(assignmentMatchesStudent({ ...sansId, is_mine: true }, lea)).toBe(true);
  });

  test('ligne et élève sans nom : pas de match', () => {
    expect(assignmentMatchesStudent({}, { id: '99' })).toBe(false);
  });

  test('pas de match si ni id ni nom ne correspondent', () => {
    expect(
      assignmentMatchesStudent(assignment, { id: '99', first_name: 'Tom', last_name: 'Roy' }),
    ).toBe(false);
  });

  test('faux si assignation ou élève manquant', () => {
    expect(assignmentMatchesStudent(null, { id: '42' })).toBe(false);
    expect(assignmentMatchesStudent(assignment, null)).toBe(false);
  });
});

describe('isStudentAssignedToTask', () => {
  const task = {
    assignments: [{ student_id: '42', student_first_name: 'Léa', student_last_name: 'Martin' }],
  };

  test('délègue au matcher unique', () => {
    expect(isStudentAssignedToTask(task, { id: '42' })).toBe(true);
    expect(isStudentAssignedToTask(task, { first_name: 'léa', last_name: 'martin' })).toBe(false);
    expect(isStudentAssignedToTask(task, { id: '9', first_name: 'Tom', last_name: 'Roy' })).toBe(
      false,
    );
  });

  test('faux si task/élève manquant ou assignments non-liste', () => {
    expect(isStudentAssignedToTask(null, { id: '42' })).toBe(false);
    expect(isStudentAssignedToTask(task, null)).toBe(false);
    expect(isStudentAssignedToTask({ assignments: 'x' }, { id: '42' })).toBe(false);
  });
});
