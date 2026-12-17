# Motamii Platform — architecture foundation

**Status:** proposal  
**Date:** 2026-12-16  
**Decision context:** platform ambition, Studio-first delivery, separate repositories.

## 1. Product and architecture direction

Motamii is a platform made of independently deployable applications. Each application keeps its own repository, deployment, release cadence and domain model. Shared capabilities are exposed through documented, versioned HTTPS APIs rather than by importing source code from another application.

Initial application map:

| Product | Repository | Responsibility |
| --- | --- | --- |
| Motamii Studio | `esteduo77/motamii` | Visual editor, block runtime, 2D game creation and exports |
| Motamii Studio (legacy/parallel) | `esteduo77/motamii2` | Candidate for comparison; not a production dependency |
| Motamii World | `esteduo77/motamii-word-game` | Independent game experience |
| Motamii Drive | `lulu7716/Espace-de-stockage-sp-cial-Motamii` | Independent file-storage experience |

The list is a working inventory, not a declaration that all repositories are production-ready or under the same ownership. Confirm maintainers and deployment ownership before cross-repository changes.

## 2. Decisions

1. **Keep repositories separate.** No monorepo migration and no shared runtime packages in this phase.
2. **Studio is the first product to improve.** Preserve its existing React/Vite application, block engines, game runtime, import/export format and tests.
3. **Integrate through contracts.** Cross-product calls use HTTPS APIs with explicit versions, authentication, authorization, timeouts and error formats.
4. **Do not couple applications directly to another application's database.** A product owns its data; other products use its API.
5. **Keep local project export/import working.** Cloud save and Drive integration must be additive, not a replacement for the existing `.motamii` file workflow.
6. **No secrets in browser bundles or exported games.** Public client identifiers may be used where supported; privileged keys and provider credentials remain server-side.

## 3. What exists in Studio today

The current `main` branch is a React 18 / Vite 6 JavaScript application. It has:

- Block editor and dedicated engine/runtime modules under `src/engine`.
- Game runtime and 2D authoring features.
- Supabase client configuration under `src/lib/supabase.js`, plus authentication/runtime modules.
- Supabase migrations for core data, cloud variables, game rooms, realtime presence and AI request limits.
- A server-side Vercel function at `api/ai.js` and AI setup documentation.
- Versioned project serialization/import-export and automated Node tests.

This foundation is substantial. The next step is to make the Studio project lifecycle and external integration boundary explicit before adding more platform-wide features.

## 4. Target platform boundaries

### Studio (product application)

Owns:
- Editor UI, block catalogue, block schema and runtime compatibility.
- Studio project documents and project-version history.
- Export generation and downloadable project artifacts.
- Studio-specific permissions and collaboration rules.

Must not:
- Read or write Drive's database directly.
- Store platform-wide secrets in a project file or exported game.
- Depend on private implementation details of World or Drive.

### Motamii Identity / Core (shared capability, not yet a new repository)

Provides a stable identity contract and, later, shared profile and application-entitlement endpoints. It may initially be implemented using the existing identity provider after an audit; do not create a second user database or copy password credentials.

Important: sharing a Supabase project does not automatically guarantee browser single sign-on across unrelated origins. Select and test the actual SSO/session strategy before implementing cross-app navigation. Never pass access tokens in query strings.

### Drive (independent product)

Owns file bytes, storage quotas, sharing links and file lifecycle. Studio should eventually request uploads/downloads through a documented Drive API or short-lived signed URLs. Studio must not receive a Drive service-role key.

### World (independent product)

Owns game sessions and World-specific state. It may consume Studio exports through a documented artifact/import contract; it should not import Studio's React components or internal runtime modules.

## 5. First delivery: Studio project lifecycle foundation

Deliver this in small, reviewable increments:

### Phase A — inventory and compatibility (first)

- Identify the canonical Studio repository. Treat `esteduo77/motamii` as the working source because it contains the current engine, API and migration history.
- Compare `motamii2` before archiving or deleting anything. Preserve unique commits/features until reviewed.
- Document the current project JSON format, version field, validation rules and migration behavior.
- Add regression tests for import/export round trips and unsupported/future schema versions.
- Record which block/runtime features are available in the editor preview versus standalone exports.

