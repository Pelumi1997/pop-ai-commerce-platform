# Pop A.I Commerce Platform

Reusable n8n commerce workflows for catalogue management, checkout, payment verification and notifications across WhatsApp, app and website channels. Retailer-specific settings are separated from shared JavaScript logic.

## Run

Requires Node.js 22 or later. No npm dependencies or API keys are needed for the offline checks.

```bash
npm test
npm run preview
```

## Workflows

- `workflows/Client Independent Engine.json`: configurable commerce orchestration.
- `workflows/Reusability Demo.json`: offline n8n preview. Import as a new inactive workflow, choose `demo_grocery` or `demo_homeware` in Choose Demo Retailer, then run the manual trigger.

The extracted core and fictional configurations are in `src/`. GitHub Actions runs the tests and preview.

## Scope

The original exports record a refactoring date of 15 October 2026. This verification package was prepared for publication in December 2026 from the subsequent reusable platform. It is not the original Wura Foods production workflow or a historical deployment record. All preview orders and payment responses are synthetic. Both workflows are inactive; live integration and production readiness are not established. See `docs/Verification.md` for details.
