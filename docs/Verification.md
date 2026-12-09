# Verification and scope

The two exported workflows embed the same `createCommerceCore` JavaScript function. The standalone module is an exact extraction with a CommonJS export appended. The two fictional profiles are extracted from Choose Demo Retailer. Tests compare the extracted source, profiles and all 32 embedded copies, check JavaScript syntax, exercise both offline n8n preview paths with minimal simulated n8n input objects, and verify individual commerce functions. No live API is contacted. These are offline functional checks, not full n8n runtime or provider integration tests.

## Public-copy changes

The uploaded review archive had already removed credential references and redundant refactoring-date comments. The source date is retained in the README for provenance. For this separate public copy, the nine retained webhook IDs were replaced and the five webhook paths were aligned with the default demo configuration. No shared commerce function, node connection, or payment calculation was changed. Original workflows should be retained privately and not overwritten. Do not backdate commits or present the December verification work as historic client delivery.

## Before real deployments

Do not activate the engine against real services based on these tests. Configure separate approved integration credentials, authenticated entry points with trusted customer identity, current API settings, payment callback registration, and correct retailer-specific webhook paths. Review durable state, concurrency, payment retry/reconciliation, notification idempotency, privacy and delivery before any production use. The current state store uses workflow static data and is not a proven transactional persistence layer. The offline preview does not exercise Adalo, SumUp, WhatsApp, Gmail, Google Sheets or OpenAI provider integrations. Payment responses and identifiers in the tests are fictional, and no notifications are actually sent.