### Phase B — reliable Studio projects

- Introduce a stable project identity separate from the local filename.
- Define a project record contract: `id`, `owner_id`, `title`, `schema_version`, `created_at`, `updated_at`.
- Define immutable project-version metadata: `project_id`, `version_id`, `schema_version`, `created_at`, `created_by`, `change_summary`.
- Keep the existing local `.motamii` import/export path as a fallback and portability mechanism.
- Add cloud save only after ownership, RLS policies, size limits, conflict handling and restore behavior have tests.
- Do not silently overwrite a newer remote version. Use an explicit revision/ETag or updated-version check and surface conflicts.

### Phase C — platform integration seam

- Add a small Studio integration adapter; UI and block runtime must not call Drive/Core endpoints ad hoc.
- Define an API contract before wiring any external service. Minimum conventions: HTTPS, `/v1` versioning, JSON, request ID, bounded payloads, typed errors and explicit timeouts.
- Use the signed-in user's session to request server-validated access. The server verifies identity and resource ownership on every protected operation.
- Keep Drive integration read/write behind an adapter so it can be disabled without breaking local Studio projects.

## 6. API contract conventions

Suggested baseline (not yet a live API):

- Base path: `/v1`.
- Authentication: bearer access token in the Authorization header; validate signature/issuer/audience or introspect with the identity provider on the server.
- Authorization: derive user identity from the verified token; never trust a client-supplied `owner_id`.
- Errors: `{ "error": { "code": "PROJECT_CONFLICT", "message": "...", "request_id": "..." } }`.
- Pagination: opaque cursor, bounded page size.
- Uploads: short-lived signed upload/download URLs; never expose storage admin credentials.
- Compatibility: additive changes within a version; breaking changes require a new version and a migration window.
- Observability: request ID, structured logs and redaction of tokens, emails and project contents.

Do not publish this suggested contract as a working endpoint until an API service and its tests exist.

## 7. Security and privacy requirements

- Keep RLS enabled for user-owned records and test both authorized and unauthorized access.
- Do not expose Supabase service-role keys, AI provider keys or Drive credentials in `VITE_*` variables, browser code, logs or exported games.
- Validate file type, file size, project schema and ownership server-side.
- Apply per-user quotas and rate limits to cloud operations.
- Avoid sending project contents to AI or another external provider unless the user explicitly invokes the feature and the UI explains the transfer.
- Use short-lived signed URLs for file access and revoke/expire them appropriately.
- Treat shared links as capabilities: scope them, expire them and allow revocation.

## 8. Acceptance criteria for the first Studio milestone

- A project can still be exported and imported locally with no network connection.
- Import rejects malformed data and handles unsupported schema versions with a clear message.
- Round-trip tests preserve supported blocks, nested scripts, scenes, sprites and platforms.
- A project revision conflict cannot silently destroy a newer saved version.
- Studio can run with Drive/Core integration disabled.
- No privileged secret appears in client bundles, project JSON, exported games or test fixtures.
- CI runs `npm test` and `npm run build` on pull requests.

## 9. Explicit non-goals for this milestone

- No monorepo conversion.
- No rewrite of the block engine or game runtime.
- No automatic merge of `motamii2` into the canonical repository.
- No shared database tables written directly by multiple products.
- No cross-app SSO implementation before the current auth setup and deployment origins are audited.
- No Drive or World feature is allowed to block Studio's local authoring/export workflow.

## 10. Immediate next engineering tasks

1. Audit `motamii2` against the canonical Studio branch and decide what, if anything, must be ported.
2. Inspect the complete project serializer/deserializer and write format compatibility tests.
3. Inspect current Supabase migrations and auth flows; verify the deployed project references and RLS behavior without exposing credentials.
4. Implement project identity and version-aware save/restore behind a Studio repository/service module.
5. Publish the first OpenAPI specification only when the actual Core/Drive endpoints and authentication model are selected.

This document is an architecture proposal. It does not claim that cloud project saving, Core APIs, Drive APIs or cross-app SSO already exist.
