// Rules of our own, for what the linter cannot say by itself. oxlint.config.ts turns them on, as skirmish/<name>.
// oxlint loads this file as Node does, which leaves the types out.

/** What these rules read of a piece of code, as ESTree describes it. */
interface OperatorNode {
  operator: string;
}
/** What oxlint gives a rule to work with. */
interface RuleContext {
  report(problem: { node: OperatorNode; message: string }): void;
}

const POWER = new Set(['**', '**=']);

/** The language leaves the last digits of a power to the browser, so two players could get different ones. */
const noPower = {
  meta: { type: 'problem' },
  create(context: RuleContext) {
    const check = (node: OperatorNode) => {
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
