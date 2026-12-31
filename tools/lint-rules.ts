// Rules of our own, for what the linter cannot say by itself. oxlint.config.ts turns them on, as skirmish/<name>.

const POWER = new Set(['**', '**=']);

// The language leaves the last digits of a power to the browser, so two players could get different ones.
const noPower = {
  meta: { type: 'problem' },
  create(context) {
    const check = (node) => {
      if (POWER.has(node.operator)) {
        context.report({ node, message: 'Browsers disagree about powers. Multiply instead: `x * x`.' });
      }
    };
    return { BinaryExpression: check, AssignmentExpression: check };
  },
};

export default {
  meta: { name: 'skirmish' },
  rules: { 'no-power': noPower },
};
