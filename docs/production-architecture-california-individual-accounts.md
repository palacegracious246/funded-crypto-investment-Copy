# California Production Architecture — Individually Managed Crypto Accounts

**Status:** Architecture specification only. This document does not authorize the company to offer investment services, accept customer funds, custody digital assets, transmit value, or execute trades.

**Business model:** Each customer has an individually identified account and an individually documented investment mandate. Customer assets must not be represented as pooled assets. The actual legal and operational structure must be confirmed by qualified U.S. financial-services counsel and the relevant regulators.

## 1. Regulatory workstream — launch blockers

1. **California Digital Financial Assets Law (DFAL):** Obtain a written activity-by-activity analysis of whether the company exchanges, transfers, or stores digital financial assets for or on behalf of California residents; whether an exemption applies; and whether the company holds a DFPI license or submitted a completed application by the statutory July 1, 2026 date. Do not infer an exemption from using a third-party custodian.
2. **Investment adviser status:** Determine whether the company or its personnel provide compensated securities advice or discretionary portfolio management. If so, determine California or SEC registration, applicable exemptions, Form ADV/IARD filings, representative qualification, contracts, disclosures, fiduciary duties, and custody implications. Individual account management does not remove adviser regulation.
3. **Custody and control:** Determine whether the company has custody, possession, withdrawal authority, or other control over customer assets. Prefer a qualified, independently regulated custody arrangement with customer-specific subaccounts and segregation. Obtain counsel's written custody-rule analysis before enabling any control.
4. **Money transmission / MSB:** Map every fiat and crypto movement, including who receives, controls, exchanges, and transmits value. Obtain DFPI analysis of DFAL and Money Transmission Act overlap/exemptions, and FinCEN analysis of MSB registration, AML program, SAR, and recordkeeping obligations. Do not assume a vendor's license covers the company's own activities.
5. **Other securities / commodities rules:** Analyze whether any offered token or strategy is a security, commodity interest, pooled vehicle, broker activity, exchange activity, or other regulated product. Restrict products and customers until classification and required permissions are documented.
6. **Entity and governance:** Verify legal entity formation, ownership/control persons, business address, beneficial ownership, insurance, capital/net-worth requirements, bonding, audited financials, policies, and regulator application requirements.

## 2. Target operating model

- Customer onboarding is individually approved and includes identity verification, sanctions screening, beneficial-owner checks where applicable, source-of-funds/source-of-wealth review, risk assessment, and ongoing monitoring.
- Each customer signs an individually reviewed advisory/management agreement, risk disclosures, fee schedule, custody disclosures, and a customer-specific investment policy/mandate.
- Each account has a unique internal account ID and a matching customer-specific subaccount or segregated ledger at the approved custodian. No commingling or omnibus beneficial ownership unless counsel and regulators expressly approve the arrangement.
- Orders are created only within the customer's mandate, pass pre-trade controls, are sent through an approved execution venue, and are independently confirmed.
- The custodian, execution venue, and banking/payment providers must be contracted, approved for the actual activity, and operationally tested. Provider due diligence includes licensing, security, insurance scope, insolvency treatment, withdrawal controls, reconciliation feeds, incident response, and audit rights.
- Fees are disclosed, calculated transparently, and posted as separate ledger entries. No promised or fixed investment returns.

## 3. Application architecture

### Web application
- Public website remains informational until legal approval and launch gates are satisfied.
- Customer portal: secure sign-in/MFA, identity-verification status, agreements, mandate, holdings, activity, statements, fee disclosures, notices, and support.
- Admin console: least-privilege roles, dual control for sensitive actions, case queues, review evidence, audit history, and no direct balance-edit feature.

### Server-side services
- Identity and access service: Supabase Auth with MFA, server-side authorization, session revocation, rate limits, and step-up authentication for sensitive actions.
- Compliance service: KYC/KYB, sanctions/PEP screening, source-of-funds evidence, risk scoring, alerts, case management, and retention controls.
- Account service: customer/account relationship, account status, mandate versions, signed documents, restrictions, and consent history.
- Custody adapter: provider-neutral integration with signed webhooks, idempotency keys, allowlisted assets/networks, address ownership verification, and withdrawal policy enforcement.
- Order/execution adapter: pre-trade mandate checks, approved venue routing, order lifecycle, execution confirmations, and immutable event records.
- Accounting service: append-only double-entry journals, per-customer/per-asset subledgers, balanced-journal constraints, reversals through correcting entries, and daily reconciliation against custodian and bank statements.
- Reporting service: customer-specific positions, cost basis where supported, realized/unrealized P&L, fees, statements, and valuation timestamp/source.
- Audit/monitoring: tamper-evident admin activity, security alerts, operational metrics, backups, incident response, and regulator-ready exports.

## 4. Data model — proposed, not yet deployed

