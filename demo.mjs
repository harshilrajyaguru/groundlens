// These are two hand-written replies to the same ticket, scored by check().
const deadline = 'You can request a refund within 30 days of purchase.';
const receipt = 'A receipt is required for returns.';
export const refundExample = {
  reference: [deadline, receipt].join('\n'),
  answer: [deadline.replace('30 days','60 days'), receipt, 'A $10 voucher is included.'].join('\n')
};
export const revisedExample = {...refundExample, answer: refundExample.reference};
