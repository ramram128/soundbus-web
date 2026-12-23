import test from "node:test";
import assert from "node:assert/strict";
import {amounts, matches, mode, receipts} from "./finance.js";

const b = {date:"2026-12-20", travelDate:"2026-12-23",contact:{},cancellations:[],payments:[
  {mode:"live",amount:"630.40",status:"CREATED",refunds:[]},
  {mode:"live",amount:"630.40",status:"PARTIALLY_REFUNDED",receipt:"SB-PAY-123",captured:"2026-12-21T22:00:00Z",
    refunds:[{amount:"100.15",status:"PROCESSED",receipt:"SB-REF-567"},{amount:"60.50",status:"PENDING"}]}
]};
test("count captured funds once and deduct only processed refunds",()=>{
  assert.deepEqual(amounts(b),{paid:63040,returned:10015,pending:6050,net:53025});
  assert.equal(receipts(b).length,2);
});
test("search refund receipts and apply IST date filters",()=>{
  assert.ok(matches(b,{search:"sb-ref-567",date:"payment",from:"2026-12-22"}));
  assert.ok(!matches(b,{date:"payment",to:"2026-12-21"}));
  assert.ok(matches(b,{date:"travel",from:"2026-12-23",refund:"PENDING"}));
});
test("distinguish live payments, training and legacy records",()=>{
  assert.equal(mode(b),"Live");
  assert.equal(mode({...b,training:true}),"Training");
  assert.equal(mode({...b,payments:[{mode:"unknown"}]}),"Unverified");
});