- `customer_profiles`: identity reference, verification state, risk tier, jurisdiction, restrictions.
- `managed_accounts`: customer ID, custodian account reference, base currency, account status, opened/closed timestamps.
- `account_mandates`: versioned risk profile, permitted assets/strategies, limits, discretion status, effective dates, customer acceptance.
- `legal_documents`: document type/version, hash, signed timestamp, signer, immutable storage reference.
- `compliance_cases`: screening result references, alerts, reviewer, disposition, evidence references.
- `custody_events`: provider event ID, account ID, asset/network, amount, confirmations, status, webhook signature verification, idempotency key.
- `orders` and `executions`: account ID, mandate version, venue, asset pair, side, quantity, limits, approval, timestamps, external IDs.
- `ledger_accounts`, `ledger_journals`, `ledger_entries`: append-only accounting with account and asset dimensions; no customer direct writes.
- `reconciliation_runs` and `reconciliation_breaks`: source statement, as-of time, variance, investigation, resolution, reviewer.
- `fee_assessments`: contractual fee basis, calculation inputs, approval, posting journal.
- `admin_audit_logs`: actor, action, target, reason, timestamp, correlation ID, before/after hashes.

All customer-owned records must be scoped by account/customer ID and enforced server-side and with database row-level security. Never rely on client-supplied customer IDs or UI hiding for authorization.

## 5. Controls and release gates

### Gate A — legal authorization
Written legal opinion and regulator-confirmed pathway for DFAL, investment-adviser status, custody, money transmission/MSB, product classification, and any required registrations/licenses/approvals. No real customer onboarding or funds before this gate.

### Gate B — provider readiness
Executed agreements with appropriately authorized custodian, execution venue, banking/payment providers, and KYC/AML vendors. Verify that contracts and provider permissions cover California residents and the company's exact role.

### Gate C — security and controls
Independent penetration test; threat model; MFA; secrets management; key-management review; least privilege; dual control; signed webhook verification; idempotency; withdrawal allowlists and cooling-off controls; immutable audit trails; tested backups/disaster recovery; incident response; privacy and retention review.

### Gate D — accounting and operations
End-to-end test using provider sandbox only; double-entry invariants; customer-level segregation; deposit/withdrawal lifecycle; trade lifecycle; fee calculations; daily three-way reconciliation; exception queues; statements; complaints and error resolution; operational runbooks.

### Gate E — controlled production approval
Written approval from legal/compliance and accountable management; regulator status verified; production provider accounts enabled; documented limits and monitoring; staged rollout with low transaction limits and manual review. Enable each regulated feature only after its own gate is approved.

## 6. Current repository safeguards and implementation boundary

The current application has Supabase authentication, admin/customer pages, transaction-request APIs, an accounting ledger structure, and a browser-session-only admin test lab. The test lab is simulated and does not create real balances, transactions, custody events, or blockchain transfers. Existing ledger access is intentionally restricted.

Do not repurpose test wallet destinations or the simulation ledger as production custody. Do not expose service-role credentials to the browser. Do not add customer deposit, withdrawal, trade, balance-credit, or real-wallet functionality until Gates A–D are complete. Keep public registration and real-money actions disabled during this period.

## 7. Immediate implementation sequence

1. Commission California regulatory counsel to deliver the activity matrix and written licensing/exemption analysis.
2. Prepare DFPI pre-filing discussions for DFAL and, if applicable, Money Transmission Act requirements. DFPI's published guidance directs prospective money transmitter applicants to arrange a pre-filing meeting.
3. Select and diligence custodian, execution, banking/payment, and KYC/AML providers only after counsel defines the permissible operating model.
4. Implement the non-money-moving foundations first: customer account/mandate records, document versioning, compliance case management, access controls, audit logs, and reconciliation interfaces.
5. Build provider sandbox adapters and deterministic integration tests. Keep all production credentials and write paths disabled.
6. Complete independent security, accounting, legal, and operational reviews before any production activation.

## Official starting points

- California DFPI Digital Financial Assets Law FAQ: https://dfpi.ca.gov/regulated-industries/digital-financial-assets/digital-financial-assets-law-frequently-asked-questions/
- California DFPI Digital Financial Assets Law and regulations: https://dfpi.ca.gov/regulated-industries/digital-financial-assets/
- California DFPI state-licensed investment adviser: https://dfpi.ca.gov/regulated-industries/broker-dealers-and-investment-advisers/state-licensed-investment-adviser/
- California DFPI investment adviser minimum financial/reporting requirements: https://dfpi.ca.gov/regulated-industries/broker-dealers-and-investment-advisers/investment-adviser-minimum-financial-and-reporting-requirements/
- California DFPI money transmitters: https://dfpi.ca.gov/regulated-industries/money-transmitters/
- FinCEN virtual currency guidance: https://www.fincen.gov/resources/statutes-regulations/guidance/application-fincens-regulations-persons-administering
- SEC investment adviser overview: https://www.sec.gov/resources-small-businesses/capital-raising-building-blocks/investment-advisers
