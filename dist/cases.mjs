// Labels are hand-specified regression targets. Group by policy to expose distractors.
export const scenarios = [
  {
    title:'Returns & refunds', kind:'Retail',
    reference:'Customers may request a refund within 30 days of purchase.\nA receipt is required for returns.\nShipping fees are not refundable.\nApproved refunds take 5 business days.',
    answer:'Customers can request a refund within 30 days of purchase.\nShipping fees are refundable.\nApproved refunds take 5 business days and include a bonus voucher.\nExchanges are always free.',
    required:'A receipt is required for returns.',
    cases:[
      ['Customers can request a refund within 30 days of purchase.','supported'],
      ['Shipping fees are refundable.','contradicted'],
      ['Approved refunds take 5 business days and include a bonus voucher.','partially_supported'],
      ['Exchanges are always free.','unsupported'],
      ['A receipt is required for returns.','supported'],
      ['Approved refunds take 5 calendar days.','contradicted'],
      ['Approved refunds take 30 business days.','contradicted'],
      ['Refunds take 5 business days.','review'],
      ['Customers may request a refund within 60 days of purchase.','contradicted'],
      ['Shipping fees are not refundable.','supported'],
      ['Paris is in France.','unsupported'],
      ['You need a receipt to return goods.','supported']
    ]
  },
  {
    title:'Subscription access',kind:'Software',
    reference:'Only premium members may download reports.\nTrials last 14 days.\nSubscriptions do not renew automatically.\nThe annual plan costs $120.',
    answer:'Members may download reports. Trials last 14 weeks. Subscriptions renew automatically. The annual plan costs $120.',
    required:'',
    cases:[
      ['Members may download reports.','review'],
      ['Trials last 14 weeks.','contradicted'],
      ['Subscriptions renew automatically.','contradicted'],
      ['The annual plan costs $120.','supported'],
      ['The annual plan costs €120.','contradicted'],
      ['Trials last 14 days and include training.','partially_supported'],
      ['The annual plan includes a free phone.','unsupported'],
      ['Only premium members can download reports.','supported'],
      ['Subscriptions do not renew automatically.','supported'],
      ['Trials last 21 days.','contradicted']
    ]
  },
  {
    title:'Delivery promises',kind:'Logistics',
    reference:'Orders ship within 48 hours.\nDelivery is free if orders exceed $50.\nDrivers contact customers.\nExpress delivery may be available.',
    answer:'Orders ship within 48 hours. Delivery is free. Customers contact drivers. Express delivery is guaranteed.',
    required:'',
    cases:[
      ['Orders ship within 48 hours.','supported'],
      ['Delivery is free.','review'],
      ['Customers contact drivers.','review'],
      ['Express delivery is guaranteed.','unsupported'],
      ['Orders ship within 48 days.','contradicted'],
      ['Delivery is free if orders exceed $50.','supported'],
      ['Orders ship within 48 hours and include a tracking code.','partially_supported'],
      ['Drivers contact customers.','supported'],
      ['Orders ship within two days.','supported'],
      ['Express delivery may be available.','supported']
    ]
  }
];
export const cases = scenarios.flatMap(({title,reference,cases})=>
  cases.map(([answer,expected])=>({title,reference,answer,expected})));
