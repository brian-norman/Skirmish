// Lets the fights be tried with other rule values, without editing them. Every test in this folder imports it:
//   SET=charge.run=60,troop.turn=2 npx vitest run fights
import * as Sim from '../../../src/sim.ts';

const { SET = '' } = process.env;
// `as`: whoever sets a rule by its name has to know that it is there, and a number.
const rules = Sim.RULES as unknown as Record<string, Record<string, number>>;
for (const setting of SET.split(',').filter(Boolean)) {
  const [name, value] = setting.split('=');
  const [group, rule] = name.split('.');
  rules[group][rule] = Number(value);
}
