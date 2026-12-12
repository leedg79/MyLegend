"""Provisional annual finances; rescue is post-settlement only, never anticipated in bids."""
from dataclasses import dataclass

def transfer_share(revenue):
    return .33 if revenue>=600e6 else .29 if revenue>=250e6 else .23 if revenue>=80e6 else .17 if revenue>=20e6 else .09

def transfer_budget(revenue,cash,carry=0):
    return min(max(0,cash*.90),revenue*transfer_share(revenue)+max(0,carry)*.35)

@dataclass(frozen=True)
class Settlement:
    cash_before_rescue:float
    cash_after:float
    owner_injection:float
    transfer_budget:float

def settle(cash,revenue,payroll,operating_cost,carry=0,other_cost=0):
    if min(revenue,payroll,operating_cost,other_cost)<0:raise ValueError('negative flow')
    closing=cash+revenue-payroll-operating_cost-other_cost
    # A sale of ownership injects new capital, not proceeds from imaginary player sales.
    injection=max(0,.10*revenue-closing) if closing<0 else 0
    final=closing+injection
    return Settlement(closing,final,injection,transfer_budget(revenue,final,carry))
